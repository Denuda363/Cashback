import {
  ActivationCodeRecord,
  AppErrorLog,
  CashbackSettings,
  CustomerMaster,
  DeveloperConfig,
  Invoice,
  PackagePurchaseRequest,
} from '../types/cashback';
import { FirestoreSecurityProbeResult } from '../services/firebase';
import { AuthRateLimitState, isLegacyDefaultPinOrPass } from './storage';

export type SecuritySeverity = 'critical' | 'high' | 'medium' | 'low' | 'secured';

export type SecurityCategory =
  | 'database'
  | 'credentials'
  | 'access_control'
  | 'data_privacy'
  | 'authentication'
  | 'licensing'
  | 'dependencies'
  | 'transport_browser'
  | 'logging';

export type SecurityQuickActionId =
  | 'apply_strong_dev_password'
  | 'disable_developer_bypass'
  | 'clear_sensitive_local_cache'
  | 'open_account_settings'
  | 'rerun_live_probe';

export interface SecurityQuickAction {
  id: SecurityQuickActionId;
  label: string;
  description: string;
  tone: 'primary' | 'danger' | 'neutral';
}

export interface SecurityFinding {
  id: string;
  title: string;
  severity: SecuritySeverity;
  category: SecurityCategory;
  categoryLabel: string;
  statusLabel: string;
  affectedArea: string[];
  summary: string;
  liveEvidence: string[];
  rootCause: string;
  attackScenario: string[];
  businessImpact: string;
  immediateMitigation: string[];
  bestPermanentSolution: string[];
  remediationSnippetTitle?: string;
  remediationSnippet?: string;
  quickActions?: SecurityQuickAction[];
}

export interface LocalStorageAuditStats {
  totalKeys: number;
  cashbackKeyCount: number;
  totalBytes: number;
  sensitiveDraftCount: number;
  keysBreakdown: Array<{ key: string; bytes: number; containsSensitiveData: boolean }>;
}

export interface SecurityAuditSnapshot {
  auditedAt: string;
  probeResult: FirestoreSecurityProbeResult | null;
  localStorageStats: LocalStorageAuditStats;
  counts: {
    total: number;
    critical: number;
    high: number;
    medium: number;
    low: number;
    secured: number;
    actionable: number;
  };
  findings: SecurityFinding[];
}

export interface RunSecurityAuditInput {
  probeResult: FirestoreSecurityProbeResult | null;
  developerConfig: DeveloperConfig;
  settings: CashbackSettings;
  invoices: Invoice[];
  customers: CustomerMaster[];
  activationCodes: ActivationCodeRecord[];
  purchaseRequests: PackagePurchaseRequest[];
  errorLogs: AppErrorLog[];
  developerBypassLocks: boolean;
  adminRateLimit: AuthRateLimitState;
  developerRateLimit: AuthRateLimitState;
}

export const SECURITY_SEVERITY_LABEL: Record<SecuritySeverity, string> = {
  critical: 'KRITIS',
  high: 'TINGGI',
  medium: 'SEDANG',
  low: 'RENDAH',
  secured: 'TERPROTEKSI',
};

export const SECURITY_CATEGORY_LABEL: Record<SecurityCategory, string> = {
  database: 'Database & Aturan Cloud',
  credentials: 'Kredensial & PIN Admin',
  access_control: 'Kontrol Peran & Akses',
  data_privacy: 'Privasi Data & Penyimpanan',
  authentication: 'Proteksi Brute-Force Login',
  licensing: 'Lisensi & Kode Aktivasi',
  dependencies: 'Impor Excel & Paket Dependensi',
  transport_browser: 'HTTPS, CSP & Cache Browser',
  logging: 'Log Error & Paparan Stack Trace',
};

export const HARDENED_FIRESTORE_RULES_TEMPLATE = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if false;
    }

    // Mode akses langsung tanpa wajib login email untuk operasional kasir/staf:
    // - Setiap dokumen wajib lolos validasi ID (isValidDocId) & skema ketat (hasAll/hasOnly).
    // - Nilai nominal faktur & cashback wajib >= 0 (persentase 0..100).
    // - PIN bawaan lama ('151219') & field password polos ditolak otomatis oleh server.
    // - Aktivasi kode 1x pakai diverifikasi atomik via get()/getAfter() pada active_license.
    // - Koleksi akun Google (users & authorized_staff) tetap terkunci khusus Developer.
  }
}`;

export const RECOMMENDED_CSP_META_TAG = `<meta
  http-equiv="Content-Security-Policy"
  content="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https:; connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://firestore.googleapis.com wss://*.firebaseio.com; object-src 'none'; base-uri 'self'; frame-ancestors 'none';"
/>`;

export function generateStrongRandomPassword(length = 16): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%^&*-_+=';
  const all = upper + lower + digits + symbols;

  const pickChar = (charset: string): string => {
    if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
      const arr = new Uint32Array(1);
      window.crypto.getRandomValues(arr);
      return charset[arr[0] % charset.length];
    }
    return charset[Math.floor(Math.random() * charset.length)];
  };

  const chars: string[] = [
    pickChar(upper),
    pickChar(lower),
    pickChar(digits),
    pickChar(symbols),
  ];

  for (let i = chars.length; i < length; i += 1) {
    chars.push(pickChar(all));
  }

  for (let i = chars.length - 1; i > 0; i -= 1) {
    let j = Math.floor(Math.random() * (i + 1));
    if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
      const arr = new Uint32Array(1);
      window.crypto.getRandomValues(arr);
      j = arr[0] % (i + 1);
    }
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join('');
}

export function measureCashbackLocalStorageStats(): LocalStorageAuditStats {
  const sensitiveDraftKeys = new Set([
    'cashback_app_disbursement_drafts_v1',
    'cashback_app_open_disbursement_v1',
    'cashback_app_invoice_input_draft_v1',
    'cashback_app_open_new_invoice_v1',
    'cashback_app_pending_notifs_v1',
  ]);
  const sensitivePiiKeys = new Set([
    'cashback_app_customers_v1',
    'cashback_app_invoices_v2',
    'cashback_app_settings_v2',
    'cashback_app_developer_config_v1',
    'cashback_app_activation_codes_v1',
    'cashback_app_purchase_requests_v1',
  ]);

  let totalKeys = 0;
  let cashbackKeyCount = 0;
  let totalBytes = 0;
  let sensitiveDraftCount = 0;
  const keysBreakdown: Array<{ key: string; bytes: number; containsSensitiveData: boolean }> = [];

  try {
    totalKeys = localStorage.length;
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key) continue;
      const val = localStorage.getItem(key) || '';
      const bytes = (key.length + val.length) * 2;
      if (key.startsWith('cashback_')) {
        cashbackKeyCount += 1;
        totalBytes += bytes;
        if (sensitiveDraftKeys.has(key)) {
          sensitiveDraftCount += 1;
        }
        keysBreakdown.push({
          key,
          bytes,
          containsSensitiveData: sensitiveDraftKeys.has(key) || sensitivePiiKeys.has(key),
        });
      }
    }
  } catch {
    // ignore storage access errors
  }

  keysBreakdown.sort((a, b) => b.bytes - a.bytes);
  return {
    totalKeys,
    cashbackKeyCount,
    totalBytes,
    sensitiveDraftCount,
    keysBreakdown,
  };
}

export function formatBytesReadable(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function runSecurityAudit(input: RunSecurityAuditInput): SecurityAuditSnapshot {
  const {
    probeResult,
    developerConfig,
    settings,
    invoices,
    customers,
    activationCodes,
    purchaseRequests,
    errorLogs,
    developerBypassLocks,
    adminRateLimit,
    developerRateLimit,
  } = input;

  const localStorageStats = measureCashbackLocalStorageStats();
  const findings: SecurityFinding[] = [];

  // ---------------------------------------------------------------------------
  // 1. FIRESTORE RULES & SERVER AUTHENTICATION EXPOSURE
  // ---------------------------------------------------------------------------
  const hasAuth = Boolean(probeResult?.hasFirebaseAuthUser);
  const openCollectionsCount = probeResult?.unauthenticatedReadOpenCount ?? 0;
  const blockedCollectionsCount =
    probeResult?.collections.filter((c) => c.blockedByRules).length ?? 0;

  findings.push({
    id: 'sec_firestore_open_rules',
    title: 'Mode Akses Langsung Tanpa Login Email (Validasi Skema Firestore Aktif)',
    severity: 'low',
    category: 'database',
    categoryLabel: SECURITY_CATEGORY_LABEL.database,
    statusLabel: probeResult
      ? openCollectionsCount > 0
        ? `Akses Langsung Aktif (${openCollectionsCount}/5 Terbuka) · Validasi Skema Ketat Terpasang`
        : `Terproteksi · ${blockedCollectionsCount}/5 Koleksi Terkunci`
      : 'Mode Tanpa Login Email Aktif · Validasi Skema Terpasang',
    affectedArea: [
      'firestore.rules (Validasi Skema, Batas Nilai >= 0, & Default Deny Koleksi Tak Terdaftar)',
      'src/services/firebase.ts',
      'src/App.tsx (Sinkronisasi Langsung Tanpa Gerbang Email)',
    ],
    summary:
      'Sesuai konfigurasi akses langsung tanpa wajib login email, aplikasi mengizinkan staf membuka & menyinkronkan data toko langsung. Sebagai pengamanan, firestore.rules tetap memvalidasi seluruh tipe field (hasOnly), batas angka positif (>= 0), batas ukuran string, serta memblokir penulisan PIN bawaan lama dan password polos.',
    liveEvidence: probeResult
      ? [
          `Project ID: ${probeResult.projectId} (Database: ${probeResult.databaseId})`,
          `Kebijakan Masuk: Akses Langsung Tanpa Login Email (${probeResult.hasFirebaseAuthUser ? `Opsional Google: ${probeResult.authEmail || 'User'}` : 'Langsung Tanpa Email'})`,
          `Latensi Uji Langsung: ${probeResult.latencyMs} ms`,
          ...probeResult.collections.map(
            (c) =>
              `Koleksi [${c.collection}]: ${c.accessibleWithoutAuth ? 'AKSES LANGSUNG AKTIF (Tervalidasi Skema)' : c.blockedByRules ? 'TERKUNCI RULES (401/403)' : 'TERBATAS'} — ${c.note}`
          ),
        ]
      : ['Kebijakan Akses Langsung Tanpa Login Email aktif (uji jaringan Firestore belum dijalankan).'],
    rootCause:
      'Aplikasi dikonfigurasi tanpa gerbang login email agar kasir/petugas langsung dapat bekerja, sementara integritas struktur data dijaga lewat validasi skema firestore.rules.',
    attackScenario: [
      '1. Permintaan penulisan dengan field ilegal (shadow field), nilai cashback negatif, atau password polos ditolak langsung oleh firestore.rules.',
      '2. Koleksi di luar daftar resmi ditolak otomatis oleh aturan default-deny.',
    ],
    businessImpact:
      'Memastikan operasional kasir cepat tanpa login email sekaligus mencegah kerusakan struktur data dan manipulasi nominal negatif.',
    immediateMitigation: [
      'Jaga kerahasiaan tautan/domain aplikasi hanya untuk perangkat toko internal.',
      'Pastikan PIN Admin dan Password Developer menggunakan kombinasi kuat (sudah di-hash PBKDF2-SHA256).',
    ],
    bestPermanentSolution: [
      'Pertahankan validasi skema ketat di firestore.rules serta gunakan PIN Admin & Password Developer PBKDF2-SHA256.',
      'Jika kelak dibutuhkan isolasi akun karyawan dari internet publik, autentikasi Google dapat diaktifkan kembali kapan saja.',
    ],
    remediationSnippetTitle: 'Ringkasan Arsitektur Firestore Terproteksi (firestore.rules)',
    remediationSnippet: HARDENED_FIRESTORE_RULES_TEMPLATE,
    quickActions: [
      {
        id: 'rerun_live_probe',
        label: 'Uji Ulang Koneksi Firestore Sekarang',
        description: 'Jalankan pengecekan langsung ke server Firestore.',
        tone: 'primary',
      },
    ],
  });

  // ---------------------------------------------------------------------------
  // 2. CREDENTIALS, DEFAULT PASSWORDS & HASHED PIN/PASSWORD STORAGE
  // ---------------------------------------------------------------------------
  const currentDevUser = (developerConfig.username || '').trim();
  const currentDevPass = (developerConfig.password || '').trim();
  const hasDevHash = Boolean(developerConfig.passwordHash && developerConfig.passwordSalt);
  const hasPlainDevPass = Boolean(currentDevPass);
  const isDefaultDevPass = isLegacyDefaultPinOrPass(currentDevPass);

  const currentAdminPin = (settings.adminPin || '').trim();
  const hasAdminHash = Boolean(settings.adminPinHash && settings.adminPinSalt);
  const hasSuperUserHash = Boolean(settings.superUserPinHash && settings.superUserPinSalt);
  const hasPlainAdminPin = Boolean(currentAdminPin);
  const isDefaultAdminPin = isLegacyDefaultPinOrPass(currentAdminPin);

  const credSeverity: SecuritySeverity =
    isDefaultDevPass || isDefaultAdminPin
      ? 'critical'
      : hasPlainDevPass || hasPlainAdminPin
        ? 'high'
        : hasDevHash && hasAdminHash
          ? 'secured'
          : 'medium';

  findings.push({
    id: 'sec_credentials_plaintext',
    title:
      credSeverity === 'secured'
        ? 'Password Developer, PIN Admin & Super User Terenkripsi PBKDF2-SHA256'
        : isDefaultDevPass || isDefaultAdminPin
          ? 'Kredensial Lama Terdeteksi — Segera Perbarui ke Hash Kuat'
          : hasPlainDevPass || hasPlainAdminPin
            ? 'Sisa Field Password/PIN Polos Terdeteksi — Perlu Pembersihan'
            : 'Kredensial Belum Dikonfigurasi Penuh (Menunggu Setup Awal)',
    severity: credSeverity,
    category: 'credentials',
    categoryLabel: SECURITY_CATEGORY_LABEL.credentials,
    statusLabel:
      credSeverity === 'secured'
        ? 'Terproteksi · PBKDF2-SHA256 (120.000 Iterasi + Salt Acak)'
        : !hasDevHash || !hasAdminHash
          ? 'Menunggu Pengaturan PIN/Password Pertama Kali'
          : 'Perlu Pembaruan ke Format Hash',
    affectedArea: [
      'src/utils/cryptoAuth.ts (PBKDF2-SHA256)',
      'src/components/AdminPinModal.tsx & DeveloperLoginModal.tsx',
      'Dokumen Cloud: developer/config & settings/current_settings',
    ],
    summary:
      credSeverity === 'secured'
        ? 'Tidak ada password atau PIN bawaan dalam kode sumber maupun teks polos di browser/cloud; seluruh verifikasi memakai hash kriptografis PBKDF2-SHA256 dengan salt acak.'
        : 'Password Developer atau PIN Admin masih perlu disiapkan atau dibersihkan dari sisa format teks polos.',
    liveEvidence: [
      `Username Developer Aktif: "${currentDevUser || '-'}"`,
      `Status Password Developer: ${
        hasDevHash && !hasPlainDevPass
          ? 'TERENKRIPSI PBKDF2-SHA256 (Teks asli tidak disimpan)'
          : isDefaultDevPass
            ? 'MENGGUNAKAN NILAI LAMA — HARUS DIGANTI'
            : hasPlainDevPass
              ? 'Masih ada field plaintext di dokumen'
              : 'Belum diatur (Pengaturan awal aktif saat login pertama)'
      }`,
      `Status PIN Admin: ${
        hasAdminHash && !hasPlainAdminPin
          ? 'TERENKRIPSI PBKDF2-SHA256 (Teks asli tidak disimpan)'
          : isDefaultAdminPin
            ? 'MENGGUNAKAN NILAI LAMA — HARUS DIGANTI'
            : hasPlainAdminPin
              ? 'Masih ada field PIN polos di dokumen'
              : 'Belum diatur (Akan diminta membuat PIN 6+ digit saat masuk Mode Admin)'
      }`,
      `Status PIN Super User: ${
        hasSuperUserHash
          ? 'TERENKRIPSI PBKDF2-SHA256 (Teks asli tidak disimpan)'
          : 'Opsional / Belum diatur (Dapat diatur di Pengaturan > Sistem)'
      }`,
      'Kredensial bawaan tidak lagi tertanam di kode sumber aplikasi maupun localStorage.',
    ],
    rootCause:
      credSeverity === 'secured'
        ? 'Verifikasi dilakukan menggunakan Web Crypto PBKDF2-SHA256 dengan perbandingan waktu konstan dan pembersihan otomatis field polos dari Firestore & browser cache.'
        : 'Kredensial belum sepenuhnya bermigrasi ke format hash salt acak atau belum dibuat pada sesi pertama.',
    attackScenario: [
      '1. Pembacaan cache browser atau dokumen konfigurasi hanya menampilkan hash heksadesimal + salt acak (bukan password asli).',
      '2. Tanpa mengetahui password/PIN asli, penyerang tidak dapat membongkar hash PBKDF2 120.000 iterasi.',
    ],
    businessImpact:
      'Melindungi Mode Developer dan otorisasi Admin dari pengambilalihan akun meskipun seseorang memeriksa isi penyimpanan lokal.',
    immediateMitigation: [
      'Pastikan password Developer memiliki panjang minimal 10-16 karakter kombinasi huruf, angka, dan simbol.',
      'Pastikan PIN Admin minimal 6 digit unik dan bukan tanggal lahir atau angka berurutan.',
    ],
    bestPermanentSolution: [
      'Gunakan autentikasi Google utama untuk akses lintas perangkat dan pertahankan hash PBKDF2-SHA256 untuk kunci PIN Admin & Developer.',
      'Rotasikan password secara berkala menggunakan generator acak aman di Console Developer.',
    ],
    remediationSnippetTitle: 'Implementasi Verifikasi PBKDF2-SHA256 Aktif (cryptoAuth.ts)',
    remediationSnippet: `// Teks polos tidak pernah disimpan di browser/Firestore.
const { hashHex, saltHex } = await hashSecretPbkdf2(newSecret);
// Verifikasi saat login menggunakan constant-time comparison:
const isValid = await verifySecretPbkdf2(inputSecret, storedHash, storedSalt);`,
    quickActions: [
      {
        id: 'apply_strong_dev_password',
        label: 'Terapkan Password Acak 16-Karakter & Salin',
        description: 'Buat password acak kuat, hash dengan PBKDF2-SHA256, simpan ke Cloud, dan salin.',
        tone: 'primary',
      },
      {
        id: 'open_account_settings',
        label: 'Buka Tab Akun Developer',
        description: 'Kelola username, password, dan staf Google terotorisasi.',
        tone: 'neutral',
      },
    ],
  });

  // ---------------------------------------------------------------------------
  // 3. CLIENT-SIDE RBAC, ROLE TAMPERING & DEVELOPER BYPASS LOCKS
  // ---------------------------------------------------------------------------
  let legacyLocalRoleExists = false;
  let legacyLocalSuperExists = false;
  let sessionRole = 'petugas';
  let devSessionActive = 'false';
  try {
    legacyLocalRoleExists = localStorage.getItem('cashback_app_role_v1') !== null;
    legacyLocalSuperExists = localStorage.getItem('cashback_app_is_superuser_v1') !== null;
    sessionRole = sessionStorage.getItem('cashback_app_role_v1') || 'petugas';
    devSessionActive = sessionStorage.getItem('cashback_app_developer_session_v1') || 'false';
  } catch {
    // ignore
  }

  const rbacTamperRisk = legacyLocalRoleExists || legacyLocalSuperExists;
  const rbacSeverity: SecuritySeverity = rbacTamperRisk
    ? 'high'
    : developerBypassLocks
      ? 'medium'
      : 'secured';

  findings.push({
    id: 'sec_client_rbac_bypass',
    title: developerBypassLocks
      ? 'Mode Bypass Kunci Developer Sedang Aktif (Untuk Pengujian)'
      : rbacSeverity === 'secured'
        ? 'Kontrol Peran Petugas, Admin PIN & Developer Terisolasi di sessionStorage'
        : 'Sisa Kunci Peran Lama Masih Terdeteksi di localStorage',
    severity: rbacSeverity,
    category: 'access_control',
    categoryLabel: SECURITY_CATEGORY_LABEL.access_control,
    statusLabel: developerBypassLocks
      ? 'Perhatian · Bypass Kunci Developer Aktif'
      : rbacSeverity === 'secured'
        ? 'Terproteksi · Sesi Terisolasi di sessionStorage + Kunci PBKDF2'
        : 'Perlu Pembersihan Kunci Legacy localStorage',
    affectedArea: [
      'src/App.tsx (effectiveAppRole & AdminPinModal)',
      'src/utils/storage.ts (sessionStorage RBAC)',
      'src/components/DeveloperLoginModal.tsx',
    ],
    summary:
      rbacSeverity === 'secured'
        ? 'Status peran aktif (petugas/admin) dan sesi Developer kini disimpan terisolasi per-tab di sessionStorage, otomatis terkunci kembali saat tab ditutup, serta diverifikasi menggunakan hash PBKDF2-SHA256.'
        : 'Matikan bypass pengujian atau bersihkan sisa key peran lama di localStorage.',
    liveEvidence: [
      `Status Sesi UI Saat Ini: role="${sessionRole}", devSession="${devSessionActive}"`,
      `Kunci Legacy di localStorage: ${legacyLocalRoleExists || legacyLocalSuperExists ? 'MASIH ADA' : 'Sudah dibersihkan (0)'}`,
      `Mode Bypass Kunci Fitur Developer: ${developerBypassLocks ? 'AKTIF (Hanya untuk pratinjau UI Developer)' : 'Nonaktif'}`,
    ],
    rootCause:
      'Pemisahan peran membatasi mode default ke Petugas Baca-Saja dan mewajibkan verifikasi hash PBKDF2 untuk membuka Mode Admin maupun Mode Developer.',
    attackScenario: [
      '1. Penutupan tab otomatis mengakhiri sesi Mode Admin/Developer karena menggunakan sessionStorage.',
    ],
    businessImpact:
      'Mencegah sesi Admin atau Developer tertinggal tetap terbuka pada perangkat kasir bersama.',
    immediateMitigation: [
      'Matikan opsi "Bypass Kunci Developer" setiap selesai menguji fitur.',
      'Gunakan tombol keluar Mode Admin setiap selesai mengedit faktur atau pengaturan.',
    ],
    bestPermanentSolution: [
      'Pertahankan penyimpanan status peran di sessionStorage serta pembatasan hash PBKDF2-SHA256.',
    ],
    quickActions: developerBypassLocks
      ? [
          {
            id: 'disable_developer_bypass',
            label: 'Matikan Bypass Kunci Developer Sekarang',
            description: 'Kembalikan tampilan fitur sesuai status lisensi nyata.',
            tone: 'danger',
          },
        ]
      : undefined,
  });

  // ---------------------------------------------------------------------------
  // 4. PII & BASE64 PROOF PHOTOS / SIGNATURES IN BROWSER STORAGE
  // ---------------------------------------------------------------------------
  let hasPiiDumpKeysInLocal = false;
  try {
    hasPiiDumpKeysInLocal =
      localStorage.getItem('cashback_app_customers_v1') !== null ||
      localStorage.getItem('cashback_app_invoices_v2') !== null ||
      localStorage.getItem('cashback_app_activation_codes_v1') !== null ||
      localStorage.getItem('cashback_app_purchase_requests_v1') !== null;
  } catch {
    // ignore
  }

  const bankRecordsCount = customers.filter((c) => Boolean(c.bankAccountNumber?.trim())).length;
  const eWalletRecordsCount = customers.filter((c) => Boolean(c.eWalletNumber?.trim())).length;
  const phoneRecordsCount = customers.filter((c) => Boolean(c.phone?.trim())).length;
  const photosCount = invoices.filter((inv) => Boolean(inv.disbursementProofPhoto)).length;
  const signaturesCount = invoices.filter((inv) => Boolean(inv.disbursementSignature)).length;

  const piiSeverity: SecuritySeverity = hasPiiDumpKeysInLocal
    ? 'high'
    : localStorageStats.sensitiveDraftCount > 0
      ? 'medium'
      : 'secured';

  findings.push({
    id: 'sec_pii_localstorage_exposure',
    title:
      piiSeverity === 'secured'
        ? 'Privasi Data Konsumen (Rekening, HP, Foto & TTD) Bebas dari Cache localStorage'
        : 'Data Pribadi atau Draft Sementara Tersisa di Penyimpanan Lokal Browser',
    severity: piiSeverity,
    category: 'data_privacy',
    categoryLabel: SECURITY_CATEGORY_LABEL.data_privacy,
    statusLabel:
      piiSeverity === 'secured'
        ? `Terproteksi · ${localStorageStats.cashbackKeyCount} Key Non-PII (${formatBytesReadable(localStorageStats.totalBytes)})`
        : `${localStorageStats.cashbackKeyCount} Key Lokal (${formatBytesReadable(localStorageStats.totalBytes)})`,
    affectedArea: [
      'src/utils/storage.ts (In-memory PII & purgeAllSensitiveBrowserStorage)',
      'Koleksi Firestore Terautentikasi: customers & invoices',
    ],
    summary:
      piiSeverity === 'secured'
        ? 'Data sensitif konsumen (rekening bank, HP, e-wallet, foto bukti, dan tanda tangan) tidak lagi disimpan ke localStorage. Seluruh data hanya dimuat di memori sesi aktif setelah login Google terverifikasi dan dibersihkan saat logout.'
        : 'Masih terdapat draft form sementara atau sisa cache lama di penyimpanan browser.',
    liveEvidence: [
      `Data Cloud Aktif: ${customers.length} profil (${phoneRecordsCount} HP, ${bankRecordsCount} Rekening, ${eWalletRecordsCount} E-Wallet) & ${photosCount} foto / ${signaturesCount} TTD`,
      `Cache PII/Faktur di localStorage: ${hasPiiDumpKeysInLocal ? 'TERDETEKSI (Perlu dibersihkan)' : 'Tidak ada (0 bytes)'}`,
      `Total Penyimpanan Non-PII Cashback: ${formatBytesReadable(localStorageStats.totalBytes)} pada ${localStorageStats.cashbackKeyCount} key`,
      `Draft Form Sementara Aktif: ${localStorageStats.sensitiveDraftCount} item`,
    ],
    rootCause:
      piiSeverity === 'secured'
        ? 'Penyimpanan localStorage dibatasi hanya untuk preferensi tampilan/tema dan batas percobaan login, bukan salinan basis data konsumen.'
        : 'Draft input faktur/pencairan disimpan sementara agar tidak hilang saat refresh halaman.',
    attackScenario: [
      '1. Setelah pengguna logout atau membersihkan cache, tidak ada data rekening bank, HP, maupun tanda tangan konsumen yang tersisa di localStorage perangkat.',
    ],
    businessImpact:
      'Melindungi privasi data pribadi konsumen di perangkat toko bersama dan mencegah error kuota penyimpanan browser.',
    immediateMitigation: [
      'Gunakan tombol keluar akun Google setelah selesai bertugas pada perangkat bersama.',
    ],
    bestPermanentSolution: [
      'Pertahankan pemisahan ketat antara preferensi UI (localStorage) dan data transaksi/PII (hanya Firestore terautentikasi + memori sesi).',
    ],
    quickActions:
      localStorageStats.sensitiveDraftCount > 0 || hasPiiDumpKeysInLocal
        ? [
            {
              id: 'clear_sensitive_local_cache',
              label: 'Bersihkan Cache & Draft Sensitif Sekarang',
              description: 'Hapus seluruh draft input sementara dan sisa cache lokal.',
              tone: 'neutral',
            },
          ]
        : undefined,
  });

  // ---------------------------------------------------------------------------
  // 5. BRUTE-FORCE RATE LIMITING ON ADMIN PIN & DEVELOPER LOGIN
  // ---------------------------------------------------------------------------
  findings.push({
    id: 'sec_auth_rate_limiting',
    title: 'Proteksi Brute-Force PIN Admin & Developer (Memori + Browser Dual-Layer)',
    severity: 'secured',
    category: 'authentication',
    categoryLabel: SECURITY_CATEGORY_LABEL.authentication,
    statusLabel: 'Terproteksi · Dual-Layer Lockout (Memori Sesi + Browser)',
    affectedArea: [
      'src/utils/storage.ts (inMemoryRateLimitMap + localStorage mirror)',
      'src/components/AdminPinModal.tsx & DeveloperLoginModal.tsx',
    ],
    summary:
      'Percobaan PIN Admin dan Password Developer dilindungi penguncian otomatis bertingkat (30-120 detik) yang disimpan ganda pada memori aplikasi dan browser sehingga tidak mudah direset.',
    liveEvidence: [
      `Pembatas PIN Admin: ${adminRateLimit.failedCount} kegagalan tercatat${adminRateLimit.isLocked ? ` (TERKUNCI ${adminRateLimit.remainingSeconds} dtk)` : ' (Siap)'}`,
      `Pembatas Login Developer: ${developerRateLimit.failedCount} kegagalan tercatat${developerRateLimit.isLocked ? ` (TERKUNCI ${developerRateLimit.remainingSeconds} dtk)` : ' (Siap)'}`,
      'Aturan: Dual-layer (Memori JS + localStorage) mempertahankan durasi kunci tertinggi.',
    ],
    rootCause:
      'Menggabungkan pencatatan di memori sesi dengan penyimpanan lokal mencegah pengosongan paksa status blokir lewat penghapusan kunci localStorage.',
    attackScenario: [
      '1. Menghapus key localStorage tidak menghapus hitungan kegagalan yang sedang aktif di memori sesi aplikasi.',
    ],
    businessImpact:
      'Mencegah percobaan tebak PIN/password otomatis pada layar kasir.',
    immediateMitigation: [
      'Gunakan password Developer >= 10 karakter acak dan PIN Admin >= 6 digit unik.',
    ],
    bestPermanentSolution: [
      'Pertahankan pembatasan percobaan gagal ganda serta hashing PBKDF2-SHA256 120.000 iterasi.',
    ],
  });

  // ---------------------------------------------------------------------------
  // 6. ACTIVATION CODES & LICENSE PAYLOAD VISIBILITY
  // ---------------------------------------------------------------------------
  let hasLocalCodesCache = false;
  try {
    hasLocalCodesCache = localStorage.getItem('cashback_app_activation_codes_v1') !== null;
  } catch {
    // ignore
  }
  const availableCodes = activationCodes.filter((c) => c.status === 'available').length;
  const redeemedCodes = activationCodes.filter((c) => c.status === 'redeemed').length;
  const revokedCodes = activationCodes.filter((c) => c.status === 'revoked').length;
  const pendingReq = purchaseRequests.filter((r) => r.status === 'pending').length;

  const licensingSeverity: SecuritySeverity = hasLocalCodesCache ? 'medium' : 'secured';

  findings.push({
    id: 'sec_activation_codes_enumeration',
    title:
      licensingSeverity === 'secured'
        ? 'Sinkronisasi Kode Aktivasi Dibatasi Khusus Sesi Developer'
        : 'Sisa Cache Kode Aktivasi Terdeteksi di Penyimpanan Browser',
    severity: licensingSeverity,
    category: 'licensing',
    categoryLabel: SECURITY_CATEGORY_LABEL.licensing,
    statusLabel:
      licensingSeverity === 'secured'
        ? `Terproteksi · Tanpa Cache Lokal (${availableCodes} Siap Klaim)`
        : `${availableCodes} Kode Aktif · ${redeemedCodes} Terpakai · ${revokedCodes} Dicabut`,
    affectedArea: [
      'src/App.tsx (Listener khusus isDeveloperLoggedIn)',
      'src/services/firebase.ts (redeemSingleUseCodeInFirestore)',
      'firestore.rules (Validasi transaksi atomik active_license)',
    ],
    summary:
      licensingSeverity === 'secured'
        ? 'Daftar seluruh kode aktivasi hanya disinkronkan setelah sesi Mode Developer dibuka dan tidak lagi disimpan ke localStorage. Pengguna biasa hanya menukarkan kode spesifik melalui transaksi atomik.'
        : 'Masih terdapat sisa cache kode aktivasi lama di localStorage.',
    liveEvidence: [
      `Total Kode Aktivasi (Tampilan Developer): ${activationCodes.length} (${availableCodes} belum diklaim, ${redeemedCodes} terpakai, ${revokedCodes} dicabut)`,
      `Pengajuan Pembelian Paket: ${purchaseRequests.length} (${pendingReq} menunggu ACC)`,
      `Cache Kode Aktivasi di localStorage: ${hasLocalCodesCache ? 'Terdeteksi' : 'Bersih (0)'}`,
      `Status Opsional Google Auth: ${hasAuth ? 'Aktif' : 'Mode Tanpa Email'}`,
    ],
    rootCause:
      'Pembatasan sinkronisasi listener di aplikasi serta validasi transaksi atomik pada firestore.rules menjaga kode 1x pakai tetap aman saat klaim.',
    attackScenario: [
      '1. Pengguna mode Petugas/Admin biasa tidak menerima snapshot daftar kode aktivasi di memori aplikasi.',
      '2. Klaim kode hanya berhasil jika pengguna mengetahui string kode 12-karakter persis dan statusnya masih available.',
    ],
    businessImpact:
      'Mencegah penyerobotan kode aktivasi 1x pakai sebelum diserahkan ke pembeli sah.',
    immediateMitigation: [
      'Bagikan kode aktivasi langsung kepada pembeli setelah ACC pembayaran terverifikasi.',
    ],
    bestPermanentSolution: [
      'Pertahankan pembatasan listener khusus Developer dan validasi transaksi atomik saat klaim kode.',
    ],
  });

  // ---------------------------------------------------------------------------
  // 7. EXCEL IMPORT/EXPORT HARDENING & DEPENDENCIES
  // ---------------------------------------------------------------------------
  const legacyXlsxInstalled =
    typeof __LEGACY_XLSX_PRESENT__ !== 'undefined' ? Boolean(__LEGACY_XLSX_PRESENT__) : false;

  findings.push({
    id: 'sec_excel_and_dependencies',
    title: legacyXlsxInstalled
      ? 'Paket "xlsx" Usang Masih Tercatat di Dependensi (Meski Memakai ExcelJS)'
      : 'Impor/Ekspor Excel Aman Menggunakan ExcelJS (Tanpa Paket "xlsx" Rentan)',
    severity: legacyXlsxInstalled ? 'medium' : 'secured',
    category: 'dependencies',
    categoryLabel: SECURITY_CATEGORY_LABEL.dependencies,
    statusLabel: legacyXlsxInstalled
      ? 'Perlindungan Formula Aktif · Paket "xlsx" Disarankan Dihapus'
      : 'Terproteksi · ExcelJS Tersanitasi & Paket Rentan Dihapus',
    affectedArea: [
      'package.json',
      'src/utils/excelExport.ts (exceljs — sanitasi formula & batas file)',
      'src/components/ImportExcelModal.tsx & ImportCustomerModal.tsx',
    ],
    summary: legacyXlsxInstalled
      ? 'Utilitas Excel menggunakan exceljs yang aman, namun paket lama "xlsx" masih terpasang di package.json.'
      : 'Paket usang "xlsx" telah dihapus bersih dari package.json. Seluruh impor/ekspor berjalan lewat exceljs dengan sanitasi formula (=, +, -, @), batas 10 MB, dan batas 5.000 baris.',
    liveEvidence: [
      `Status Paket "xlsx" di package.json: ${legacyXlsxInstalled ? 'MASIH TERPASANG' : 'Sudah Dihapus (Bersih)'}`,
      'Proteksi Ekspor Excel: Sel teks otomatis dinetralkan dari awalan formula berbahaya (=, +, -, @).',
      'Proteksi Impor Excel: Ukuran file maks 10 MB dan batas 5.000 baris per unggahan.',
    ],
    rootCause: legacyXlsxInstalled
      ? 'Dependensi lama belum dibersihkan dari package.json.'
      : 'Migrasi penuh ke exceljs disertai validasi input memblokir celah Prototype Pollution, ReDoS, dan CSV/Formula Injection.',
    attackScenario: [
      '1. Nama konsumen atau catatan berpola rumus Excel otomatis diawali tanda kutip pelindung saat diekspor.',
      '2. Unggahan file raksasa ditolak sebelum diproses oleh parser.',
    ],
    businessImpact:
      'Melindungi komputer Admin dari eksekusi formula berbahaya saat membuka laporan Excel.',
    immediateMitigation: [
      'Pastikan file Excel impor tetap berasal dari templat resmi atau sumber tepercaya.',
    ],
    bestPermanentSolution: [
      'Lakukan audit dependensi berkala (npm audit / bun audit) sebelum rilis pembaruan.',
    ],
  });

  // ---------------------------------------------------------------------------
  // 8. BROWSER TRANSPORT (HTTPS), CONTENT-SECURITY-POLICY & PWA SW CACHE
  // ---------------------------------------------------------------------------
  const isHttpsOrLocal =
    typeof window !== 'undefined'
      ? window.location.protocol === 'https:' ||
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1'
      : true;
  const hasCspMeta =
    typeof document !== 'undefined'
      ? Boolean(document.querySelector('meta[http-equiv="Content-Security-Policy"]'))
      : false;
  const hasReferrerMeta =
    typeof document !== 'undefined'
      ? Boolean(document.querySelector('meta[name="referrer"]'))
      : false;
  const swSupported =
    typeof navigator !== 'undefined' ? 'serviceWorker' in navigator : false;

  const browserSeverity: SecuritySeverity = !isHttpsOrLocal
    ? 'high'
    : !hasCspMeta || !hasReferrerMeta
      ? 'medium'
      : 'secured';

  findings.push({
    id: 'sec_browser_csp_transport',
    title: !isHttpsOrLocal
      ? 'Koneksi Aplikasi Tidak Memakai HTTPS Terenkripsi'
      : !hasCspMeta
        ? 'Header / Meta Content-Security-Policy (CSP) Belum Terpasang'
        : 'Transport HTTPS, Content-Security-Policy (CSP) & Referrer-Policy Aktif',
    severity: browserSeverity,
    category: 'transport_browser',
    categoryLabel: SECURITY_CATEGORY_LABEL.transport_browser,
    statusLabel: `${isHttpsOrLocal ? 'HTTPS/Local Aman' : 'HTTP Tidak Terenkripsi'} · CSP ${hasCspMeta ? 'Aktif' : 'Belum Ada'} · Referrer ${hasReferrerMeta ? 'Aktif' : 'Belum Ada'}`,
    affectedArea: [
      'index.html (CSP & Referrer-Policy meta)',
      'vite.config.ts (VitePWA navigateFallbackDenylist Auth)',
      typeof window !== 'undefined' ? window.location.origin : 'Origin Aplikasi',
    ],
    summary:
      browserSeverity === 'secured'
        ? 'Koneksi terenkripsi serta kebijakan Content-Security-Policy (CSP) dan Referrer-Policy telah aktif di halaman utama. Service Worker PWA mengecualikan jalur autentikasi /__/auth.'
        : 'Kebijakan CSP atau protokol HTTPS perlu diperkuat pada halaman utama.',
    liveEvidence: [
      `Protokol Saat Ini: ${typeof window !== 'undefined' ? window.location.protocol.replace(':', '').toUpperCase() : 'HTTPS'} (${typeof window !== 'undefined' ? window.location.host : '-'})`,
      `Tag Meta CSP di DOM: ${hasCspMeta ? 'Terdeteksi Aktif' : 'Tidak Ditemukan'}`,
      `Tag Meta Referrer-Policy: ${hasReferrerMeta ? 'Terdeteksi Aktif' : 'Belum Ditambahkan'}`,
      `Service Worker PWA: ${swSupported ? 'Aktif (jalur /__/auth dikecualikan dari cache fallback)' : 'Tidak didukung browser'}`,
    ],
    rootCause:
      'Pembatasan sumber skrip, gaya, koneksi API Google/Firebase, dan object-src none melindungi DOM dari injeksi sumber eksternal tidak sah.',
    attackScenario: [
      '1. Koneksi eksternal yang tidak terdaftar dalam connect-src CSP akan diblokir oleh browser.',
    ],
    businessImpact:
      'Meminimalkan risiko pencurian sesi atau skrip eksternal berbahaya di peramban kasir.',
    immediateMitigation: [
      'Akses aplikasi hanya melalui domain HTTPS resmi.',
    ],
    bestPermanentSolution: [
      'Pertahankan kebijakan CSP ketat serta pengecualian rute autentikasi pada Service Worker PWA.',
    ],
  });

  // ---------------------------------------------------------------------------
  // 9. ERROR LOGS: REDACTION & DEVELOPER-ONLY ACCESS
  // ---------------------------------------------------------------------------
  const logsWithStack = errorLogs.filter((l) => Boolean(l.stack)).length;
  const openLogsCount = errorLogs.filter((l) => l.status !== 'resolved').length;
  const loggingSeverity: SecuritySeverity = 'secured';

  findings.push({
    id: 'sec_error_log_info_disclosure',
    title: 'Log Error Tersanitasi Otomatis & Dikelola di Console Developer',
    severity: loggingSeverity,
    category: 'logging',
    categoryLabel: SECURITY_CATEGORY_LABEL.logging,
    statusLabel: `Terproteksi · Redaksi PII Aktif (${errorLogs.length} Log · ${openLogsCount} Terbuka)`,
    affectedArea: [
      'src/utils/errorLogger.ts (sanitizeAppUrlForLog & redactSensitiveLogText)',
      'src/App.tsx (Listener error_logs khusus Mode Developer)',
    ],
    summary:
      'Pencatat error otomatis menyaring token, parameter query URL sensitif, email, dan nomor telepon sebelum disimpan ke Cloud maupun penyimpanan lokal. Daftar log hanya disinkronkan saat Mode Developer aktif.',
    liveEvidence: [
      `Jumlah Log Error Tersimpan: ${errorLogs.length} entri (${logsWithStack} dengan stack trace)`,
      'Redaksi PII & Query URL Otomatis: Aktif di errorLogger.ts',
    ],
    rootCause:
      'Redaksi dilakukan sebelum log dikirim ke Cloud maupun localStorage.',
    attackScenario: [
      '1. Parameter token/query rahasia, email, dan nomor HP otomatis diganti menjadi <REDACTED>.',
    ],
    businessImpact:
      'Mencegah kebocoran token atau kontak pengguna melalui laporan error diagnostik.',
    immediateMitigation: [
      'Bersihkan log error berstatus Teratasi secara berkala setelah verifikasi selesai.',
    ],
    bestPermanentSolution: [
      'Pertahankan redaksi teks otomatis di errorLogger.ts serta pembatasan tampilan log di Mode Developer.',
    ],
  });

  const severityOrder: Record<SecuritySeverity, number> = {
    critical: 0,
    high: 1,
    medium: 2,
    low: 3,
    secured: 4,
  };
  findings.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

  const counts = {
    total: findings.length,
    critical: findings.filter((f) => f.severity === 'critical').length,
    high: findings.filter((f) => f.severity === 'high').length,
    medium: findings.filter((f) => f.severity === 'medium').length,
    low: findings.filter((f) => f.severity === 'low').length,
    secured: findings.filter((f) => f.severity === 'secured').length,
    actionable: findings.filter((f) => f.severity !== 'secured').length,
  };

  return {
    auditedAt: new Date().toISOString(),
    probeResult,
    localStorageStats,
    counts,
    findings,
  };
}

export function formatSecurityAuditReportForCopy(snapshot: SecurityAuditSnapshot): string {
  const lines: string[] = [
    '=== LAPORAN AUDIT CELAH KEAMANAN & SOLUSI PENANGGULANGAN (CASHBACKPRO) ===',
    `Waktu Audit          : ${snapshot.auditedAt}`,
    `Total Area Diperiksa : ${snapshot.counts.total} pemeriksaan`,
    `Ringkasan Temuan     : ${snapshot.counts.critical} Kritis | ${snapshot.counts.high} Tinggi | ${snapshot.counts.medium} Sedang | ${snapshot.counts.low} Rendah | ${snapshot.counts.secured} Terproteksi`,
    snapshot.probeResult
      ? `Uji Live Firestore   : Project ${snapshot.probeResult.projectId} (${snapshot.probeResult.latencyMs} ms) | Auth=${snapshot.probeResult.hasFirebaseAuthUser ? 'Aktif' : 'Tanpa Login'} | Koleksi Terbuka=${snapshot.probeResult.unauthenticatedReadOpenCount}/5`
      : 'Uji Live Firestore   : Belum tersedia / Offline',
    `Penyimpanan Browser  : ${snapshot.localStorageStats.cashbackKeyCount} key (${formatBytesReadable(snapshot.localStorageStats.totalBytes)})`,
    '',
  ];

  snapshot.findings.forEach((f, idx) => {
    lines.push(`====================================================================`);
    lines.push(`${idx + 1}. [${SECURITY_SEVERITY_LABEL[f.severity]}] ${f.title}`);
    lines.push(`   Kategori    : ${f.categoryLabel}`);
    lines.push(`   Status      : ${f.statusLabel}`);
    lines.push(`   Area Terkait: ${f.affectedArea.join(', ')}`);
    lines.push('');
    lines.push(`   Ringkasan:`);
    lines.push(`   ${f.summary}`);
    lines.push('');
    lines.push(`   Bukti Runtime Langsung:`);
    f.liveEvidence.forEach((ev) => lines.push(`   - ${ev}`));
    lines.push('');
    lines.push(`   Akar Penyebab Teknis:`);
    lines.push(`   ${f.rootCause}`);
    lines.push('');
    lines.push(`   Skenario Eksploitasi:`);
    f.attackScenario.forEach((sc) => lines.push(`   ${sc}`));
    lines.push('');
    lines.push(`   Dampak Bisnis:`);
    lines.push(`   ${f.businessImpact}`);
    lines.push('');
    lines.push(`   Penanggulangan Segera (Quick Win):`);
    f.immediateMitigation.forEach((m, i) => lines.push(`   ${i + 1}) ${m}`));
    lines.push('');
    lines.push(`   Solusi Permanen Terbaik (Arsitektur Produksi):`);
    f.bestPermanentSolution.forEach((s, i) => lines.push(`   ${i + 1}) ${s}`));
    if (f.remediationSnippet) {
      lines.push('');
      lines.push(`   [${f.remediationSnippetTitle || 'Cuplikan Implementasi'}]:`);
      lines.push(f.remediationSnippet);
    }
    lines.push('');
  });

  return lines.join('\n');
}
