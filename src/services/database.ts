import type {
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
import * as fb from './firebase';
import * as sb from './supabase';

export type DatabaseProvider = 'firebase' | 'supabase';

const DB_PROVIDER_STORAGE_KEY = 'cashback_app_db_provider_v1';

export function getActiveDatabaseProvider(): DatabaseProvider {
  try {
    const saved = localStorage.getItem(DB_PROVIDER_STORAGE_KEY);
    if (saved === 'supabase' || saved === 'firebase') return saved;
  } catch {
    // ignore
  }
  return 'firebase';
}

export function setActiveDatabaseProvider(provider: DatabaseProvider): void {
  try {
    localStorage.setItem(DB_PROVIDER_STORAGE_KEY, provider);
  } catch {
    // ignore
  }
}

export function isUsingSupabase(): boolean {
  return getActiveDatabaseProvider() === 'supabase';
}

export type { ActiveLicenseCloudState, TableInitResult } from './firebase';
export {
  onAuthUserChanged,
  logoutUser,
  resolveUserServerAccess,
  FIREBASE_PROJECT_ID,
  FIRESTORE_DATABASE_ID,
} from './firebase';
export {
  SUPABASE_PROJECT_ID,
  getSupabaseConfig,
  saveSupabaseConfigOverride,
  probeSupabaseStatus,
  migrateAllDataToSupabase,
  testSupabaseConnection,
} from './supabase';

export function isFirestoreQuotaExhausted(): boolean {
  return isUsingSupabase() ? false : fb.isFirestoreQuotaExhausted();
}

export async function resolveGlobalDatabaseProvider(): Promise<DatabaseProvider> {
  const remote = await sb.readGlobalDatabaseProviderFromSupabase();
  if (remote) {
    setActiveDatabaseProvider(remote.provider);
    return remote.provider;
  }
  return getActiveDatabaseProvider();
}

export async function switchGlobalDatabaseProvider(
  provider: DatabaseProvider
): Promise<{ syncedGlobally: boolean; errorMessage?: string }> {
  setActiveDatabaseProvider(provider);
  const res = await sb.writeGlobalDatabaseProviderToSupabase(provider);
  return {
    syncedGlobally: res.ok,
    errorMessage: res.errorMessage,
  };
}

export function subscribeGlobalDatabaseProvider(
  onRemoteChange: (provider: DatabaseProvider) => void
): () => void {
  return sb.subscribeGlobalDatabaseProviderFromSupabase((state) => {
    onRemoteChange(state.provider);
  });
}

export function testFirestoreConnection(): Promise<boolean> {
  return isUsingSupabase() ? sb.testSupabaseConnection() : fb.testFirestoreConnection();
}

export function ensureFirestoreTablesExist(
  initialInvoices: Invoice[],
  initialCustomers: CustomerMaster[],
  defaultSettings: CashbackSettings
) {
  return isUsingSupabase()
    ? sb.ensureSupabaseTablesReady(initialInvoices, initialCustomers, defaultSettings)
    : fb.ensureFirestoreTablesExist(initialInvoices, initialCustomers, defaultSettings);
}

export function forceSyncAllToFirestore(
  invoices: Invoice[],
  customers: CustomerMaster[],
  settings: CashbackSettings
) {
  return isUsingSupabase()
    ? sb.forceSyncAllToSupabase(invoices, customers, settings)
    : fb.forceSyncAllToFirestore(invoices, customers, settings);
}

export function subscribeFirestoreAuthorizedStaff(
  onData: (staff: AuthorizedStaffRecord[]) => void,
  onError?: (err: Error) => void
) {
  return isUsingSupabase()
    ? sb.subscribeSupabaseAuthorizedStaff(onData, onError)
    : fb.subscribeFirestoreAuthorizedStaff(onData, onError);
}

export function saveAuthorizedStaffToFirestore(record: AuthorizedStaffRecord) {
  return isUsingSupabase()
    ? sb.saveAuthorizedStaffToSupabase(record)
    : fb.saveAuthorizedStaffToFirestore(record);
}

export function deleteAuthorizedStaffFromFirestore(emailId: string) {
  return isUsingSupabase()
    ? sb.deleteAuthorizedStaffFromSupabase(emailId)
    : fb.deleteAuthorizedStaffFromFirestore(emailId);
}

export function subscribeFirestoreInvoices(
  onData: (invoices: Invoice[]) => void,
  onError?: (err: Error) => void
) {
  return isUsingSupabase()
    ? sb.subscribeSupabaseInvoices(onData, onError)
    : fb.subscribeFirestoreInvoices(onData, onError);
}

export function saveInvoiceToFirestore(invoice: Invoice) {
  return isUsingSupabase()
    ? sb.saveInvoiceToSupabase(invoice)
    : fb.saveInvoiceToFirestore(invoice);
}

export function deleteInvoiceFromFirestore(invoiceId: string) {
  return isUsingSupabase()
    ? sb.deleteInvoiceFromSupabase(invoiceId)
    : fb.deleteInvoiceFromFirestore(invoiceId);
}

export function batchUpdateInvoicesInFirestore(invoices: Invoice[]) {
  return isUsingSupabase()
    ? sb.batchUpdateInvoicesInSupabase(invoices)
    : fb.batchUpdateInvoicesInFirestore(invoices);
}

export function subscribeFirestoreCustomers(
  onData: (customers: CustomerMaster[]) => void,
  onError?: (err: Error) => void
) {
  return isUsingSupabase()
    ? sb.subscribeSupabaseCustomers(onData, onError)
    : fb.subscribeFirestoreCustomers(onData, onError);
}

export function saveCustomerToFirestore(customer: CustomerMaster) {
  return isUsingSupabase()
    ? sb.saveCustomerToSupabase(customer)
    : fb.saveCustomerToFirestore(customer);
}

export function batchUpdateCustomersInFirestore(customers: CustomerMaster[]) {
  return isUsingSupabase()
    ? sb.batchUpdateCustomersInSupabase(customers)
    : fb.batchUpdateCustomersInFirestore(customers);
}

export function deleteCustomerFromFirestore(customerId: string) {
  return isUsingSupabase()
    ? sb.deleteCustomerFromSupabase(customerId)
    : fb.deleteCustomerFromFirestore(customerId);
}

export function subscribeFirestoreSettings(
  onData: (settings: CashbackSettings) => void,
  onError?: (err: Error) => void
) {
  return isUsingSupabase()
    ? sb.subscribeSupabaseSettings(onData, onError)
    : fb.subscribeFirestoreSettings(onData, onError);
}

export function saveSettingsToFirestore(settings: CashbackSettings) {
  return isUsingSupabase()
    ? sb.saveSettingsToSupabase(settings)
    : fb.saveSettingsToFirestore(settings);
}

export function subscribeFirestoreCancelRequests(
  onData: (requests: DisbursementCancelRequest[]) => void,
  onError?: (err: Error) => void
) {
  return isUsingSupabase()
    ? sb.subscribeSupabaseCancelRequests(onData, onError)
    : fb.subscribeFirestoreCancelRequests(onData, onError);
}

export function saveCancelRequestToFirestore(req: DisbursementCancelRequest) {
  return isUsingSupabase()
    ? sb.saveCancelRequestToSupabase(req)
    : fb.saveCancelRequestToFirestore(req);
}

export function subscribeFirestoreNotifications(
  onData: (
    notifications: TransactionNotification[],
    meta?: { fromCache: boolean; hasPendingWrites: boolean }
  ) => void,
  onError?: (err: Error) => void
) {
  return isUsingSupabase()
    ? sb.subscribeSupabaseNotifications(onData, onError)
    : fb.subscribeFirestoreNotifications(onData, onError);
}

export function saveNotificationToFirestore(notif: TransactionNotification) {
  return isUsingSupabase()
    ? sb.saveNotificationToSupabase(notif)
    : fb.saveNotificationToFirestore(notif);
}

export function deleteNotificationFromFirestore(notificationId: string) {
  return isUsingSupabase()
    ? sb.deleteNotificationFromSupabase(notificationId)
    : fb.deleteNotificationFromFirestore(notificationId);
}

export function deleteAllNotificationsFromFirestore() {
  return isUsingSupabase()
    ? sb.deleteAllNotificationsFromSupabase()
    : fb.deleteAllNotificationsFromFirestore();
}

export function subscribeFirestoreDeveloperConfig(
  onData: (config: DeveloperConfig) => void,
  onError?: (err: Error) => void
) {
  return isUsingSupabase()
    ? sb.subscribeSupabaseDeveloperConfig(onData, onError)
    : fb.subscribeFirestoreDeveloperConfig(onData, onError);
}

export function saveDeveloperConfigToFirestore(config: DeveloperConfig) {
  return isUsingSupabase()
    ? sb.saveDeveloperConfigToSupabase(config)
    : fb.saveDeveloperConfigToFirestore(config);
}

export function subscribeFirestoreActiveLicense(
  onData: (state: fb.ActiveLicenseCloudState) => void,
  onError?: (err: Error) => void
) {
  return isUsingSupabase()
    ? sb.subscribeSupabaseActiveLicense(onData, onError)
    : fb.subscribeFirestoreActiveLicense(onData, onError);
}

export function saveActiveLicenseToFirestore(license: RedeemedLicense) {
  return isUsingSupabase()
    ? sb.saveActiveLicenseToSupabase(license)
    : fb.saveActiveLicenseToFirestore(license);
}

export function clearActiveLicenseInFirestore() {
  return isUsingSupabase()
    ? sb.clearActiveLicenseInSupabase()
    : fb.clearActiveLicenseInFirestore();
}

export function subscribeFirestorePurchaseRequests(
  onData: (requests: PackagePurchaseRequest[]) => void,
  onError?: (err: Error) => void
) {
  return isUsingSupabase()
    ? sb.subscribeSupabasePurchaseRequests(onData, onError)
    : fb.subscribeFirestorePurchaseRequests(onData, onError);
}

export function subscribeFirestoreActivationCodes(
  onData: (codes: ActivationCodeRecord[], meta?: { fromCache: boolean }) => void,
  onError?: (err: Error) => void
) {
  return isUsingSupabase()
    ? sb.subscribeSupabaseActivationCodes(onData, onError)
    : fb.subscribeFirestoreActivationCodes(onData, onError);
}

export function createPurchaseRequestInFirestore(req: PackagePurchaseRequest) {
  return isUsingSupabase()
    ? sb.createPurchaseRequestInSupabase(req)
    : fb.createPurchaseRequestInFirestore(req);
}

export function approvePurchaseRequestAndIssueCode(
  request: PackagePurchaseRequest,
  developerName: string,
  developerNote?: string
) {
  return isUsingSupabase()
    ? sb.approvePurchaseRequestAndIssueCodeSupabase(request, developerName, developerNote)
    : fb.approvePurchaseRequestAndIssueCode(request, developerName, developerNote);
}

export function rejectPurchaseRequestInFirestore(
  requestId: string,
  developerName: string,
  developerNote?: string
) {
  return isUsingSupabase()
    ? sb.rejectPurchaseRequestInSupabase(requestId, developerName, developerNote)
    : fb.rejectPurchaseRequestInFirestore(requestId, developerName, developerNote);
}

export function createSingleUseActivationCodeInFirestore(
  pkg: ActivationPackage,
  issuedToName?: string,
  createdBy?: string
) {
  return isUsingSupabase()
    ? sb.createSingleUseActivationCodeInSupabase(pkg, issuedToName, createdBy)
    : fb.createSingleUseActivationCodeInFirestore(pkg, issuedToName, createdBy);
}

export function revokeActivationCodeInFirestore(codeId: string) {
  return isUsingSupabase()
    ? sb.revokeActivationCodeInSupabase(codeId)
    : fb.revokeActivationCodeInFirestore(codeId);
}

export function redeemSingleUseCodeInFirestore(
  inputCode: string,
  deviceId: string,
  deviceLabel: string
) {
  return isUsingSupabase()
    ? sb.redeemSingleUseCodeInSupabase(inputCode, deviceId, deviceLabel)
    : fb.redeemSingleUseCodeInFirestore(inputCode, deviceId, deviceLabel);
}

export function deleteAllDataFromFirestore() {
  return isUsingSupabase() ? sb.deleteAllDataFromSupabase() : fb.deleteAllDataFromFirestore();
}

export function deleteAllInvoicesFromFirestore() {
  return isUsingSupabase()
    ? sb.deleteAllInvoicesFromSupabase()
    : fb.deleteAllInvoicesFromFirestore();
}

export function deleteAllCancelRequestsFromFirestore() {
  return isUsingSupabase()
    ? sb.deleteAllCancelRequestsFromSupabase()
    : fb.deleteAllCancelRequestsFromFirestore();
}

export function restoreBackupToFirestore(
  invoices: Invoice[],
  customers: CustomerMaster[],
  settings?: CashbackSettings
) {
  return isUsingSupabase()
    ? sb.restoreBackupToSupabase(invoices, customers, settings)
    : fb.restoreBackupToFirestore(invoices, customers, settings);
}

export function subscribeFirestoreErrorLogs(
  onData: (
    logs: AppErrorLog[],
    meta?: { fromCache: boolean; hasPendingWrites: boolean }
  ) => void,
  onError?: (err: Error) => void
) {
  return isUsingSupabase()
    ? sb.subscribeSupabaseErrorLogs(onData, onError)
    : fb.subscribeFirestoreErrorLogs(onData, onError);
}

export function saveErrorLogToFirestore(log: AppErrorLog) {
  return isUsingSupabase()
    ? sb.saveErrorLogToSupabase(log)
    : fb.saveErrorLogToFirestore(log);
}

export function updateErrorLogInFirestore(
  logId: string,
  patch: {
    status: AppErrorStatus;
    developerNote?: string;
    resolvedAt?: string;
    resolvedBy?: string;
  }
) {
  return isUsingSupabase()
    ? sb.updateErrorLogInSupabase(logId, patch)
    : fb.updateErrorLogInFirestore(logId, patch);
}

export function deleteErrorLogFromFirestore(logId: string) {
  return isUsingSupabase()
    ? sb.deleteErrorLogFromSupabase(logId)
    : fb.deleteErrorLogFromFirestore(logId);
}

export function clearErrorLogsInFirestore(logIds: string[]) {
  return isUsingSupabase()
    ? sb.clearErrorLogsInSupabase(logIds)
    : fb.clearErrorLogsInFirestore(logIds);
}
