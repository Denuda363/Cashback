import { initializeApp, getApps } from 'firebase/app';
import { 
  getAuth, 
  signInWithPopup, 
  signOut, 
  onAuthStateChanged, 
  GoogleAuthProvider, 
  User 
} from 'firebase/auth';
import { 
  initializeFirestore,
  getFirestore, 
  persistentLocalCache,
  persistentMultipleTabManager,
  collection, 
  doc, 
  setDoc, 
  deleteDoc, 
  getDoc, 
  getDocs, 
  onSnapshot, 
  getDocFromServer,
  writeBatch,
  runTransaction,
  query,
  orderBy,
  limit,
  deleteField,
  disableNetwork,
  enableNetwork
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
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
  ServerAccessRole,
  TransactionNotification,
} from '../types/cashback';
import { DEFAULT_DEVELOPER_CONFIG, isLegacyDefaultPinOrPass, mergeDeveloperConfig } from '../utils/storage';
import { reportCapturedError } from '../utils/errorLogger';

// Export Project & Database Identifiers
export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIRESTORE_DATABASE_ID = firebaseConfig.firestoreDatabaseId;

// Initialize Firebase App
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];

// Initialize Firestore with multi-tab persistent IndexedDB cache and auto-detected long polling
// so connections remain reliable across iframes, proxies, and unstable mobile networks
let dbInstance;
try {
  dbInstance = initializeFirestore(
    app,
    {
      ignoreUndefinedProperties: true,
      experimentalAutoDetectLongPolling: true,
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    },
    firebaseConfig.firestoreDatabaseId
  );
} catch {
  try {
    dbInstance = initializeFirestore(
      app,
      {
        ignoreUndefinedProperties: true,
        experimentalAutoDetectLongPolling: true,
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    dbInstance = getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}
export const db = dbInstance;

// Initialize Firebase Auth
export const auth = getAuth(app);

// Sanitizer function to safely strip undefined values before Firestore mutations
export function sanitizeForFirestore<T>(data: T): T {
  if (data === null || data === undefined) {
    return data;
  }
  if (Array.isArray(data)) {
    return data.map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  if (typeof data === 'object' && !(data instanceof Date)) {
    const cleaned: Record<string, any> = {};
    for (const [key, value] of Object.entries(data)) {
      if (value !== undefined) {
        cleaned[key] = sanitizeForFirestore(value);
      }
    }
    return cleaned as T;
  }
  return data;
}

// Error Handling per Firestore Skill Guidelines
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  if (isQuotaExceededError(error)) {
    pauseFirestoreNetworkForQuota();
  }
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map((provider) => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  if (!firestoreQuotaExhausted && (!path || !path.startsWith('error_logs'))) {
    reportCapturedError({
      source: 'firestore',
      severity: 'error',
      error,
      errorNameOverride: `FirestoreError (${operationType})`,
      firestoreOperation: operationType,
      firestorePath: path,
    });
  }
  throw new Error(JSON.stringify(errInfo));
}

// -------------------------------------------------------------
// Database Table / Collection Names
// -------------------------------------------------------------
export const INVOICES_COLLECTION = 'invoices';
export const CUSTOMERS_COLLECTION = 'customers';
export const SETTINGS_COLLECTION = 'settings';
export const SYSTEM_COLLECTION = 'system';
export const CANCEL_REQUESTS_COLLECTION = 'cancel_requests';
export const NOTIFICATIONS_COLLECTION = 'notifications';
export const DEVELOPER_COLLECTION = 'developer';
export const PURCHASE_REQUESTS_COLLECTION = 'package_purchase_requests';
export const ACTIVATION_CODES_COLLECTION = 'activation_codes';
export const ERROR_LOGS_COLLECTION = 'error_logs';
export const USERS_COLLECTION = 'users';
export const AUTHORIZED_STAFF_COLLECTION = 'authorized_staff';
export const MAIN_SETTINGS_DOC_ID = 'current_settings';
export const SYSTEM_INFO_DOC_ID = 'database_info';
export const DEVELOPER_CONFIG_DOC_ID = 'config';
export const ACTIVE_LICENSE_DOC_ID = 'active_license';
export const OWNER_DEVELOPER_EMAIL = 'assyfachanel99@gmail.com';

// -------------------------------------------------------------
// Quota Exhaustion Guard & Connection Test
// -------------------------------------------------------------
let firestoreQuotaExhausted = false;

export function isFirestoreQuotaExhausted(): boolean {
  return firestoreQuotaExhausted;
}

export function isQuotaExceededError(error: unknown): boolean {
  if (!error) return false;
  const code = typeof (error as { code?: unknown }).code === 'string'
    ? (error as { code: string }).code.toLowerCase()
    : '';
  const msg = error instanceof Error ? error.message : String(error);
  const lower = msg.toLowerCase();
  return (
    code === 'resource-exhausted' ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota exceeded') ||
    lower.includes('quota limit exceeded') ||
    lower.includes('free daily read units') ||
    lower.includes('free daily write units')
  );
}

function pauseFirestoreNetworkForQuota(): void {
  if (firestoreQuotaExhausted) return;
  firestoreQuotaExhausted = true;
  void disableNetwork(db).catch(() => {});
}

export async function testFirestoreConnection(): Promise<boolean> {
  // 1. Fast 1-shot REST probe to detect HTTP 429 daily free-tier quota exhaustion immediately
  //    (avoids the 10-second WebChannel timeout warning when quota is exhausted).
  try {
    const restUrl = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/${FIRESTORE_DATABASE_ID}/documents/${SYSTEM_COLLECTION}/${SYSTEM_INFO_DOC_ID}?key=${firebaseConfig.apiKey}`;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? window.setTimeout(() => controller.abort(), 4000) : null;
    const response = await fetch(restUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller?.signal,
    });
    if (timer !== null) window.clearTimeout(timer);

    if (response.status === 429) {
      pauseFirestoreNetworkForQuota();
      return false;
    }

    if (response.ok || response.status === 404) {
      if (firestoreQuotaExhausted) {
        firestoreQuotaExhausted = false;
        void enableNetwork(db).catch(() => {});
      }
      return true;
    }

    const bodyText = await response.text().catch(() => '');
    if (isQuotaExceededError(bodyText)) {
      pauseFirestoreNetworkForQuota();
      return false;
    }
  } catch {
    // Fall through to SDK server check if REST probe was aborted or blocked
  }

  try {
    const testDocRef = doc(db, SYSTEM_COLLECTION, SYSTEM_INFO_DOC_ID);
    await getDocFromServer(testDocRef);
    if (firestoreQuotaExhausted) {
      firestoreQuotaExhausted = false;
      void enableNetwork(db).catch(() => {});
    }
    return true;
  } catch (error) {
    if (isQuotaExceededError(error)) {
      pauseFirestoreNetworkForQuota();
      return false;
    }
    if (
      error instanceof Error &&
      (error.message.includes('the client is offline') ||
        error.message.includes('unavailable') ||
        error.message.includes('deadline-exceeded'))
    ) {
      return false;
    }
    // If document is not found, server reached and connection is active
    return true;
  }
}

// -------------------------------------------------------------
// Automatic Table Creation & Data Sync
// Ensures all required collections (invoices, customers, settings, system)
// exist with documents in Firestore automatically.
// -------------------------------------------------------------
export interface TableInitResult {
  success: boolean;
  seededTables: string[];
  existingTables: string[];
  totalInvoicesInCloud: number;
  totalCustomersInCloud: number;
}

export async function ensureFirestoreTablesExist(
  initialInvoices: Invoice[],
  initialCustomers: CustomerMaster[],
  defaultSettings: CashbackSettings
): Promise<TableInitResult> {
  const seededTables: string[] = [];
  const existingTables: string[] = [];
  let totalInvoices = 0;
  let totalCustomers = 0;

  try {
    // Fast path for multi-user scale: check single metadata doc first (1 read instead of scanning entire collections!)
    try {
      const systemRef = doc(db, SYSTEM_COLLECTION, SYSTEM_INFO_DOC_ID);
      const systemSnap = await getDoc(systemRef);
      if (systemSnap.exists() && systemSnap.data()?.isInitialized === true) {
        return {
          success: true,
          seededTables: [],
          existingTables: ['settings', 'customers', 'invoices', 'system', 'developer'],
          totalInvoicesInCloud: Number(systemSnap.data()?.totalInvoicesInCloud) || 0,
          totalCustomersInCloud: Number(systemSnap.data()?.totalCustomersInCloud) || 0,
        };
      }
    } catch (e) {
      console.warn('Fast init check warning:', e);
    }

    // 1. Table: settings (Pengaturan Cashback)
    try {
      const settingsRef = doc(db, SETTINGS_COLLECTION, MAIN_SETTINGS_DOC_ID);
      const settingsSnap = await getDoc(settingsRef);
      if (!settingsSnap.exists()) {
        const sanitized = sanitizeForFirestore(defaultSettings);
        await setDoc(settingsRef, sanitized);
        seededTables.push('settings');
      } else {
        existingTables.push('settings');
      }
    } catch (e) {
      console.warn('Check settings table error:', e);
    }

    // 2. Table: customers (Master Data Konsumen) — check emptiness with limit(1)
    try {
      const customersSnap = await getDocs(query(collection(db, CUSTOMERS_COLLECTION), limit(1)));
      totalCustomers = customersSnap.size;
      if (customersSnap.empty && initialCustomers.length > 0) {
        await batchUpdateCustomersInFirestore(initialCustomers);
        totalCustomers = initialCustomers.length;
        seededTables.push('customers');
      } else {
        existingTables.push('customers');
      }
    } catch (e) {
      console.warn('Check customers table error:', e);
    }

    // 3. Table: invoices (Rekap Faktur Transaksi) — check emptiness with limit(1)
    try {
      const invoicesSnap = await getDocs(query(collection(db, INVOICES_COLLECTION), limit(1)));
      totalInvoices = invoicesSnap.size;
      if (invoicesSnap.empty && initialInvoices.length > 0) {
        await batchUpdateInvoicesInFirestore(initialInvoices);
        totalInvoices = initialInvoices.length;
        seededTables.push('invoices');
      } else {
        existingTables.push('invoices');
      }
    } catch (e) {
      console.warn('Check invoices table error:', e);
    }

    // 4. Table: system (Metadata & Status Database)
    try {
      const systemRef = doc(db, SYSTEM_COLLECTION, SYSTEM_INFO_DOC_ID);
      const systemSnap = await getDoc(systemRef);
      if (!systemSnap.exists()) {
        await setDoc(systemRef, sanitizeForFirestore({
          appName: 'CashbackPro Rekapitulasi',
          version: '2.0',
          status: 'active',
          isInitialized: true,
          databaseId: FIRESTORE_DATABASE_ID,
          projectId: FIREBASE_PROJECT_ID,
          lastSyncAt: new Date().toISOString(),
          tables: [
            INVOICES_COLLECTION,
            CUSTOMERS_COLLECTION,
            SETTINGS_COLLECTION,
            SYSTEM_COLLECTION,
            CANCEL_REQUESTS_COLLECTION,
            NOTIFICATIONS_COLLECTION,
            DEVELOPER_COLLECTION,
            PURCHASE_REQUESTS_COLLECTION,
            ACTIVATION_CODES_COLLECTION,
            ERROR_LOGS_COLLECTION,
          ],
        }));
        seededTables.push('system');
        console.log('✓ Tabel system status metadata berhasil diinisialisasi.');
      } else {
        existingTables.push('system');
      }
    } catch (e) {
      console.warn('Check system table error:', e);
    }

    // 5. Table: developer (Konfigurasi Mode Developer & Paket Aktivasi)
    try {
      const devRef = doc(db, DEVELOPER_COLLECTION, DEVELOPER_CONFIG_DOC_ID);
      const devSnap = await getDoc(devRef);
      if (!devSnap.exists()) {
        const { password: _dropDefaultPass, ...safeDev } = DEFAULT_DEVELOPER_CONFIG;
        await setDoc(devRef, sanitizeForFirestore(safeDev));
        seededTables.push('developer');
      } else {
        existingTables.push('developer');
        const devData = devSnap.data() as Partial<DeveloperConfig>;
        if (devData?.password && (isLegacyDefaultPinOrPass(devData.password) || (devData.passwordHash && devData.passwordSalt))) {
          await setDoc(
            devRef,
            { password: deleteField(), updatedAt: new Date().toISOString() },
            { merge: true }
          ).catch(() => {});
        }
      }
    } catch (e) {
      console.warn('Check developer table error:', e);
    }

    return {
      success: true,
      seededTables,
      existingTables,
      totalInvoicesInCloud: totalInvoices,
      totalCustomersInCloud: totalCustomers,
    };
  } catch (error) {
    console.error('ensureFirestoreTablesExist failed:', error);
    return {
      success: false,
      seededTables,
      existingTables,
      totalInvoicesInCloud: totalInvoices,
      totalCustomersInCloud: totalCustomers,
    };
  }
}

export const seedFirestoreIfEmpty = ensureFirestoreTablesExist;

// -------------------------------------------------------------
// Authentication Helpers & Server Role Resolution
// -------------------------------------------------------------
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function isVerifiedOwnerAccount(user: User | null): boolean {
  return Boolean(
    user?.emailVerified &&
      user.email &&
      user.email.trim().toLowerCase() === OWNER_DEVELOPER_EMAIL
  );
}

export async function loginWithGoogle(): Promise<User> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (error) {
    console.error('Google Sign-In failed:', error);
    throw error;
  }
}

export async function logoutUser(): Promise<void> {
  try {
    await signOut(auth);
  } catch (error) {
    console.error('Logout failed:', error);
    throw error;
  }
}

export function onAuthUserChanged(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export interface ResolvedServerAccess {
  authorized: boolean;
  role: ServerAccessRole | null;
  email: string;
  isOwner: boolean;
  reason?: string;
}

export async function resolveUserServerAccess(user: User): Promise<ResolvedServerAccess> {
  const emailLower = (user.email || '').trim().toLowerCase();
  if (!emailLower || !user.emailVerified) {
    return {
      authorized: false,
      role: null,
      email: emailLower,
      isOwner: false,
      reason: 'Akun Google belum memiliki alamat email terverifikasi.',
    };
  }

  const isOwner = emailLower === OWNER_DEVELOPER_EMAIL;
  const nowIso = new Date().toISOString();

  if (isOwner) {
    const ownerRole: ServerAccessRole = 'developer';
    try {
      await setDoc(
        doc(db, USERS_COLLECTION, user.uid),
        sanitizeForFirestore({
          uid: user.uid,
          email: emailLower,
          displayName: user.displayName || 'Pemilik Aplikasi',
          role: ownerRole,
          updatedAt: nowIso,
        }),
        { merge: true }
      );
      await setDoc(
        doc(db, AUTHORIZED_STAFF_COLLECTION, emailLower),
        sanitizeForFirestore({
          id: emailLower,
          email: emailLower,
          displayName: user.displayName || 'Pemilik & Developer Utama',
          role: ownerRole,
          isActive: true,
          addedBy: 'system_owner',
          createdAt: nowIso,
          updatedAt: nowIso,
        }),
        { merge: true }
      );
    } catch (err) {
      console.warn('Owner bootstrap sync warning:', err);
    }
    return {
      authorized: true,
      role: ownerRole,
      email: emailLower,
      isOwner: true,
    };
  }

  try {
    const staffSnap = await getDoc(doc(db, AUTHORIZED_STAFF_COLLECTION, emailLower));
    if (!staffSnap.exists()) {
      return {
        authorized: false,
        role: null,
        email: emailLower,
        isOwner: false,
        reason: `Email "${emailLower}" belum terdaftar pada daftar Staf/Admin terotorisasi. Hubungi Pemilik Aplikasi (${OWNER_DEVELOPER_EMAIL}) untuk mengizinkan email ini di Console Developer.`,
      };
    }

    const staffData = staffSnap.data() as Partial<AuthorizedStaffRecord>;
    if (!staffData.isActive) {
      return {
        authorized: false,
        role: null,
        email: emailLower,
        isOwner: false,
        reason: `Akses akun "${emailLower}" sedang dinonaktifkan oleh Pemilik/Developer.`,
      };
    }

    const resolvedRole: ServerAccessRole =
      staffData.role === 'developer' || staffData.role === 'admin' ? staffData.role : 'petugas';

    await setDoc(
      doc(db, USERS_COLLECTION, user.uid),
      sanitizeForFirestore({
        uid: user.uid,
        email: emailLower,
        displayName: user.displayName || staffData.displayName || emailLower,
        role: resolvedRole,
        updatedAt: nowIso,
      }),
      { merge: true }
    ).catch((err) => console.warn('User profile role sync warning:', err));

    return {
      authorized: true,
      role: resolvedRole,
      email: emailLower,
      isOwner: false,
    };
  } catch (err) {
    console.warn('resolveUserServerAccess error:', err);
    return {
      authorized: false,
      role: null,
      email: emailLower,
      isOwner: false,
      reason: 'Gagal memverifikasi izin staf di server. Pastikan koneksi internet aktif dan email Anda sudah diizinkan.',
    };
  }
}

export function subscribeFirestoreAuthorizedStaff(
  onData: (staffList: AuthorizedStaffRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  const colRef = collection(db, AUTHORIZED_STAFF_COLLECTION);
  return onSnapshot(
    colRef,
    (snapshot) => {
      const items: AuthorizedStaffRecord[] = [];
      snapshot.forEach((d) => {
        items.push({
          id: d.id,
          ...(d.data() as Omit<AuthorizedStaffRecord, 'id'>),
        } as AuthorizedStaffRecord);
      });
      items.sort((a, b) => (a.email || '').localeCompare(b.email || ''));
      onData(items);
    },
    (error) => {
      console.warn('Authorized staff onSnapshot warning:', error);
      if (onError && error instanceof Error) onError(error);
    }
  );
}

export async function saveAuthorizedStaffToFirestore(record: AuthorizedStaffRecord): Promise<void> {
  const cleanEmail = record.email.trim().toLowerCase();
  const path = `${AUTHORIZED_STAFF_COLLECTION}/${cleanEmail}`;
  try {
    await setDoc(
      doc(db, AUTHORIZED_STAFF_COLLECTION, cleanEmail),
      sanitizeForFirestore({
        ...record,
        id: cleanEmail,
        email: cleanEmail,
        updatedAt: new Date().toISOString(),
      }),
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteAuthorizedStaffFromFirestore(emailId: string): Promise<void> {
  const cleanEmail = emailId.trim().toLowerCase();
  const path = `${AUTHORIZED_STAFF_COLLECTION}/${cleanEmail}`;
  try {
    await deleteDoc(doc(db, AUTHORIZED_STAFF_COLLECTION, cleanEmail));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// -------------------------------------------------------------
// Firestore Database Operations: Invoices
// -------------------------------------------------------------
export function subscribeFirestoreInvoices(
  onData: (invoices: Invoice[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, INVOICES_COLLECTION),
    orderBy('date', 'desc')
  );

  return onSnapshot(
    q,
    { includeMetadataChanges: false },
    (snapshot) => {
      const items: Invoice[] = [];
      snapshot.forEach((d) => {
        const data = d.data();
        items.push({
          id: d.id,
          ...data,
        } as Invoice);
      });
      // Sort desc by date
      items.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      onData(items);
    },
    (error) => {
      console.warn('Invoices onSnapshot warning:', error);
      if (onError && error instanceof Error) onError(error);
    }
  );
}

export async function saveInvoiceToFirestore(invoice: Invoice): Promise<void> {
  const path = `${INVOICES_COLLECTION}/${invoice.id}`;
  try {
    const sanitized = sanitizeForFirestore(invoice);
    const docRef = doc(db, INVOICES_COLLECTION, invoice.id);
    await setDoc(docRef, sanitized, { merge: true });
    console.log(`[Firestore] Faktur ${invoice.invoiceNumber || invoice.id} berhasil disimpan ke Cloud.`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteInvoiceFromFirestore(invoiceId: string): Promise<void> {
  const path = `${INVOICES_COLLECTION}/${invoiceId}`;
  try {
    const docRef = doc(db, INVOICES_COLLECTION, invoiceId);
    await deleteDoc(docRef);
    console.log(`[Firestore] Faktur ${invoiceId} berhasil dihapus dari Cloud.`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function batchUpdateInvoicesInFirestore(invoices: Invoice[]): Promise<void> {
  if (!invoices || invoices.length === 0) return;
  try {
    const BATCH_SIZE = 400;
    for (let i = 0; i < invoices.length; i += BATCH_SIZE) {
      const slice = invoices.slice(i, i + BATCH_SIZE);
      const batch = writeBatch(db);
      slice.forEach((inv) => {
        const sanitized = sanitizeForFirestore(inv);
        const docRef = doc(db, INVOICES_COLLECTION, inv.id);
        batch.set(docRef, sanitized, { merge: true });
      });
      await batch.commit();
    }
    console.log(`[Firestore] ${invoices.length} faktur berhasil disimpan ke Cloud.`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, INVOICES_COLLECTION);
  }
}

// -------------------------------------------------------------
// Firestore Database Operations: Customers
// -------------------------------------------------------------
export function subscribeFirestoreCustomers(
  onData: (customers: CustomerMaster[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, CUSTOMERS_COLLECTION),
    orderBy('customerCode', 'asc')
  );

  return onSnapshot(
    q,
    { includeMetadataChanges: false },
    (snapshot) => {
      const items: CustomerMaster[] = [];
      snapshot.forEach((d) => {
        items.push({
          id: d.id,
          ...d.data(),
        } as CustomerMaster);
      });
      // Sort asc by customerCode
      items.sort((a, b) => (a.customerCode || '').localeCompare(b.customerCode || ''));
      onData(items);
    },
    (error) => {
      console.warn('Customers onSnapshot warning:', error);
      if (onError && error instanceof Error) onError(error);
    }
  );
}

export async function saveCustomerToFirestore(customer: CustomerMaster): Promise<void> {
  const path = `${CUSTOMERS_COLLECTION}/${customer.id}`;
  try {
    const sanitized = sanitizeForFirestore(customer);
    const docRef = doc(db, CUSTOMERS_COLLECTION, customer.id);
    await setDoc(docRef, sanitized, { merge: true });
    console.log(`[Firestore] Konsumen ${customer.name} berhasil disimpan ke Cloud.`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function batchUpdateCustomersInFirestore(customers: CustomerMaster[]): Promise<void> {
  if (!customers || customers.length === 0) return;
  try {
    const BATCH_SIZE = 400;
    for (let i = 0; i < customers.length; i += BATCH_SIZE) {
      const slice = customers.slice(i, i + BATCH_SIZE);
      const batch = writeBatch(db);
      slice.forEach((c) => {
        const sanitized = sanitizeForFirestore(c);
        const docRef = doc(db, CUSTOMERS_COLLECTION, c.id);
        batch.set(docRef, sanitized, { merge: true });
      });
      await batch.commit();
    }
    console.log(`[Firestore] ${customers.length} konsumen berhasil disimpan ke Cloud.`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, CUSTOMERS_COLLECTION);
  }
}

export async function deleteCustomerFromFirestore(customerId: string): Promise<void> {
  const path = `${CUSTOMERS_COLLECTION}/${customerId}`;
  try {
    const docRef = doc(db, CUSTOMERS_COLLECTION, customerId);
    await deleteDoc(docRef);
    console.log(`[Firestore] Konsumen ${customerId} berhasil dihapus dari Cloud.`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// -------------------------------------------------------------
// Firestore Database Operations: Settings
// -------------------------------------------------------------
export function subscribeFirestoreSettings(
  onData: (settings: CashbackSettings) => void,
  onError?: (err: Error) => void
): () => void {
  const docRef = doc(db, SETTINGS_COLLECTION, MAIN_SETTINGS_DOC_ID);

  return onSnapshot(
    docRef,
    (snapshot) => {
      if (snapshot.exists()) {
        onData(snapshot.data() as CashbackSettings);
      }
    },
    (error) => {
      console.warn('Settings onSnapshot warning:', error);
      if (onError && error instanceof Error) onError(error);
    }
  );
}

export async function saveSettingsToFirestore(settings: CashbackSettings): Promise<void> {
  const path = `${SETTINGS_COLLECTION}/${MAIN_SETTINGS_DOC_ID}`;
  try {
    const { adminPin, ...rest } = settings;
    const sanitized = sanitizeForFirestore(rest) as Record<string, unknown>;
    // Only preserve a custom non-default PIN if PBKDF2 hash hasn't been configured yet;
    // otherwise omit adminPin so full setDoc overwrites and removes legacy plaintext adminPin cleanly.
    if (adminPin && !(settings.adminPinHash && settings.adminPinSalt) && !isLegacyDefaultPinOrPass(adminPin)) {
      sanitized.adminPin = adminPin;
    }
    const docRef = doc(db, SETTINGS_COLLECTION, MAIN_SETTINGS_DOC_ID);
    await setDoc(docRef, sanitized);
    console.log('[Firestore] Pengaturan cashback berhasil disimpan ke Cloud.');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// -------------------------------------------------------------
// Firestore Database Operations: Disbursement Cancel Requests
// -------------------------------------------------------------
export function subscribeFirestoreCancelRequests(
  onData: (requests: DisbursementCancelRequest[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, CANCEL_REQUESTS_COLLECTION),
    orderBy('requestedAt', 'desc')
  );

  return onSnapshot(
    q,
    { includeMetadataChanges: false },
    (snapshot) => {
      const items: DisbursementCancelRequest[] = [];
      snapshot.forEach((d) => {
        items.push({
          id: d.id,
          ...d.data(),
        } as DisbursementCancelRequest);
      });
      items.sort((a, b) => (b.requestedAt || '').localeCompare(a.requestedAt || ''));
      onData(items);
    },
    (error) => {
      console.warn('Cancel requests onSnapshot warning:', error);
      if (onError && error instanceof Error) onError(error);
    }
  );
}

export async function saveCancelRequestToFirestore(req: DisbursementCancelRequest): Promise<void> {
  const path = `${CANCEL_REQUESTS_COLLECTION}/${req.id}`;
  try {
    const sanitized = sanitizeForFirestore(req);
    const docRef = doc(db, CANCEL_REQUESTS_COLLECTION, req.id);
    await setDoc(docRef, sanitized, { merge: true });
    console.log(`[Firestore] Pengajuan pembatalan ${req.id} tersimpan ke Cloud.`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// -------------------------------------------------------------
// Firestore Database Operations: Transaction Notifications
// -------------------------------------------------------------
export function subscribeFirestoreNotifications(
  onData: (
    notifications: TransactionNotification[],
    meta?: { fromCache: boolean; hasPendingWrites: boolean }
  ) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, NOTIFICATIONS_COLLECTION),
    orderBy('createdAt', 'desc')
  );

  return onSnapshot(
    q,
    { includeMetadataChanges: false },
    (snapshot) => {
      const items: TransactionNotification[] = [];
      snapshot.forEach((d) => {
        items.push({
          id: d.id,
          ...d.data(),
        } as TransactionNotification);
      });
      items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onData(items, {
        fromCache: snapshot.metadata.fromCache,
        hasPendingWrites: snapshot.metadata.hasPendingWrites,
      });
    },
    (error) => {
      console.warn('Notifications onSnapshot warning:', error);
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
      }
    }
  );
}

export async function saveNotificationToFirestore(notif: TransactionNotification): Promise<void> {
  const path = `${NOTIFICATIONS_COLLECTION}/${notif.id}`;
  try {
    const sanitized = sanitizeForFirestore(notif);
    const docRef = doc(db, NOTIFICATIONS_COLLECTION, notif.id);
    await setDoc(docRef, sanitized, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteNotificationFromFirestore(notificationId: string): Promise<void> {
  const path = `${NOTIFICATIONS_COLLECTION}/${notificationId}`;
  try {
    const docRef = doc(db, NOTIFICATIONS_COLLECTION, notificationId);
    await deleteDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteAllNotificationsFromFirestore(): Promise<number> {
  try {
    let deletedCount = 0;
    const snap = await getDocs(collection(db, NOTIFICATIONS_COLLECTION));
    deletedCount = snap.size;
    if (!snap.empty) {
      const BATCH_SIZE = 400;
      const docs = snap.docs;
      for (let i = 0; i < docs.length; i += BATCH_SIZE) {
        const batch = writeBatch(db);
        docs.slice(i, i + BATCH_SIZE).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }
    return deletedCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, NOTIFICATIONS_COLLECTION);
  }
}

// -------------------------------------------------------------
// Firestore Database Operations: Developer Mode & Activation Packages
// -------------------------------------------------------------
export function subscribeFirestoreDeveloperConfig(
  onData: (config: DeveloperConfig) => void,
  onError?: (err: Error) => void
): () => void {
  const docRef = doc(db, DEVELOPER_COLLECTION, DEVELOPER_CONFIG_DOC_ID);

  return onSnapshot(
    docRef,
    (snapshot) => {
      if (snapshot.exists()) {
        onData(mergeDeveloperConfig(snapshot.data() as Partial<DeveloperConfig>));
      }
    },
    (error) => {
      console.warn('Developer config onSnapshot warning:', error);
      if (onError && error instanceof Error) onError(error);
    }
  );
}

export async function saveDeveloperConfigToFirestore(config: DeveloperConfig): Promise<void> {
  const path = `${DEVELOPER_COLLECTION}/${DEVELOPER_CONFIG_DOC_ID}`;
  try {
    const { password: _dropPlaintextPass, ...safeConfig } = config;
    const sanitized = sanitizeForFirestore({
      ...safeConfig,
      hasPasswordConfigured: Boolean(
        config.hasPasswordConfigured || (config.passwordHash && config.passwordSalt)
      ),
      updatedAt: new Date().toISOString(),
    }) as Record<string, unknown>;
    const docRef = doc(db, DEVELOPER_COLLECTION, DEVELOPER_CONFIG_DOC_ID);
    await setDoc(docRef, sanitized);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface ActiveLicenseCloudState {
  exists: boolean;
  active: boolean;
  license: RedeemedLicense | null;
}

export function subscribeFirestoreActiveLicense(
  onData: (state: ActiveLicenseCloudState) => void,
  onError?: (err: Error) => void
): () => void {
  const docRef = doc(db, DEVELOPER_COLLECTION, ACTIVE_LICENSE_DOC_ID);
  return onSnapshot(
    docRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        onData({ exists: false, active: false, license: null });
        return;
      }
      const data = snapshot.data() as { active?: boolean; license?: RedeemedLicense | null };
      if (data?.active && data?.license && typeof data.license.code === 'string') {
        onData({ exists: true, active: true, license: data.license });
      } else {
        onData({ exists: true, active: false, license: null });
      }
    },
    (error) => {
      console.warn('Active license onSnapshot warning:', error);
      if (onError && error instanceof Error) onError(error);
    }
  );
}

export async function saveActiveLicenseToFirestore(license: RedeemedLicense): Promise<void> {
  const path = `${DEVELOPER_COLLECTION}/${ACTIVE_LICENSE_DOC_ID}`;
  try {
    const docRef = doc(db, DEVELOPER_COLLECTION, ACTIVE_LICENSE_DOC_ID);
    await setDoc(
      docRef,
      sanitizeForFirestore({
        active: true,
        license,
        updatedAt: new Date().toISOString(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function clearActiveLicenseInFirestore(): Promise<void> {
  const path = `${DEVELOPER_COLLECTION}/${ACTIVE_LICENSE_DOC_ID}`;
  try {
    const docRef = doc(db, DEVELOPER_COLLECTION, ACTIVE_LICENSE_DOC_ID);
    await setDoc(
      docRef,
      sanitizeForFirestore({
        active: false,
        license: null,
        clearedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// -------------------------------------------------------------
// Firestore Database Operations: Purchase Requests & 1x Activation Codes
// -------------------------------------------------------------
export function generateUniqueActivationCode(prefix = 'DN'): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const pick = (len: number) =>
    Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `${prefix}-${pick(4)}-${pick(4)}-${pick(4)}`;
}

export function subscribeFirestorePurchaseRequests(
  onData: (requests: PackagePurchaseRequest[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, PURCHASE_REQUESTS_COLLECTION),
    orderBy('requestedAt', 'desc')
  );
  return onSnapshot(
    q,
    { includeMetadataChanges: false },
    (snapshot) => {
      const items: PackagePurchaseRequest[] = [];
      snapshot.forEach((d) => {
        items.push({
          id: d.id,
          ...d.data(),
        } as PackagePurchaseRequest);
      });
      items.sort((a, b) => (b.requestedAt || '').localeCompare(a.requestedAt || ''));
      onData(items);
    },
    (error) => {
      console.warn('Purchase requests onSnapshot warning:', error);
      if (onError && error instanceof Error) onError(error);
    }
  );
}

export function subscribeFirestoreActivationCodes(
  onData: (codes: ActivationCodeRecord[], meta?: { fromCache: boolean }) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, ACTIVATION_CODES_COLLECTION),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    { includeMetadataChanges: false },
    (snapshot) => {
      const items: ActivationCodeRecord[] = [];
      snapshot.forEach((d) => {
        items.push({
          id: d.id,
          ...d.data(),
        } as ActivationCodeRecord);
      });
      items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onData(items, { fromCache: snapshot.metadata.fromCache });
    },
    (error) => {
      console.warn('Activation codes onSnapshot warning:', error);
      if (onError && error instanceof Error) onError(error);
    }
  );
}

export async function createPurchaseRequestInFirestore(
  req: PackagePurchaseRequest
): Promise<void> {
  const path = `${PURCHASE_REQUESTS_COLLECTION}/${req.id}`;
  try {
    const docRef = doc(db, PURCHASE_REQUESTS_COLLECTION, req.id);
    await setDoc(docRef, sanitizeForFirestore(req));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function approvePurchaseRequestAndIssueCode(
  request: PackagePurchaseRequest,
  developerName: string,
  developerNote?: string
): Promise<{ code: string; codeRecord: ActivationCodeRecord; updatedRequest: PackagePurchaseRequest }> {
  const reqRef = doc(db, PURCHASE_REQUESTS_COLLECTION, request.id);
  const nowIso = new Date().toISOString();

  try {
    return await runTransaction(db, async (tx) => {
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) {
        throw new Error('Pengajuan pembelian tidak ditemukan di server.');
      }
      const latestReq = reqSnap.data() as PackagePurchaseRequest;
      if (latestReq.status !== 'pending') {
        throw new Error(`Pengajuan ini sudah berstatus "${latestReq.status}".`);
      }

      // Generate collision-free single-use code
      let candidateCode = generateUniqueActivationCode('DN');
      let codeRef = doc(db, ACTIVATION_CODES_COLLECTION, candidateCode);
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const existingCodeSnap = await tx.get(codeRef);
        if (!existingCodeSnap.exists()) break;
        candidateCode = generateUniqueActivationCode('DN');
        codeRef = doc(db, ACTIVATION_CODES_COLLECTION, candidateCode);
      }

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

      tx.set(codeRef, sanitizeForFirestore(codeRecord));
      tx.set(reqRef, sanitizeForFirestore(updatedRequest), { merge: true });

      return { code: candidateCode, codeRecord, updatedRequest };
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission-denied')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `${PURCHASE_REQUESTS_COLLECTION}/${request.id}`);
  }
}

export async function rejectPurchaseRequestInFirestore(
  requestId: string,
  developerName: string,
  developerNote?: string
): Promise<void> {
  const path = `${PURCHASE_REQUESTS_COLLECTION}/${requestId}`;
  try {
    const reqRef = doc(db, PURCHASE_REQUESTS_COLLECTION, requestId);
    await setDoc(
      reqRef,
      sanitizeForFirestore({
        status: 'rejected',
        reviewedAt: new Date().toISOString(),
        reviewedBy: developerName,
        developerNote: developerNote?.trim() || 'Pengajuan ditolak oleh Developer.',
      }),
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createSingleUseActivationCodeInFirestore(
  pkg: ActivationPackage,
  issuedToName?: string,
  createdBy = 'Developer'
): Promise<ActivationCodeRecord> {
  const code = generateUniqueActivationCode('DN');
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

  const path = `${ACTIVATION_CODES_COLLECTION}/${code}`;
  try {
    const docRef = doc(db, ACTIVATION_CODES_COLLECTION, code);
    await setDoc(docRef, sanitizeForFirestore(record));
    return record;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function revokeActivationCodeInFirestore(codeId: string): Promise<void> {
  const path = `${ACTIVATION_CODES_COLLECTION}/${codeId}`;
  const cleanCode = codeId.trim().toUpperCase();
  const nowIso = new Date().toISOString();
  try {
    await runTransaction(db, async (tx) => {
      const codeRef = doc(db, ACTIVATION_CODES_COLLECTION, cleanCode);
      const activeRef = doc(db, DEVELOPER_COLLECTION, ACTIVE_LICENSE_DOC_ID);
      const activeSnap = await tx.get(activeRef);

      tx.set(
        codeRef,
        sanitizeForFirestore({
          status: 'revoked',
          revokedAt: nowIso,
        }),
        { merge: true }
      );

      if (activeSnap.exists()) {
        const activeData = activeSnap.data() as { active?: boolean; license?: RedeemedLicense | null };
        if (activeData?.license?.code?.trim().toUpperCase() === cleanCode) {
          tx.set(
            activeRef,
            sanitizeForFirestore({
              active: false,
              license: null,
              revokedCode: cleanCode,
              updatedAt: nowIso,
            })
          );
        }
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function redeemSingleUseCodeInFirestore(
  inputCode: string,
  deviceId: string,
  deviceLabel: string
): Promise<{ success: true; license: RedeemedLicense } | { success: false; error: string }> {
  const cleanCode = (inputCode || '').trim().toUpperCase();
  if (!cleanCode) {
    return { success: false, error: 'Masukkan kode aktivasi terlebih dahulu.' };
  }
  if (!deviceId) {
    return { success: false, error: 'Identitas perangkat tidak valid. Muat ulang aplikasi.' };
  }

  const codeRef = doc(db, ACTIVATION_CODES_COLLECTION, cleanCode);
  const activeRef = doc(db, DEVELOPER_COLLECTION, ACTIVE_LICENSE_DOC_ID);

  try {
    const license = await runTransaction(db, async (tx) => {
      const snap = await tx.get(codeRef);
      if (!snap.exists()) {
        throw new Error('Kode aktivasi tidak ditemukan atau belum diterbitkan oleh Developer.');
      }

      const data = snap.data() as ActivationCodeRecord;

      if (data.status === 'revoked') {
        throw new Error('Kode aktivasi ini telah dicabut dan dinonaktifkan oleh Developer.');
      }

      if (data.status === 'redeemed') {
        throw new Error(
          'Kode aktivasi ini sudah pernah diklaim sebelumnya dan hanya berlaku 1 kali aktivasi.'
        );
      }

      const nowMs = Date.now();
      const activatedAt = new Date(nowMs).toISOString();
      const expiresAt =
        data.durationDays && data.durationDays > 0
          ? new Date(nowMs + data.durationDays * 24 * 60 * 60 * 1000).toISOString()
          : null;

      const nextLicense: RedeemedLicense = {
        code: data.code,
        packageId: data.packageId,
        packageName: data.packageName,
        deviceId,
        unlockAllPremium: Boolean(data.unlockAllPremium),
        featureIds: Array.isArray(data.featureIds) ? data.featureIds : [],
        purchaseRequestId: data.purchaseRequestId,
        activatedAt,
        expiresAt,
      };

      tx.set(
        codeRef,
        sanitizeForFirestore({
          status: 'redeemed',
          redeemedByDeviceId: deviceId,
          redeemedDeviceLabel: deviceLabel,
          redeemedAt: activatedAt,
          expiresAt,
        }),
        { merge: true }
      );

      tx.set(
        activeRef,
        sanitizeForFirestore({
          active: true,
          license: nextLicense,
          updatedAt: activatedAt,
        })
      );

      if (data.purchaseRequestId) {
        const reqRef = doc(db, PURCHASE_REQUESTS_COLLECTION, data.purchaseRequestId);
        tx.set(
          reqRef,
          sanitizeForFirestore({
            status: 'claimed',
            claimedAt: activatedAt,
          }),
          { merge: true }
        );
      }

      return nextLicense;
    });

    return { success: true, license };
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Gagal memverifikasi kode aktivasi ke server. Periksa koneksi internet Anda.';
    if (message.includes('the client is offline') || message.includes('unavailable')) {
      return {
        success: false,
        error:
          'Perangkat sedang offline. Aktivasi kode 1x pakai membutuhkan koneksi internet untuk verifikasi 1 perangkat.',
      };
    }
    return { success: false, error: message };
  }
}

// -------------------------------------------------------------
// Full Database Re-Sync (Upload all local state to Firestore)
// -------------------------------------------------------------
export async function forceSyncAllToFirestore(
  invoices: Invoice[],
  customers: CustomerMaster[],
  settings: CashbackSettings
): Promise<{ invoicesCount: number; customersCount: number }> {
  // 1. Settings
  await saveSettingsToFirestore(settings);

  // 2. Customers
  if (customers.length > 0) {
    await batchUpdateCustomersInFirestore(customers);
  }

  // 3. Invoices
  if (invoices.length > 0) {
    await batchUpdateInvoicesInFirestore(invoices);
  }

  // 4. System info
  const systemRef = doc(db, SYSTEM_COLLECTION, SYSTEM_INFO_DOC_ID);
  await setDoc(
    systemRef,
    sanitizeForFirestore({
      appName: 'CashbackPro Rekapitulasi',
      version: '2.0',
      status: 'active',
      lastSyncAt: new Date().toISOString(),
      totalInvoicesInCloud: invoices.length,
      totalCustomersInCloud: customers.length,
      manualSyncTriggered: true,
    }),
    { merge: true }
  );

  return { invoicesCount: invoices.length, customersCount: customers.length };
}

// -------------------------------------------------------------
// Reset / Delete All Invoices from Firestore (Faktur Only)
// -------------------------------------------------------------
export async function deleteAllInvoicesFromFirestore(): Promise<number> {
  try {
    let deletedCount = 0;
    const invSnap = await getDocs(collection(db, INVOICES_COLLECTION));
    deletedCount = invSnap.size;
    if (!invSnap.empty) {
      const BATCH_SIZE = 400;
      const docs = invSnap.docs;
      for (let i = 0; i < docs.length; i += BATCH_SIZE) {
        const batch = writeBatch(db);
        docs.slice(i, i + BATCH_SIZE).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }
    return deletedCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, INVOICES_COLLECTION);
  }
}

// -------------------------------------------------------------
// Reset / Delete All Cancel Requests from Firestore
// -------------------------------------------------------------
export async function deleteAllCancelRequestsFromFirestore(): Promise<number> {
  try {
    let deletedCount = 0;
    const snap = await getDocs(collection(db, CANCEL_REQUESTS_COLLECTION));
    deletedCount = snap.size;
    if (!snap.empty) {
      const BATCH_SIZE = 400;
      const docs = snap.docs;
      for (let i = 0; i < docs.length; i += BATCH_SIZE) {
        const batch = writeBatch(db);
        docs.slice(i, i + BATCH_SIZE).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }
    return deletedCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, CANCEL_REQUESTS_COLLECTION);
  }
}

// -------------------------------------------------------------
// Total Wipe: Permanently delete all invoices, customers, and cancel requests from Firestore
// -------------------------------------------------------------
export async function deleteAllDataFromFirestore(): Promise<{
  deletedInvoices: number;
  deletedCustomers: number;
  deletedCancelRequests: number;
}> {
  try {
    let deletedInvoices = 0;
    let deletedCustomers = 0;
    let deletedCancelRequests = 0;

    // 1. Delete all invoices in batches
    const invSnap = await getDocs(collection(db, INVOICES_COLLECTION));
    deletedInvoices = invSnap.size;
    if (!invSnap.empty) {
      const BATCH_SIZE = 400;
      const docs = invSnap.docs;
      for (let i = 0; i < docs.length; i += BATCH_SIZE) {
        const batch = writeBatch(db);
        docs.slice(i, i + BATCH_SIZE).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }

    // 2. Delete all customers in batches
    const custSnap = await getDocs(collection(db, CUSTOMERS_COLLECTION));
    deletedCustomers = custSnap.size;
    if (!custSnap.empty) {
      const BATCH_SIZE = 400;
      const docs = custSnap.docs;
      for (let i = 0; i < docs.length; i += BATCH_SIZE) {
        const batch = writeBatch(db);
        docs.slice(i, i + BATCH_SIZE).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }

    // 3. Delete all cancel requests in batches
    const cancelSnap = await getDocs(collection(db, CANCEL_REQUESTS_COLLECTION));
    deletedCancelRequests = cancelSnap.size;
    if (!cancelSnap.empty) {
      const BATCH_SIZE = 400;
      const docs = cancelSnap.docs;
      for (let i = 0; i < docs.length; i += BATCH_SIZE) {
        const batch = writeBatch(db);
        docs.slice(i, i + BATCH_SIZE).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }

    // 4. Delete all notifications in batches
    await deleteAllNotificationsFromFirestore().catch((err) =>
      console.warn('Wipe notifications warning:', err)
    );

    // 4. Update system table with wipe record
    const systemRef = doc(db, SYSTEM_COLLECTION, SYSTEM_INFO_DOC_ID);
    await setDoc(
      systemRef,
      sanitizeForFirestore({
        lastWipedAt: new Date().toISOString(),
        status: 'wiped',
        totalInvoices: 0,
        totalCustomers: 0,
      }),
      { merge: true }
    );

    console.log(`Firestore Wipe: Dihapus ${deletedInvoices} faktur, ${deletedCustomers} konsumen, dan ${deletedCancelRequests} pengajuan batal.`);
    return { deletedInvoices, deletedCustomers, deletedCancelRequests };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'all_collections');
  }
}

// -------------------------------------------------------------
// Restore from Backup to Firestore
// -------------------------------------------------------------
export async function restoreBackupToFirestore(
  invoices: Invoice[],
  customers: CustomerMaster[],
  settings?: CashbackSettings
): Promise<void> {
  try {
    // 1. Clear existing data in Firestore
    await deleteAllDataFromFirestore();

    // 2. Restore customers
    if (customers.length > 0) {
      await batchUpdateCustomersInFirestore(customers);
    }

    // 3. Restore invoices
    if (invoices.length > 0) {
      await batchUpdateInvoicesInFirestore(invoices);
    }

    // 4. Restore settings if provided
    if (settings) {
      await saveSettingsToFirestore(settings);
    }

    // 5. Update system metadata
    await setDoc(
      doc(db, SYSTEM_COLLECTION, SYSTEM_INFO_DOC_ID),
      sanitizeForFirestore({
        appName: 'CashbackPro Rekapitulasi',
        lastRestoredAt: new Date().toISOString(),
        totalInvoices: invoices.length,
        totalCustomers: customers.length,
        status: 'active',
      }),
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'restore_backup');
  }
}

// -------------------------------------------------------------
// Firestore Database Operations: Developer Error & Bug Logs
// -------------------------------------------------------------
export function subscribeFirestoreErrorLogs(
  onData: (
    logs: AppErrorLog[],
    meta?: { fromCache: boolean; hasPendingWrites: boolean }
  ) => void,
  onError?: (err: Error) => void
): () => void {
  const logsQuery = query(
    collection(db, ERROR_LOGS_COLLECTION),
    orderBy('lastOccurredAt', 'desc')
  );

  return onSnapshot(
    logsQuery,
    (snapshot) => {
      const items: AppErrorLog[] = [];
      snapshot.forEach((d) => {
        items.push({
          id: d.id,
          ...(d.data() as Omit<AppErrorLog, 'id'>),
        } as AppErrorLog);
      });
      items.sort((a, b) => (b.lastOccurredAt || '').localeCompare(a.lastOccurredAt || ''));
      onData(items, {
        fromCache: snapshot.metadata.fromCache,
        hasPendingWrites: snapshot.metadata.hasPendingWrites,
      });
    },
    (error) => {
      console.warn('[error_logs] onSnapshot warning:', error);
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
      }
    }
  );
}

export async function saveErrorLogToFirestore(log: AppErrorLog): Promise<void> {
  const docRef = doc(db, ERROR_LOGS_COLLECTION, log.id);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(docRef);
      if (!snap.exists()) {
        tx.set(docRef, sanitizeForFirestore(log));
        return;
      }

      const prev = snap.data() as Partial<AppErrorLog>;
      const nextStatus: AppErrorStatus =
        prev.status === 'investigating' ? 'investigating' : 'open';

      tx.set(
        docRef,
        sanitizeForFirestore({
          ...prev,
          ...log,
          firstOccurredAt: prev.firstOccurredAt || log.firstOccurredAt,
          occurrenceCount: Math.max((prev.occurrenceCount || 0) + 1, log.occurrenceCount || 1),
          status: nextStatus,
          developerNote: prev.developerNote || log.developerNote,
          resolvedAt: undefined,
          resolvedBy: undefined,
        })
      );
    });
  } catch (err) {
    // Fallback without throwing or triggering handleFirestoreError loop
    console.warn('[error_logs] gagal kirim ke Cloud:', err);
  }
}

export async function updateErrorLogInFirestore(
  logId: string,
  updates: {
    status?: AppErrorStatus;
    developerNote?: string;
    resolvedAt?: string;
    resolvedBy?: string;
  }
): Promise<void> {
  const docRef = doc(db, ERROR_LOGS_COLLECTION, logId);
  const payload: Record<string, unknown> = {};
  if (updates.status !== undefined) payload.status = updates.status;
  if (updates.developerNote !== undefined) payload.developerNote = updates.developerNote;
  if ('resolvedAt' in updates) {
    payload.resolvedAt = updates.resolvedAt ?? deleteField();
  }
  if ('resolvedBy' in updates) {
    payload.resolvedBy = updates.resolvedBy ?? deleteField();
  }
  await setDoc(docRef, payload, { merge: true });
}

export async function deleteErrorLogFromFirestore(logId: string): Promise<void> {
  const docRef = doc(db, ERROR_LOGS_COLLECTION, logId);
  await deleteDoc(docRef);
}

export async function clearErrorLogsInFirestore(logIds: string[]): Promise<void> {
  if (!logIds || logIds.length === 0) return;
  const BATCH_SIZE = 400;
  for (let i = 0; i < logIds.length; i += BATCH_SIZE) {
    const slice = logIds.slice(i, i + BATCH_SIZE);
    const batch = writeBatch(db);
    slice.forEach((id) => {
      batch.delete(doc(db, ERROR_LOGS_COLLECTION, id));
    });
    await batch.commit();
  }
}

export interface FirestoreCollectionProbeItem {
  collection: string;
  accessibleWithoutAuth: boolean;
  blockedByRules: boolean;
  note: string;
}

export interface FirestoreSecurityProbeResult {
  checkedAt: string;
  latencyMs: number;
  projectId: string;
  databaseId: string;
  hasFirebaseAuthUser: boolean;
  authEmail: string | null;
  authEmailVerified: boolean;
  unauthenticatedReadOpenCount: number;
  collections: FirestoreCollectionProbeItem[];
  probeError?: string;
}

/**
 * Performs a non-destructive unauthenticated REST read probe against Firestore endpoints
 * (explicitly WITHOUT sending any Authorization token) so even an authenticated Developer
 * can verify that server-side firestore.rules reject anonymous/unauthenticated requests.
 */
export async function probeFirestoreSecurityExposure(): Promise<FirestoreSecurityProbeResult> {
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const currentUser = auth.currentUser;
  const hasFirebaseAuthUser = Boolean(currentUser);
  const restBase = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/${FIRESTORE_DATABASE_ID}/documents`;

  const probeUnauthenticatedRest = async (
    colName: string,
    suffix: string,
    isCollectionQuery = false
  ): Promise<FirestoreCollectionProbeItem> => {
    try {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? window.setTimeout(() => controller.abort(), 5000) : null;
      const response = isCollectionQuery
        ? await fetch(`${restBase}:runQuery`, {
            method: 'POST',
            headers: {
              Accept: 'application/json',
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              structuredQuery: {
                from: [{ collectionId: colName }],
                limit: 1,
              },
            }),
            signal: controller?.signal,
          })
        : await fetch(`${restBase}/${colName}${suffix}`, {
            method: 'GET',
            headers: {
              Accept: 'application/json',
            },
            signal: controller?.signal,
          });
      if (timer !== null) window.clearTimeout(timer);

      if (response.status === 401 || response.status === 403) {
        return {
          collection: colName,
          accessibleWithoutAuth: false,
          blockedByRules: true,
          note: `Ditolak server Firestore tanpa login (HTTP ${response.status} Forbidden).`,
        };
      }

      if (response.ok) {
        return {
          collection: colName,
          accessibleWithoutAuth: true,
          blockedByRules: false,
          note: `Akses aktif tanpa login email (HTTP ${response.status} · validasi skema rules terpasang).`,
        };
      }

      if (response.status === 404) {
        return {
          collection: colName,
          accessibleWithoutAuth: true,
          blockedByRules: false,
          note: 'Endpoint baca langsung diizinkan aturan Firestore (HTTP 404 dokumen tidak ada).',
        };
      }

      return {
        collection: colName,
        accessibleWithoutAuth: false,
        blockedByRules: false,
        note: `Status respons server: HTTP ${response.status}.`,
      };
    } catch (err: any) {
      const msg = String(err?.message || err || '');
      return {
        collection: colName,
        accessibleWithoutAuth: false,
        blockedByRules: false,
        note: `Probe REST tidak terjangkau (${msg.slice(0, 70)}).`,
      };
    }
  };

  try {
    const results = await Promise.all([
      probeUnauthenticatedRest(SETTINGS_COLLECTION, `/${MAIN_SETTINGS_DOC_ID}`),
      probeUnauthenticatedRest(DEVELOPER_COLLECTION, `/${DEVELOPER_CONFIG_DOC_ID}`),
      probeUnauthenticatedRest(INVOICES_COLLECTION, '', true),
      probeUnauthenticatedRest(CUSTOMERS_COLLECTION, '', true),
      probeUnauthenticatedRest(ACTIVATION_CODES_COLLECTION, '', true),
    ]);

    const endedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    return {
      checkedAt: new Date().toISOString(),
      latencyMs: Math.max(1, Math.round(endedAt - startedAt)),
      projectId: FIREBASE_PROJECT_ID,
      databaseId: FIRESTORE_DATABASE_ID,
      hasFirebaseAuthUser,
      authEmail: currentUser?.email || null,
      authEmailVerified: Boolean(currentUser?.emailVerified),
      unauthenticatedReadOpenCount: results.filter((r) => r.accessibleWithoutAuth).length,
      collections: results,
    };
  } catch (err: any) {
    const endedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    return {
      checkedAt: new Date().toISOString(),
      latencyMs: Math.max(1, Math.round(endedAt - startedAt)),
      projectId: FIREBASE_PROJECT_ID,
      databaseId: FIRESTORE_DATABASE_ID,
      hasFirebaseAuthUser,
      authEmail: currentUser?.email || null,
      authEmailVerified: Boolean(currentUser?.emailVerified),
      unauthenticatedReadOpenCount: 0,
      collections: [],
      probeError: err?.message || 'Gagal menjalankan probe keamanan Firestore.',
    };
  }
}
