import { DEFAULT_SETTINGS } from '../data/initialData';
import {
  ActiveTab,
  ActivationCodeRecord,
  AppRole,
  AppTheme,
  CashbackSettings,
  ClockStyle,
  CustomerMaster,
  CustomerSummary,
  DeveloperConfig,
  DisbursementCancelRequest,
  FeatureAccessStatus,
  FeatureState,
  Invoice,
  NavPosition,
  CustomerBenefitType,
  PackagePurchaseRequest,
  RedeemedLicense,
  TransactionNotification,
} from '../types/cashback';

import { maskSensitiveDigits, verifySecretPbkdf2 } from './cryptoAuth';

const INVOICES_KEY = 'cashback_app_invoices_v2';
const SETTINGS_KEY = 'cashback_app_settings_v2';
const CUSTOMERS_KEY = 'cashback_app_customers_v1';
const NAV_POSITION_KEY = 'cashback_app_nav_position_v1';
const APP_THEME_KEY = 'cashback_app_theme_v1';
const CLOCK_STYLE_KEY = 'cashback_clock_style_v1';
const ACTIVE_TAB_KEY = 'cashback_app_active_tab_v1';
const DISBURSEMENT_DRAFTS_KEY = 'cashback_app_disbursement_drafts_v1';
const OPEN_DISBURSEMENT_KEY = 'cashback_app_open_disbursement_v1';
const INVOICE_INPUT_DRAFT_KEY = 'cashback_app_invoice_input_draft_v1';
const OPEN_NEW_INVOICE_MODAL_KEY = 'cashback_app_open_new_invoice_v1';
const DISBURSEMENT_OFFICER_KEY = 'cashback_app_disbursement_officer_v1';
const APP_ROLE_KEY = 'cashback_app_role_v1';
const IS_SUPERUSER_KEY = 'cashback_app_is_superuser_v1';
const CANCEL_REQUESTS_KEY = 'cashback_app_cancel_requests_v1';
const NOTIFICATIONS_KEY = 'cashback_app_notifications_v1';
const NOTIF_READ_IDS_KEY = 'cashback_app_notif_read_ids_v1';
const DEVICE_NOTIF_ENABLED_KEY = 'cashback_app_device_notif_enabled_v1';
const DEVICE_ID_KEY = 'cashback_app_device_id_v1';
const PENDING_NOTIFICATIONS_KEY = 'cashback_app_pending_notifs_v1';
const DEVELOPER_CONFIG_KEY = 'cashback_app_developer_config_v1';
const ACTIVE_LICENSE_KEY = 'cashback_app_active_license_v2';
const DEVELOPER_SESSION_KEY = 'cashback_app_developer_session_v1';
const PURCHASE_REQUESTS_CACHE_KEY = 'cashback_app_purchase_requests_v1';
const ACTIVATION_CODES_CACHE_KEY = 'cashback_app_activation_codes_v1';
const AUTH_RATE_LIMIT_KEY = 'cashback_app_auth_rate_limit_v1';

const VALID_TABS: ActiveTab[] = [
  'dashboard',
  'top10',
  'invoices',
  'payout_records',
  'customers',
  'master_customers',
];

export function loadStoredActiveTab(): ActiveTab {
  try {
    const raw = localStorage.getItem(ACTIVE_TAB_KEY) as ActiveTab | null;
    if (raw && VALID_TABS.includes(raw)) {
      return raw;
    }
    return 'dashboard';
  } catch {
    return 'dashboard';
  }
}

export function saveStoredActiveTab(tab: ActiveTab): void {
  try {
    if (VALID_TABS.includes(tab)) {
      localStorage.setItem(ACTIVE_TAB_KEY, tab);
    }
  } catch (e) {
    console.error('Failed to save active tab to localStorage', e);
  }
}

export function loadStoredDisbursementOfficer(): string {
  try {
    return (localStorage.getItem(DISBURSEMENT_OFFICER_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function saveStoredDisbursementOfficer(name: string): void {
  try {
    const trimmed = name.trim();
    if (trimmed) {
      localStorage.setItem(DISBURSEMENT_OFFICER_KEY, trimmed);
    } else {
      localStorage.removeItem(DISBURSEMENT_OFFICER_KEY);
    }
  } catch (e) {
    console.error('Failed to save disbursement officer to localStorage', e);
  }
}

export function loadStoredAppRole(): AppRole {
  try {
    const raw = sessionStorage.getItem(APP_ROLE_KEY);
    return raw === 'admin' ? 'admin' : 'petugas';
  } catch {
    return 'petugas';
  }
}

export function saveStoredAppRole(role: AppRole): void {
  try {
    localStorage.removeItem(APP_ROLE_KEY);
    if (role === 'admin') {
      sessionStorage.setItem(APP_ROLE_KEY, 'admin');
    } else {
      sessionStorage.removeItem(APP_ROLE_KEY);
    }
  } catch (e) {
    console.warn('Failed to save app role to sessionStorage:', e);
  }
}

export function loadStoredIsSuperUser(): boolean {
  // Never trust persistent localStorage for SuperUser privilege; isolate active session per tab
  try {
    localStorage.removeItem(IS_SUPERUSER_KEY);
    if (loadStoredAppRole() !== 'admin') {
      sessionStorage.removeItem(IS_SUPERUSER_KEY);
      return false;
    }
    return sessionStorage.getItem(IS_SUPERUSER_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveStoredIsSuperUser(isSuperUser: boolean): void {
  try {
    localStorage.removeItem(IS_SUPERUSER_KEY);
    if (isSuperUser) {
      sessionStorage.setItem(IS_SUPERUSER_KEY, 'true');
    } else {
      sessionStorage.removeItem(IS_SUPERUSER_KEY);
    }
  } catch {
    // ignore
  }
}

function timingSafeTextMatch(a: string, b: string): boolean {
  if (!a || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function isLegacyDefaultPinOrPass(val?: string | null): boolean {
  return (val || '').trim() === '151219';
}

const DEFAULT_SUPERUSER_PIN_SALT_HEX = '0bc26677c14426cb33e436ee351e36cd';
const DEFAULT_SUPERUSER_PIN_HASH_HEX =
  '3531e3f4a65aeee1774b865f0ed4fad407c0607dae7fa0de59913d2fd256910b';

export async function resolveAdminPinLevelAsync(
  inputPin: string,
  settings?: Partial<CashbackSettings> | null
): Promise<'invalid' | 'admin' | 'superuser'> {
  const cleaned = (inputPin || '').trim();
  if (!cleaned) return 'invalid';

  if (settings?.superUserPinHash && settings?.superUserPinSalt) {
    const matchedSuper = await verifySecretPbkdf2(
      cleaned,
      settings.superUserPinHash,
      settings.superUserPinSalt
    );
    if (matchedSuper) {
      return 'superuser';
    }
  } else {
    const matchedDefaultSuper = await verifySecretPbkdf2(
      cleaned,
      DEFAULT_SUPERUSER_PIN_HASH_HEX,
      DEFAULT_SUPERUSER_PIN_SALT_HEX
    );
    if (matchedDefaultSuper) {
      return 'superuser';
    }
  }

  if (settings?.adminPinHash && settings?.adminPinSalt) {
    const matched = await verifySecretPbkdf2(
      cleaned,
      settings.adminPinHash,
      settings.adminPinSalt
    );
    if (matched) {
      return 'admin';
    }
  }

  // Temporary fallback solely to migrate pre-existing custom plaintext adminPin cleanly
  const legacyCustom = (settings?.adminPin || '').trim();
  if (legacyCustom.length >= 4 && !isLegacyDefaultPinOrPass(legacyCustom)) {
    return timingSafeTextMatch(cleaned, legacyCustom) ? 'admin' : 'invalid';
  }

  return 'invalid';
}

export function resolveAdminPinLevel(
  inputPin: string,
  configuredAdminPin?: string
): 'invalid' | 'admin' | 'superuser' {
  const cleaned = (inputPin || '').trim();
  const custom = (configuredAdminPin || '').trim();
  if (!cleaned || custom.length < 4 || isLegacyDefaultPinOrPass(custom)) return 'invalid';
  return timingSafeTextMatch(cleaned, custom) ? 'admin' : 'invalid';
}

export function verifyAdminPin(inputPin: string, configuredAdminPin?: string): boolean {
  return resolveAdminPinLevel(inputPin, configuredAdminPin) !== 'invalid';
}

export { maskSensitiveDigits };

const SHORT_MONTHS_ID = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

/**
 * Formats an ISO timestamp (or YYYY-MM-DD fallback) into readable Indonesian date & time
 * for Super User inspection (e.g. "19 Nov 2026, 08:15:30").
 */
export function formatInputTimestamp(isoOrDate?: string): string | null {
  if (!isoOrDate || !isoOrDate.trim()) return null;
  const trimmed = isoOrDate.trim();
  if (/T\d{2}:\d{2}/.test(trimmed) || /\s\d{2}:\d{2}/.test(trimmed)) {
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      const dd = String(parsed.getDate()).padStart(2, '0');
      const mmm = SHORT_MONTHS_ID[parsed.getMonth()] || '';
      const yyyy = parsed.getFullYear();
      const hh = String(parsed.getHours()).padStart(2, '0');
      const min = String(parsed.getMinutes()).padStart(2, '0');
      const ss = String(parsed.getSeconds()).padStart(2, '0');
      return `${dd} ${mmm} ${yyyy}, ${hh}:${min}:${ss}`;
    }
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split('-').map(Number);
    if (m >= 1 && m <= 12) {
      return `${String(d).padStart(2, '0')} ${SHORT_MONTHS_ID[m - 1]} ${y} (jam belum tercatat)`;
    }
  }
  return trimmed;
}

export function loadStoredCancelRequests(): DisbursementCancelRequest[] {
  try {
    const raw = localStorage.getItem(CANCEL_REQUESTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStoredCancelRequests(requests: DisbursementCancelRequest[]): void {
  try {
    localStorage.setItem(CANCEL_REQUESTS_KEY, JSON.stringify(requests));
  } catch (e) {
    console.warn('Failed to cache cancel requests in localStorage:', e);
  }
}

export function loadStoredNotifications(): TransactionNotification[] {
  try {
    const raw = localStorage.getItem(NOTIFICATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStoredNotifications(items: TransactionNotification[]): void {
  try {
    localStorage.setItem(NOTIFICATIONS_KEY, JSON.stringify(items));
  } catch (e) {
    console.warn('Failed to cache notifications in localStorage:', e);
  }
}

export function loadReadNotificationIds(): string[] {
  try {
    const raw = localStorage.getItem(NOTIF_READ_IDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function saveReadNotificationIds(ids: string[]): void {
  try {
    localStorage.setItem(NOTIF_READ_IDS_KEY, JSON.stringify(ids.slice(-500)));
  } catch (e) {
    console.warn('Failed to save read notification IDs:', e);
  }
}

export function loadDeviceNotifEnabled(): boolean {
  try {
    const raw = localStorage.getItem(DEVICE_NOTIF_ENABLED_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function saveDeviceNotifEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(DEVICE_NOTIF_ENABLED_KEY, enabled ? 'true' : 'false');
  } catch (e) {
    console.warn('Failed to save device notification preference:', e);
  }
}

export function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing && existing.trim()) return existing;
    const generated = `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(DEVICE_ID_KEY, generated);
    return generated;
  } catch {
    return `dev-session-${Math.random().toString(36).slice(2, 8)}`;
  }
}

export function getDeviceLabel(): string {
  try {
    if (typeof navigator === 'undefined') return 'Perangkat';
    const ua = navigator.userAgent || '';
    if (/Android/i.test(ua)) return 'HP Android';
    if (/iPhone/i.test(ua)) return 'iPhone';
    if (/iPad/i.test(ua)) return 'iPad';
    if (/Windows/i.test(ua)) return 'PC Windows';
    if (/Macintosh|Mac OS/i.test(ua)) return 'Mac';
    if (/Linux/i.test(ua)) return 'Linux';
    return 'Browser Web';
  } catch {
    return 'Perangkat';
  }
}

export function loadPendingNotifications(): TransactionNotification[] {
  try {
    const raw = localStorage.getItem(PENDING_NOTIFICATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePendingNotifications(items: TransactionNotification[]): void {
  try {
    if (!items || items.length === 0) {
      localStorage.removeItem(PENDING_NOTIFICATIONS_KEY);
    } else {
      localStorage.setItem(PENDING_NOTIFICATIONS_KEY, JSON.stringify(items));
    }
  } catch (e) {
    console.warn('Failed to save pending notifications:', e);
  }
}

export interface DisbursementDraft {
  recipientName?: string;
  disbursedBy?: string;
  disbursedDate?: string;
  disbursementNotes?: string;
  disbursementProofPhoto?: string | null;
  disbursementSignature?: string;
  isSignatureFullscreen?: boolean;
  updatedAt: number;
}

function readAllDisbursementDrafts(): Record<string, DisbursementDraft> {
  try {
    const raw = localStorage.getItem(DISBURSEMENT_DRAFTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function loadDisbursementDraft(targetKey: string): DisbursementDraft | null {
  if (!targetKey) return null;
  const all = readAllDisbursementDrafts();
  return all[targetKey] || null;
}

export function saveDisbursementDraft(targetKey: string, draft: DisbursementDraft): void {
  if (!targetKey) return;
  try {
    const all = readAllDisbursementDrafts();
    const now = Date.now();
    // Prune stale drafts older than 24 hours so heavy photos don't clog localStorage
    for (const key of Object.keys(all)) {
      if (key !== targetKey && now - (all[key]?.updatedAt || 0) > 24 * 60 * 60 * 1000) {
        delete all[key];
      }
    }
    all[targetKey] = draft;
    try {
      localStorage.setItem(DISBURSEMENT_DRAFTS_KEY, JSON.stringify(all));
    } catch {
      // If quota exceeded (e.g. large photo), trim oldest drafts or drop photo from older entries
      const keys = Object.keys(all).sort((a, b) => (all[a]?.updatedAt || 0) - (all[b]?.updatedAt || 0));
      for (const oldKey of keys) {
        if (oldKey !== targetKey) {
          delete all[oldKey];
          try {
            localStorage.setItem(DISBURSEMENT_DRAFTS_KEY, JSON.stringify(all));
            return;
          } catch {
            // continue trimming
          }
        }
      }
      // Last resort: keep signature without heavy photo
      const minimal: Record<string, DisbursementDraft> = {
        [targetKey]: {
          ...draft,
          disbursementProofPhoto: null,
        },
      };
      localStorage.setItem(DISBURSEMENT_DRAFTS_KEY, JSON.stringify(minimal));
    }
  } catch (e) {
    console.warn('Skipped saving disbursement draft due to storage quota:', e);
  }
}

export function clearDisbursementDraft(targetKey: string): void {
  if (!targetKey) return;
  try {
    const all = readAllDisbursementDrafts();
    if (all[targetKey]) {
      delete all[targetKey];
      localStorage.setItem(DISBURSEMENT_DRAFTS_KEY, JSON.stringify(all));
    }
  } catch (e) {
    console.error('Failed to clear disbursement draft', e);
  }
}

export function clearAllDisbursementDrafts(): void {
  try {
    localStorage.removeItem(DISBURSEMENT_DRAFTS_KEY);
  } catch {
    // ignore
  }
}

export interface OpenDisbursementTarget {
  type: 'customer' | 'invoice';
  key: string;
}

export function loadOpenDisbursementTarget(): OpenDisbursementTarget | null {
  try {
    const raw = localStorage.getItem(OPEN_DISBURSEMENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && (parsed.type === 'customer' || parsed.type === 'invoice') && typeof parsed.key === 'string') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveOpenDisbursementTarget(target: OpenDisbursementTarget | null): void {
  try {
    if (!target) {
      localStorage.removeItem(OPEN_DISBURSEMENT_KEY);
    } else {
      localStorage.setItem(OPEN_DISBURSEMENT_KEY, JSON.stringify(target));
    }
  } catch (e) {
    console.error('Failed to save open disbursement target', e);
  }
}

export function clearOpenDisbursementTarget(): void {
  try {
    localStorage.removeItem(OPEN_DISBURSEMENT_KEY);
  } catch {
    // ignore
  }
}

export interface InvoiceBatchRowDraft {
  rowId: string;
  invoiceNumber: string;
  date: string;
  itemsDescription: string;
  purchaseAmount: number;
  purchaseAmountInput: string;
  isCustomRate: boolean;
  customRate: number;
  benefitType: CustomerBenefitType;
  claimStatus: 'pending' | 'ready' | 'disbursed';
  disbursedDate: string;
  notes: string;
}

export interface InvoiceBatchGroupDraft {
  groupId: string;
  selectedMasterCustomerId: string | null;
  customerSearchQuery: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  category: string;
  rows: InvoiceBatchRowDraft[];
}

export interface InvoiceInputDraft {
  entryMode: 'single' | 'batch';
  single: {
    invoiceNumber: string;
    date: string;
    selectedMasterCustomerId: string | null;
    customerSearchQuery: string;
    customerName: string;
    customerPhone: string;
    customerEmail: string;
    category: string;
    itemsDescription: string;
    purchaseAmount: number;
    purchaseAmountInput: string;
    isCustomRate: boolean;
    customRate: number;
    claimStatus: 'pending' | 'ready' | 'disbursed';
    disbursedDate: string;
    notes: string;
    benefitType: CustomerBenefitType;
    getParcel: boolean;
  };
  batch: {
    batchDefaultDate: string;
    batchDefaultBenefit: CustomerBenefitType;
    batchDefaultStatus: 'pending' | 'ready' | 'disbursed';
    activeGroupId: string;
    groups: InvoiceBatchGroupDraft[];
  };
  savedYmd: string;
  updatedAt: number;
}

export function loadInvoiceInputDraft(): InvoiceInputDraft | null {
  try {
    const raw = localStorage.getItem(INVOICE_INPUT_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.single || !parsed.batch) {
      return null;
    }
    return parsed as InvoiceInputDraft;
  } catch {
    return null;
  }
}

export function saveInvoiceInputDraft(draft: InvoiceInputDraft): void {
  try {
    localStorage.setItem(INVOICE_INPUT_DRAFT_KEY, JSON.stringify(draft));
  } catch (e) {
    console.warn('Failed to save invoice input draft:', e);
  }
}

export function clearInvoiceInputDraft(): void {
  try {
    localStorage.removeItem(INVOICE_INPUT_DRAFT_KEY);
  } catch {
    // ignore
  }
}

export function loadOpenNewInvoiceModal(): boolean {
  try {
    return localStorage.getItem(OPEN_NEW_INVOICE_MODAL_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveOpenNewInvoiceModal(isOpen: boolean): void {
  try {
    if (isOpen) {
      localStorage.setItem(OPEN_NEW_INVOICE_MODAL_KEY, 'true');
    } else {
      localStorage.removeItem(OPEN_NEW_INVOICE_MODAL_KEY);
    }
  } catch (e) {
    console.warn('Failed to save open invoice modal state:', e);
  }
}

export function loadStoredNavPosition(): NavPosition {
  try {
    const raw = localStorage.getItem(NAV_POSITION_KEY);
    if (raw === 'top' || raw === 'sidebar' || raw === 'bottom') {
      return raw;
    }
    return 'sidebar'; // Default to sidebar as requested
  } catch (e) {
    return 'sidebar';
  }
}

export function saveStoredNavPosition(pos: NavPosition): void {
  try {
    localStorage.setItem(NAV_POSITION_KEY, pos);
  } catch (e) {
    console.error('Failed to save nav position to localStorage', e);
  }
}

const VALID_APP_THEMES: AppTheme[] = [
  'classic',
  'glass',
  '3d',
  'glossy',
  'motion3d',
  'neomorph',
  'emerald_gold',
  'cyber_prism',
  'titanium',
  'sunset_warm',
];

export function loadStoredAppTheme(): AppTheme {
  try {
    const raw = localStorage.getItem(APP_THEME_KEY) as AppTheme | null;
    if (raw && VALID_APP_THEMES.includes(raw)) {
      return raw;
    }
    return 'classic';
  } catch {
    return 'classic';
  }
}

export function saveStoredAppTheme(theme: AppTheme): void {
  try {
    localStorage.setItem(APP_THEME_KEY, theme);
  } catch (e) {
    console.error('Failed to save app theme to localStorage', e);
  }
}

const VALID_CLOCK_STYLES: ClockStyle[] = [
  'chronograph',
  'ivory_card',
  'flip_split',
  'nixie_amber',
  'emerald_matrix',
  'ultra_typo',
];

export function loadStoredClockStyle(): ClockStyle {
  try {
    const raw = localStorage.getItem(CLOCK_STYLE_KEY) as ClockStyle | null;
    if (raw && VALID_CLOCK_STYLES.includes(raw)) {
      return raw;
    }
    return 'chronograph';
  } catch {
    return 'chronograph';
  }
}

export function saveStoredClockStyle(style: ClockStyle): void {
  try {
    localStorage.setItem(CLOCK_STYLE_KEY, style);
  } catch (e) {
    console.error('Failed to save clock style to localStorage', e);
  }
}

export function loadStoredCustomers(): CustomerMaster[] {
  // Scrub any legacy unencrypted PII cache from localStorage; authoritative data syncs from Cloud
  try {
    localStorage.removeItem(CUSTOMERS_KEY);
  } catch {
    // ignore
  }
  return [];
}

export function saveStoredCustomers(_customers: CustomerMaster[]): void {
  // Never store unencrypted customer PII (bank accounts, phones, emails) in plaintext localStorage
  try {
    localStorage.removeItem(CUSTOMERS_KEY);
  } catch {
    // ignore
  }
}

export function loadStoredInvoices(): Invoice[] {
  // Scrub legacy unencrypted invoice & Base64 photo/signature dumps from localStorage
  try {
    localStorage.removeItem(INVOICES_KEY);
  } catch {
    // ignore
  }
  return [];
}

export function saveStoredInvoices(_invoices: Invoice[]): void {
  // Authoritative invoice records & Base64 attachments live in Firestore + React memory, not plaintext localStorage
  try {
    localStorage.removeItem(INVOICES_KEY);
  } catch {
    // ignore
  }
}

export function loadStoredSettings(): CashbackSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) {
      return DEFAULT_SETTINGS;
    }
    const parsed = JSON.parse(raw) as Partial<CashbackSettings>;
    const {
      adminPin: _dropPin,
      adminPinHash: _dropHash,
      adminPinSalt: _dropSalt,
      superUserPinHash: _dropSuperHash,
      superUserPinSalt: _dropSuperSalt,
      ...safeParsed
    } = parsed;
    return { ...DEFAULT_SETTINGS, ...safeParsed };
  } catch (e) {
    console.warn('Failed to load settings from localStorage:', e);
    return DEFAULT_SETTINGS;
  }
}

export function saveStoredSettings(settings: CashbackSettings): void {
  try {
    // Strip PIN secrets & hashes from browser localStorage cache
    const {
      adminPin: _dropPin,
      adminPinHash: _dropHash,
      adminPinSalt: _dropSalt,
      superUserPinHash: _dropSuperHash,
      superUserPinSalt: _dropSuperSalt,
      ...safeSettings
    } = settings;
    const sanitizedForLocal: CashbackSettings = {
      ...safeSettings,
      hasAdminPinConfigured: Boolean(
        settings.hasAdminPinConfigured ||
          (settings.adminPinHash && settings.adminPinSalt) ||
          (settings.adminPin && !isLegacyDefaultPinOrPass(settings.adminPin))
      ),
      hasSuperUserPinConfigured: Boolean(
        settings.hasSuperUserPinConfigured ||
          (settings.superUserPinHash && settings.superUserPinSalt)
      ),
    };
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(sanitizedForLocal));
  } catch (e) {
    try {
      if (settings.companyProfile?.logoUrl) {
        const {
          adminPin: _dropPin,
          adminPinHash: _dropHash,
          adminPinSalt: _dropSalt,
          superUserPinHash: _dropSuperHash,
          superUserPinSalt: _dropSuperSalt,
          ...safeSettings
        } = settings;
        const lightSettings: CashbackSettings = {
          ...safeSettings,
          companyProfile: {
            ...settings.companyProfile,
            logoUrl: undefined,
          },
        };
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(lightSettings));
        return;
      }
    } catch {
      // ignore
    }
    console.warn('Failed to cache settings in localStorage:', e);
  }
}

export interface AppBackupData {
  backupVersion: string;
  exportedAt: string;
  appName: string;
  storeName: string;
  totalInvoices: number;
  totalCustomers: number;
  invoices: Invoice[];
  customers: CustomerMaster[];
  settings: CashbackSettings;
}

/**
 * Downloads a complete JSON backup file containing all invoices, customers, and settings.
 */
export function exportBackupJSON(
  invoices: Invoice[],
  customers: CustomerMaster[],
  settings: CashbackSettings
): void {
  const backup: AppBackupData = {
    backupVersion: '2.0',
    exportedAt: new Date().toISOString(),
    appName: 'CashbackPro Rekapitulasi & Master Data',
    storeName: settings.storeName || 'CashbackPro',
    totalInvoices: invoices.length,
    totalCustomers: customers.length,
    invoices,
    customers,
    settings,
  };

  const jsonStr = JSON.stringify(backup, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = (settings.storeName || 'CashbackPro')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '_');
  const dateStr = getTodayLocalYmd();

  a.href = url;
  a.download = `Backup_CashbackPro_${safeName}_${dateStr}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Parses and validates an uploaded backup JSON file.
 */
export function parseBackupJSON(fileContent: string): AppBackupData {
  const parsed = JSON.parse(fileContent);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Format file backup tidak valid. Harus berupa file JSON.');
  }
  if (!Array.isArray(parsed.invoices) || !Array.isArray(parsed.customers)) {
    throw new Error('File cadangan tidak memiliki array data faktur atau konsumen yang valid.');
  }
  return {
    backupVersion: parsed.backupVersion || '2.0',
    exportedAt: parsed.exportedAt || new Date().toISOString(),
    appName: parsed.appName || 'CashbackPro',
    storeName: parsed.storeName || 'Toko',
    totalInvoices: parsed.invoices.length,
    totalCustomers: parsed.customers.length,
    invoices: parsed.invoices,
    customers: parsed.customers,
    settings: parsed.settings || DEFAULT_SETTINGS,
  };
}

/**
 * Wipes all invoices, customers, cancel requests, and active disbursement drafts in local storage
 * while keeping store/company settings intact.
 */
export function wipeAllLocalData(): void {
  try {
    localStorage.setItem(INVOICES_KEY, JSON.stringify([]));
    localStorage.setItem(CUSTOMERS_KEY, JSON.stringify([]));
    localStorage.setItem(CANCEL_REQUESTS_KEY, JSON.stringify([]));
    localStorage.setItem(NOTIFICATIONS_KEY, JSON.stringify([]));
    localStorage.removeItem(NOTIF_READ_IDS_KEY);
    localStorage.removeItem(DISBURSEMENT_DRAFTS_KEY);
    localStorage.removeItem(OPEN_DISBURSEMENT_KEY);
    localStorage.removeItem(INVOICE_INPUT_DRAFT_KEY);
    localStorage.removeItem(OPEN_NEW_INVOICE_MODAL_KEY);
  } catch (e) {
    console.error('Failed to wipe local data', e);
  }
}

/**
 * Returns today's date in local YYYY-MM-DD format without UTC timezone shifting.
 */
export function getTodayLocalYmd(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/**
 * Parses a YYYY-MM-DD date string strictly into a local Date without UTC timezone shifting.
 */
export function parseLocalYmdDate(dateStr?: string): Date | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const trimmed = dateStr.trim();
  const ymdMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (ymdMatch) {
    const y = Number(ymdMatch[1]);
    const m = Number(ymdMatch[2]) - 1;
    const d = Number(ymdMatch[3]);
    const dt = new Date(y, m, d);
    if (!Number.isNaN(dt.getTime()) && dt.getFullYear() === y && dt.getMonth() === m && dt.getDate() === d) {
      return dt;
    }
    return null;
  }
  const fallback = new Date(trimmed);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

/**
 * Normalizes phone numbers for accurate customer matching.
 */
export function normalizePhone(phone?: string): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('62')) return '0' + digits.slice(2);
  return digits;
}

/**
 * Normalizes customer names by collapsing extra whitespace and lowercasing.
 */
export function normalizeCustomerName(name?: string): string {
  return (name || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Returns true only when a phone number looks like a real contact number rather than a blank/placeholder.
 */
export function isValidRealPhone(phone?: string): boolean {
  if (!phone) return false;
  const trimmed = phone.trim().toLowerCase();
  if (!trimmed || trimmed === '-' || trimmed === '08' || /^08x+$/i.test(trimmed) || trimmed === 'tanpa kontak') {
    return false;
  }
  const norm = normalizePhone(trimmed);
  if (norm.length < 7) return false;
  if (/^(\d)\1+$/.test(norm)) return false;
  return true;
}

/**
 * Generates the next unique sequential CUST-XXX code without colliding with existing codes.
 */
export function getNextCustomerCode(existingCustomers: CustomerMaster[], offset = 0): string {
  let maxNum = 0;
  const existingCodes = new Set<string>();

  for (const c of existingCustomers) {
    const code = (c.customerCode || '').trim().toUpperCase();
    if (code) {
      existingCodes.add(code);
      const match = code.match(/^CUST-(\d+)$/);
      if (match) {
        const num = parseInt(match[1], 10);
        if (!isNaN(num) && num > maxNum) {
          maxNum = num;
        }
      }
    }
  }

  let candidateNum = maxNum + 1 + offset;
  let candidate = `CUST-${String(candidateNum).padStart(3, '0')}`;
  while (existingCodes.has(candidate)) {
    candidateNum += 1;
    candidate = `CUST-${String(candidateNum).padStart(3, '0')}`;
  }
  return candidate;
}

export interface CustomerReconciliationResult {
  syncedCustomers: CustomerMaster[];
  newCustomers: CustomerMaster[];
  updatedCustomers: CustomerMaster[];
  duplicateIdsToDelete: string[];
  hasChanges: boolean;
}

/**
 * Reconciles Master Konsumen with real invoice data:
 * 1. Deduplicates master records sharing the same normalized name (merging metadata).
 * 2. Upgrades placeholder/missing phones and joined dates from real invoices.
 * 3. Registers any real customers present in invoices that are missing from master data.
 */
export function reconcileMasterCustomersWithInvoices(
  customers: CustomerMaster[],
  invoices: Invoice[],
  suppressedNames?: Set<string>
): CustomerReconciliationResult {
  // Index real invoice metadata per normalized customer name
  const invoiceStatsByName = new Map<
    string,
    {
      displayName: string;
      bestPhone: string;
      email?: string;
      earliestDate: string;
    }
  >();

  for (const inv of invoices) {
    const cleanName = normalizeCustomerName(inv.customerName);
    if (!cleanName) continue;

    const rawName = (inv.customerName || '').trim().replace(/\s+/g, ' ');
    const rawPhone = (inv.customerPhone || '').trim();
    const invDate = (inv.date || '').trim();
    const existing = invoiceStatsByName.get(cleanName);

    if (!existing) {
      invoiceStatsByName.set(cleanName, {
        displayName: rawName,
        bestPhone: isValidRealPhone(rawPhone) ? rawPhone : '',
        email: inv.customerEmail?.trim() || undefined,
        earliestDate: invDate || getTodayLocalYmd(),
      });
    } else {
      if (!isValidRealPhone(existing.bestPhone) && isValidRealPhone(rawPhone)) {
        existing.bestPhone = rawPhone;
      }
      if (!existing.email && inv.customerEmail?.trim()) {
        existing.email = inv.customerEmail.trim();
      }
      if (invDate && (!existing.earliestDate || invDate < existing.earliestDate)) {
        existing.earliestDate = invDate;
      }
    }
  }

  // Group existing master customers by normalized name to detect and merge duplicates
  const groupedMaster = new Map<string, CustomerMaster[]>();
  const passthroughCustomers: CustomerMaster[] = [];

  for (const cust of customers) {
    const cleanName = normalizeCustomerName(cust.name);
    if (!cleanName) {
      passthroughCustomers.push(cust);
      continue;
    }
    const list = groupedMaster.get(cleanName) || [];
    list.push(cust);
    groupedMaster.set(cleanName, list);
  }

  const dedupedList: CustomerMaster[] = [...passthroughCustomers];
  const updatedCustomers: CustomerMaster[] = [];
  const duplicateIdsToDelete: string[] = [];
  let hasChanges = false;

  for (const [cleanName, group] of groupedMaster.entries()) {
    // Prefer entry with valid phone, then city/address, then earliest code
    const sorted = [...group].sort((a, b) => {
      const aScore =
        (isValidRealPhone(a.phone) ? 4 : 0) +
        (a.city ? 2 : 0) +
        (a.address ? 1 : 0) +
        (a.email ? 1 : 0);
      const bScore =
        (isValidRealPhone(b.phone) ? 4 : 0) +
        (b.city ? 2 : 0) +
        (b.address ? 1 : 0) +
        (b.email ? 1 : 0);
      if (bScore !== aScore) return bScore - aScore;
      return (a.customerCode || '').localeCompare(b.customerCode || '');
    });

    const primary = { ...sorted[0] };
    let primaryChanged = false;

    // Merge richer info from duplicates and mark extras for deletion
    for (let i = 1; i < sorted.length; i++) {
      const dup = sorted[i];
      duplicateIdsToDelete.push(dup.id);
      hasChanges = true;

      if (!isValidRealPhone(primary.phone) && isValidRealPhone(dup.phone)) {
        primary.phone = dup.phone.trim();
        primaryChanged = true;
      }
      if (!primary.email && dup.email) {
        primary.email = dup.email;
        primaryChanged = true;
      }
      if (!primary.city && dup.city) {
        primary.city = dup.city;
        primaryChanged = true;
      }
      if (!primary.address && dup.address) {
        primary.address = dup.address;
        primaryChanged = true;
      }
      if (!primary.notes && dup.notes) {
        primary.notes = dup.notes;
        primaryChanged = true;
      }
      if (dup.joinedDate && (!primary.joinedDate || dup.joinedDate < primary.joinedDate)) {
        primary.joinedDate = dup.joinedDate;
        primaryChanged = true;
      }
    }

    // Reconcile primary customer against real invoice data
    const invMeta = invoiceStatsByName.get(cleanName);
    if (invMeta) {
      if (!isValidRealPhone(primary.phone) && isValidRealPhone(invMeta.bestPhone)) {
        primary.phone = invMeta.bestPhone;
        primaryChanged = true;
      }
      if (!primary.email && invMeta.email) {
        primary.email = invMeta.email;
        primaryChanged = true;
      }
      if (invMeta.earliestDate && (!primary.joinedDate || invMeta.earliestDate < primary.joinedDate)) {
        primary.joinedDate = invMeta.earliestDate;
        primaryChanged = true;
      }
    }

    if (!primary.customerCode || !primary.customerCode.trim()) {
      primary.customerCode = getNextCustomerCode(dedupedList);
      primaryChanged = true;
    }

    if (primaryChanged) {
      updatedCustomers.push(primary);
      hasChanges = true;
    }

    dedupedList.push(primary);
  }

  // Register any real customer from invoices missing from master data
  const newCustomers: CustomerMaster[] = [];
  const nowBase = Date.now();
  let addIdx = 0;

  for (const [cleanName, invMeta] of invoiceStatsByName.entries()) {
    if (groupedMaster.has(cleanName)) continue;
    if (suppressedNames && suppressedNames.has(cleanName)) continue;

    const nextCode = getNextCustomerCode([...dedupedList, ...newCustomers]);
    const newCust: CustomerMaster = {
      id: `cust-${nowBase}-${addIdx}-${Math.random().toString(36).slice(2, 6)}`,
      customerCode: nextCode,
      name: invMeta.displayName,
      phone: invMeta.bestPhone || '-',
      email: invMeta.email,
      preferredPayoutMethod: 'tunai',
      joinedDate: invMeta.earliestDate || getTodayLocalYmd(),
      createdAt: new Date().toISOString(),
      isActive: true,
    };
    newCustomers.push(newCust);
    addIdx += 1;
    hasChanges = true;
  }

  const syncedCustomers = [...dedupedList, ...newCustomers].sort((a, b) =>
    (a.customerCode || '').localeCompare(b.customerCode || '')
  );

  return {
    syncedCustomers,
    newCustomers,
    updatedCustomers,
    duplicateIdsToDelete,
    hasChanges,
  };
}

/**
 * Aggregates invoices by customer to generate summaries and rankings.
 * Matches against master customers when available to link customer codes and payment profiles.
 */
export function aggregateCustomerSummaries(
  invoices: Invoice[],
  minSpendForParcel = 5000000,
  masterCustomers: CustomerMaster[] = [],
  excludedCustomerNames: string[] = [],
  benefitOverrides: Record<string, CustomerBenefitType> = {},
  cashbackOverrides: Record<string, number> = {}
): CustomerSummary[] {
  // Pre-index master customers by normalized phone and by clean name
  const masterByPhone = new Map<string, CustomerMaster>();
  const masterByName = new Map<string, CustomerMaster>();

  for (const mc of masterCustomers) {
    if (isValidRealPhone(mc.phone)) {
      const norm = normalizePhone(mc.phone);
      if (norm.length >= 7 && !masterByPhone.has(norm)) {
        masterByPhone.set(norm, mc);
      }
    }
    const cleanName = normalizeCustomerName(mc.name);
    if (cleanName && !masterByName.has(cleanName)) {
      masterByName.set(cleanName, mc);
    }
  }

  const map = new Map<string, {
    customerCode?: string;
    customerName: string;
    customerPhone: string;
    totalPurchase: number;
    totalCashback: number;
    disbursedCashback: number;
    pendingCashback: number;
    readyCashback: number;
    invoiceCount: number;
    dates: string[];
    invoices: Invoice[];
    hasExplicitBenefit?: boolean;
    hasParcelTrue?: boolean;
    bankName?: string;
    bankAccountNumber?: string;
    bankAccountHolder?: string;
    eWalletType?: string;
    eWalletNumber?: string;
    preferredPayoutMethod?: any;
  }>();

  for (const inv of invoices) {
    const invPhone = (inv.customerPhone || '').trim();
    const rawName = (inv.customerName || '').trim().replace(/\s+/g, ' ');
    const cleanName = normalizeCustomerName(rawName);
    const normPhone = normalizePhone(invPhone);

    // Grouping is based directly on the customer name from Rekap Faktur.
    // Each distinct customer (e.g. Dr Santi, Dr Sany) is kept completely separate.
    let key = '';
    if (cleanName) {
      key = `name:${cleanName}`;
    } else if (isValidRealPhone(invPhone)) {
      key = `phone:${normPhone}`;
    } else {
      key = `inv:${inv.id}`;
    }

    // Enrich with master customer profile if name matches
    const master = cleanName
      ? masterByName.get(cleanName)
      : (isValidRealPhone(invPhone) ? masterByPhone.get(normPhone) : undefined);

    const bestInitialPhone = isValidRealPhone(invPhone)
      ? invPhone
      : isValidRealPhone(master?.phone)
        ? master!.phone
        : (invPhone || master?.phone || '');

    const purchase = Number(inv.purchaseAmount) || 0;
    const cashback = Math.round(Number(inv.cashbackAmount) || 0);
    const invHasExplicit = inv.benefitType !== undefined || inv.getParcel !== undefined;
    const invHasParcel =
      inv.benefitType === 'cashback_parcel' ||
      inv.benefitType === 'parcel_only' ||
      inv.getParcel === true;
    const existing = map.get(key);

    if (existing) {
      existing.totalPurchase += purchase;
      existing.totalCashback += cashback;
      existing.invoiceCount += 1;
      existing.invoices.push(inv);
      if (inv.date) existing.dates.push(inv.date);
      if (invHasExplicit) {
        existing.hasExplicitBenefit = true;
      }
      if (invHasParcel) {
        existing.hasParcelTrue = true;
      }

      if (inv.claimStatus === 'disbursed') {
        existing.disbursedCashback += cashback;
      } else if (inv.claimStatus === 'ready') {
        existing.readyCashback += cashback;
      } else {
        existing.pendingCashback += cashback;
      }

      // Upgrade placeholder/blank phone if a real phone appears on a subsequent invoice
      if (!isValidRealPhone(existing.customerPhone) && isValidRealPhone(invPhone)) {
        existing.customerPhone = invPhone;
      }
    } else {
      map.set(key, {
        customerCode: master?.customerCode,
        customerName: rawName || master?.name || 'Tanpa Nama',
        customerPhone: bestInitialPhone,
        totalPurchase: purchase,
        totalCashback: cashback,
        disbursedCashback: inv.claimStatus === 'disbursed' ? cashback : 0,
        readyCashback: inv.claimStatus === 'ready' ? cashback : 0,
        pendingCashback: (inv.claimStatus === 'pending' || !inv.claimStatus) ? cashback : 0,
        invoiceCount: 1,
        dates: inv.date ? [inv.date] : [],
        invoices: [inv],
        hasExplicitBenefit: invHasExplicit,
        hasParcelTrue: invHasParcel,
        bankName: master?.bankName,
        bankAccountNumber: master?.bankAccountNumber,
        bankAccountHolder: master?.bankAccountHolder,
        eWalletType: master?.eWalletType,
        eWalletNumber: master?.eWalletNumber,
        preferredPayoutMethod: 'tunai',
      });
    }
  }

  const result: CustomerSummary[] = Array.from(map.values()).map((c) => {
    // Sort dates desc to pick last purchase
    c.dates.sort((a, b) => b.localeCompare(a));
    const lastDate = c.dates[0] || '-';

    const cleanName = normalizeCustomerName(c.customerName);
    const isExcluded = excludedCustomerNames.some(
      (ex) => normalizeCustomerName(ex) === cleanName
    );

    // Check customer-specific benefit override:
    const manualBenefit = benefitOverrides[cleanName] || benefitOverrides[(c.customerName || '').trim().toLowerCase()];

    let benefitType: CustomerBenefitType;
    let getParcel: boolean;

    if (manualBenefit) {
      benefitType = manualBenefit;
      getParcel = manualBenefit !== 'cashback_only';
    } else if (c.hasExplicitBenefit) {
      // Respect explicit invoice-level benefit settings (never overwrite manual cashback_only with minSpendForParcel)
      if (c.hasParcelTrue) {
        benefitType = c.totalCashback > 0 ? 'cashback_parcel' : 'parcel_only';
        getParcel = true;
      } else {
        benefitType = 'cashback_only';
        getParcel = false;
      }
    } else {
      // Legacy undefined invoices default to Cashback + Parsel upfront
      benefitType = c.totalCashback > 0 ? 'cashback_parcel' : 'parcel_only';
      getParcel = true;
    }

    const calculatedCashback = Math.round(c.totalCashback);
    const rawDisbursed = Math.round(c.disbursedCashback);
    const rawReady = Math.round(c.readyCashback);
    const rawPending = Math.round(c.pendingCashback);

    const manualCashbackRaw =
      cashbackOverrides[cleanName] ??
      cashbackOverrides[(c.customerName || '').trim().toLowerCase()];
    const hasManualCashback =
      typeof manualCashbackRaw === 'number' &&
      Number.isFinite(manualCashbackRaw) &&
      manualCashbackRaw >= 0 &&
      benefitType !== 'parcel_only';

    let finalTotalCashback = calculatedCashback;
    let finalDisbursedCashback = rawDisbursed;
    let finalReadyCashback = rawReady;
    let finalPendingCashback = rawPending;

    if (hasManualCashback) {
      finalTotalCashback = Math.round(manualCashbackRaw);
      if (rawDisbursed > 0 && rawReady === 0 && rawPending === 0) {
        finalDisbursedCashback = finalTotalCashback;
        finalReadyCashback = 0;
        finalPendingCashback = 0;
      } else {
        finalDisbursedCashback = Math.min(finalTotalCashback, rawDisbursed);
        const remaining = Math.max(0, finalTotalCashback - finalDisbursedCashback);
        const origRemaining = rawReady + rawPending;
        if (origRemaining === 0 || (rawReady > 0 && rawPending === 0)) {
          finalReadyCashback = remaining;
          finalPendingCashback = 0;
        } else if (rawPending > 0 && rawReady === 0) {
          finalReadyCashback = 0;
          finalPendingCashback = remaining;
        } else {
          finalPendingCashback = Math.round((rawPending / origRemaining) * remaining);
          finalReadyCashback = Math.max(0, remaining - finalPendingCashback);
        }
      }
    }

    // Determine loyalty tier
    let tier: 'Platinum' | 'Gold' | 'Silver' | 'Bronze' = 'Bronze';
    if (finalTotalCashback >= 1000000 || c.totalPurchase >= 15000000) {
      tier = 'Platinum';
    } else if (finalTotalCashback >= 500000 || c.totalPurchase >= 7500000) {
      tier = 'Gold';
    } else if (finalTotalCashback >= 200000 || c.totalPurchase >= 3000000) {
      tier = 'Silver';
    }

    // Sort itemized invoices newest to oldest
    const sortedInvoices = [...c.invoices].sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    // Attach benefitType and parcel to each individual invoice while preserving explicit invoice settings
    const enrichedInvoices = sortedInvoices.map((inv) => {
      if (manualBenefit) {
        return {
          ...inv,
          benefitType: manualBenefit,
          getParcel: manualBenefit !== 'cashback_only',
        };
      }
      const invBenefit: CustomerBenefitType =
        inv.benefitType ||
        (inv.getParcel === false
          ? 'cashback_only'
          : (Number(inv.cashbackAmount) || 0) > 0
            ? 'cashback_parcel'
            : 'parcel_only');
      return {
        ...inv,
        benefitType: invBenefit,
        getParcel: invBenefit !== 'cashback_only',
      };
    });

    // Extract disbursement details if any invoice was disbursed
    const disbursedInvoices = enrichedInvoices.filter((i) => i.claimStatus === 'disbursed');
    const latestDisbursed = disbursedInvoices[0];
    const proofPhoto = disbursedInvoices.find((i) => Boolean(i.disbursementProofPhoto))?.disbursementProofPhoto;
    const signature = disbursedInvoices.find((i) => Boolean(i.disbursementSignature))?.disbursementSignature;
    const recipient = disbursedInvoices.find((i) => Boolean(i.recipientName))?.recipientName || c.customerName;
    const disbursedBy = disbursedInvoices.find((i) => Boolean(i.disbursedBy))?.disbursedBy;
    const notes = disbursedInvoices.find((i) => Boolean(i.disbursementNotes))?.disbursementNotes;
    const payoutMethod = 'tunai';

    return {
      customerCode: c.customerCode,
      customerName: c.customerName,
      customerPhone: c.customerPhone,
      totalPurchase: Math.round(c.totalPurchase),
      totalCashback: finalTotalCashback,
      disbursedCashback: finalDisbursedCashback,
      pendingCashback: finalPendingCashback,
      readyCashback: finalReadyCashback,
      invoiceCount: c.invoiceCount,
      lastPurchaseDate: lastDate,
      tier,
      getParcel,
      benefitType,
      bankName: c.bankName,
      bankAccountNumber: c.bankAccountNumber,
      bankAccountHolder: c.bankAccountHolder,
      eWalletType: c.eWalletType,
      eWalletNumber: c.eWalletNumber,
      preferredPayoutMethod: c.preferredPayoutMethod,
      invoices: enrichedInvoices,
      isExcludedFromCashback: isExcluded,
      lastDisbursedDate: latestDisbursed?.disbursedDate,
      lastDisbursedAt: latestDisbursed?.disbursedAt,
      recipientName: recipient,
      disbursedBy,
      disbursementProofPhoto: proofPhoto,
      disbursementSignature: signature,
      disbursementNotes: notes,
      disbursementPayoutMethod: payoutMethod,
      calculatedCashback,
      isCashbackManualOverride: hasManualCashback,
    };
  });

  // Sort by highest total cashback descending, tie-breaker totalPurchase desc
  result.sort((a, b) => {
    if (b.totalCashback !== a.totalCashback) {
      return b.totalCashback - a.totalCashback;
    }
    return b.totalPurchase - a.totalPurchase;
  });

  // Assign ranks
  return result.map((item, index) => ({
    ...item,
    rank: index + 1,
  }));
}

/**
 * Downloads a proof-of-receipt photo (base64 data URL or image URL) directly to the user's device.
 */
export function downloadProofPhoto(
  photoSrc: string,
  customerName?: string,
  dateStr?: string
): void {
  if (!photoSrc) return;

  const safeCustomer = (customerName || 'Konsumen')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'Konsumen';
  const safeDate = (dateStr || getTodayLocalYmd()).replace(/[^0-9-]+/g, '') || getTodayLocalYmd();

  let ext = 'jpg';
  const mimeMatch = photoSrc.match(/^data:image\/([a-zA-Z0-9+.-]+);/i);
  if (mimeMatch) {
    const rawExt = mimeMatch[1].toLowerCase();
    ext = rawExt === 'jpeg' ? 'jpg' : rawExt.replace(/\+xml$/, '') || 'jpg';
  } else {
    const urlExtMatch = photoSrc.match(/\.([a-zA-Z0-9]{3,4})(?:\?|$)/);
    if (urlExtMatch) {
      ext = urlExtMatch[1].toLowerCase();
    }
  }

  const filename = `Bukti_Penerimaan_${safeCustomer}_${safeDate}.${ext}`;

  const triggerDownload = (href: string, revokeAfter = false) => {
    const link = document.createElement('a');
    link.href = href;
    link.download = filename;
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (revokeAfter) {
      setTimeout(() => URL.revokeObjectURL(href), 1500);
    }
  };

  if (photoSrc.startsWith('data:')) {
    try {
      const [header, base64Data] = photoSrc.split(',');
      const mimeType = header.match(/data:([^;]+)/)?.[1] || 'image/jpeg';
      const byteString = atob(base64Data);
      const byteArray = new Uint8Array(byteString.length);
      for (let i = 0; i < byteString.length; i += 1) {
        byteArray[i] = byteString.charCodeAt(i);
      }
      const blob = new Blob([byteArray], { type: mimeType });
      const blobUrl = URL.createObjectURL(blob);
      triggerDownload(blobUrl, true);
      return;
    } catch {
      triggerDownload(photoSrc, false);
      return;
    }
  }

  triggerDownload(photoSrc, false);
}

// =========================================================================
// Developer Mode, Granular Feature Control & Activation Licensing
// =========================================================================

export const DEFAULT_DEVELOPER_CONFIG: DeveloperConfig = {
  username: 'Denuda',
  password: '',
  hasPasswordConfigured: false,
  developerName: 'Denuda',
  developerTitle: 'Developer & Pencipta Aplikasi',
  developerWhatsapp: '',
  purchaseInstructions:
    'Silakan hubungi Developer Denuda untuk melakukan pembelian paket aktivasi resmi dan menerima kode lisensi pembuka fitur premium.',
  featureStates: {},
  packages: [
    {
      id: 'pkg-pro-full',
      name: 'Paket Aktivasi Pro Lengkap',
      code: 'KATALOG-PRO',
      description: 'Membuka seluruh fitur premium di aplikasi tanpa batas untuk 1 perangkat.',
      price: 250000,
      durationDays: null,
      unlockAllPremium: true,
      featureIds: [],
      isActive: true,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  ],
  updatedAt: '2026-01-01T00:00:00.000Z',
};

export function mergeDeveloperConfig(raw?: Partial<DeveloperConfig> | null): DeveloperConfig {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_DEVELOPER_CONFIG;
  }
  const hasHash = Boolean(raw.passwordHash && raw.passwordSalt);
  const legacyPass = typeof raw.password === 'string' ? raw.password.trim() : '';
  const safeLegacyPass = legacyPass && !isLegacyDefaultPinOrPass(legacyPass) ? legacyPass : '';

  return {
    username:
      typeof raw.username === 'string' && raw.username.trim()
        ? raw.username.trim()
        : DEFAULT_DEVELOPER_CONFIG.username,
    password: safeLegacyPass,
    passwordHash: typeof raw.passwordHash === 'string' ? raw.passwordHash : undefined,
    passwordSalt: typeof raw.passwordSalt === 'string' ? raw.passwordSalt : undefined,
    hasPasswordConfigured: Boolean(raw.hasPasswordConfigured || hasHash || safeLegacyPass),
    developerName:
      typeof raw.developerName === 'string' && raw.developerName.trim()
        ? raw.developerName.trim()
        : DEFAULT_DEVELOPER_CONFIG.developerName,
    developerTitle:
      typeof raw.developerTitle === 'string' && raw.developerTitle.trim()
        ? raw.developerTitle.trim()
        : DEFAULT_DEVELOPER_CONFIG.developerTitle,
    developerWhatsapp: typeof raw.developerWhatsapp === 'string' ? raw.developerWhatsapp.trim() : '',
    purchaseInstructions:
      typeof raw.purchaseInstructions === 'string' && raw.purchaseInstructions.trim()
        ? raw.purchaseInstructions.trim()
        : DEFAULT_DEVELOPER_CONFIG.purchaseInstructions,
    featureStates:
      raw.featureStates && typeof raw.featureStates === 'object' ? { ...raw.featureStates } : {},
    packages: Array.isArray(raw.packages) ? raw.packages : DEFAULT_DEVELOPER_CONFIG.packages,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
  };
}

export function loadStoredDeveloperConfig(): DeveloperConfig {
  try {
    const raw = localStorage.getItem(DEVELOPER_CONFIG_KEY);
    if (!raw) {
      return DEFAULT_DEVELOPER_CONFIG;
    }
    const parsed = JSON.parse(raw) as Partial<DeveloperConfig>;
    return mergeDeveloperConfig({
      ...parsed,
      password: '',
      passwordHash: undefined,
      passwordSalt: undefined,
    });
  } catch {
    return DEFAULT_DEVELOPER_CONFIG;
  }
}

export function saveStoredDeveloperConfig(config: DeveloperConfig): void {
  try {
    // Strip password, passwordHash & passwordSalt before caching public UI config locally
    const {
      password: _dropPass,
      passwordHash: _dropHash,
      passwordSalt: _dropSalt,
      ...publicConfig
    } = config;
    localStorage.setItem(
      DEVELOPER_CONFIG_KEY,
      JSON.stringify({
        ...publicConfig,
        password: '',
        hasPasswordConfigured: Boolean(
          config.hasPasswordConfigured ||
            (config.passwordHash && config.passwordSalt) ||
            (config.password && !isLegacyDefaultPinOrPass(config.password))
        ),
      })
    );
  } catch (e) {
    console.warn('Failed to cache developer config in localStorage:', e);
  }
}

export function loadActiveRedeemedLicense(): RedeemedLicense | null {
  try {
    const raw = localStorage.getItem(ACTIVE_LICENSE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.code === 'string' && typeof parsed.packageId === 'string') {
      return parsed as RedeemedLicense;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveActiveRedeemedLicense(license: RedeemedLicense | null): void {
  try {
    if (!license) {
      localStorage.removeItem(ACTIVE_LICENSE_KEY);
    } else {
      localStorage.setItem(ACTIVE_LICENSE_KEY, JSON.stringify(license));
    }
  } catch (e) {
    console.warn('Failed to save active license to localStorage:', e);
  }
}

export function loadDeveloperSessionActive(): boolean {
  try {
    return sessionStorage.getItem(DEVELOPER_SESSION_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveDeveloperSessionActive(active: boolean): void {
  try {
    if (active) {
      sessionStorage.setItem(DEVELOPER_SESSION_KEY, 'true');
    } else {
      sessionStorage.removeItem(DEVELOPER_SESSION_KEY);
    }
  } catch {
    // ignore sessionStorage error
  }
}

export function loadStoredPurchaseRequests(): PackagePurchaseRequest[] {
  try {
    localStorage.removeItem(PURCHASE_REQUESTS_CACHE_KEY);
  } catch {
    // ignore
  }
  return [];
}

export function saveStoredPurchaseRequests(_requests: PackagePurchaseRequest[]): void {
  try {
    localStorage.removeItem(PURCHASE_REQUESTS_CACHE_KEY);
  } catch {
    // ignore
  }
}

export function loadStoredActivationCodes(): ActivationCodeRecord[] {
  // Never store unredeemed activation codes list in browser localStorage
  try {
    localStorage.removeItem(ACTIVATION_CODES_CACHE_KEY);
  } catch {
    // ignore
  }
  return [];
}

export function saveStoredActivationCodes(_codes: ActivationCodeRecord[]): void {
  try {
    localStorage.removeItem(ACTIVATION_CODES_CACHE_KEY);
  } catch {
    // ignore
  }
}

export function isDeveloperPasswordConfigured(config: DeveloperConfig): boolean {
  if (config.passwordHash && config.passwordSalt) return true;
  const legacyPass = (config.password || '').trim();
  return Boolean(legacyPass && !isLegacyDefaultPinOrPass(legacyPass));
}

export async function verifyDeveloperLoginAsync(
  inputUsername: string,
  inputPassword: string,
  config: DeveloperConfig
): Promise<boolean> {
  const cleanUser = (inputUsername || '').trim().toLowerCase();
  const cleanPass = (inputPassword || '').trim();
  const targetUser = (config.username || DEFAULT_DEVELOPER_CONFIG.username).trim().toLowerCase();
  if (!cleanUser || cleanUser !== targetUser || !cleanPass) return false;

  if (config.passwordHash && config.passwordSalt) {
    return verifySecretPbkdf2(cleanPass, config.passwordHash, config.passwordSalt);
  }

  const legacyPass = (config.password || '').trim();
  if (legacyPass && !isLegacyDefaultPinOrPass(legacyPass)) {
    return timingSafeTextMatch(cleanPass, legacyPass);
  }

  return false;
}

export function verifyDeveloperLogin(
  inputUsername: string,
  inputPassword: string,
  config: DeveloperConfig
): boolean {
  const cleanUser = (inputUsername || '').trim().toLowerCase();
  const cleanPass = (inputPassword || '').trim();
  const targetUser = (config.username || DEFAULT_DEVELOPER_CONFIG.username).trim().toLowerCase();
  const legacyPass = (config.password || '').trim();
  if (!cleanUser || cleanUser !== targetUser || !cleanPass) return false;
  if (!legacyPass || isLegacyDefaultPinOrPass(legacyPass)) return false;
  return timingSafeTextMatch(cleanPass, legacyPass);
}

export function isLicenseValidForConfig(
  license: RedeemedLicense | null,
  _config: DeveloperConfig,
  _currentDeviceId?: string,
  activationCodes?: ActivationCodeRecord[],
  hasSyncedCodes = false
): boolean {
  if (!license || !license.code) return false;

  // Expiry check
  if (license.expiresAt) {
    const expMs = new Date(license.expiresAt).getTime();
    if (!Number.isNaN(expMs) && expMs < Date.now()) {
      return false;
    }
  }

  const cleanCode = license.code.trim().toUpperCase();
  const matchedRecord = activationCodes?.find(
    (c) => c.code.trim().toUpperCase() === cleanCode
  );

  if (matchedRecord) {
    if (matchedRecord.status !== 'redeemed') return false;
    if (matchedRecord.expiresAt) {
      const recExpMs = new Date(matchedRecord.expiresAt).getTime();
      if (!Number.isNaN(recExpMs) && recExpMs < Date.now()) {
        return false;
      }
    }
    return true;
  }

  // If cloud activation_codes collection has finished syncing and this code does not exist there, reject
  if (hasSyncedCodes) {
    return false;
  }

  // Offline / pre-sync grace
  return true;
}

export function isLicenseCoveringFeature(
  featureId: string,
  config: DeveloperConfig,
  license: RedeemedLicense | null,
  currentDeviceId?: string,
  activationCodes?: ActivationCodeRecord[],
  hasSyncedCodes = false
): boolean {
  if (
    !isLicenseValidForConfig(license, config, currentDeviceId, activationCodes, hasSyncedCodes) ||
    !license
  ) {
    return false;
  }

  const cleanCode = license.code.trim().toUpperCase();
  const matchedRecord = activationCodes?.find(
    (c) => c.code.trim().toUpperCase() === cleanCode
  );
  if (matchedRecord) {
    return Boolean(
      matchedRecord.unlockAllPremium ||
        (Array.isArray(matchedRecord.featureIds) && matchedRecord.featureIds.includes(featureId))
    );
  }

  if (typeof license.unlockAllPremium === 'boolean') {
    return Boolean(
      license.unlockAllPremium ||
        (Array.isArray(license.featureIds) && license.featureIds.includes(featureId))
    );
  }

  const matchedPkg = config.packages.find((p) => p.id === license.packageId);
  if (!matchedPkg) return false;
  return Boolean(matchedPkg.unlockAllPremium || matchedPkg.featureIds.includes(featureId));
}

export function getEffectiveFeatureState(
  featureId: string,
  config: DeveloperConfig
): FeatureState {
  return config.featureStates?.[featureId] || 'enabled';
}

export function checkFeatureAccess(
  featureId: string,
  config: DeveloperConfig,
  license: RedeemedLicense | null,
  bypassLocks = false,
  currentDeviceId?: string,
  activationCodes?: ActivationCodeRecord[],
  hasSyncedCodes = false
): FeatureAccessStatus {
  if (bypassLocks) return 'allowed';
  const state = getEffectiveFeatureState(featureId, config);
  if (state === 'disabled') return 'disabled';
  if (state === 'premium') {
    return isLicenseCoveringFeature(
      featureId,
      config,
      license,
      currentDeviceId,
      activationCodes,
      hasSyncedCodes
    )
      ? 'allowed'
      : 'locked_premium';
  }
  return 'allowed';
}

export interface AuthRateLimitState {
  failedCount: number;
  lockedUntilMs: number;
  remainingSeconds: number;
  isLocked: boolean;
}

const AUTH_MAX_ATTEMPTS = 5;
const AUTH_LOCKOUT_MS = 30 * 1000;
const inMemoryRateLimitMap: Record<string, { failedCount: number; lockedUntilMs: number }> = {};

function readAuthRateLimitMap(): Record<string, { failedCount: number; lockedUntilMs: number }> {
  const combined: Record<string, { failedCount: number; lockedUntilMs: number }> = {};
  try {
    const raw = localStorage.getItem(AUTH_RATE_LIMIT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        for (const [k, v] of Object.entries(parsed)) {
          if (v && typeof v === 'object') {
            combined[k] = {
              failedCount: Number((v as { failedCount?: number }).failedCount) || 0,
              lockedUntilMs: Number((v as { lockedUntilMs?: number }).lockedUntilMs) || 0,
            };
          }
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  for (const [k, memVal] of Object.entries(inMemoryRateLimitMap)) {
    const prev = combined[k];
    combined[k] = {
      failedCount: Math.max(prev?.failedCount || 0, memVal.failedCount),
      lockedUntilMs: Math.max(prev?.lockedUntilMs || 0, memVal.lockedUntilMs),
    };
  }
  return combined;
}

export function getAuthRateLimitState(scope: 'admin_pin' | 'developer_login'): AuthRateLimitState {
  const map = readAuthRateLimitMap();
  const entry = map[scope];
  const now = Date.now();
  if (!entry) {
    return { failedCount: 0, lockedUntilMs: 0, remainingSeconds: 0, isLocked: false };
  }
  const lockedUntilMs = Number(entry.lockedUntilMs) || 0;
  if (lockedUntilMs > now) {
    return {
      failedCount: Number(entry.failedCount) || 0,
      lockedUntilMs,
      remainingSeconds: Math.ceil((lockedUntilMs - now) / 1000),
      isLocked: true,
    };
  }
  return {
    failedCount: Number(entry.failedCount) || 0,
    lockedUntilMs: 0,
    remainingSeconds: 0,
    isLocked: false,
  };
}

export function recordAuthFailure(scope: 'admin_pin' | 'developer_login'): AuthRateLimitState {
  const map = readAuthRateLimitMap();
  const now = Date.now();
  const prev = map[scope];
  const prevLocked = Number(prev?.lockedUntilMs) || 0;
  // Reset streak once an earlier lockout window expired
  const prevCount = prevLocked > 0 && prevLocked <= now ? 0 : Number(prev?.failedCount) || 0;
  const nextCount = prevCount + 1;
  const lockMultiplier = nextCount >= AUTH_MAX_ATTEMPTS ? Math.min(4, Math.floor(nextCount / AUTH_MAX_ATTEMPTS)) : 0;
  const lockedUntilMs = lockMultiplier > 0 ? now + AUTH_LOCKOUT_MS * lockMultiplier : 0;

  const nextEntry = { failedCount: nextCount, lockedUntilMs };
  inMemoryRateLimitMap[scope] = nextEntry;
  map[scope] = nextEntry;
  try {
    localStorage.setItem(AUTH_RATE_LIMIT_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }

  return {
    failedCount: nextCount,
    lockedUntilMs,
    remainingSeconds: lockedUntilMs > now ? Math.ceil((lockedUntilMs - now) / 1000) : 0,
    isLocked: lockedUntilMs > now,
  };
}

export function clearAuthFailures(scope: 'admin_pin' | 'developer_login'): void {
  delete inMemoryRateLimitMap[scope];
  const map = readAuthRateLimitMap();
  if (map[scope]) {
    delete map[scope];
    try {
      localStorage.setItem(AUTH_RATE_LIMIT_KEY, JSON.stringify(map));
    } catch {
      // ignore
    }
  }
}

export function clearSensitiveLocalDraftCaches(): number {
  const keys = [
    INVOICES_KEY,
    CUSTOMERS_KEY,
    DISBURSEMENT_DRAFTS_KEY,
    OPEN_DISBURSEMENT_KEY,
    INVOICE_INPUT_DRAFT_KEY,
    OPEN_NEW_INVOICE_MODAL_KEY,
    PENDING_NOTIFICATIONS_KEY,
    CANCEL_REQUESTS_KEY,
    NOTIFICATIONS_KEY,
    PURCHASE_REQUESTS_CACHE_KEY,
    ACTIVATION_CODES_CACHE_KEY,
  ];
  let clearedCount = 0;
  for (const key of keys) {
    try {
      if (localStorage.getItem(key) !== null) {
        localStorage.removeItem(key);
        clearedCount += 1;
      }
    } catch {
      // ignore
    }
  }
  return clearedCount;
}

export function purgeAllSensitiveBrowserStorage(): number {
  const removed = clearSensitiveLocalDraftCaches();
  try {
    localStorage.removeItem(IS_SUPERUSER_KEY);
    localStorage.removeItem(APP_ROLE_KEY);
    sessionStorage.removeItem(IS_SUPERUSER_KEY);
    sessionStorage.removeItem(APP_ROLE_KEY);
    sessionStorage.removeItem(DEVELOPER_SESSION_KEY);
  } catch {
    // ignore
  }
  return removed;
}
