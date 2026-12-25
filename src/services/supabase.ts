import { createClient, RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import {
  ActivationCodeRecord,
  ActivationPackage,
  AppErrorLog,
  AppErrorStatus,
  AuthorizedStaffRecord,
  CashbackSettings,
  CustomerMaster,
  DeveloperConfig,
  DisbursementCancelRequest,
  Invoice,
  PackagePurchaseRequest,
  RedeemedLicense,
  TransactionNotification,
} from '../types/cashback';
import { isLegacyDefaultPinOrPass, mergeDeveloperConfig } from '../utils/storage';
import type { ActiveLicenseCloudState, TableInitResult } from './firebase';

// Public client configuration ONLY — never embed Supabase service_role secret in browser code!
const DEFAULT_SUPABASE_URL = 'https://gzbvkplipjvpsgvdbfpq.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd6YnZrcGxpcGp2cHNndmRiZnBxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY1OTYwOTIsImV4cCI6MjExMjE3MjA5Mn0.gCEBrNfMlBKDjwxqkmRskENGHmTvnwYgCEABN3SwdR0';

const SUPABASE_URL_KEY = 'cashback_app_supabase_url_v1';
const SUPABASE_ANON_KEY_STORAGE = 'cashback_app_supabase_anon_key_v1';

export const SUPABASE_PROJECT_ID = 'gzbvkplipjvpsgvdbfpq';
export const MAIN_SETTINGS_ROW_ID = 'current_settings';
export const SYSTEM_INFO_ROW_ID = 'database_info';
export const DEVELOPER_CONFIG_ROW_ID = 'config';
export const ACTIVE_LICENSE_ROW_ID = 'active_license';

export const SUPABASE_TABLES = [
  'invoices',
  'customers',
  'settings',
  'system_info',
  'cancel_requests',
  'notifications',
  'developer_config',
  'package_purchase_requests',
  'activation_codes',
  'error_logs',
  'authorized_staff',
] as const;

export type SupabaseTableName = (typeof SUPABASE_TABLES)[number];

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

export function getSupabaseConfig(): SupabaseConfig {
  const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
  const envAnon = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();
  let storedUrl = '';
  let storedAnon = '';
  try {
    storedUrl = localStorage.getItem(SUPABASE_URL_KEY)?.trim() || '';
    storedAnon = localStorage.getItem(SUPABASE_ANON_KEY_STORAGE)?.trim() || '';
  } catch {
    // ignore storage restrictions
  }
  return {
    url: (storedUrl || envUrl || DEFAULT_SUPABASE_URL).replace(/\/+$/, ''),
    anonKey: storedAnon || envAnon || DEFAULT_SUPABASE_ANON_KEY,
  };
}

let cachedClient: SupabaseClient | null = null;
let cachedClientKey = '';

export function getSupabaseClient(): SupabaseClient {
  const cfg = getSupabaseConfig();
  const key = `${cfg.url}|${cfg.anonKey}`;
  if (!cachedClient || cachedClientKey !== key) {
    cachedClient = createClient(cfg.url, cfg.anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    });
    cachedClientKey = key;
  }
  return cachedClient;
}

export function saveSupabaseConfigOverride(url: string, anonKey: string): void {
  const cleanUrl = url.trim().replace(/\/+$/, '');
  const cleanKey = anonKey.trim();
  if (cleanKey.toLowerCase().includes('service_role')) {
    throw new Error('Jangan gunakan service_role key di browser. Gunakan Publishable / Anon key.');
  }
  try {
    if (cleanUrl) localStorage.setItem(SUPABASE_URL_KEY, cleanUrl);
    else localStorage.removeItem(SUPABASE_URL_KEY);
    if (cleanKey) localStorage.setItem(SUPABASE_ANON_KEY_STORAGE, cleanKey);
    else localStorage.removeItem(SUPABASE_ANON_KEY_STORAGE);
  } catch {
    // ignore
  }
  cachedClient = null;
  cachedClientKey = '';
}

function generateUniqueCode(prefix = 'DN'): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const pick = (len: number) =>
    Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `${prefix}-${pick(4)}-${pick(4)}-${pick(4)}`;
}

function stripUndefined<T>(val: T): T {
  if (val === null || val === undefined) return val;
  if (Array.isArray(val)) return val.map((item) => stripUndefined(item)) as unknown as T;
  if (typeof val === 'object' && !(val instanceof Date)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) out[k] = stripUndefined(v);
    }
    return out as T;
  }
  return val;
}

function isTableMissingError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const obj = err as { code?: string; message?: string };
  return (
    obj.code === 'PGRST205' ||
    obj.code === '42P01' ||
    (typeof obj.message === 'string' &&
      (obj.message.includes('schema cache') || obj.message.includes('does not exist')))
  );
}

function isPermissionDeniedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const obj = err as { code?: string; message?: string };
  return (
    obj.code === '42501' ||
    (typeof obj.message === 'string' &&
      obj.message.toLowerCase().includes('permission denied'))
  );
}

export interface SupabaseProbeResult {
  reachable: boolean;
  ready: boolean;
  latencyMs: number;
  existingTables: string[];
  missingTables: string[];
  errorMessage?: string;
}

export async function probeSupabaseStatus(): Promise<SupabaseProbeResult> {
  const client = getSupabaseClient();
  const started = Date.now();
  const existingTables: string[] = [];
  const missingTables: string[] = [];
  let reachable = false;
  let permissionDenied = false;
  let lastErr: string | undefined;

  await Promise.all(
    SUPABASE_TABLES.map(async (table) => {
      try {
        const { error } = await client.from(table).select('id').limit(1);
        reachable = true;
        if (!error) {
          existingTables.push(table);
        } else if (isTableMissingError(error)) {
          missingTables.push(table);
        } else if (isPermissionDeniedError(error)) {
          permissionDenied = true;
          lastErr =
            'Tabel sudah ada, tetapi izin akses (GRANT) untuk role anon belum aktif. Klik "Salin SQL Schema" lalu jalankan ulang di Supabase SQL Editor.';
        } else {
          lastErr = error.message;
        }
      } catch (e) {
        lastErr = e instanceof Error ? e.message : String(e);
      }
    })
  );

  return {
    reachable,
    ready:
      reachable &&
      !permissionDenied &&
      missingTables.length === 0 &&
      existingTables.length === SUPABASE_TABLES.length,
    latencyMs: Date.now() - started,
    existingTables: existingTables.sort(),
    missingTables: missingTables.sort(),
    errorMessage: lastErr,
  };
}

export async function testSupabaseConnection(): Promise<boolean> {
  try {
    const client = getSupabaseClient();
    const { error } = await client
      .from('system_info')
      .select('id')
      .eq('id', SYSTEM_INFO_ROW_ID)
      .maybeSingle();
    if (!error) return true;
    if (isTableMissingError(error)) return false;
    return false;
  } catch {
    return false;
  }
}

export interface GlobalDatabaseProviderState {
  provider: 'firebase' | 'supabase';
  updatedAt: string;
}

async function mergeSystemInfoInSupabase(patch: Record<string, unknown>): Promise<void> {
  const client = getSupabaseClient();
  let prevData: Record<string, unknown> = {};
  try {
    const { data: existing } = await client
      .from('system_info')
      .select('data')
      .eq('id', SYSTEM_INFO_ROW_ID)
      .maybeSingle();
    if (existing?.data && typeof existing.data === 'object') {
      prevData = existing.data as Record<string, unknown>;
    }
  } catch {
    // ignore read failure; proceed with patch upsert
  }
  const { error } = await client.from('system_info').upsert(
    {
      id: SYSTEM_INFO_ROW_ID,
      data: stripUndefined({
        ...prevData,
        ...patch,
      }),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
  if (error) throw error;
}

function parseProviderFromSystemInfo(
  rawData: Record<string, unknown> | null | undefined,
  rowUpdatedAt?: string
): GlobalDatabaseProviderState | null {
  if (!rawData || typeof rawData !== 'object') return null;
  const active = rawData.activeProvider;
  if (active === 'supabase' || active === 'firebase') {
    return {
      provider: active,
      updatedAt:
        typeof rawData.providerUpdatedAt === 'string' && rawData.providerUpdatedAt
          ? rawData.providerUpdatedAt
          : rowUpdatedAt || '',
    };
  }
  // Backward compatibility: if database was already restored/migrated to Supabase and active
  if (rawData.provider === 'supabase' && rawData.status === 'active') {
    return {
      provider: 'supabase',
      updatedAt:
        typeof rawData.lastRestoredAt === 'string' && rawData.lastRestoredAt
          ? rawData.lastRestoredAt
          : rowUpdatedAt || '',
    };
  }
  return null;
}

export async function readGlobalDatabaseProviderFromSupabase(): Promise<GlobalDatabaseProviderState | null> {
  try {
    const { data, error } = await getSupabaseClient()
      .from('system_info')
      .select('data, updated_at')
      .eq('id', SYSTEM_INFO_ROW_ID)
      .maybeSingle();
    if (error || !data) return null;
    return parseProviderFromSystemInfo(
      data.data as Record<string, unknown> | undefined,
      typeof data.updated_at === 'string' ? data.updated_at : undefined
    );
  } catch {
    return null;
  }
}

export async function writeGlobalDatabaseProviderToSupabase(
  provider: 'firebase' | 'supabase'
): Promise<{ ok: boolean; errorMessage?: string }> {
  try {
    await mergeSystemInfoInSupabase({
      activeProvider: provider,
      providerUpdatedAt: new Date().toISOString(),
    });
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      errorMessage: formatSupabaseActionError(
        err,
        'Gagal menyimpan pilihan database global ke Supabase.'
      ).message,
    };
  }
}

export function subscribeGlobalDatabaseProviderFromSupabase(
  onChange: (state: GlobalDatabaseProviderState) => void
): () => void {
  const client = getSupabaseClient();
  let stopped = false;

  const checkLatest = async () => {
    if (stopped) return;
    const latest = await readGlobalDatabaseProviderFromSupabase();
    if (!stopped && latest) {
      onChange(latest);
    }
  };

  // Realtime push (instant when system_info is in supabase_realtime publication)
  const channel: RealtimeChannel = client
    .channel(`rt_global_db_provider_${Math.random().toString(36).slice(2, 8)}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'system_info',
        filter: `id=eq.${SYSTEM_INFO_ROW_ID}`,
      },
      (payload) => {
        if (stopped) return;
        const row = payload.new as { data?: Record<string, unknown>; updated_at?: string } | undefined;
        const parsed = parseProviderFromSystemInfo(row?.data, row?.updated_at);
        if (parsed) {
          onChange(parsed);
        } else {
          void checkLatest();
        }
      }
    )
    .subscribe();

  // Lightweight fallback check on focus/visibility and every 15s while visible
  const handleVisibleOrFocus = () => {
    if (typeof document === 'undefined' || document.visibilityState === 'visible') {
      void checkLatest();
    }
  };
  const intervalId = window.setInterval(() => {
    if (typeof document === 'undefined' || document.visibilityState === 'visible') {
      void checkLatest();
    }
  }, 15000);

  if (typeof window !== 'undefined') {
    window.addEventListener('focus', handleVisibleOrFocus);
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibleOrFocus);
  }

  return () => {
    stopped = true;
    window.clearInterval(intervalId);
    if (typeof window !== 'undefined') {
      window.removeEventListener('focus', handleVisibleOrFocus);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibleOrFocus);
    }
    void client.removeChannel(channel);
  };
}

export async function ensureSupabaseTablesReady(
  _initialInvoices: Invoice[],
  _initialCustomers: CustomerMaster[],
  _defaultSettings: CashbackSettings
): Promise<TableInitResult> {
  const probe = await probeSupabaseStatus();
  return {
    success: probe.ready,
    seededTables: [],
    existingTables: probe.existingTables,
    totalInvoicesInCloud: 0,
    totalCustomersInCloud: 0,
  };
}

function subscribeTableChanges<T>(
  table: SupabaseTableName,
  fetcher: () => Promise<T[]>,
  onData: (rows: T[], meta?: { fromCache: boolean; hasPendingWrites: boolean }) => void,
  onError?: (err: Error) => void,
  filter?: string
): () => void {
  const client = getSupabaseClient();
  let active = true;
  let refreshTimer: number | null = null;

  const runFetch = async () => {
    try {
      const items = await fetcher();
      if (!active) return;
      onData(items, { fromCache: false, hasPendingWrites: false });
    } catch (err) {
      if (!active) return;
      if (!isTableMissingError(err)) {
        console.warn(`[Supabase:${table}] fetch warning:`, err);
      }
      if (onError) {
        onError(err instanceof Error ? err : new Error(String(err)));
      }
    }
  };

  void runFetch();

  const channelName = `rt_${table}_${Math.random().toString(36).slice(2, 8)}`;
  let channel: RealtimeChannel | null = null;
  try {
    channel = client
      .channel(channelName)
      .on(
        'postgres_changes',
        filter
          ? { event: '*', schema: 'public', table, filter }
          : { event: '*', schema: 'public', table },
        () => {
          if (!active) return;
          if (refreshTimer !== null) window.clearTimeout(refreshTimer);
          refreshTimer = window.setTimeout(() => {
            refreshTimer = null;
            void runFetch();
          }, 150);
        }
      )
      .subscribe();
  } catch (err) {
    console.warn(`[Supabase:${table}] realtime subscribe warning:`, err);
  }

  return () => {
    active = false;
    if (refreshTimer !== null) window.clearTimeout(refreshTimer);
    if (channel) {
      void client.removeChannel(channel);
    }
  };
}

async function fetchAllRows<R>(
  table: SupabaseTableName,
  orderColumn?: string,
  ascending = false
): Promise<R[]> {
  const client = getSupabaseClient();
  const pageSize = 1000;
  let from = 0;
  const collected: R[] = [];

  while (true) {
    let q = client.from(table).select('id, data');
    if (orderColumn) {
      q = q.order(orderColumn, { ascending });
    }
    const { data, error } = await q.range(from, from + pageSize - 1);
    if (error) throw error;
    if (!data || data.length === 0) break;
    for (const row of data as Array<{ id: string; data: Record<string, unknown> }>) {
      collected.push({ ...(row.data || {}), id: row.id } as R);
    }
    if (data.length < pageSize) break;
    from += pageSize;
  }

  return collected;
}

function formatSupabaseActionError(error: unknown, fallback: string): Error {
  if (error instanceof Error) {
    if (error.message.includes('Failed to fetch')) {
      return new Error(
        'Koneksi ke Supabase terputus saat mengirim data (Failed to fetch). Periksa koneksi internet Anda atau coba ulangi setelah menjalankan ulang SQL Schema terbaru.'
      );
    }
    return error;
  }
  if (error && typeof error === 'object') {
    const obj = error as { code?: string; message?: string };
    if (isPermissionDeniedError(obj)) {
      return new Error(
        'Izin akses tabel Supabase ditolak (42501). Klik "Salin SQL Schema" di Pengaturan lalu jalankan ulang di Supabase Dashboard → SQL Editor.'
      );
    }
    if (typeof obj.message === 'string' && obj.message.includes('Failed to fetch')) {
      return new Error(
        'Koneksi ke Supabase gagal (Failed to fetch). Pastikan ukuran file/foto tidak terlalu besar, koneksi aktif, dan izin GRANT SQL Schema sudah dijalankan.'
      );
    }
    if (typeof obj.message === 'string' && obj.message.trim()) {
      return new Error(obj.message);
    }
  }
  return new Error(fallback);
}

async function batchUpsertRows(
  table: SupabaseTableName,
  rows: Record<string, unknown>[],
  maxRows = 25,
  maxBytes = 900 * 1024
): Promise<void> {
  if (!rows.length) return;
  const client = getSupabaseClient();

  // Chunk dynamically by BOTH row count and serialized byte size so rows with
  // base64 proof photos / signatures never exceed HTTP payload limits.
  const chunks: Record<string, unknown>[][] = [];
  let current: Record<string, unknown>[] = [];
  let currentBytes = 2; // []

  for (const row of rows) {
    let rowBytes = 1024;
    try {
      rowBytes = JSON.stringify(row).length + 1;
    } catch {
      rowBytes = 1024;
    }
    if (current.length > 0 && (current.length >= maxRows || currentBytes + rowBytes > maxBytes)) {
      chunks.push(current);
      current = [];
      currentBytes = 2;
    }
    current.push(row);
    currentBytes += rowBytes;
  }
  if (current.length > 0) chunks.push(current);

  for (const slice of chunks) {
    let lastErr: unknown = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const { error } = await client.from(table).upsert(slice, { onConflict: 'id' });
      if (!error) {
        lastErr = null;
        break;
      }
      lastErr = error;
      if (isPermissionDeniedError(error) || isTableMissingError(error)) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 350));
    }
    if (lastErr) {
      throw formatSupabaseActionError(lastErr, `Gagal menyimpan batch ke tabel ${table}.`);
    }
  }
}

async function deleteAllRowsInTable(table: SupabaseTableName): Promise<number> {
  const client = getSupabaseClient();
  const { count } = await client.from(table).select('id', { count: 'exact', head: true });
  const { error } = await client.from(table).delete().not('id', 'is', null);
  if (error) throw error;
  return count || 0;
}

function mapInvoiceRow(inv: Invoice) {
  const clean = stripUndefined(inv);
  return {
    id: inv.id,
    date: inv.date || '',
    invoice_number: inv.invoiceNumber || '',
    customer_name: inv.customerName || '',
    status: inv.claimStatus || 'pending',
    purchase_amount: Number(inv.purchaseAmount) || 0,
    cashback_amount: Number(inv.cashbackAmount) || 0,
    data: clean,
    updated_at: new Date().toISOString(),
  };
}

function mapCustomerRow(cust: CustomerMaster) {
  const clean = stripUndefined(cust);
  return {
    id: cust.id,
    customer_code: cust.customerCode || '',
    name: cust.name || '',
    data: clean,
    updated_at: new Date().toISOString(),
  };
}

// -------------------------------------------------------------
// Invoices
// -------------------------------------------------------------
export function subscribeSupabaseInvoices(
  onData: (invoices: Invoice[]) => void,
  onError?: (err: Error) => void
): () => void {
  return subscribeTableChanges<Invoice>(
    'invoices',
    async () => {
      const items = await fetchAllRows<Invoice>('invoices', 'date', false);
      items.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      return items;
    },
    (rows) => onData(rows),
    onError
  );
}

export async function saveInvoiceToSupabase(invoice: Invoice): Promise<void> {
  const { error } = await getSupabaseClient()
    .from('invoices')
    .upsert(mapInvoiceRow(invoice), { onConflict: 'id' });
  if (error) throw error;
}

export async function deleteInvoiceFromSupabase(invoiceId: string): Promise<void> {
  const { error } = await getSupabaseClient().from('invoices').delete().eq('id', invoiceId);
  if (error) throw error;
}

export async function batchUpdateInvoicesInSupabase(invoices: Invoice[]): Promise<void> {
  await batchUpsertRows('invoices', invoices.map(mapInvoiceRow));
}

export async function deleteAllInvoicesFromSupabase(): Promise<number> {
  return deleteAllRowsInTable('invoices');
}

// -------------------------------------------------------------
// Customers
// -------------------------------------------------------------
export function subscribeSupabaseCustomers(
  onData: (customers: CustomerMaster[]) => void,
  onError?: (err: Error) => void
): () => void {
  return subscribeTableChanges<CustomerMaster>(
    'customers',
    async () => {
      const items = await fetchAllRows<CustomerMaster>('customers', 'customer_code', true);
      items.sort((a, b) => (a.customerCode || '').localeCompare(b.customerCode || ''));
      return items;
    },
    (rows) => onData(rows),
    onError
  );
}

export async function saveCustomerToSupabase(customer: CustomerMaster): Promise<void> {
  const { error } = await getSupabaseClient()
    .from('customers')
    .upsert(mapCustomerRow(customer), { onConflict: 'id' });
  if (error) throw error;
}

export async function batchUpdateCustomersInSupabase(customers: CustomerMaster[]): Promise<void> {
  await batchUpsertRows('customers', customers.map(mapCustomerRow));
}

export async function deleteCustomerFromSupabase(customerId: string): Promise<void> {
  const { error } = await getSupabaseClient().from('customers').delete().eq('id', customerId);
  if (error) throw error;
}

// -------------------------------------------------------------
// Settings
// -------------------------------------------------------------
export function subscribeSupabaseSettings(
  onData: (settings: CashbackSettings) => void,
  onError?: (err: Error) => void
): () => void {
  return subscribeTableChanges<CashbackSettings>(
    'settings',
    async () => {
      const { data, error } = await getSupabaseClient()
        .from('settings')
        .select('data')
        .eq('id', MAIN_SETTINGS_ROW_ID)
        .maybeSingle();
      if (error) throw error;
      return data?.data ? [data.data as CashbackSettings] : [];
    },
    (rows) => {
      if (rows[0]) onData(rows[0]);
    },
    onError,
    `id=eq.${MAIN_SETTINGS_ROW_ID}`
  );
}

export async function saveSettingsToSupabase(settings: CashbackSettings): Promise<void> {
  const { adminPin, ...rest } = settings;
  const sanitized = stripUndefined(rest) as Record<string, unknown>;
  if (adminPin && !(settings.adminPinHash && settings.adminPinSalt) && !isLegacyDefaultPinOrPass(adminPin)) {
    sanitized.adminPin = adminPin;
  }
  const { error } = await getSupabaseClient().from('settings').upsert(
    {
      id: MAIN_SETTINGS_ROW_ID,
      data: sanitized,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
  if (error) throw error;
}

// -------------------------------------------------------------
// Cancel Requests
// -------------------------------------------------------------
export function subscribeSupabaseCancelRequests(
  onData: (requests: DisbursementCancelRequest[]) => void,
  onError?: (err: Error) => void
): () => void {
  return subscribeTableChanges<DisbursementCancelRequest>(
    'cancel_requests',
    async () => {
      const items = await fetchAllRows<DisbursementCancelRequest>('cancel_requests', 'requested_at', false);
      items.sort((a, b) => (b.requestedAt || '').localeCompare(a.requestedAt || ''));
      return items;
    },
    (rows) => onData(rows),
    onError
  );
}

export async function saveCancelRequestToSupabase(req: DisbursementCancelRequest): Promise<void> {
  const { error } = await getSupabaseClient().from('cancel_requests').upsert(
    {
      id: req.id,
      requested_at: req.requestedAt || '',
      status: req.status || 'pending',
      data: stripUndefined(req),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
  if (error) throw error;
}

export async function deleteAllCancelRequestsFromSupabase(): Promise<number> {
  return deleteAllRowsInTable('cancel_requests');
}

// -------------------------------------------------------------
// Notifications
// -------------------------------------------------------------
export function subscribeSupabaseNotifications(
  onData: (
    notifications: TransactionNotification[],
    meta?: { fromCache: boolean; hasPendingWrites: boolean }
  ) => void,
  onError?: (err: Error) => void
): () => void {
  return subscribeTableChanges<TransactionNotification>(
    'notifications',
    async () => {
      const items = await fetchAllRows<TransactionNotification>('notifications', 'created_at', false);
      items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      return items;
    },
    (rows, meta) => onData(rows, meta),
    onError
  );
}

export async function saveNotificationToSupabase(notif: TransactionNotification): Promise<void> {
  const { error } = await getSupabaseClient().from('notifications').upsert(
    {
      id: notif.id,
      type: notif.type || 'disbursement_completed',
      created_at: notif.createdAt || new Date().toISOString(),
      data: stripUndefined(notif),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
  if (error) throw error;
}

export async function deleteNotificationFromSupabase(notificationId: string): Promise<void> {
  const { error } = await getSupabaseClient().from('notifications').delete().eq('id', notificationId);
  if (error) throw error;
}

export async function deleteAllNotificationsFromSupabase(): Promise<number> {
  return deleteAllRowsInTable('notifications');
}

// -------------------------------------------------------------
// Developer Config & Active License
// -------------------------------------------------------------
export function subscribeSupabaseDeveloperConfig(
  onData: (config: DeveloperConfig) => void,
  onError?: (err: Error) => void
): () => void {
  return subscribeTableChanges<DeveloperConfig>(
    'developer_config',
    async () => {
      const { data, error } = await getSupabaseClient()
        .from('developer_config')
        .select('data')
        .eq('id', DEVELOPER_CONFIG_ROW_ID)
        .maybeSingle();
      if (error) throw error;
      return data?.data ? [mergeDeveloperConfig(data.data as Partial<DeveloperConfig>)] : [];
    },
    (rows) => {
      if (rows[0]) onData(rows[0]);
    },
    onError,
    `id=eq.${DEVELOPER_CONFIG_ROW_ID}`
  );
}

export async function saveDeveloperConfigToSupabase(config: DeveloperConfig): Promise<void> {
  const { password: _dropPlaintextPass, ...safeConfig } = config;
  const sanitized = stripUndefined({
    ...safeConfig,
    hasPasswordConfigured: Boolean(
      config.hasPasswordConfigured || (config.passwordHash && config.passwordSalt)
    ),
    updatedAt: new Date().toISOString(),
  });
  const { error } = await getSupabaseClient().from('developer_config').upsert(
    {
      id: DEVELOPER_CONFIG_ROW_ID,
      data: sanitized,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
  if (error) throw error;
}

export function subscribeSupabaseActiveLicense(
  onData: (state: ActiveLicenseCloudState) => void,
  onError?: (err: Error) => void
): () => void {
  return subscribeTableChanges<ActiveLicenseCloudState>(
    'developer_config',
    async () => {
      const { data, error } = await getSupabaseClient()
        .from('developer_config')
        .select('data')
        .eq('id', ACTIVE_LICENSE_ROW_ID)
        .maybeSingle();
      if (error) throw error;
      if (!data) return [{ exists: false, active: false, license: null }];
      const payload = (data.data || {}) as { active?: boolean; license?: RedeemedLicense | null };
      if (payload.active && payload.license && typeof payload.license.code === 'string') {
        return [{ exists: true, active: true, license: payload.license }];
      }
      return [{ exists: true, active: false, license: null }];
    },
    (rows) => {
      if (rows[0]) onData(rows[0]);
    },
    onError,
    `id=eq.${ACTIVE_LICENSE_ROW_ID}`
  );
}

export async function saveActiveLicenseToSupabase(license: RedeemedLicense): Promise<void> {
  const { error } = await getSupabaseClient().from('developer_config').upsert(
    {
      id: ACTIVE_LICENSE_ROW_ID,
      data: stripUndefined({
        active: true,
        license,
        updatedAt: new Date().toISOString(),
      }),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
  if (error) throw error;
}

export async function clearActiveLicenseInSupabase(): Promise<void> {
  const { error } = await getSupabaseClient().from('developer_config').upsert(
    {
      id: ACTIVE_LICENSE_ROW_ID,
      data: stripUndefined({
        active: false,
        license: null,
        clearedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
  if (error) throw error;
}

// -------------------------------------------------------------
// Purchase Requests & Activation Codes
// -------------------------------------------------------------
export function subscribeSupabasePurchaseRequests(
  onData: (requests: PackagePurchaseRequest[]) => void,
  onError?: (err: Error) => void
): () => void {
  return subscribeTableChanges<PackagePurchaseRequest>(
    'package_purchase_requests',
    async () => {
      const items = await fetchAllRows<PackagePurchaseRequest>('package_purchase_requests', 'requested_at', false);
      items.sort((a, b) => (b.requestedAt || '').localeCompare(a.requestedAt || ''));
      return items;
    },
    (rows) => onData(rows),
    onError
  );
}

export function subscribeSupabaseActivationCodes(
  onData: (codes: ActivationCodeRecord[], meta?: { fromCache: boolean }) => void,
  onError?: (err: Error) => void
): () => void {
  return subscribeTableChanges<ActivationCodeRecord>(
    'activation_codes',
    async () => {
      const items = await fetchAllRows<ActivationCodeRecord>('activation_codes', 'created_at', false);
      items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      return items;
    },
    (rows, meta) => onData(rows, { fromCache: Boolean(meta?.fromCache) }),
    onError
  );
}

export async function createPurchaseRequestInSupabase(req: PackagePurchaseRequest): Promise<void> {
  const { error } = await getSupabaseClient().from('package_purchase_requests').upsert(
    {
      id: req.id,
      requested_at: req.requestedAt || new Date().toISOString(),
      status: req.status || 'pending',
      data: stripUndefined(req),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
  if (error) throw error;
}

export async function approvePurchaseRequestAndIssueCodeSupabase(
  request: PackagePurchaseRequest,
  developerName: string,
  developerNote?: string
): Promise<{ code: string; codeRecord: ActivationCodeRecord; updatedRequest: PackagePurchaseRequest }> {
  const client = getSupabaseClient();
  const { data: reqRow, error: readErr } = await client
    .from('package_purchase_requests')
    .select('data')
    .eq('id', request.id)
    .maybeSingle();
  if (readErr) throw readErr;
  if (!reqRow) throw new Error('Pengajuan pembelian tidak ditemukan di server.');
  const latestReq = reqRow.data as PackagePurchaseRequest;
  if (latestReq.status !== 'pending') {
    throw new Error(`Pengajuan ini sudah berstatus "${latestReq.status}".`);
  }

  const nowIso = new Date().toISOString();
  const candidateCode = generateUniqueCode('DN');

  const codeRecord: ActivationCodeRecord = {
    id: candidateCode,
    code: candidateCode,
    packageId: latestReq.packageId,
    packageName: latestReq.packageName,
    packagePrice: latestReq.packagePrice,
    durationDays: latestReq.durationDays ?? null,
    unlockAllPremium: Boolean(latestReq.unlockAllPremium),
    featureIds: Array.isArray(latestReq.featureIds) ? latestReq.featureIds : [],
    purchaseRequestId: latestReq.id,
    issuedToName: latestReq.buyerName,
    assignedDeviceId: latestReq.deviceId,
    status: 'available',
    createdAt: nowIso,
    createdBy: developerName,
  };

  const updatedRequest: PackagePurchaseRequest = {
    ...latestReq,
    status: 'approved',
    issuedCode: candidateCode,
    reviewedAt: nowIso,
    reviewedBy: developerName,
    developerNote: developerNote?.trim() || undefined,
  };

  const { error: codeErr } = await client.from('activation_codes').insert({
    id: candidateCode,
    code: candidateCode,
    status: 'available',
    created_at: nowIso,
    data: stripUndefined(codeRecord),
    updated_at: nowIso,
  });
  if (codeErr) throw codeErr;

  const { error: reqErr } = await client.from('package_purchase_requests').upsert(
    {
      id: updatedRequest.id,
      requested_at: updatedRequest.requestedAt || nowIso,
      status: 'approved',
      data: stripUndefined(updatedRequest),
      updated_at: nowIso,
    },
    { onConflict: 'id' }
  );
  if (reqErr) throw reqErr;

  return { code: candidateCode, codeRecord, updatedRequest };
}

export async function rejectPurchaseRequestInSupabase(
  requestId: string,
  developerName: string,
  developerNote?: string
): Promise<void> {
  const client = getSupabaseClient();
  const { data: row, error: readErr } = await client
    .from('package_purchase_requests')
    .select('data')
    .eq('id', requestId)
    .maybeSingle();
  if (readErr) throw readErr;
  const existing = (row?.data || {}) as Partial<PackagePurchaseRequest>;
  const updated = stripUndefined({
    ...existing,
    id: requestId,
    status: 'rejected',
    reviewedAt: new Date().toISOString(),
    reviewedBy: developerName,
    developerNote: developerNote?.trim() || 'Pengajuan ditolak oleh Developer.',
  });
  const { error } = await client.from('package_purchase_requests').upsert(
    {
      id: requestId,
      requested_at: (existing.requestedAt as string) || new Date().toISOString(),
      status: 'rejected',
      data: updated,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
  if (error) throw error;
}

export async function createSingleUseActivationCodeInSupabase(
  pkg: ActivationPackage,
  issuedToName?: string,
  createdBy = 'Developer'
): Promise<ActivationCodeRecord> {
  const code = generateUniqueCode('DN');
  const nowIso = new Date().toISOString();
  const record: ActivationCodeRecord = {
    id: code,
    code,
    packageId: pkg.id,
    packageName: pkg.name,
    packagePrice: pkg.price,
    durationDays: pkg.durationDays ?? null,
    unlockAllPremium: Boolean(pkg.unlockAllPremium),
    featureIds: Array.isArray(pkg.featureIds) ? pkg.featureIds : [],
    issuedToName: issuedToName?.trim() || undefined,
    status: 'available',
    createdAt: nowIso,
    createdBy,
  };
  const { error } = await getSupabaseClient().from('activation_codes').insert({
    id: code,
    code,
    status: 'available',
    created_at: nowIso,
    data: stripUndefined(record),
    updated_at: nowIso,
  });
  if (error) throw error;
  return record;
}

export async function revokeActivationCodeInSupabase(codeId: string): Promise<void> {
  const client = getSupabaseClient();
  const cleanCode = codeId.trim().toUpperCase();
  const nowIso = new Date().toISOString();

  const { data: row } = await client
    .from('activation_codes')
    .select('data')
    .eq('id', cleanCode)
    .maybeSingle();

  const updated = stripUndefined({
    ...(row?.data || { id: cleanCode, code: cleanCode }),
    status: 'revoked',
    revokedAt: nowIso,
  });

  const { error } = await client.from('activation_codes').upsert(
    {
      id: cleanCode,
      code: cleanCode,
      status: 'revoked',
      created_at: ((row?.data as ActivationCodeRecord | undefined)?.createdAt) || nowIso,
      data: updated,
      updated_at: nowIso,
    },
    { onConflict: 'id' }
  );
  if (error) throw error;

  const { data: activeRow } = await client
    .from('developer_config')
    .select('data')
    .eq('id', ACTIVE_LICENSE_ROW_ID)
    .maybeSingle();
  const activeData = activeRow?.data as { active?: boolean; license?: RedeemedLicense | null } | undefined;
  if (activeData?.license?.code?.trim().toUpperCase() === cleanCode) {
    await clearActiveLicenseInSupabase();
  }
}

export async function redeemSingleUseCodeInSupabase(
  inputCode: string,
  deviceId: string,
  deviceLabel: string
): Promise<{ success: true; license: RedeemedLicense } | { success: false; error: string }> {
  const cleanCode = (inputCode || '').trim().toUpperCase();
  if (!cleanCode) return { success: false, error: 'Masukkan kode aktivasi terlebih dahulu.' };
  if (!deviceId) return { success: false, error: 'ID perangkat tidak terdeteksi.' };

  const client = getSupabaseClient();
  const { data: row, error: readErr } = await client
    .from('activation_codes')
    .select('data')
    .eq('id', cleanCode)
    .maybeSingle();
  if (readErr) return { success: false, error: readErr.message };
  if (!row?.data) return { success: false, error: 'Kode aktivasi tidak ditemukan.' };

  const data = row.data as ActivationCodeRecord;
  if (data.status === 'revoked') {
    return { success: false, error: 'Kode aktivasi telah dicabut oleh Developer.' };
  }
  if (data.status === 'redeemed') {
    return { success: false, error: 'Kode aktivasi ini sudah pernah digunakan (hanya 1x pakai).' };
  }

  const nowIso = new Date().toISOString();
  const durationDays = typeof data.durationDays === 'number' && data.durationDays > 0 ? data.durationDays : null;
  const expiresAt = durationDays ? new Date(Date.now() + durationDays * 86400000).toISOString() : null;

  const license: RedeemedLicense = {
    code: data.code,
    packageId: data.packageId,
    packageName: data.packageName,
    deviceId,
    unlockAllPremium: Boolean(data.unlockAllPremium),
    featureIds: Array.isArray(data.featureIds) ? data.featureIds : [],
    purchaseRequestId: data.purchaseRequestId,
    activatedAt: nowIso,
    expiresAt,
  };

  const { error: updErr } = await client
    .from('activation_codes')
    .update({
      status: 'redeemed',
      data: stripUndefined({
        ...data,
        status: 'redeemed',
        redeemedAt: nowIso,
        redeemedByDeviceId: deviceId,
        redeemedByDeviceLabel: deviceLabel,
        expiresAt,
      }),
      updated_at: nowIso,
    })
    .eq('id', cleanCode)
    .eq('status', 'available');

  if (updErr) return { success: false, error: updErr.message };

  await saveActiveLicenseToSupabase(license);
  return { success: true, license };
}

// -------------------------------------------------------------
// Authorized Staff
// -------------------------------------------------------------
export function subscribeSupabaseAuthorizedStaff(
  onData: (staff: AuthorizedStaffRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  return subscribeTableChanges<AuthorizedStaffRecord>(
    'authorized_staff',
    async () => fetchAllRows<AuthorizedStaffRecord>('authorized_staff', 'email', true),
    (rows) => onData(rows),
    onError
  );
}

export async function saveAuthorizedStaffToSupabase(record: AuthorizedStaffRecord): Promise<void> {
  const emailId = (record.email || '').trim().toLowerCase();
  const { error } = await getSupabaseClient().from('authorized_staff').upsert(
    {
      id: emailId,
      email: emailId,
      role: record.role || 'petugas',
      data: stripUndefined(record),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
  if (error) throw error;
}

export async function deleteAuthorizedStaffFromSupabase(emailId: string): Promise<void> {
  const cleanId = emailId.trim().toLowerCase();
  const { error } = await getSupabaseClient().from('authorized_staff').delete().eq('id', cleanId);
  if (error) throw error;
}

// -------------------------------------------------------------
// Error Logs
// -------------------------------------------------------------
export function subscribeSupabaseErrorLogs(
  onData: (
    logs: AppErrorLog[],
    meta?: { fromCache: boolean; hasPendingWrites: boolean }
  ) => void,
  onError?: (err: Error) => void
): () => void {
  return subscribeTableChanges<AppErrorLog>(
    'error_logs',
    async () => {
      const items = await fetchAllRows<AppErrorLog>('error_logs', 'last_occurred_at', false);
      items.sort((a, b) => (b.lastOccurredAt || '').localeCompare(a.lastOccurredAt || ''));
      return items;
    },
    (rows, meta) => onData(rows, meta),
    onError
  );
}

export async function saveErrorLogToSupabase(log: AppErrorLog): Promise<void> {
  const { error } = await getSupabaseClient().from('error_logs').upsert(
    {
      id: log.id,
      last_occurred_at: log.lastOccurredAt || new Date().toISOString(),
      status: log.status || 'open',
      data: stripUndefined(log),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
  if (error) throw error;
}

export async function updateErrorLogInSupabase(
  logId: string,
  patch: {
    status: AppErrorStatus;
    developerNote?: string;
    resolvedAt?: string;
    resolvedBy?: string;
  }
): Promise<void> {
  const client = getSupabaseClient();
  const { data: row } = await client.from('error_logs').select('data').eq('id', logId).maybeSingle();
  const existing = (row?.data || { id: logId }) as Partial<AppErrorLog>;
  const updated = stripUndefined({ ...existing, ...patch });
  const { error } = await client.from('error_logs').upsert(
    {
      id: logId,
      last_occurred_at: (existing.lastOccurredAt as string) || new Date().toISOString(),
      status: patch.status,
      data: updated,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
  if (error) throw error;
}

export async function deleteErrorLogFromSupabase(logId: string): Promise<void> {
  const { error } = await getSupabaseClient().from('error_logs').delete().eq('id', logId);
  if (error) throw error;
}

export async function clearErrorLogsInSupabase(logIds: string[]): Promise<void> {
  if (!logIds.length) return;
  const client = getSupabaseClient();
  for (let i = 0; i < logIds.length; i += 200) {
    const { error } = await client.from('error_logs').delete().in('id', logIds.slice(i, i + 200));
    if (error) throw error;
  }
}

// -------------------------------------------------------------
// Sync, Migration, Wipe, Restore
// -------------------------------------------------------------
export async function forceSyncAllToSupabase(
  invoices: Invoice[],
  customers: CustomerMaster[],
  settings: CashbackSettings
): Promise<{ invoicesCount: number; customersCount: number }> {
  await saveSettingsToSupabase(settings);
  if (customers.length > 0) await batchUpdateCustomersInSupabase(customers);
  if (invoices.length > 0) await batchUpdateInvoicesInSupabase(invoices);
  await mergeSystemInfoInSupabase({
    appName: 'CashbackPro Rekapitulasi',
    version: '2.0',
    provider: 'supabase',
    status: 'active',
    isInitialized: true,
    lastSyncAt: new Date().toISOString(),
    totalInvoicesInCloud: invoices.length,
    totalCustomersInCloud: customers.length,
  });
  return { invoicesCount: invoices.length, customersCount: customers.length };
}

export async function migrateAllDataToSupabase(payload: {
  invoices: Invoice[];
  customers: CustomerMaster[];
  settings: CashbackSettings;
  cancelRequests?: DisbursementCancelRequest[];
  notifications?: TransactionNotification[];
  developerConfig?: DeveloperConfig;
  activeLicense?: RedeemedLicense | null;
  purchaseRequests?: PackagePurchaseRequest[];
  activationCodes?: ActivationCodeRecord[];
  errorLogs?: AppErrorLog[];
}): Promise<{
  invoicesCount: number;
  customersCount: number;
  notificationsCount: number;
  cancelRequestsCount: number;
}> {
  await saveSettingsToSupabase(payload.settings);
  if (payload.customers.length > 0) {
    await batchUpdateCustomersInSupabase(payload.customers);
  }
  if (payload.invoices.length > 0) {
    await batchUpdateInvoicesInSupabase(payload.invoices);
  }
  if (payload.cancelRequests && payload.cancelRequests.length > 0) {
    await batchUpsertRows(
      'cancel_requests',
      payload.cancelRequests.map((req) => ({
        id: req.id,
        requested_at: req.requestedAt || '',
        status: req.status || 'pending',
        data: stripUndefined(req),
        updated_at: new Date().toISOString(),
      }))
    );
  }
  if (payload.notifications && payload.notifications.length > 0) {
    await batchUpsertRows(
      'notifications',
      payload.notifications.map((n) => ({
        id: n.id,
        type: n.type || 'disbursement_completed',
        created_at: n.createdAt || new Date().toISOString(),
        data: stripUndefined(n),
        updated_at: new Date().toISOString(),
      }))
    );
  }
  if (payload.developerConfig) {
    await saveDeveloperConfigToSupabase(payload.developerConfig);
  }
  if (payload.activeLicense) {
    await saveActiveLicenseToSupabase(payload.activeLicense);
  }
  if (payload.purchaseRequests && payload.purchaseRequests.length > 0) {
    await batchUpsertRows(
      'package_purchase_requests',
      payload.purchaseRequests.map((req) => ({
        id: req.id,
        requested_at: req.requestedAt || new Date().toISOString(),
        status: req.status || 'pending',
        data: stripUndefined(req),
        updated_at: new Date().toISOString(),
      }))
    );
  }
  if (payload.activationCodes && payload.activationCodes.length > 0) {
    await batchUpsertRows(
      'activation_codes',
      payload.activationCodes.map((c) => ({
        id: c.id || c.code,
        code: c.code,
        status: c.status || 'available',
        created_at: c.createdAt || new Date().toISOString(),
        data: stripUndefined(c),
        updated_at: new Date().toISOString(),
      }))
    );
  }
  if (payload.errorLogs && payload.errorLogs.length > 0) {
    await batchUpsertRows(
      'error_logs',
      payload.errorLogs.map((l) => ({
        id: l.id,
        last_occurred_at: l.lastOccurredAt || new Date().toISOString(),
        status: l.status || 'open',
        data: stripUndefined(l),
        updated_at: new Date().toISOString(),
      }))
    );
  }

  await mergeSystemInfoInSupabase({
    appName: 'CashbackPro Rekapitulasi',
    version: '2.0',
    provider: 'supabase',
    status: 'active',
    isInitialized: true,
    lastMigratedAt: new Date().toISOString(),
    totalInvoicesInCloud: payload.invoices.length,
    totalCustomersInCloud: payload.customers.length,
  });

  return {
    invoicesCount: payload.invoices.length,
    customersCount: payload.customers.length,
    notificationsCount: payload.notifications?.length || 0,
    cancelRequestsCount: payload.cancelRequests?.length || 0,
  };
}

export async function deleteAllDataFromSupabase(): Promise<{
  deletedInvoices: number;
  deletedCustomers: number;
  deletedCancelRequests: number;
}> {
  const deletedInvoices = await deleteAllInvoicesFromSupabase();
  const deletedCustomers = await deleteAllRowsInTable('customers');
  const deletedCancelRequests = await deleteAllCancelRequestsFromSupabase();
  await deleteAllNotificationsFromSupabase().catch(() => 0);

  await mergeSystemInfoInSupabase({
    lastWipedAt: new Date().toISOString(),
    provider: 'supabase',
    status: 'wiped',
    totalInvoices: 0,
    totalCustomers: 0,
  });

  return { deletedInvoices, deletedCustomers, deletedCancelRequests };
}

async function pruneRowsNotInIds(table: SupabaseTableName, keepIds: Set<string>): Promise<void> {
  const client = getSupabaseClient();
  const existing = await fetchAllRows<{ id: string }>(table);
  const toDelete = existing.map((r) => r.id).filter((id) => !keepIds.has(id));
  if (!toDelete.length) return;
  const DELETE_CHUNK = 100;
  for (let i = 0; i < toDelete.length; i += DELETE_CHUNK) {
    const slice = toDelete.slice(i, i + DELETE_CHUNK);
    const { error } = await client.from(table).delete().in('id', slice);
    if (error) throw formatSupabaseActionError(error, `Gagal menghapus data lama di tabel ${table}.`);
  }
}

export async function restoreBackupToSupabase(
  invoices: Invoice[],
  customers: CustomerMaster[],
  settings?: CashbackSettings
): Promise<void> {
  try {
    // 1. Upload/upsert backup rows FIRST (safe: never wipes cloud data if network/permission fails)
    if (customers.length > 0) await batchUpdateCustomersInSupabase(customers);
    if (invoices.length > 0) await batchUpdateInvoicesInSupabase(invoices);
    if (settings) await saveSettingsToSupabase(settings);

    // 2. Only after all upserts succeed, remove stale rows not present in the backup
    await pruneRowsNotInIds('customers', new Set(customers.map((c) => c.id)));
    await pruneRowsNotInIds('invoices', new Set(invoices.map((i) => i.id)));

    await mergeSystemInfoInSupabase({
      appName: 'CashbackPro Rekapitulasi',
      provider: 'supabase',
      lastRestoredAt: new Date().toISOString(),
      totalInvoices: invoices.length,
      totalCustomers: customers.length,
      status: 'active',
    });
  } catch (err) {
    throw formatSupabaseActionError(err, 'Gagal memulihkan data backup ke Supabase.');
  }
}
