import {
  AppErrorLog,
  AppErrorSeverity,
  AppErrorSource,
  AppErrorStatus,
  AppRole,
} from '../types/cashback';
import { getDeviceLabel, getOrCreateDeviceId } from './storage';

const ERROR_LOGS_STORAGE_KEY = 'cashback_app_error_logs_v1';
const MAX_LOCAL_ERROR_LOGS = 150;
const COOLDOWN_MS = 4000;

export interface ReportErrorInput {
  source: AppErrorSource;
  severity?: AppErrorSeverity;
  error: unknown;
  errorNameOverride?: string;
  componentStack?: string;
  firestoreOperation?: string;
  firestorePath?: string | null;
  activeTab?: string;
  appRole?: AppRole;
  forceBypassCooldown?: boolean;
  initialStatus?: AppErrorStatus;
  initialNote?: string;
  resolvedByLabel?: string;
}

type ErrorLogListener = (logs: AppErrorLog[]) => void;
type ErrorCloudSink = (log: AppErrorLog) => Promise<void> | void;
type ContextGetter = () => { activeTab?: string; appRole?: AppRole };

const listeners = new Set<ErrorLogListener>();
const recentFingerprints = new Map<string, number>();

let cloudSink: ErrorCloudSink | null = null;
let contextGetter: ContextGetter = () => ({});
let isCurrentlyCapturing = false;
let listenersInstalled = false;
let cleanupGlobalListeners: (() => void) | null = null;

function truncate(val: string | undefined | null, maxLen: number): string {
  if (!val) return '';
  const str = String(val);
  if (str.length <= maxLen) return str;
  return `${str.slice(0, maxLen)}\n... [terpotong ${str.length - maxLen} karakter]`;
}

export function sanitizeAppUrlForLog(rawUrl: string): string {
  if (!rawUrl) return '';
  try {
    const parsed = new URL(rawUrl);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return rawUrl.split('?')[0].split('#')[0];
  }
}

export function redactSensitiveLogText(text: string | undefined | null): string {
  if (!text) return '';
  return String(text)
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer <REDACTED>')
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}(?:\.[A-Za-z0-9_-]+)?/g, '<JWT_REDACTED>')
    .replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g, '<KEY_REDACTED>')
    .replace(
      /(["']?(?:password|adminPin|pin|secret|token|apiKey)["']?\s*[:=]\s*["']?)[^"',\s}]+/gi,
      '$1<REDACTED>'
    )
    .replace(/\b([a-zA-Z0-9._%+-])[a-zA-Z0-9._%+-]*(@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/g, '$1***$2')
    .replace(/(?:\+62|0)8[1-9][0-9\-\s]{6,12}/g, '<PHONE_REDACTED>');
}

function hashString(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function extractLocationHint(stack?: string, componentStack?: string): string {
  if (stack) {
    const lines = stack
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('Error') && !l.includes('errorLogger'));
    if (lines[0]) return lines[0].slice(0, 120);
  }
  if (componentStack) {
    const compLine = componentStack
      .split('\n')
      .map((l) => l.trim())
      .find(Boolean);
    if (compLine) return compLine.slice(0, 120);
  }
  return '';
}

function computeFingerprint(
  source: AppErrorSource,
  errorName: string,
  message: string,
  locationHint: string,
  firestorePath?: string | null
): { fingerprint: string; docId: string } {
  const normalizedMsg = message
    .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[^\s]*/g, '<TS>')
    .replace(/\b[0-9a-f]{8,}\b/gi, '<ID>')
    .slice(0, 200);
  const raw = [source, errorName, normalizedMsg, locationHint, firestorePath || ''].join('|');
  const hash = hashString(raw);
  const safeSource = source.replace(/[^a-zA-Z0-9_-]/g, '_');
  const fingerprint = `${safeSource}_${hash}`;
  return {
    fingerprint,
    docId: `err_${fingerprint}`,
  };
}

function normalizeErrorPayload(
  rawError: unknown,
  fallbackName?: string
): { errorName: string; message: string; stack: string } {
  if (rawError instanceof Error) {
    return {
      errorName: truncate(redactSensitiveLogText(fallbackName || rawError.name || 'Error'), 120),
      message: truncate(
        redactSensitiveLogText(rawError.message || 'Terjadi kesalahan runtime tanpa pesan detail.'),
        1500
      ),
      stack: truncate(redactSensitiveLogText(rawError.stack || ''), 4000),
    };
  }
  if (typeof rawError === 'string') {
    // Attempt parsing structured JSON from handleFirestoreError
    if (rawError.trim().startsWith('{')) {
      try {
        const parsed = JSON.parse(rawError);
        if (parsed && typeof parsed.error === 'string') {
          return {
            errorName: truncate(fallbackName || 'FirestoreError', 120),
            message: truncate(parsed.error, 1500),
            stack: '',
          };
        }
      } catch {
        // ignore JSON parse failure
      }
    }
    return {
      errorName: truncate(redactSensitiveLogText(fallbackName || 'RuntimeError'), 120),
      message: truncate(redactSensitiveLogText(rawError), 1500),
      stack: '',
    };
  }
  try {
    return {
      errorName: truncate(redactSensitiveLogText(fallbackName || 'UnknownError'), 120),
      message: truncate(redactSensitiveLogText(JSON.stringify(rawError, null, 2)), 1500),
      stack: '',
    };
  } catch {
    return {
      errorName: truncate(redactSensitiveLogText(fallbackName || 'UnknownError'), 120),
      message: truncate(redactSensitiveLogText(String(rawError)), 1500),
      stack: '',
    };
  }
}

export function generateBugRemediationHint(params: {
  source: AppErrorSource;
  errorName: string;
  message: string;
  stack?: string;
  componentStack?: string;
  firestoreOperation?: string;
  firestorePath?: string;
}): string {
  const combined = `${params.errorName} ${params.message}`.toLowerCase();
  const topStack = extractLocationHint(params.stack, params.componentStack);

  if (
    combined.includes('missing or insufficient permissions') ||
    combined.includes('permission-denied') ||
    combined.includes('permission denied')
  ) {
    const pathInfo = params.firestorePath ? ` pada path "${params.firestorePath}"` : '';
    const opInfo = params.firestoreOperation ? ` (operasi: ${params.firestoreOperation.toUpperCase()})` : '';
    return `Akses Firestore ditolak oleh Security Rules${pathInfo}${opInfo}. Langkah penanggulangan: (1) Periksa blok match untuk koleksi terkait di firestore.rules, (2) Pastikan skema field dokumen sesuai aturan validasi, lalu (3) Deploy ulang rules Firestore.`;
  }

  if (
    combined.includes('client is offline') ||
    combined.includes('networkerror') ||
    combined.includes('failed to fetch') ||
    combined.includes('unavailable') ||
    combined.includes('err_internet_disconnected')
  ) {
    return 'Koneksi jaringan ke server/Firestore terputus atau tidak stabil saat operasi berjalan. Penanggulangan: Periksa koneksi internet perangkat, pastikan konfigurasi Firebase valid, dan biarkan antrean sinkronisasi lokal mengirim ulang saat perangkat kembali online.';
  }

  if (
    combined.includes('resource-exhausted') ||
    combined.includes('quotaexceedederror') ||
    combined.includes('quota')
  ) {
    return 'Batas kuota penyimpanan lokal (localStorage) atau kuota baca/tulis Firestore terlampaui. Penanggulangan: Bersihkan cache/foto bukti yang usang, batasi ukuran query onSnapshot dengan limit(), atau kurangi frekuensi penulisan batch.';
  }

  if (
    combined.includes('chunkloaderror') ||
    combined.includes('loading chunk') ||
    combined.includes('dynamically imported module')
  ) {
    return 'Bundle aplikasi di cache browser sudah usang setelah pembaruan deployment baru. Penanggulangan: Minta pengguna melakukan muat ulang penuh (Hard Refresh / Ctrl+Shift+R) atau hapus cache PWA agar file JavaScript versi terbaru dimuat.';
  }

  if (
    combined.includes('cannot read properties of undefined') ||
    combined.includes('cannot read properties of null') ||
    combined.includes('is not defined') ||
    combined.includes('is not a function')
  ) {
    return `Terjadi akses properti atau pemanggilan fungsi pada nilai kosong/undefined. Penanggulangan: Tambahkan optional chaining (?.) dan nilai default pada data yang bersangkutan, terutama di titik eksekusi: ${topStack || 'lihat Stack Trace'}.`;
  }

  if (combined.includes('syntaxerror') || combined.includes('json.parse') || combined.includes('unexpected token')) {
    return 'Format JSON rusak saat membaca data tersimpan (localStorage/API). Penanggulangan: Bungkus JSON.parse dalam try/catch dengan fallback aman, dan periksa kunci penyimpanan lokal yang korup pada perangkat terdampak.';
  }

  if (params.source === 'react_boundary') {
    return `Crash terjadi saat merender komponen React (${topStack || 'cek Component Stack'}). Penanggulangan: Periksa props/state komponen terkait agar selalu memiliki fallback array/string kosong sebelum di-render.`;
  }

  if (params.source === 'firestore') {
    const pathInfo = params.firestorePath ? ` (${params.firestorePath})` : '';
    return `Operasi database Firestore${pathInfo} gagal (${params.firestoreOperation || 'write/read'}). Penanggulangan: Pastikan tidak ada nilai undefined/NaN dalam payload (gunakan sanitizeForFirestore), verifikasi dokumen target tersedia sebelum updateDoc, dan cek koneksi internet.`;
  }

  if (params.source === 'manual_test') {
    return 'Log uji diagnostik dari Mode Developer. Jika log ini muncul di daftar dan tersinkron ke perangkat lain, berarti penangkap error lokal & Cloud bekerja normal.';
  }

  return `Periksa baris pertama Stack Trace (${topStack || 'detail trace di bawah'}), cocokan dengan kondisi Tab Aktif & Perangkat, lalu reproduksi langkah yang memicu error sebelum merilis perbaikan.`;
}

export function loadStoredErrorLogs(): AppErrorLog[] {
  try {
    const raw = localStorage.getItem(ERROR_LOGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.id === 'string' && typeof item.message === 'string')
      .sort((a, b) => (b.lastOccurredAt || '').localeCompare(a.lastOccurredAt || ''))
      .slice(0, MAX_LOCAL_ERROR_LOGS);
  } catch {
    return [];
  }
}

export function saveStoredErrorLogs(logs: AppErrorLog[]): void {
  try {
    const sorted = [...logs]
      .sort((a, b) => (b.lastOccurredAt || '').localeCompare(a.lastOccurredAt || ''))
      .slice(0, MAX_LOCAL_ERROR_LOGS);
    localStorage.setItem(ERROR_LOGS_STORAGE_KEY, JSON.stringify(sorted));
  } catch {
    // Never throw from error logger storage fallback
  }
}

export function subscribeErrorLogsChange(listener: ErrorLogListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setErrorLogCloudSink(sink: ErrorCloudSink | null): void {
  cloudSink = sink;
}

export function setErrorContextGetter(getter: ContextGetter): void {
  contextGetter = getter;
}

function notifyListeners(logs: AppErrorLog[]): void {
  listeners.forEach((fn) => {
    try {
      fn(logs);
    } catch {
      // isolate listener failures
    }
  });
}

export function reportCapturedError(params: ReportErrorInput): AppErrorLog | null {
  if (isCurrentlyCapturing) return null;
  // Never create feedback loop on error_logs collection failures itself
  const firestorePath = params.firestorePath || undefined;
  const isSelfErrorLogPath = Boolean(firestorePath && firestorePath.startsWith('error_logs'));

  isCurrentlyCapturing = true;
  try {
    const { errorName, message, stack } = normalizeErrorPayload(
      params.error,
      params.errorNameOverride
    );

    if (!message.trim()) return null;

    const componentStack =
      truncate(redactSensitiveLogText(params.componentStack), 3000) || undefined;
    const locationHint = extractLocationHint(stack, componentStack);
    const { fingerprint, docId } = computeFingerprint(
      params.source,
      errorName,
      message,
      locationHint,
      firestorePath
    );

    const nowMs = Date.now();
    if (!params.forceBypassCooldown) {
      const lastHit = recentFingerprints.get(fingerprint);
      if (lastHit && nowMs - lastHit < COOLDOWN_MS) {
        return null;
      }
    }
    recentFingerprints.set(fingerprint, nowMs);

    const nowIso = new Date(nowMs).toISOString();
    const ctx = contextGetter();
    const severity: AppErrorSeverity =
      params.severity ||
      (params.source === 'react_boundary'
        ? 'critical'
        : params.source === 'console_error'
          ? 'warning'
          : 'error');

    const viewport =
      typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : 'unknown';
    const appUrl =
      typeof window !== 'undefined' ? truncate(sanitizeAppUrlForLog(window.location.href), 400) : '';
    const userAgent =
      typeof navigator !== 'undefined' ? truncate(navigator.userAgent, 300) : 'unknown';
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

    const existingLogs = loadStoredErrorLogs();
    const existing = existingLogs.find((item) => item.id === docId);

    const suggestedFix = redactSensitiveLogText(
      generateBugRemediationHint({
        source: params.source,
        errorName,
        message,
        stack,
        componentStack,
        firestoreOperation: params.firestoreOperation,
        firestorePath,
      })
    );

    const resolvedStatus: AppErrorStatus =
      params.initialStatus ||
      (existing && existing.status === 'investigating' ? 'investigating' : 'open');

    const nextEntry: AppErrorLog = {
      id: docId,
      fingerprint,
      severity,
      source: params.source,
      // Reopen real errors if a resolved bug happens again, unless initialStatus explicitly overrides (e.g. manual_test)
      status: resolvedStatus,
      errorName,
      message,
      stack: stack || existing?.stack || undefined,
      componentStack: componentStack || existing?.componentStack || undefined,
      firestoreOperation: params.firestoreOperation || existing?.firestoreOperation,
      firestorePath: firestorePath || existing?.firestorePath,
      deviceId: getOrCreateDeviceId(),
      deviceLabel: getDeviceLabel(),
      userAgent,
      viewport,
      appUrl,
      activeTab: params.activeTab ?? ctx.activeTab,
      appRole: params.appRole ?? ctx.appRole,
      isOnline,
      occurrenceCount: (existing?.occurrenceCount || 0) + 1,
      firstOccurredAt: existing?.firstOccurredAt || nowIso,
      lastOccurredAt: nowIso,
      suggestedFix,
      developerNote: params.initialNote ?? existing?.developerNote,
      resolvedAt: resolvedStatus === 'resolved' ? nowIso : undefined,
      resolvedBy:
        resolvedStatus === 'resolved'
          ? params.resolvedByLabel || 'Uji Diagnostik Sistem'
          : undefined,
    };

    const updatedLogs = [
      nextEntry,
      ...existingLogs.filter((item) => item.id !== docId),
    ].slice(0, MAX_LOCAL_ERROR_LOGS);

    saveStoredErrorLogs(updatedLogs);
    notifyListeners(updatedLogs);

    if (cloudSink && !isSelfErrorLogPath && isOnline) {
      Promise.resolve(cloudSink(nextEntry)).catch(() => {
        // Silently ignore cloud sync failure inside logger to prevent infinite loop
      });
    }

    return nextEntry;
  } catch {
    return null;
  } finally {
    isCurrentlyCapturing = false;
  }
}

export function installGlobalErrorListeners(): () => void {
  if (typeof window === 'undefined') return () => {};
  if (listenersInstalled && cleanupGlobalListeners) {
    return cleanupGlobalListeners;
  }

  const isViteHmrNoise = (text: string, filename = '', stack = '') => {
    const combined = `${text} ${filename} ${stack}`;
    return (
      combined.includes('/@vite/client') ||
      (combined.includes('[vite]') && combined.includes("reading 'send'")) ||
      combined.includes('vite:ws:')
    );
  };

  const handleWindowError = (event: ErrorEvent) => {
    const target = event.target as HTMLElement | null;
    // Detect resource loading failures (script/img/link) if no Error object exists
    if (!event.error && target && target !== (window as unknown as HTMLElement)) {
      const tag = target.tagName ? target.tagName.toLowerCase() : 'resource';
      const src =
        (target as HTMLScriptElement).src ||
        (target as HTMLLinkElement).href ||
        'unknown resource';
      reportCapturedError({
        source: 'network',
        severity: 'warning',
        error: new Error(`Gagal memuat aset ${tag}: ${src}`),
        errorNameOverride: 'ResourceLoadError',
      });
      return;
    }

    const errStack = event.error instanceof Error ? event.error.stack || '' : '';
    if (isViteHmrNoise(event.message || '', event.filename || '', errStack)) {
      return;
    }

    reportCapturedError({
      source: 'runtime_error',
      severity: 'error',
      error:
        event.error ||
        new Error(
          `${event.message || 'Window runtime error'} (${event.filename || 'unknown'}:${event.lineno || 0}:${event.colno || 0})`
        ),
    });
  };

  const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
    const reasonText =
      event.reason instanceof Error
        ? `${event.reason.message} ${event.reason.stack || ''}`
        : String(event.reason ?? '');
    if (isViteHmrNoise(reasonText)) {
      return;
    }
    reportCapturedError({
      source: 'unhandled_rejection',
      severity: 'error',
      error: event.reason ?? 'Promise ditolak tanpa alasan yang diketahui',
      errorNameOverride:
        event.reason instanceof Error ? event.reason.name : 'UnhandledPromiseRejection',
    });
  };

  const originalConsoleError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    const first = args[0];
    const joinedText = args
      .map((arg) => {
        if (arg instanceof Error) return `${arg.name}: ${arg.message} ${arg.stack || ''}`;
        if (typeof arg === 'string') return arg;
        try {
          return JSON.stringify(arg);
        } catch {
          return String(arg);
        }
      })
      .join(' ')
      .trim();

    if (isViteHmrNoise(joinedText)) {
      return;
    }

    originalConsoleError(...args);

    if (isCurrentlyCapturing) return;

    // Avoid duplicating Firestore errors already captured by handleFirestoreError
    if (
      joinedText.startsWith('Firestore Error:') ||
      joinedText.includes('[error_logs]') ||
      joinedText.includes('Download the React DevTools')
    ) {
      return;
    }

    const errObj = args.find((a): a is Error => a instanceof Error);
    reportCapturedError({
      source: 'console_error',
      severity: first instanceof Error ? 'error' : 'warning',
      error: errObj || joinedText || 'console.error dipanggil tanpa pesan',
      errorNameOverride: errObj ? errObj.name : 'ConsoleError',
    });
  };

  window.addEventListener('error', handleWindowError, true);
  window.addEventListener('unhandledrejection', handleUnhandledRejection);

  listenersInstalled = true;
  cleanupGlobalListeners = () => {
    window.removeEventListener('error', handleWindowError, true);
    window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    console.error = originalConsoleError;
    listenersInstalled = false;
    cleanupGlobalListeners = null;
  };

  return cleanupGlobalListeners;
}

export async function flushOfflineErrorLogsToCloud(): Promise<void> {
  if (!cloudSink || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
  const offlineLogs = loadStoredErrorLogs().filter((item) => !item.isOnline);
  for (const log of offlineLogs) {
    try {
      await Promise.resolve(cloudSink({ ...log, isOnline: true }));
    } catch {
      // Stop early on first network error
      break;
    }
  }
}

export function triggerDiagnosticTestError(): AppErrorLog | null {
  return reportCapturedError({
    source: 'manual_test',
    severity: 'warning',
    error:
      'Simulasi Uji Diagnostik Mode Developer (Non-Error): Verifikasi pencatatan konteks layar, penyimpanan lokal, dan sinkronisasi Cloud antar perangkat berjalan normal.',
    errorNameOverride: 'SimulasiUjiDiagnostik',
    forceBypassCooldown: true,
    initialStatus: 'resolved',
    initialNote:
      'Catatan otomatis: Entri ini merupakan simulasi uji coba fitur Log Error & Bug dan bukan merupakan kerusakan aplikasi.',
    resolvedByLabel: 'Uji Diagnostik Sistem',
  });
}

export function formatErrorReportForCopy(log: AppErrorLog): string {
  const lines = [
    '=== LAPORAN DIAGNOSA ERROR & BUG (CASHBACKPRO) ===',
    `ID Log         : ${log.id}`,
    `Tingkat        : ${log.severity.toUpperCase()}`,
    `Sumber         : ${log.source}`,
    `Status         : ${log.status}`,
    `Nama Error     : ${log.errorName}`,
    `Pesan          : ${log.message}`,
    `Jumlah Kejadian: ${log.occurrenceCount}x`,
    `Pertama Terjadi: ${log.firstOccurredAt}`,
    `Terakhir Terjadi: ${log.lastOccurredAt}`,
    `Perangkat      : ${log.deviceLabel} (${log.deviceId})`,
    `Tab / Role     : ${log.activeTab || '-'} / ${log.appRole || '-'}`,
    `Status Jaringan: ${log.isOnline ? 'Online' : 'Offline'}`,
    `Viewport / URL : ${log.viewport} | ${log.appUrl}`,
    `User Agent     : ${log.userAgent}`,
  ];
  if (log.firestoreOperation || log.firestorePath) {
    lines.push(
      `Firestore Op   : ${log.firestoreOperation || '-'} @ ${log.firestorePath || '-'}`
    );
  }
  lines.push('', '--- SARAN PENANGGULANGAN ---', log.suggestedFix);
  if (log.developerNote) {
    lines.push('', '--- CATATAN DEVELOPER ---', log.developerNote);
  }
  if (log.stack) {
    lines.push('', '--- STACK TRACE ---', log.stack);
  }
  if (log.componentStack) {
    lines.push('', '--- REACT COMPONENT STACK ---', log.componentStack);
  }
  return lines.join('\n');
}
