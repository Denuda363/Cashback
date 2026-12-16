export type ClaimStatus = 'pending' | 'ready' | 'disbursed';

export type PayoutMethod = 'transfer_bank' | 'e_wallet' | 'potongan_belanja' | 'tunai';

export type CustomerBenefitType = 'cashback_parcel' | 'cashback_only' | 'parcel_only';

export interface TierRule {
  id: string;
  minSpend: number;
  maxSpend: number | null; // null means unbounded
  percentage: number;
  label: string;
}

export interface CompanyProfile {
  companyName: string;
  logoUrl?: string;
  tagline?: string;
  address?: string;
  city?: string;
  phone?: string;
  email?: string;
  website?: string;
  taxNumber?: string; // NPWP / NIB
  picName?: string; // Nama Penanggung Jawab / Pimpinan
  picTitle?: string; // Jabatan, contoh: Manager Keuangan / Store Manager
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountHolder?: string;
  footerNotes?: string;
}

export interface CashbackSettings {
  mode: 'flat' | 'tiered';
  flatPercentage: number; // e.g. 5.0 for 5%
  tiers: TierRule[];
  minPurchaseAmount: number; // e.g. 50000
  maxCashbackPerTransaction: number | null; // e.g. 500000 or null for unlimited
  rounding: 'exact' | 'round_hundred' | 'round_thousand';
  claimValidityDays: number; // e.g. 30 days
  storeName: string;
  currency: string;
  minSpendForParcel?: number; // e.g. 5000000
  excludedCustomerNames?: string[]; // Names of customers disqualified/excluded from receiving cashback
  customerBenefitOverrides?: Record<string, CustomerBenefitType>; // Manual configuration of benefit per customer (clean lowercase name -> benefit)
  customerCashbackOverrides?: Record<string, number>; // Manual / rounded total cashback override per customer (clean lowercase name -> Rp amount)
  companyProfile?: CompanyProfile; // Profil identitas perusahaan / toko
  adminPin?: string; // Legacy PIN (akan otomatis dihapus setelah dimigrasi ke hash PBKDF2)
  adminPinHash?: string; // Hash PBKDF2-SHA256 untuk PIN Mode Admin
  adminPinSalt?: string; // Salt kriptografis PIN Admin
  hasAdminPinConfigured?: boolean;
  superUserPinHash?: string; // Hash PBKDF2-SHA256 untuk PIN Mode Super User
  superUserPinSalt?: string; // Salt kriptografis PIN Super User
  hasSuperUserPinConfigured?: boolean;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  date: string; // ISO date 'YYYY-MM-DD'
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  category: string;
  itemsDescription?: string;
  purchaseAmount: number;
  cashbackPercentage: number; // effective applied %
  cashbackAmount: number; // calculated cashback in Rp
  claimStatus: ClaimStatus;
  payoutMethod: PayoutMethod;
  disbursedDate?: string;
  disbursedAt?: string;
  recipientName?: string;
  disbursedBy?: string; // Nama petugas yang menyerahkan cashback
  disbursementProofPhoto?: string; // Base64 data URL of proof of payment / handover photo
  disbursementSignature?: string; // Base64 data URL of digital electronic signature
  disbursementNotes?: string;
  notes?: string;
  getParcel?: boolean;
  benefitType?: CustomerBenefitType; // 'cashback_parcel' | 'cashback_only' | 'parcel_only'
  createdAt: string;
}

export interface CustomerSummary {
  customerCode?: string;
  customerName: string;
  customerPhone: string;
  totalPurchase: number;
  totalCashback: number;
  disbursedCashback: number;
  pendingCashback: number;
  readyCashback: number;
  invoiceCount: number;
  lastPurchaseDate: string;
  tier: 'Platinum' | 'Gold' | 'Silver' | 'Bronze';
  rank?: number;
  getParcel?: boolean;
  benefitType?: CustomerBenefitType; // 'cashback_parcel' | 'cashback_only' | 'parcel_only'
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountHolder?: string;
  eWalletType?: string;
  eWalletNumber?: string;
  preferredPayoutMethod?: PayoutMethod;
  invoices?: Invoice[];
  isExcludedFromCashback?: boolean;
  lastDisbursedDate?: string;
  lastDisbursedAt?: string;
  recipientName?: string;
  disbursedBy?: string;
  disbursementProofPhoto?: string;
  disbursementSignature?: string;
  disbursementNotes?: string;
  disbursementPayoutMethod?: PayoutMethod;
  calculatedCashback?: number;
  isCashbackManualOverride?: boolean;
}

export interface CustomerMaster {
  id: string;
  customerCode: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  city?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountHolder?: string;
  eWalletType?: string;
  eWalletNumber?: string;
  preferredPayoutMethod?: PayoutMethod;
  notes?: string;
  joinedDate: string;
  createdAt?: string;
  isActive: boolean;
}

export type ActiveTab = 'dashboard' | 'top10' | 'invoices' | 'payout_records' | 'customers' | 'master_customers' | 'settings';

export type NavPosition = 'sidebar' | 'top' | 'bottom';

export type AppTheme =
  | 'classic'
  | 'glass'
  | '3d'
  | 'glossy'
  | 'motion3d'
  | 'neomorph'
  | 'emerald_gold'
  | 'cyber_prism'
  | 'titanium'
  | 'sunset_warm';

export type ClockStyle =
  | 'chronograph'
  | 'ivory_card'
  | 'flip_split'
  | 'nixie_amber'
  | 'emerald_matrix'
  | 'ultra_typo';

export type AppRole = 'admin' | 'petugas';

export type CancelRequestStatus = 'pending' | 'approved' | 'rejected' | 'executed';

export interface DisbursementCancelRequest {
  id: string;
  customerName: string;
  customerCode?: string;
  amount: number;
  requestedBy: string;
  reason: string;
  status: CancelRequestStatus;
  requestedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  adminNote?: string;
  executedAt?: string;
}

export type TransactionNotificationType =
  | 'invoice_created'
  | 'invoice_updated'
  | 'invoice_deleted'
  | 'invoice_imported'
  | 'status_updated'
  | 'disbursement_completed'
  | 'disbursement_reverted'
  | 'cancel_requested'
  | 'cancel_approved'
  | 'cancel_rejected'
  | 'customer_created'
  | 'customer_updated'
  | 'customer_deleted'
  | 'customer_imported'
  | 'cashback_adjusted'
  | 'settings_updated'
  | 'data_synced';

export interface TransactionNotification {
  id: string;
  type: TransactionNotificationType;
  title: string;
  message: string;
  customerName?: string;
  invoiceNumber?: string;
  amount?: number;
  actor?: string;
  sourceDeviceId?: string;
  sourceDeviceLabel?: string;
  targetTab?: ActiveTab;
  createdAt: string;
}

export type DeviceNotificationPermissionStatus = 'granted' | 'denied' | 'default' | 'unsupported';

export type FeatureState = 'enabled' | 'disabled' | 'premium';

export type FeatureSize = 'major' | 'medium' | 'micro';

export type FeatureCategory =
  | 'navigation_modules'
  | 'transactions_invoices'
  | 'disbursement_payout'
  | 'customers_analytics'
  | 'settings_appearance'
  | 'system_utilities';

export interface FeatureDefinition {
  id: string;
  name: string;
  description: string;
  size: FeatureSize;
  category: FeatureCategory;
  tabHint?: ActiveTab;
}

export interface ActivationPackage {
  id: string;
  name: string;
  code: string;
  description: string;
  price: number;
  durationDays: number | null; // null = selamanya / lifetime
  unlockAllPremium: boolean;
  featureIds: string[];
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface DeveloperConfig {
  username: string;
  password?: string; // Dikosongkan; hanya passwordHash + passwordSalt yang disimpan
  passwordHash?: string;
  passwordSalt?: string;
  hasPasswordConfigured?: boolean;
  developerName: string;
  developerTitle: string;
  developerWhatsapp: string;
  purchaseInstructions: string;
  featureStates: Record<string, FeatureState>;
  packages: ActivationPackage[];
  updatedAt: string;
}

export type ServerAccessRole = 'petugas' | 'admin' | 'developer';

export interface AuthorizedStaffRecord {
  id: string; // normalized lowercase email
  email: string;
  displayName?: string;
  role: ServerAccessRole;
  isActive: boolean;
  addedBy?: string;
  createdAt: string;
  updatedAt?: string;
}

export type PurchaseRequestStatus = 'pending' | 'approved' | 'rejected' | 'claimed';

export interface PackagePurchaseRequest {
  id: string;
  packageId: string;
  packageName: string;
  packagePrice: number;
  durationDays: number | null;
  unlockAllPremium: boolean;
  featureIds: string[];
  buyerName: string;
  buyerWhatsapp: string;
  buyerNote?: string;
  deviceId: string;
  deviceLabel: string;
  status: PurchaseRequestStatus;
  issuedCode?: string;
  requestedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  developerNote?: string;
  claimedAt?: string;
}

export type ActivationCodeStatus = 'available' | 'redeemed' | 'revoked';

export interface ActivationCodeRecord {
  id: string;
  code: string;
  packageId: string;
  packageName: string;
  packagePrice: number;
  durationDays: number | null;
  unlockAllPremium: boolean;
  featureIds: string[];
  purchaseRequestId?: string;
  issuedToName?: string;
  assignedDeviceId?: string;
  status: ActivationCodeStatus;
  redeemedByDeviceId?: string;
  redeemedDeviceLabel?: string;
  redeemedAt?: string;
  expiresAt?: string | null;
  revokedAt?: string;
  createdAt: string;
  createdBy?: string;
}

export interface RedeemedLicense {
  code: string;
  packageId: string;
  packageName: string;
  deviceId: string;
  unlockAllPremium?: boolean;
  featureIds?: string[];
  purchaseRequestId?: string;
  activatedAt: string;
  expiresAt?: string | null;
}

export type FeatureAccessStatus = 'allowed' | 'disabled' | 'locked_premium';

export type AppErrorSeverity = 'critical' | 'error' | 'warning';

export type AppErrorSource =
  | 'runtime_error'
  | 'unhandled_rejection'
  | 'react_boundary'
  | 'firestore'
  | 'console_error'
  | 'network'
  | 'manual_test';

export type AppErrorStatus = 'open' | 'investigating' | 'resolved';

export interface AppErrorLog {
  id: string;
  fingerprint: string;
  severity: AppErrorSeverity;
  source: AppErrorSource;
  status: AppErrorStatus;
  errorName: string;
  message: string;
  stack?: string;
  componentStack?: string;
  firestoreOperation?: string;
  firestorePath?: string;
  deviceId: string;
  deviceLabel: string;
  userAgent: string;
  viewport: string;
  appUrl: string;
  activeTab?: string;
  appRole?: AppRole;
  isOnline: boolean;
  occurrenceCount: number;
  firstOccurredAt: string;
  lastOccurredAt: string;
  suggestedFix: string;
  developerNote?: string;
  resolvedAt?: string;
  resolvedBy?: string;
}

