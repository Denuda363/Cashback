import React, { Suspense, lazy, useState, useMemo, useEffect, useRef } from 'react';
import { 
  loadStoredInvoices, 
  saveStoredInvoices, 
  loadStoredSettings, 
  saveStoredSettings, 
  loadStoredCustomers,
  saveStoredCustomers,
  loadStoredNavPosition,
  saveStoredNavPosition,
  loadStoredAppTheme,
  saveStoredAppTheme,
  loadStoredClockStyle,
  saveStoredClockStyle,
  loadStoredActiveTab,
  saveStoredActiveTab,
  loadStoredAppRole,
  saveStoredAppRole,
  loadStoredIsSuperUser,
  saveStoredIsSuperUser,
  loadStoredCancelRequests,
  saveStoredCancelRequests,
  loadOpenDisbursementTarget,
  saveOpenDisbursementTarget,
  clearOpenDisbursementTarget,
  clearAllDisbursementDrafts,
  loadOpenNewInvoiceModal,
  saveOpenNewInvoiceModal,
  aggregateCustomerSummaries,
  reconcileMasterCustomersWithInvoices,
  normalizeCustomerName,
  normalizePhone,
  isValidRealPhone,
  getNextCustomerCode,
  getTodayLocalYmd,
  exportBackupJSON,
  wipeAllLocalData,
  loadStoredNotifications,
  saveStoredNotifications,
  loadReadNotificationIds,
  saveReadNotificationIds,
  loadDeviceNotifEnabled,
  saveDeviceNotifEnabled,
  getOrCreateDeviceId,
  getDeviceLabel,
  loadPendingNotifications,
  savePendingNotifications,
  loadStoredDeveloperConfig,
  saveStoredDeveloperConfig,
  loadActiveRedeemedLicense,
  saveActiveRedeemedLicense,
  loadDeveloperSessionActive,
  saveDeveloperSessionActive,
  loadStoredPurchaseRequests,
  saveStoredPurchaseRequests,
  loadStoredActivationCodes,
  saveStoredActivationCodes,
  checkFeatureAccess,
  isLicenseValidForConfig,
  purgeAllSensitiveBrowserStorage,
  isLegacyDefaultPinOrPass,
  AppBackupData
} from './utils/storage';
import { hashSecretPbkdf2 } from './utils/cryptoAuth';
import { User } from 'firebase/auth';
import {
  loadStoredErrorLogs,
  saveStoredErrorLogs,
  subscribeErrorLogsChange,
  setErrorLogCloudSink,
  setErrorContextGetter,
  installGlobalErrorListeners,
  triggerDiagnosticTestError,
  flushOfflineErrorLogsToCloud,
} from './utils/errorLogger';
import {
  getDeviceNotificationPermission,
  isDisbursementNotification,
  requestDeviceNotificationPermission,
  sendDeviceSystemNotification,
  sendTestDeviceNotification,
} from './utils/notifications';
import { calculateCashback, formatRupiah, getBenefitLabel } from './utils/cashbackCalculator';
import {
  ActiveTab,
  ActivationCodeRecord,
  ActivationPackage,
  AppErrorLog,
  AppErrorStatus,
  AppRole,
  AppTheme,
  AuthorizedStaffRecord,
  ClaimStatus,
  ClockStyle,
  DeveloperConfig,
  DeviceNotificationPermissionStatus,
  DisbursementCancelRequest,
  Invoice,
  CashbackSettings,
  CustomerMaster,
  CustomerSummary,
  NavPosition,
  CustomerBenefitType,
  PackagePurchaseRequest,
  RedeemedLicense,
  ServerAccessRole,
  TransactionNotification,
  TransactionNotificationType,
} from './types/cashback';
import { FEATURE_BY_ID } from './data/featureRegistry';
import { FeatureGateProvider } from './context/FeatureGateContext';
import { SmartNavigation } from './components/SmartNavigation';
import { DateRangeFilterBar } from './components/DateRangeFilterBar';
import { LiveClockBanner } from './components/LiveClockBanner';
import { OfflineIndicator } from './components/OfflineIndicator';
import { FeatureBlockedNotice } from './components/FeatureBlockedNotice';
import type { CustomerDisbursementData } from './components/DisbursementModal';

function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  moduleKey: string
) {
  return lazy(async () => {
    const storageKey = `cashback_lazy_reload_${moduleKey}`;
    try {
      const mod = await factory();
      try {
        sessionStorage.removeItem(storageKey);
      } catch {
        // ignore
      }
      return mod;
    } catch (firstErr) {
      await new Promise((resolve) => window.setTimeout(resolve, 250));
      try {
        const retryMod = await factory();
        try {
          sessionStorage.removeItem(storageKey);
        } catch {
          // ignore
        }
        return retryMod;
      } catch (secondErr) {
        const message = secondErr instanceof Error ? secondErr.message : String(secondErr);
        const isChunkFetchError =
          message.includes('Failed to fetch dynamically imported module') ||
          message.includes('Importing a module script failed') ||
          message.includes('Loading chunk');
        if (isChunkFetchError) {
          try {
            if (!sessionStorage.getItem(storageKey)) {
              sessionStorage.setItem(storageKey, '1');
              window.location.reload();
              return new Promise<{ default: T }>(() => {});
            }
          } catch {
            // ignore
          }
        }
        throw firstErr;
      }
    }
  });
}

const DashboardAnalytics = lazyWithRetry(
  () => import('./components/DashboardAnalytics').then((m) => ({ default: m.DashboardAnalytics })),
  'DashboardAnalytics'
);
const Top10Leaderboard = lazyWithRetry(
  () => import('./components/Top10Leaderboard').then((m) => ({ default: m.Top10Leaderboard })),
  'Top10Leaderboard'
);
const InvoiceList = lazyWithRetry(
  () => import('./components/InvoiceList').then((m) => ({ default: m.InvoiceList })),
  'InvoiceList'
);
const CustomerSummaryView = lazyWithRetry(
  () =>
    import('./components/CustomerSummaryView').then((m) => ({ default: m.CustomerSummaryView })),
  'CustomerSummaryView'
);
const MasterCustomerList = lazyWithRetry(
  () => import('./components/MasterCustomerList').then((m) => ({ default: m.MasterCustomerList })),
  'MasterCustomerList'
);
const CashbackDisbursementRecords = lazyWithRetry(
  () =>
    import('./components/CashbackDisbursementRecords').then((m) => ({
      default: m.CashbackDisbursementRecords,
    })),
  'CashbackDisbursementRecords'
);
const SettingsPage = lazyWithRetry(
  () => import('./components/SettingsPage').then((m) => ({ default: m.SettingsPage })),
  'SettingsPage'
);
const DeveloperConsolePage = lazyWithRetry(
  () =>
    import('./components/DeveloperConsolePage').then((m) => ({ default: m.DeveloperConsolePage })),
  'DeveloperConsolePage'
);
const CustomerModal = lazyWithRetry(
  () => import('./components/CustomerModal').then((m) => ({ default: m.CustomerModal })),
  'CustomerModal'
);
const InvoiceModal = lazyWithRetry(
  () => import('./components/InvoiceModal').then((m) => ({ default: m.InvoiceModal })),
  'InvoiceModal'
);
const ReceiptModal = lazyWithRetry(
  () => import('./components/ReceiptModal').then((m) => ({ default: m.ReceiptModal })),
  'ReceiptModal'
);
const ExportModal = lazyWithRetry(
  () => import('./components/ExportModal').then((m) => ({ default: m.ExportModal })),
  'ExportModal'
);
const ImportExcelModal = lazyWithRetry(
  () => import('./components/ImportExcelModal').then((m) => ({ default: m.ImportExcelModal })),
  'ImportExcelModal'
);
const ImportCustomerModal = lazyWithRetry(
  () =>
    import('./components/ImportCustomerModal').then((m) => ({ default: m.ImportCustomerModal })),
  'ImportCustomerModal'
);
const UserGuideModal = lazyWithRetry(
  () => import('./components/UserGuideModal').then((m) => ({ default: m.UserGuideModal })),
  'UserGuideModal'
);
const PrintableGuideBookModal = lazyWithRetry(
  () =>
    import('./components/PrintableGuideBookModal').then((m) => ({
      default: m.PrintableGuideBookModal,
    })),
  'PrintableGuideBookModal'
);
const AboutModal = lazyWithRetry(
  () => import('./components/AboutModal').then((m) => ({ default: m.AboutModal })),
  'AboutModal'
);
const DisbursementModal = lazyWithRetry(
  () => import('./components/DisbursementModal').then((m) => ({ default: m.DisbursementModal })),
  'DisbursementModal'
);
const AdminPinModal = lazyWithRetry(
  () => import('./components/AdminPinModal').then((m) => ({ default: m.AdminPinModal })),
  'AdminPinModal'
);
const AdminCancelApprovalModal = lazyWithRetry(
  () =>
    import('./components/CancelRequestModal').then((m) => ({
      default: m.AdminCancelApprovalModal,
    })),
  'AdminCancelApprovalModal'
);
const NotificationCenterModal = lazyWithRetry(
  () =>
    import('./components/NotificationCenterModal').then((m) => ({
      default: m.NotificationCenterModal,
    })),
  'NotificationCenterModal'
);
const DeveloperLoginModal = lazyWithRetry(
  () =>
    import('./components/DeveloperLoginModal').then((m) => ({ default: m.DeveloperLoginModal })),
  'DeveloperLoginModal'
);
const PremiumLockModal = lazyWithRetry(
  () => import('./components/PremiumLockModal').then((m) => ({ default: m.PremiumLockModal })),
  'PremiumLockModal'
);

const TabLoadingFallback: React.FC = () => (
  <div className="flex items-center justify-center py-16">
    <div className="flex items-center gap-2.5 text-xs font-semibold text-slate-500">
      <div className="w-4 h-4 rounded-full border-2 border-slate-300 border-t-emerald-600 animate-spin" />
      <span>Memuat tampilan...</span>
    </div>
  </div>
);
import { CheckCircle2, FileSpreadsheet, Upload, BookOpen, Info, Lock, Terminal, Crown, ShieldCheck } from 'lucide-react';
import {
  getActiveDatabaseProvider,
  setActiveDatabaseProvider,
  resolveGlobalDatabaseProvider,
  subscribeGlobalDatabaseProvider,
  isFirestoreQuotaExhausted,
  testFirestoreConnection,
  ensureFirestoreTablesExist,
  forceSyncAllToFirestore,
  onAuthUserChanged,
  logoutUser,
  resolveUserServerAccess,
  subscribeFirestoreAuthorizedStaff,
  saveAuthorizedStaffToFirestore,
  deleteAuthorizedStaffFromFirestore,
  subscribeFirestoreInvoices,
  subscribeFirestoreCustomers,
  subscribeFirestoreSettings,
  subscribeFirestoreCancelRequests,
  subscribeFirestoreNotifications,
  subscribeFirestoreDeveloperConfig,
  subscribeFirestorePurchaseRequests,
  subscribeFirestoreActivationCodes,
  subscribeFirestoreActiveLicense,
  subscribeFirestoreErrorLogs,
  ActiveLicenseCloudState,
  saveActiveLicenseToFirestore,
  clearActiveLicenseInFirestore,
  saveInvoiceToFirestore,
  deleteInvoiceFromFirestore,
  saveCustomerToFirestore,
  deleteCustomerFromFirestore,
  saveSettingsToFirestore,
  saveCancelRequestToFirestore,
  saveNotificationToFirestore,
  saveDeveloperConfigToFirestore,
  saveErrorLogToFirestore,
  updateErrorLogInFirestore,
  deleteErrorLogFromFirestore,
  clearErrorLogsInFirestore,
  createPurchaseRequestInFirestore,
  approvePurchaseRequestAndIssueCode,
  rejectPurchaseRequestInFirestore,
  createSingleUseActivationCodeInFirestore,
  revokeActivationCodeInFirestore,
  redeemSingleUseCodeInFirestore,
  deleteNotificationFromFirestore,
  deleteAllNotificationsFromFirestore,
  batchUpdateInvoicesInFirestore,
  batchUpdateCustomersInFirestore,
  deleteAllDataFromFirestore,
  deleteAllInvoicesFromFirestore,
  deleteAllCancelRequestsFromFirestore,
  restoreBackupToFirestore,
} from './services/database';

const TAB_ORDER: ActiveTab[] = [
  'dashboard',
  'top10',
  'invoices',
  'payout_records',
  'customers',
  'master_customers',
  'settings',
];

const TAB_FEATURE_MAP: Record<ActiveTab, string> = {
  dashboard: 'tab_dashboard',
  top10: 'tab_top10',
  invoices: 'tab_invoices',
  payout_records: 'tab_payout_records',
  customers: 'tab_customers',
  master_customers: 'tab_master_customers',
  settings: 'tab_settings',
};

export default function App() {
  const [invoices, setInvoices] = useState<Invoice[]>(() => loadStoredInvoices());
  const [customers, setCustomers] = useState<CustomerMaster[]>(() => loadStoredCustomers());
  const [settings, setSettings] = useState<CashbackSettings>(() => loadStoredSettings());
  const [navPosition, setNavPosition] = useState<NavPosition>(() => loadStoredNavPosition());
  const [appTheme, setAppTheme] = useState<AppTheme>(() => loadStoredAppTheme());
  const [clockStyle, setClockStyle] = useState<ClockStyle>(() => loadStoredClockStyle());
  const [activeTab, setActiveTab] = useState<ActiveTab>(() => loadStoredActiveTab());
  const [appRole, setAppRole] = useState<AppRole>(() => loadStoredAppRole());
  const [isSuperUser, setIsSuperUser] = useState<boolean>(
    () => loadStoredAppRole() === 'admin' && loadStoredIsSuperUser()
  );
  const [cancelRequests, setCancelRequests] = useState<DisbursementCancelRequest[]>(() => loadStoredCancelRequests());
  const [notifications, setNotifications] = useState<TransactionNotification[]>(() =>
    loadStoredNotifications().filter(isDisbursementNotification)
  );
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>(() => loadReadNotificationIds());
  const [deviceNotifEnabled, setDeviceNotifEnabled] = useState<boolean>(() => loadDeviceNotifEnabled());
  const [devicePermission, setDevicePermission] = useState<DeviceNotificationPermissionStatus>(() =>
    getDeviceNotificationPermission()
  );
  const [isNotificationModalOpen, setIsNotificationModalOpen] = useState(false);
  const [isAdminPinModalOpen, setIsAdminPinModalOpen] = useState(false);
  const [isCancelApprovalsModalOpen, setIsCancelApprovalsModalOpen] = useState(false);
  const [currentDeviceId] = useState<string>(() => getOrCreateDeviceId());
  const [currentDeviceLabel] = useState<string>(() => getDeviceLabel());
  const [notifSyncError, setNotifSyncError] = useState<string | null>(null);

  // Developer Mode & Feature Licensing State
  const [developerConfig, setDeveloperConfig] = useState<DeveloperConfig>(() => loadStoredDeveloperConfig());
  const [activeLicense, setActiveLicense] = useState<RedeemedLicense | null>(() => loadActiveRedeemedLicense());
  const [purchaseRequests, setPurchaseRequests] = useState<PackagePurchaseRequest[]>(() => loadStoredPurchaseRequests());
  const [activationCodes, setActivationCodes] = useState<ActivationCodeRecord[]>(() => loadStoredActivationCodes());
  const [errorLogs, setErrorLogs] = useState<AppErrorLog[]>(() => loadStoredErrorLogs());
  const [hasSyncedActivationCodes, setHasSyncedActivationCodes] = useState<boolean>(false);
  const [isDeveloperLoggedIn, setIsDeveloperLoggedIn] = useState<boolean>(() => loadDeveloperSessionActive());
  const [isDeveloperConsoleOpen, setIsDeveloperConsoleOpen] = useState<boolean>(() => loadDeveloperSessionActive());
  const [developerBypassLocks, setDeveloperBypassLocks] = useState<boolean>(false);
  const [isDeveloperLoginOpen, setIsDeveloperLoginOpen] = useState<boolean>(false);
  const [isSavingDevConfig, setIsSavingDevConfig] = useState<boolean>(false);
  const [premiumModalState, setPremiumModalState] = useState<{ isOpen: boolean; featureId?: string | null }>({
    isOpen: false,
    featureId: null,
  });

  const devTapCountRef = useRef<number>(0);
  const devTapResetTimerRef = useRef<number | null>(null);
  const activeLicenseCloudStateRef = useRef<ActiveLicenseCloudState | null>(null);
  const latestActivationCodesRef = useRef<ActivationCodeRecord[]>(loadStoredActivationCodes());
  const hasSyncedCodesForBackfillRef = useRef<boolean>(false);
  const hasAttemptedBackfillRef = useRef<boolean>(false);

  const initialNotifsLoadedRef = useRef<boolean>(false);
  const seenNotifIdsRef = useRef<Set<string>>(new Set(loadStoredNotifications().map((n) => n.id)));
  const locallyDispatchedNotifIdsRef = useRef<Set<string>>(new Set());
  const pendingNotifsRef = useRef<TransactionNotification[]>(loadPendingNotifications());
  const deviceNotifEnabledRef = useRef<boolean>(deviceNotifEnabled);
  const isDeviceOsNotifAllowedRef = useRef<boolean>(true);

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [serverAccessRole, setServerAccessRole] = useState<ServerAccessRole | null>(null);
  const [isOwnerVerified, setIsOwnerVerified] = useState<boolean>(false);
  const [authorizedStaffList, setAuthorizedStaffList] = useState<AuthorizedStaffRecord[]>([]);

  useEffect(() => {
    deviceNotifEnabledRef.current = deviceNotifEnabled;
  }, [deviceNotifEnabled]);

  useEffect(() => {
    let active = true;
    const unsubAuth = onAuthUserChanged((user) => {
      if (!active) return;
      setAuthUser(user);
      if (!user) {
        setServerAccessRole(null);
        setIsOwnerVerified(false);
        return;
      }
      void resolveUserServerAccess(user).then((res) => {
        if (!active) return;
        if (res.authorized && res.role) {
          setServerAccessRole(res.role);
          setIsOwnerVerified(res.isOwner);
        } else {
          setServerAccessRole(null);
          setIsOwnerVerified(false);
        }
      });
    });
    return () => {
      active = false;
      unsubAuth();
    };
  }, []);

  useEffect(() => {
    setErrorLogCloudSink((log) => saveErrorLogToFirestore(log));
    const unsubLocalLogs = subscribeErrorLogsChange((updatedLogs) => {
      setErrorLogs(updatedLogs);
    });
    const uninstallListeners = installGlobalErrorListeners();
    return () => {
      uninstallListeners();
      unsubLocalLogs();
      setErrorLogCloudSink(null);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (devTapResetTimerRef.current !== null) {
        window.clearTimeout(devTapResetTimerRef.current);
      }
    };
  }, []);

  const handleSecretDeveloperTap = () => {
    if (devTapResetTimerRef.current !== null) {
      window.clearTimeout(devTapResetTimerRef.current);
    }
    devTapCountRef.current += 1;
    if (devTapCountRef.current >= 5) {
      devTapCountRef.current = 0;
      devTapResetTimerRef.current = null;
      if (isDeveloperLoggedIn) {
        setIsDeveloperConsoleOpen(true);
      } else {
        setIsDeveloperLoginOpen(true);
      }
      return;
    }
    devTapResetTimerRef.current = window.setTimeout(() => {
      devTapCountRef.current = 0;
      devTapResetTimerRef.current = null;
    }, 3000);
  };

  useEffect(() => {
    const syncPermission = () => {
      setDevicePermission(getDeviceNotificationPermission());
    };
    window.addEventListener('focus', syncPermission);
    document.addEventListener('visibilitychange', syncPermission);
    return () => {
      window.removeEventListener('focus', syncPermission);
      document.removeEventListener('visibilitychange', syncPermission);
    };
  }, []);

  const validActiveLicense = useMemo(
    () =>
      isLicenseValidForConfig(
        activeLicense,
        developerConfig,
        currentDeviceId,
        activationCodes,
        hasSyncedActivationCodes
      )
        ? activeLicense
        : null,
    [activeLicense, developerConfig, currentDeviceId, activationCodes, hasSyncedActivationCodes]
  );
  const devBypassActive = isDeveloperLoggedIn && developerBypassLocks;

  const getFeatureAccess = (featureId: string) =>
    checkFeatureAccess(
      featureId,
      developerConfig,
      validActiveLicense,
      devBypassActive,
      currentDeviceId,
      activationCodes,
      hasSyncedActivationCodes
    );
  const isFeatureVisible = (featureId: string) => getFeatureAccess(featureId) !== 'disabled';
  const isFeatureAllowed = (featureId: string) => getFeatureAccess(featureId) === 'allowed';

  useEffect(() => {
    isDeviceOsNotifAllowedRef.current = isFeatureAllowed('med_device_os_notifications');
  }, [developerConfig, validActiveLicense, devBypassActive, activationCodes, hasSyncedActivationCodes]);

  const canUseAdminMode = true;
  const effectiveAppRole: AppRole = appRole === 'admin' ? 'admin' : 'petugas';
  const effectiveIsSuperUser =
    effectiveAppRole === 'admin' && isSuperUser && isFeatureAllowed('med_superuser');
  const isPetugasReadOnly = effectiveAppRole !== 'admin';

  const preferredTab: ActiveTab =
    appRole !== 'admin' && activeTab === 'settings' ? 'payout_records' : activeTab;

  const availableNonSettingsTabs = useMemo(
    () =>
      TAB_ORDER.filter(
        (t) =>
          t !== 'settings' &&
          checkFeatureAccess(
            TAB_FEATURE_MAP[t],
            developerConfig,
            validActiveLicense,
            devBypassActive,
            currentDeviceId,
            activationCodes,
            hasSyncedActivationCodes
          ) !== 'disabled'
      ),
    [developerConfig, validActiveLicense, devBypassActive, currentDeviceId, activationCodes, hasSyncedActivationCodes]
  );

  const effectiveActiveTab: ActiveTab =
    getFeatureAccess(TAB_FEATURE_MAP[preferredTab]) !== 'disabled'
      ? preferredTab
      : availableNonSettingsTabs[0] || preferredTab;

  const prevTabRef = useRef<ActiveTab>(effectiveActiveTab);
  const [navTransition, setNavTransition] = useState<{
    key: number;
    direction: 'forward' | 'backward';
  }>({ key: 0, direction: 'forward' });
  const [showTransitionBeam, setShowTransitionBeam] = useState<boolean>(false);

  useEffect(() => {
    if (prevTabRef.current === effectiveActiveTab) return;
    const prevIdx = TAB_ORDER.indexOf(prevTabRef.current);
    const nextIdx = TAB_ORDER.indexOf(effectiveActiveTab);
    const direction: 'forward' | 'backward' =
      prevIdx === -1 || nextIdx === -1 || nextIdx >= prevIdx ? 'forward' : 'backward';
    prevTabRef.current = effectiveActiveTab;

    setNavTransition((prev) => ({ key: prev.key + 1, direction }));
    setShowTransitionBeam(true);

    if (typeof window !== 'undefined' && window.scrollY > 80) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    const timer = window.setTimeout(() => {
      setShowTransitionBeam(false);
    }, 520);

    return () => window.clearTimeout(timer);
  }, [effectiveActiveTab]);

  useEffect(() => {
    saveStoredActiveTab(activeTab);
  }, [activeTab]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', appTheme);
  }, [appTheme]);

  // Firebase Real-time Auto-Connection State (Direct & Automatic without login)
  const [isFirebaseConnected, setIsFirebaseConnected] = useState<boolean>(true);
  const [isSyncingWithCloud, setIsSyncingWithCloud] = useState<boolean>(false);

  // Track initial cloud load readiness & manually deleted names in this session
  const [isReadyForAutoReconcile, setIsReadyForAutoReconcile] = useState<boolean>(false);
  const suppressedCustomerNamesRef = useRef<Set<string>>(new Set());
  const isReconcilingRef = useRef<boolean>(false);

  // Toast feedback state with clean timer cancellation
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = (msg: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToastMessage(msg);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 3500);
  };

  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;

  const flushPendingNotifications = async () => {
    const queue = (pendingNotifsRef.current || []).filter(isDisbursementNotification);
    if (queue.length === 0) {
      if (pendingNotifsRef.current.length > 0) {
        pendingNotifsRef.current = [];
        savePendingNotifications([]);
      }
      return;
    }

    const remaining: TransactionNotification[] = [];
    for (const item of queue) {
      try {
        await saveNotificationToFirestore(item);
      } catch {
        remaining.push(item);
      }
    }
    pendingNotifsRef.current = remaining;
    savePendingNotifications(remaining);
  };

  // Cloud real-time synchronization lifecycle (direct access without mandatory email login)
  useEffect(() => {
    let isMounted = true;
    let invoicesSnapReady = false;
    let customersSnapReady = false;
    const canReadDeveloperCollections = isDeveloperLoggedIn || serverAccessRole === 'developer';
    const cleanups: Array<() => void> = [];

    const markReadyIfBothLoaded = () => {
      if (invoicesSnapReady && customersSnapReady) {
        setIsReadyForAutoReconcile(true);
      }
    };

    const attachRealtimeListeners = () => {
      const unsubInvoices = subscribeFirestoreInvoices(
      (liveInvoices) => {
        if (!isMounted) return;
        const nextInvoices = liveInvoices || [];
        setInvoices(nextInvoices);
        saveStoredInvoices(nextInvoices);
        invoicesSnapReady = true;
        markReadyIfBothLoaded();
      },
      () => {
        if (isMounted) setIsReadyForAutoReconcile(true);
      }
    );

    const unsubCustomers = subscribeFirestoreCustomers(
      (liveCustomers) => {
        if (!isMounted) return;
        const nextCustomers = liveCustomers || [];
        setCustomers(nextCustomers);
        saveStoredCustomers(nextCustomers);
        customersSnapReady = true;
        markReadyIfBothLoaded();
      },
      () => {
        if (isMounted) setIsReadyForAutoReconcile(true);
      }
    );

    const unsubSettings = subscribeFirestoreSettings((liveSettings) => {
      if (!isMounted) return;
      if (liveSettings) {
        setSettings(liveSettings);
        saveStoredSettings(liveSettings);
      }
    });

    const unsubCancelRequests = subscribeFirestoreCancelRequests((liveRequests) => {
      if (!isMounted) return;
      setCancelRequests(liveRequests);
      saveStoredCancelRequests(liveRequests);
    });

    const unsubDeveloperConfig = subscribeFirestoreDeveloperConfig((liveConfig) => {
      if (!isMounted) return;
      if (liveConfig) {
        setDeveloperConfig(liveConfig);
        saveStoredDeveloperConfig(liveConfig);
      }
    });

    const unsubPurchaseRequests = subscribeFirestorePurchaseRequests((liveOrders) => {
      if (!isMounted) return;
      setPurchaseRequests(liveOrders);
      saveStoredPurchaseRequests(liveOrders);
    });

    const tryBackfillActiveLicenseFromCodes = (codes: ActivationCodeRecord[]) => {
      if (hasAttemptedBackfillRef.current) return;
      if (!activeLicenseCloudStateRef.current || activeLicenseCloudStateRef.current.exists) return;
      if (!hasSyncedCodesForBackfillRef.current) return;

      hasAttemptedBackfillRef.current = true;
      const nowMs = Date.now();
      const activeRedeemed = codes
        .filter((c) => {
          if (c.status !== 'redeemed') return false;
          if (!c.expiresAt) return true;
          const expMs = new Date(c.expiresAt).getTime();
          return !Number.isNaN(expMs) && expMs > nowMs;
        })
        .sort((a, b) =>
          (b.redeemedAt || b.createdAt || '').localeCompare(a.redeemedAt || a.createdAt || '')
        );

      const latestRedeemed = activeRedeemed[0];
      if (!latestRedeemed) return;

      const backfilledLicense: RedeemedLicense = {
        code: latestRedeemed.code,
        packageId: latestRedeemed.packageId,
        packageName: latestRedeemed.packageName,
        deviceId: latestRedeemed.redeemedByDeviceId || currentDeviceId,
        unlockAllPremium: Boolean(latestRedeemed.unlockAllPremium),
        featureIds: Array.isArray(latestRedeemed.featureIds) ? latestRedeemed.featureIds : [],
        purchaseRequestId: latestRedeemed.purchaseRequestId,
        activatedAt: latestRedeemed.redeemedAt || latestRedeemed.createdAt || new Date().toISOString(),
        expiresAt: latestRedeemed.expiresAt ?? null,
      };

      setActiveLicense(backfilledLicense);
      saveActiveRedeemedLicense(backfilledLicense);
      void saveActiveLicenseToFirestore(backfilledLicense).catch((err) => {
        console.warn('Backfill lisensi aktif ke cloud gagal:', err);
      });
    };

    const unsubActiveLicense = subscribeFirestoreActiveLicense((cloudState) => {
      if (!isMounted) return;
      activeLicenseCloudStateRef.current = cloudState;
      if (cloudState.exists) {
        if (cloudState.active && cloudState.license) {
          setActiveLicense(cloudState.license);
          saveActiveRedeemedLicense(cloudState.license);
        } else {
          setActiveLicense(null);
          saveActiveRedeemedLicense(null);
        }
      } else {
        tryBackfillActiveLicenseFromCodes(latestActivationCodesRef.current);
      }
    });

    const unsubActivationCodes = canReadDeveloperCollections
      ? subscribeFirestoreActivationCodes((liveCodes, meta) => {
          if (!isMounted) return;
          latestActivationCodesRef.current = liveCodes;
          setActivationCodes(liveCodes);
          saveStoredActivationCodes(liveCodes);
          if ((meta && !meta.fromCache) || liveCodes.length > 0) {
            setHasSyncedActivationCodes(true);
            hasSyncedCodesForBackfillRef.current = true;
            tryBackfillActiveLicenseFromCodes(liveCodes);
          }
        })
      : () => {};

    const unsubAuthorizedStaff = isOwnerVerified
      ? subscribeFirestoreAuthorizedStaff((liveStaff) => {
          if (!isMounted) return;
          setAuthorizedStaffList(liveStaff);
        })
      : () => {};

    const unsubNotifications = subscribeFirestoreNotifications(
      (liveNotifs, meta) => {
        if (!isMounted) return;
        setNotifSyncError(null);
        if (meta && !meta.fromCache) {
          setIsFirebaseConnected(true);
          if (pendingNotifsRef.current.length > 0) {
            void flushPendingNotifications();
          }
        }

        const disbursementLiveNotifs = liveNotifs.filter(isDisbursementNotification);
        const liveIds = new Set(disbursementLiveNotifs.map((n) => n.id));
        const stillPending = pendingNotifsRef.current.filter(
          (p) => isDisbursementNotification(p) && !liveIds.has(p.id)
        );
        const mergedNotifs = [...stillPending, ...disbursementLiveNotifs]
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

        setNotifications(mergedNotifs);
        saveStoredNotifications(mergedNotifs);

        const nowMs = Date.now();
        const isInitialBatch = !initialNotifsLoadedRef.current;
        const newRemoteNotifs: TransactionNotification[] = [];

        for (const n of disbursementLiveNotifs) {
          const isFromThisDevice =
            n.sourceDeviceId === currentDeviceId || locallyDispatchedNotifIdsRef.current.has(n.id);
          const alreadySeen = seenNotifIdsRef.current.has(n.id);
          seenNotifIdsRef.current.add(n.id);

          if (!alreadySeen && !isFromThisDevice) {
            const createdMs = new Date(n.createdAt).getTime();
            const isRecent = !Number.isNaN(createdMs) && nowMs - createdMs <= 3 * 60 * 1000;
            if (!isInitialBatch || isRecent) {
              newRemoteNotifs.push(n);
            }
          }
        }

        initialNotifsLoadedRef.current = true;

        if (newRemoteNotifs.length > 0) {
          const newest = newRemoteNotifs[0];
          const sourceTag = newest.sourceDeviceLabel ? ` (${newest.sourceDeviceLabel})` : '';
          showToastRef.current(`Pencairan cashback${sourceTag}: ${newest.title}`);

          if (deviceNotifEnabledRef.current && isDeviceOsNotifAllowedRef.current) {
            for (const remoteItem of newRemoteNotifs.slice(0, 3)) {
              const createdMs = new Date(remoteItem.createdAt).getTime();
              if (!Number.isNaN(createdMs) && nowMs - createdMs <= 5 * 60 * 1000) {
                void sendDeviceSystemNotification(remoteItem);
              }
            }
          }
        }
      },
      (err) => {
        if (!isMounted) return;
        setNotifSyncError('Gagal sinkron notifikasi Cloud: ' + (err?.message || 'Periksa koneksi'));
      }
    );

      const unsubErrorLogs = canReadDeveloperCollections
        ? subscribeFirestoreErrorLogs((liveLogs, meta) => {
            if (!isMounted) return;
            const nowIso = new Date().toISOString();
            const legacySimId = 'err_manual_test_13m8rjw';
            let needsLegacySimResolve = false;

            const normalizedLive = liveLogs.map((item) => {
              if (item.id === legacySimId && item.status === 'open') {
                needsLegacySimResolve = true;
                return {
                  ...item,
                  status: 'resolved' as AppErrorStatus,
                  developerNote:
                    item.developerNote ||
                    'Log simulasi uji diagnostik terdahulu otomatis ditandai teratasi setelah pembaruan konteks halaman Developer Console & modul uji non-error.',
                  resolvedAt: nowIso,
                  resolvedBy: 'Sistem (Perbaikan Diagnostik)',
                };
              }
              return item;
            });

            if (needsLegacySimResolve) {
              void updateErrorLogInFirestore(legacySimId, {
                status: 'resolved',
                developerNote:
                  'Log simulasi uji diagnostik terdahulu otomatis ditandai teratasi setelah pembaruan konteks halaman Developer Console & modul uji non-error.',
                resolvedAt: nowIso,
                resolvedBy: 'Sistem (Perbaikan Diagnostik)',
              }).catch(() => {});
            }

            const liveIds = new Set(normalizedLive.map((l) => l.id));
            const nowMs = Date.now();
            const localUnsynced = loadStoredErrorLogs()
              .filter((localItem) => {
                if (liveIds.has(localItem.id)) return false;
                if (meta?.fromCache) return true;
                const ageMs = nowMs - new Date(localItem.lastOccurredAt).getTime();
                return !localItem.isOnline || (!Number.isNaN(ageMs) && ageMs >= 0 && ageMs < 10000);
              })
              .map((localItem) =>
                localItem.id === legacySimId && localItem.status === 'open'
                  ? {
                      ...localItem,
                      status: 'resolved' as AppErrorStatus,
                      developerNote:
                        localItem.developerNote ||
                        'Log simulasi uji diagnostik terdahulu otomatis ditandai teratasi setelah pembaruan konteks halaman Developer Console & modul uji non-error.',
                      resolvedAt: nowIso,
                      resolvedBy: 'Sistem (Perbaikan Diagnostik)',
                    }
                  : localItem
              );

            const merged = [...localUnsynced, ...normalizedLive]
              .sort((a, b) => (b.lastOccurredAt || '').localeCompare(a.lastOccurredAt || ''));
            setErrorLogs(merged);
            saveStoredErrorLogs(merged);
          })
        : () => {};

      cleanups.push(
        unsubInvoices,
        unsubCustomers,
        unsubSettings,
        unsubCancelRequests,
        unsubNotifications,
        unsubDeveloperConfig,
        unsubPurchaseRequests,
        unsubActiveLicense,
        unsubActivationCodes,
        unsubAuthorizedStaff,
        unsubErrorLogs
      );
    };

    const startSyncLifecycle = async () => {
      // 1. Resolve global database provider FIRST so every device (including fresh browsers)
      //    automatically uses the database selected on any other device.
      const prevProvider = getActiveDatabaseProvider();
      const resolvedProvider = await resolveGlobalDatabaseProvider();
      if (!isMounted) return;

      if (resolvedProvider !== prevProvider) {
        showToastRef.current(
          `Database otomatis disinkronkan ke ${resolvedProvider === 'supabase' ? 'Supabase PostgreSQL' : 'Firebase Firestore'}.`
        );
      }

      const connected = await testFirestoreConnection();
      if (!isMounted) return;
      setIsFirebaseConnected(connected);

      if (isFirestoreQuotaExhausted()) {
        setIsReadyForAutoReconcile(true);
        setNotifSyncError(
          'Kuota baca harian gratis Firestore habis (reset pukul 15:00 WIB). Mode cache lokal aktif — atau pindah ke Supabase di Pengaturan.'
        );
        showToastRef.current(
          'Kuota baca harian Firestore habis. Aplikasi berjalan dari cache lokal; Anda dapat beralih ke Supabase di Pengaturan.'
        );
        return;
      }

      attachRealtimeListeners();

      if (connected) {
        await flushPendingNotifications();
        try {
          const res = await ensureFirestoreTablesExist(invoices, customers, settings);
          if (isMounted && res.seededTables.length > 0) {
            showToastRef.current('Cloud aktif! Data tersinkronisasi otomatis.');
          }
        } catch (err) {
          console.warn('Auto table check error:', err);
        }
      } else {
        setIsReadyForAutoReconcile(true);
      }
    };

    void startSyncLifecycle();

    // Watch for cross-device database provider switches (auto-reloads cleanly when changed elsewhere)
    const unsubGlobalProvider = subscribeGlobalDatabaseProvider((remoteProvider) => {
      if (!isMounted) return;
      const currentProvider = getActiveDatabaseProvider();
      if (remoteProvider === currentProvider) return;

      const cooldownKey = 'cashback_db_auto_switch_ts';
      try {
        const lastSwitch = Number(sessionStorage.getItem(cooldownKey) || '0');
        if (Date.now() - lastSwitch < 5000) return;
        sessionStorage.setItem(cooldownKey, String(Date.now()));
      } catch {
        // ignore storage errors
      }

      setActiveDatabaseProvider(remoteProvider);
      showToastRef.current(
        `Perangkat lain mengalihkan database ke ${remoteProvider === 'supabase' ? 'Supabase PostgreSQL' : 'Firebase Firestore'}. Memuat ulang...`
      );
      window.setTimeout(() => {
        window.location.reload();
      }, 650);
    });

    const handleOnline = () => {
      void testFirestoreConnection().then((ok) => {
        if (!isMounted) return;
        setIsFirebaseConnected(ok);
        if (ok) {
          void flushPendingNotifications();
          void flushOfflineErrorLogsToCloud();
          if (cleanups.length === 0) {
            attachRealtimeListeners();
          }
        }
      });
    };
    const handleOffline = () => {
      setIsFirebaseConnected(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      isMounted = false;
      unsubGlobalProvider();
      cleanups.forEach((fn) => fn());
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [currentDeviceId, isDeveloperLoggedIn, serverAccessRole, isOwnerVerified]);

  // Keep Master Konsumen aligned with invoices — debounced & Admin-only to avoid multi-user write storms
  useEffect(() => {
    if (appRole !== 'admin') return;
    if (!isReadyForAutoReconcile || isReconcilingRef.current) return;
    if (invoices.length === 0 && customers.length === 0) return;

    const timer = window.setTimeout(() => {
      if (isReconcilingRef.current) return;
      const result = reconcileMasterCustomersWithInvoices(
        customers,
        invoices,
        suppressedCustomerNamesRef.current
      );

      if (!result.hasChanges) return;

      isReconcilingRef.current = true;
      setCustomers(result.syncedCustomers);
      saveStoredCustomers(result.syncedCustomers);

      const toSave = [...result.newCustomers, ...result.updatedCustomers];
      Promise.all([
        toSave.length > 0
          ? batchUpdateCustomersInFirestore(toSave).catch((err) => console.warn('Auto-reconcile customer save:', err))
          : Promise.resolve(),
        ...result.duplicateIdsToDelete.map((id) =>
          deleteCustomerFromFirestore(id).catch((err) => console.warn('Auto-reconcile duplicate delete:', err))
        ),
      ]).finally(() => {
        isReconcilingRef.current = false;
      });
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [appRole, isReadyForAutoReconcile, invoices, customers]);

  // Modals state
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState<boolean>(
    () => loadStoredAppRole() === 'admin' && loadOpenNewInvoiceModal()
  );
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerMaster | null>(null);
  const [isSettingsPageOpen, setIsSettingsPageOpen] = useState(false);

  useEffect(() => {
    saveOpenNewInvoiceModal(appRole === 'admin' && isInvoiceModalOpen && !editingInvoice);
  }, [appRole, isInvoiceModalOpen, editingInvoice]);

  useEffect(() => {
    const resolvedTab =
      isDeveloperLoggedIn && isDeveloperConsoleOpen
        ? 'developer_console'
        : isSettingsPageOpen
          ? 'settings'
          : activeTab;
    setErrorContextGetter(() => ({ activeTab: resolvedTab, appRole }));
  }, [activeTab, appRole, isDeveloperLoggedIn, isDeveloperConsoleOpen, isSettingsPageOpen]);
  const [receiptInvoice, setReceiptInvoice] = useState<Invoice | null>(null);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isImportCustomerModalOpen, setIsImportCustomerModalOpen] = useState(false);
  const [isGuideModalOpen, setIsGuideModalOpen] = useState(false);
  const [isPrintableBookOpen, setIsPrintableBookOpen] = useState(false);
  const [isAboutModalOpen, setIsAboutModalOpen] = useState(false);
  const [disbursingInvoice, setDisbursingInvoice] = useState<Invoice | null>(null);
  const [disbursingCustomer, setDisbursingCustomer] = useState<CustomerSummary | null>(null);

  // Cross-tab filters & Global Date Range Filter
  const [customerFilterForInvoices, setCustomerFilterForInvoices] = useState<string>('');
  const [startDateFilter, setStartDateFilter] = useState<string>('');
  const [endDateFilter, setEndDateFilter] = useState<string>('');



  // Filter invoices based on global date range (e.g. 1 Jan 2026 - 30 Des 2026)
  const dateFilteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      if (startDateFilter && inv.date < startDateFilter) return false;
      if (endDateFilter && inv.date > endDateFilter) return false;
      return true;
    });
  }, [invoices, startDateFilter, endDateFilter]);

  // Aggregated summaries & ranking based on active date range
  const customerSummaries = useMemo(() => {
    return aggregateCustomerSummaries(
      dateFilteredInvoices,
      settings.minSpendForParcel || 5000000,
      customers,
      settings.excludedCustomerNames || [],
      settings.customerBenefitOverrides || {},
      settings.customerCashbackOverrides || {}
    );
  }, [
    dateFilteredInvoices,
    settings.minSpendForParcel,
    customers,
    settings.excludedCustomerNames,
    settings.customerBenefitOverrides,
    settings.customerCashbackOverrides,
  ]);

  // Helpers to open/close disbursement modal while preserving target across refresh
  const openPremiumModal = (featureId?: string) => {
    setPremiumModalState({ isOpen: true, featureId: featureId || null });
  };

  const guardFeature = (featureId: string, onAllowed?: () => void): boolean => {
    const access = getFeatureAccess(featureId);
    if (access === 'allowed') {
      if (onAllowed) onAllowed();
      return true;
    }
    if (access === 'disabled') {
      const fName = FEATURE_BY_ID[featureId]?.name || 'Fitur ini';
      showToast(`${fName} sedang dinonaktifkan oleh Developer.`);
      return false;
    }
    openPremiumModal(featureId);
    return false;
  };

  const handleDeveloperSuccessLogin = async (verifiedPassword?: string) => {
    setIsDeveloperLoggedIn(true);
    saveDeveloperSessionActive(true);
    setIsDeveloperConsoleOpen(true);
    if (
      verifiedPassword &&
      (!developerConfig.passwordHash || !developerConfig.passwordSalt) &&
      !isLegacyDefaultPinOrPass(verifiedPassword)
    ) {
      try {
        const { hashHex, saltHex } = await hashSecretPbkdf2(verifiedPassword);
        const migrated: DeveloperConfig = {
          ...developerConfig,
          password: undefined,
          passwordHash: hashHex,
          passwordSalt: saltHex,
          hasPasswordConfigured: true,
          updatedAt: new Date().toISOString(),
        };
        setDeveloperConfig(migrated);
        saveStoredDeveloperConfig(migrated);
        await saveDeveloperConfigToFirestore(migrated);
      } catch (err) {
        console.warn('Auto-migrasi hash password Developer:', err);
      }
    }
    showToast('Login Developer berhasil. Halaman Kontrol Developer dibuka.');
  };

  const handleSetupInitialDeveloperPassword = async (username: string, newPassword: string) => {
    const { hashHex, saltHex } = await hashSecretPbkdf2(newPassword);
    const nextConfig: DeveloperConfig = {
      ...developerConfig,
      username: username.trim() || developerConfig.username || 'Denuda',
      password: undefined,
      passwordHash: hashHex,
      passwordSalt: saltHex,
      hasPasswordConfigured: true,
      updatedAt: new Date().toISOString(),
    };
    await handleUpdateDeveloperConfig(
      nextConfig,
      'Password Developer terenkripsi berhasil disimpan.'
    );
  };

  const handleSaveAuthorizedStaff = async (record: AuthorizedStaffRecord) => {
    await saveAuthorizedStaffToFirestore({
      ...record,
      addedBy: record.addedBy || authUser?.email || developerConfig.developerName || 'Owner',
    });
    showToast(`Akses Google untuk "${record.email}" (${record.role}) berhasil disimpan.`);
  };

  const handleDeleteAuthorizedStaff = async (emailId: string) => {
    await deleteAuthorizedStaffFromFirestore(emailId);
    showToast(`Akses Google untuk "${emailId}" dihapus.`);
  };

  const handleGoogleSignOut = async () => {
    try {
      await logoutUser();
    } catch (err) {
      console.warn('Logout Google warning:', err);
    }
    purgeAllSensitiveBrowserStorage();
    setInvoices([]);
    setCustomers([]);
    setCancelRequests([]);
    setNotifications([]);
    setPurchaseRequests([]);
    setActivationCodes([]);
    setErrorLogs([]);
    setAuthorizedStaffList([]);
    setActiveLicense(null);
    setAppRole('petugas');
    setIsSuperUser(false);
    setIsDeveloperLoggedIn(false);
    setIsDeveloperConsoleOpen(false);
    setDeveloperBypassLocks(false);
    setIsSettingsPageOpen(false);
    setServerAccessRole(null);
    setIsOwnerVerified(false);
    showToast('Berhasil keluar dari akun Google dan membersihkan cache sensitif perangkat.');
  };

  const handleDeveloperLogout = () => {
    setIsDeveloperLoggedIn(false);
    saveDeveloperSessionActive(false);
    setIsDeveloperConsoleOpen(false);
    setDeveloperBypassLocks(false);
    showToast('Keluar dari Mode Developer.');
  };

  const handleUpdateDeveloperConfig = async (nextConfig: DeveloperConfig, toastText?: string) => {
    setIsSavingDevConfig(true);
    const stamped: DeveloperConfig = {
      ...nextConfig,
      updatedAt: new Date().toISOString(),
    };
    setDeveloperConfig(stamped);
    saveStoredDeveloperConfig(stamped);
    try {
      await saveDeveloperConfigToFirestore(stamped);
      if (toastText) showToast(toastText);
    } catch (err) {
      console.warn('Firestore developer config save:', err);
      showToast(
        toastText
          ? `${toastText} (Tersimpan lokal — sinkron cloud tertunda)`
          : 'Pengaturan Developer tersimpan lokal.'
      );
    } finally {
      setIsSavingDevConfig(false);
    }
  };

  const handleSubmitPurchaseRequest = async (
    pkg: ActivationPackage,
    buyer: { buyerName: string; buyerWhatsapp: string; buyerNote?: string }
  ) => {
    const newReq: PackagePurchaseRequest = {
      id: `preq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      packageId: pkg.id,
      packageName: pkg.name,
      packagePrice: pkg.price,
      durationDays: pkg.durationDays ?? null,
      unlockAllPremium: Boolean(pkg.unlockAllPremium),
      featureIds: Array.isArray(pkg.featureIds) ? pkg.featureIds : [],
      buyerName: buyer.buyerName,
      buyerWhatsapp: buyer.buyerWhatsapp,
      buyerNote: buyer.buyerNote,
      deviceId: currentDeviceId,
      deviceLabel: currentDeviceLabel,
      status: 'pending',
      requestedAt: new Date().toISOString(),
    };

    await createPurchaseRequestInFirestore(newReq);
    setPurchaseRequests((prev) => {
      const next = [newReq, ...prev.filter((r) => r.id !== newReq.id)];
      saveStoredPurchaseRequests(next);
      return next;
    });
    showToast(`Pengajuan pembelian "${pkg.name}" dikirim. Menunggu ACC Developer.`);
  };

  const handleApprovePurchaseRequest = async (
    request: PackagePurchaseRequest,
    developerNote?: string
  ) => {
    const devActor = developerConfig.developerName || 'Denuda';
    const res = await approvePurchaseRequestAndIssueCode(request, devActor, developerNote);
    showToast(`Pembelian ${request.buyerName} di-ACC. Kode unik: ${res.code}`);
  };

  const handleRejectPurchaseRequest = async (
    request: PackagePurchaseRequest,
    developerNote?: string
  ) => {
    const devActor = developerConfig.developerName || 'Denuda';
    await rejectPurchaseRequestInFirestore(request.id, devActor, developerNote);
    showToast(`Pengajuan pembelian ${request.buyerName} ditolak.`);
  };

  const handleIssueSingleUseCode = async (
    pkg: ActivationPackage,
    issuedToName?: string
  ): Promise<ActivationCodeRecord> => {
    const devActor = developerConfig.developerName || 'Denuda';
    const created = await createSingleUseActivationCodeInFirestore(pkg, issuedToName, devActor);
    showToast(`Kode 1x pakai "${created.code}" diterbitkan.`);
    return created;
  };

  const handleRevokeActivationCode = async (codeRecord: ActivationCodeRecord) => {
    await revokeActivationCodeInFirestore(codeRecord.code);
    showToast(`Kode aktivasi "${codeRecord.code}" dicabut.`);
  };

  const handleRedeemCode = async (
    inputCode: string
  ): Promise<{ success: true; license: RedeemedLicense } | { success: false; error: string }> => {
    const res = await redeemSingleUseCodeInFirestore(
      inputCode,
      currentDeviceId,
      currentDeviceLabel
    );
    if (res.success) {
      setActiveLicense(res.license);
      saveActiveRedeemedLicense(res.license);
      showToast(`Paket aktivasi "${res.license.packageName}" aktif di seluruh perangkat aplikasi!`);
    }
    return res;
  };

  const handleDeactivateLicense = () => {
    setActiveLicense(null);
    saveActiveRedeemedLicense(null);
    void clearActiveLicenseInFirestore().catch((err) => {
      console.warn('Gagal melepas lisensi dari cloud:', err);
    });
    showToast('Kode lisensi dilepas dari aplikasi.');
  };

  const handleUpdateErrorLog = async (
    logId: string,
    updates: { status: AppErrorStatus; developerNote: string }
  ) => {
    const devName = developerConfig.developerName || 'Denuda';
    const nowIso = new Date().toISOString();
    const resolvedFields =
      updates.status === 'resolved'
        ? { resolvedAt: nowIso, resolvedBy: devName }
        : { resolvedAt: undefined, resolvedBy: undefined };

    setErrorLogs((prev) => {
      const next = prev.map((item) =>
        item.id === logId
          ? {
              ...item,
              status: updates.status,
              developerNote: updates.developerNote,
              ...resolvedFields,
            }
          : item
      );
      saveStoredErrorLogs(next);
      return next;
    });

    await updateErrorLogInFirestore(logId, {
      status: updates.status,
      developerNote: updates.developerNote,
      ...resolvedFields,
    }).catch((err) => {
      console.warn('Gagal sinkron status log error ke Cloud:', err);
    });
  };

  const handleDeleteErrorLog = async (logId: string) => {
    setErrorLogs((prev) => {
      const next = prev.filter((item) => item.id !== logId);
      saveStoredErrorLogs(next);
      return next;
    });
    await deleteErrorLogFromFirestore(logId).catch((err) => {
      console.warn('Gagal hapus log error dari Cloud:', err);
    });
    showToast('Log error dihapus.');
  };

  const handleClearErrorLogs = async (mode: 'resolved' | 'all') => {
    const targetIds =
      mode === 'resolved'
        ? errorLogs.filter((l) => l.status === 'resolved').map((l) => l.id)
        : errorLogs.map((l) => l.id);

    setErrorLogs((prev) => {
      const next = mode === 'resolved' ? prev.filter((l) => l.status !== 'resolved') : [];
      saveStoredErrorLogs(next);
      return next;
    });

    await clearErrorLogsInFirestore(targetIds).catch((err) => {
      console.warn('Gagal membersihkan log error di Cloud:', err);
    });
    showToast(
      mode === 'resolved'
        ? 'Semua log error berstatus Teratasi berhasil dibersihkan.'
        : 'Seluruh riwayat log error dikosongkan.'
    );
  };

  const handleTriggerTestErrorLog = () => {
    triggerDiagnosticTestError();
    showToast('Simulasi uji log error berhasil direkam.');
  };

  const hasAnyPremiumOrPackage = useMemo(
    () =>
      Object.values(developerConfig.featureStates || {}).some((s) => s === 'premium') ||
      developerConfig.packages.some((p) => p.isActive) ||
      validActiveLicense !== null,
    [developerConfig, validActiveLicense]
  );

  const openCustomerDisbursement = (cust: CustomerSummary) => {
    guardFeature('med_disbursement_process', () => {
      setDisbursingInvoice(null);
      setDisbursingCustomer(cust);
      saveOpenDisbursementTarget({ type: 'customer', key: normalizeCustomerName(cust.customerName) });
    });
  };

  const openInvoiceDisbursement = (inv: Invoice) => {
    guardFeature('med_disbursement_process', () => {
      setDisbursingCustomer(null);
      setDisbursingInvoice(inv);
      saveOpenDisbursementTarget({ type: 'invoice', key: inv.id });
    });
  };

  const closeDisbursementModal = () => {
    setDisbursingCustomer(null);
    setDisbursingInvoice(null);
    clearOpenDisbursementTarget();
  };

  // Restore open disbursement modal after a page refresh if user had it open while signing
  const [hasCheckedPendingDisbursementModal, setHasCheckedPendingDisbursementModal] = useState(false);
  useEffect(() => {
    if (hasCheckedPendingDisbursementModal) return;
    const savedTarget = loadOpenDisbursementTarget();
    if (!savedTarget) {
      setHasCheckedPendingDisbursementModal(true);
      return;
    }
    if (savedTarget.type === 'customer') {
      const targetKey = normalizeCustomerName(savedTarget.key);
      const matched = customerSummaries.find(
        (c) => normalizeCustomerName(c.customerName) === targetKey
      );
      if (matched) {
        setDisbursingCustomer(matched);
        setHasCheckedPendingDisbursementModal(true);
      }
    } else if (savedTarget.type === 'invoice') {
      const matchedInv = invoices.find((i) => i.id === savedTarget.key);
      if (matchedInv) {
        setDisbursingInvoice(matchedInv);
        setHasCheckedPendingDisbursementModal(true);
      }
    }
  }, [customerSummaries, invoices, hasCheckedPendingDisbursementModal]);

  const totalCashbackSum = useMemo(() => {
    return dateFilteredInvoices.reduce((sum, inv) => sum + inv.cashbackAmount, 0);
  }, [dateFilteredInvoices]);

  const pendingCancelRequestsCount = useMemo(
    () => cancelRequests.filter((r) => r.status === 'pending').length,
    [cancelRequests]
  );

  const unreadNotificationsCount = useMemo(() => {
    const readSet = new Set(readNotificationIds);
    return notifications.reduce((count, n) => count + (readSet.has(n.id) ? 0 : 1), 0);
  }, [notifications, readNotificationIds]);

  const pushTransactionNotification = (payload: {
    type: TransactionNotificationType;
    title: string;
    message: string;
    customerName?: string;
    invoiceNumber?: string;
    amount?: number;
    actor?: string;
    targetTab?: ActiveTab;
  }) => {
    if (!isDisbursementNotification(payload)) return;

    const newNotif: TransactionNotification = {
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type: payload.type,
      title: payload.title,
      message: payload.message,
      customerName: payload.customerName,
      invoiceNumber: payload.invoiceNumber,
      amount: typeof payload.amount === 'number' ? Math.round(payload.amount) : undefined,
      actor: payload.actor,
      sourceDeviceId: currentDeviceId,
      sourceDeviceLabel: currentDeviceLabel,
      targetTab: payload.targetTab || 'invoices',
      createdAt: new Date().toISOString(),
    };

    locallyDispatchedNotifIdsRef.current.add(newNotif.id);
    seenNotifIdsRef.current.add(newNotif.id);

    // Queue locally first so offline writes still flush on reconnect
    pendingNotifsRef.current = [
      newNotif,
      ...pendingNotifsRef.current.filter((item) => item.id !== newNotif.id),
    ];
    savePendingNotifications(pendingNotifsRef.current);

    setNotifications((prev) => {
      const next = [newNotif, ...prev.filter((item) => item.id !== newNotif.id)];
      saveStoredNotifications(next);
      return next;
    });

    saveNotificationToFirestore(newNotif)
      .then(() => {
        pendingNotifsRef.current = pendingNotifsRef.current.filter((item) => item.id !== newNotif.id);
        savePendingNotifications(pendingNotifsRef.current);
        setNotifSyncError(null);
      })
      .catch((err) => {
        console.warn('Firestore notification save (queued for retry):', err);
      });

    if (deviceNotifEnabledRef.current && isDeviceOsNotifAllowedRef.current) {
      void sendDeviceSystemNotification(newNotif);
    }
  };

  const handleEnableDeviceNotifications = async () => {
    if (!guardFeature('med_device_os_notifications')) return;
    const perm = await requestDeviceNotificationPermission();
    setDevicePermission(perm);
    if (perm === 'granted') {
      setDeviceNotifEnabled(true);
      saveDeviceNotifEnabled(true);
      await sendTestDeviceNotification();
      showToast('Notifikasi sistem perangkat diaktifkan!');
    } else if (perm === 'denied') {
      showToast('Izin notifikasi diblokir oleh browser. Silakan izinkan dari pengaturan situs browser.');
    }
  };

  const handleToggleDeviceNotifEnabled = (enabled: boolean) => {
    if (enabled && !guardFeature('med_device_os_notifications')) return;
    setDeviceNotifEnabled(enabled);
    saveDeviceNotifEnabled(enabled);
    showToast(
      enabled
        ? 'Notifikasi sistem perangkat diaktifkan kembali.'
        : 'Notifikasi sistem perangkat dijeda sementara.'
    );
  };

  const handleMarkNotificationAsRead = (id: string) => {
    setReadNotificationIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      saveReadNotificationIds(next);
      return next;
    });
  };

  const handleMarkAllNotificationsAsRead = () => {
    const allIds = notifications.map((n) => n.id);
    const merged = Array.from(new Set([...readNotificationIds, ...allIds]));
    setReadNotificationIds(merged);
    saveReadNotificationIds(merged);
  };

  const handleDeleteNotification = async (id: string) => {
    pendingNotifsRef.current = pendingNotifsRef.current.filter((n) => n.id !== id);
    savePendingNotifications(pendingNotifsRef.current);
    setNotifications((prev) => {
      const next = prev.filter((n) => n.id !== id);
      saveStoredNotifications(next);
      return next;
    });
    await deleteNotificationFromFirestore(id).catch((err) =>
      console.warn('Firestore notification delete:', err)
    );
  };

  const handleClearAllNotifications = async () => {
    pendingNotifsRef.current = [];
    savePendingNotifications([]);
    setNotifications([]);
    setReadNotificationIds([]);
    saveStoredNotifications([]);
    saveReadNotificationIds([]);
    await deleteAllNotificationsFromFirestore().catch((err) =>
      console.warn('Firestore clear notifications:', err)
    );
    showToast('Semua riwayat notifikasi pencairan cashback dibersihkan.');
  };

  const handleNavigateFromNotification = (notif: TransactionNotification) => {
    setIsNotificationModalOpen(false);
    const dest = notif.targetTab || 'dashboard';
    if (dest === 'invoices' && notif.customerName) {
      setCustomerFilterForInvoices(notif.customerName);
    } else if (dest === 'invoices') {
      setCustomerFilterForInvoices('');
    }
    if (dest === 'settings') {
      if (appRole === 'admin') setIsSettingsPageOpen(true);
      return;
    }
    setActiveTab(dest);
  };

  // Role Switch Handlers
  const handleSetupInitialAdminPin = async (newPin: string) => {
    if (!canUseAdminMode) {
      throw new Error('Akun Google Anda berstatus Petugas Pencairan. Pembuatan PIN Admin membutuhkan akses Admin.');
    }
    const { hashHex, saltHex } = await hashSecretPbkdf2(newPin.trim());
    const nextSettings: CashbackSettings = {
      ...settings,
      adminPin: undefined,
      adminPinHash: hashHex,
      adminPinSalt: saltHex,
      hasAdminPinConfigured: true,
    };
    setSettings(nextSettings);
    saveStoredSettings(nextSettings);
    await saveSettingsToFirestore(nextSettings);
    showToast('PIN Admin terenkripsi berhasil dibuat & disimpan.');
  };

  const handleUnlockAdmin = async (level: 'admin' | 'superuser', verifiedPin?: string) => {
    if (!guardFeature('med_admin_role')) return;
    if (!canUseAdminMode) {
      showToast('Akun Google Anda berstatus Petugas Pencairan. Akses Mode Admin memerlukan izin Pemilik.');
      return;
    }

    if (
      verifiedPin &&
      (!settings.adminPinHash || !settings.adminPinSalt) &&
      !isLegacyDefaultPinOrPass(verifiedPin)
    ) {
      try {
        const { hashHex, saltHex } = await hashSecretPbkdf2(verifiedPin);
        const migrated: CashbackSettings = {
          ...settings,
          adminPin: undefined,
          adminPinHash: hashHex,
          adminPinSalt: saltHex,
          hasAdminPinConfigured: true,
        };
        setSettings(migrated);
        saveStoredSettings(migrated);
        void saveSettingsToFirestore(migrated).catch(() => {});
      } catch (err) {
        console.warn('Auto-migrasi hash PIN Admin:', err);
      }
    }

    const allowSuper =
      (level === 'superuser' || isOwnerVerified || serverAccessRole === 'developer') &&
      isFeatureAllowed('med_superuser');
    const nextSuper = allowSuper;
    setAppRole('admin');
    saveStoredAppRole('admin');
    setIsSuperUser(nextSuper);
    saveStoredIsSuperUser(nextSuper);
    if (level === 'superuser' && !allowSuper) {
      showToast('Mode Admin aktif (Super User dibatasi oleh konfigurasi Developer).');
    } else {
      showToast(
        nextSuper
          ? 'Mode Super User aktif — Akses penuh & waktu penginputan (tanggal & jam) dibuka.'
          : 'Mode Admin aktif — Akses penuh dibuka.'
      );
    }
  };

  const handleSwitchToPetugas = () => {
    setAppRole('petugas');
    saveStoredAppRole('petugas');
    setIsSuperUser(false);
    saveStoredIsSuperUser(false);
    setIsSettingsPageOpen(false);
    setIsImportModalOpen(false);
    setIsImportCustomerModalOpen(false);
    setIsCustomerModalOpen(false);
    setIsInvoiceModalOpen(false);
    setIsExportModalOpen(false);
    setIsCancelApprovalsModalOpen(false);
    showToast('Beralih ke Mode Petugas (Khusus Pencairan Cashback).');
  };

  // Nav Position Handler
  const handleChangeNavPosition = (pos: NavPosition) => {
    setNavPosition(pos);
    saveStoredNavPosition(pos);
    const label = pos === 'sidebar' ? 'Samping (Sidebar)' : pos === 'top' ? 'Atas (Top Bar)' : 'Bawah (Dock Jempol)';
    showToast(`Posisi navigasi dipindahkan ke: ${label}`);
  };

  // App Theme Handler
  const handleChangeAppTheme = (theme: AppTheme) => {
    setAppTheme(theme);
    saveStoredAppTheme(theme);
    const labelMap: Record<AppTheme, string> = {
      classic: 'Klasik 3D',
      glass: 'Glass 3D Hidup',
      '3d': '3D Spasial',
      glossy: 'Glossy 3D',
      motion3d: 'Full Animasi 3D',
      neomorph: 'Neumorfik 3D',
      emerald_gold: 'Zamrud Emas 3D',
      cyber_prism: 'Prismatik 3D',
      titanium: 'Titanium Logam 3D',
      sunset_warm: 'Kuarsa Hangat 3D',
    };
    showToast(`Tema tampilan diubah ke: ${labelMap[theme]}`);
  };

  // Clock Style Handler
  const handleChangeClockStyle = (style: ClockStyle) => {
    setClockStyle(style);
    saveStoredClockStyle(style);
    const labelMap: Record<ClockStyle, string> = {
      chronograph: 'Kronograf Gelap',
      ivory_card: 'Plakat Putih',
      flip_split: 'Kartu Flip Retro',
      nixie_amber: 'Tabung Nixie Hangat',
      emerald_matrix: 'HUD Zamrud',
      ultra_typo: 'Tipografi Editorial',
    };
    showToast(`Gaya jam diubah ke: ${labelMap[style]}`);
  };

  // Import Invoices from Excel Handler (Admin Only)
  const handleImportSuccess = async (importedInvoices: Invoice[], newCustomers: CustomerMaster[]) => {
    if (appRole !== 'admin') {
      showToast('Akses ditolak: fitur ini hanya untuk Mode Admin.');
      return;
    }
    for (const inv of importedInvoices) {
      const clean = normalizeCustomerName(inv.customerName);
      if (clean) suppressedCustomerNamesRef.current.delete(clean);
    }

    const updatedInvoices = [...importedInvoices, ...invoices];
    setInvoices(updatedInvoices);
    saveStoredInvoices(updatedInvoices);
    await batchUpdateInvoicesInFirestore(updatedInvoices).catch((err) => console.warn('Firestore import sync:', err));

    // Reconcile customers with existing + newly imported ones to prevent duplicates
    const combinedRawCustomers = [...customers, ...newCustomers];
    const reconciled = reconcileMasterCustomersWithInvoices(
      combinedRawCustomers,
      updatedInvoices,
      suppressedCustomerNamesRef.current
    );
    setCustomers(reconciled.syncedCustomers);
    saveStoredCustomers(reconciled.syncedCustomers);
    const createdOrUpdated = [...reconciled.newCustomers, ...reconciled.updatedCustomers, ...newCustomers];
    if (createdOrUpdated.length > 0) {
      await batchUpdateCustomersInFirestore(reconciled.syncedCustomers).catch((err) =>
        console.warn('Firestore new cust import:', err)
      );
    }
    if (reconciled.duplicateIdsToDelete.length > 0) {
      await Promise.all(
        reconciled.duplicateIdsToDelete.map((dupId) =>
          deleteCustomerFromFirestore(dupId).catch((err) =>
            console.warn('Firestore duplicate customer delete on import:', err)
          )
        )
      );
    }

    const totalCashbackImported = importedInvoices.reduce(
      (sum, inv) => sum + (Number(inv.cashbackAmount) || 0),
      0
    );
    pushTransactionNotification({
      type: 'invoice_imported',
      title: `Impor ${importedInvoices.length} Faktur Excel`,
      message: `${importedInvoices.length} transaksi faktur berhasil diimpor dengan total cashback ${formatRupiah(totalCashbackImported)}.`,
      amount: totalCashbackImported,
      actor: effectiveIsSuperUser ? 'Super User' : 'Admin',
      targetTab: 'invoices',
    });

    showToast(
      `Berhasil mengimpor ${importedInvoices.length} faktur dari Excel ke Firebase Cloud & lokal! ${
        reconciled.newCustomers.length + newCustomers.length > 0 ? `(Master konsumen tersinkronisasi)` : ''
      }`
    );
  };

  // Import Master Customers from Excel Handler (Admin Only)
  const handleImportCustomersSuccess = async (importedCustomers: CustomerMaster[]) => {
    if (appRole !== 'admin') {
      showToast('Akses ditolak: fitur ini hanya untuk Mode Admin.');
      return;
    }
    const workingList = [...customers];
    const indexByName = new Map<string, number>();
    const indexByPhone = new Map<string, number>();

    workingList.forEach((c, idx) => {
      const clean = normalizeCustomerName(c.name);
      if (clean) indexByName.set(clean, idx);
      if (isValidRealPhone(c.phone)) {
        const norm = normalizePhone(c.phone);
        if (norm.length >= 7 && !indexByPhone.has(norm)) indexByPhone.set(norm, idx);
      }
    });

    let addedCount = 0;
    let updatedCount = 0;

    for (const imp of importedCustomers) {
      const cleanName = normalizeCustomerName(imp.name);
      if (cleanName) suppressedCustomerNamesRef.current.delete(cleanName);

      const normPhone = isValidRealPhone(imp.phone) ? normalizePhone(imp.phone) : '';
      const existingIdx =
        (cleanName && indexByName.has(cleanName) ? indexByName.get(cleanName) : undefined) ??
        (normPhone && indexByPhone.has(normPhone) ? indexByPhone.get(normPhone) : undefined);

      if (existingIdx !== undefined) {
        const current = workingList[existingIdx];
        workingList[existingIdx] = {
          ...current,
          phone: isValidRealPhone(imp.phone) ? imp.phone : current.phone,
          email: imp.email || current.email,
          city: imp.city || current.city,
          address: imp.address || current.address,
          notes: imp.notes || current.notes,
        };
        updatedCount += 1;
      } else {
        const uniqueCode = getNextCustomerCode(workingList);
        const newItem: CustomerMaster = {
          ...imp,
          customerCode: imp.customerCode?.trim() || uniqueCode,
        };
        const newIdx = workingList.length;
        workingList.push(newItem);
        if (cleanName) indexByName.set(cleanName, newIdx);
        if (normPhone) indexByPhone.set(normPhone, newIdx);
        addedCount += 1;
      }
    }

    setCustomers(workingList);
    saveStoredCustomers(workingList);

    // Sync imported customers in efficient batch to Firestore Cloud
    await batchUpdateCustomersInFirestore(workingList).catch((err) =>
      console.warn('Firestore customer import sync error:', err)
    );

    pushTransactionNotification({
      type: 'customer_imported',
      title: `Impor Master Konsumen Excel`,
      message: `${addedCount} konsumen baru ditambahkan${updatedCount > 0 ? ` dan ${updatedCount} profil diperbarui` : ''} melalui Excel.`,
      actor: effectiveIsSuperUser ? 'Super User' : 'Admin',
      targetTab: 'master_customers',
    });

    showToast(
      `Import selesai: ${addedCount} konsumen baru ditambahkan${updatedCount > 0 ? `, ${updatedCount} diperbarui` : ''} ke Master Data & Firebase Cloud!`
    );
  };

  // Invoice Handlers (Admin Only)
  const handleSaveInvoice = async (invoiceData: Omit<Invoice, 'id' | 'createdAt'>, invoiceId?: string) => {
    if (appRole !== 'admin') {
      showToast('Akses ditolak: perubahan data faktur hanya untuk Mode Admin.');
      return;
    }
    const cleanTargetName = normalizeCustomerName(invoiceData.customerName);
    if (cleanTargetName) {
      suppressedCustomerNamesRef.current.delete(cleanTargetName);
    }

    // Match customer strictly by normalized name first, or by real unique phone if name matches none
    const targetNormPhone = isValidRealPhone(invoiceData.customerPhone)
      ? normalizePhone(invoiceData.customerPhone)
      : '';

    const existingCust =
      customers.find((c) => normalizeCustomerName(c.name) === cleanTargetName) ||
      (targetNormPhone
        ? customers.find((c) => isValidRealPhone(c.phone) && normalizePhone(c.phone) === targetNormPhone)
        : undefined);

    if (!existingCust) {
      const nextCode = getNextCustomerCode(customers);
      const newCust: CustomerMaster = {
        id: `cust-${Date.now()}`,
        customerCode: nextCode,
        name: invoiceData.customerName.trim().replace(/\s+/g, ' '),
        phone: invoiceData.customerPhone.trim(),
        email: invoiceData.customerEmail,
        preferredPayoutMethod: invoiceData.payoutMethod,
        joinedDate: invoiceData.date,
        createdAt: new Date().toISOString(),
        isActive: true,
      };
      const updatedCustomers = [...customers, newCust];
      setCustomers(updatedCustomers);
      saveStoredCustomers(updatedCustomers);
      await saveCustomerToFirestore(newCust).catch((err) => console.warn('Firestore customer sync:', err));
    } else if (!isValidRealPhone(existingCust.phone) && isValidRealPhone(invoiceData.customerPhone)) {
      // Upgrade placeholder phone on existing master customer with real phone from invoice
      const upgradedCust: CustomerMaster = {
        ...existingCust,
        phone: invoiceData.customerPhone.trim(),
        email: existingCust.email || invoiceData.customerEmail,
      };
      const updatedCustomers = customers.map((c) => (c.id === existingCust.id ? upgradedCust : c));
      setCustomers(updatedCustomers);
      saveStoredCustomers(updatedCustomers);
      await saveCustomerToFirestore(upgradedCust).catch((err) => console.warn('Firestore customer phone upgrade:', err));
    }

    if (invoiceId) {
      // Edit existing
      let savedInvoice: Invoice | undefined;
      const updated = invoices.map((inv) => {
        if (inv.id === invoiceId) {
          savedInvoice = { ...inv, ...invoiceData };
          return savedInvoice;
        }
        return inv;
      });
      setInvoices(updated);
      saveStoredInvoices(updated);
      if (savedInvoice) {
        await saveInvoiceToFirestore(savedInvoice).catch((err) => console.warn('Firestore invoice update:', err));
      }
      pushTransactionNotification({
        type: 'invoice_updated',
        title: `Faktur Diperbarui (${invoiceData.invoiceNumber})`,
        message: `Data faktur ${invoiceData.invoiceNumber} a.n. ${invoiceData.customerName} diperbarui (Belanja ${formatRupiah(invoiceData.purchaseAmount)} · Cashback ${formatRupiah(invoiceData.cashbackAmount)}).`,
        customerName: invoiceData.customerName,
        invoiceNumber: invoiceData.invoiceNumber,
        amount: invoiceData.cashbackAmount,
        actor: effectiveIsSuperUser ? 'Super User' : 'Admin',
        targetTab: 'invoices',
      });
      showToast(`Faktur ${invoiceData.invoiceNumber} berhasil disimpan ke Firebase Cloud.`);
    } else {
      // Add new
      const newInvoice: Invoice = {
        ...invoiceData,
        id: `inv-${Date.now()}`,
        createdAt: new Date().toISOString(),
      };
      const updated = [newInvoice, ...invoices];
      setInvoices(updated);
      saveStoredInvoices(updated);
      await saveInvoiceToFirestore(newInvoice).catch((err) => console.warn('Firestore invoice add:', err));
      pushTransactionNotification({
        type: 'invoice_created',
        title: `Faktur Baru (${newInvoice.invoiceNumber})`,
        message: `Transaksi baru a.n. ${invoiceData.customerName} senilai ${formatRupiah(invoiceData.purchaseAmount)} (Cashback ${formatRupiah(invoiceData.cashbackAmount)}).`,
        customerName: invoiceData.customerName,
        invoiceNumber: newInvoice.invoiceNumber,
        amount: invoiceData.cashbackAmount,
        actor: effectiveIsSuperUser ? 'Super User' : 'Admin',
        targetTab: 'invoices',
      });
      showToast(`Faktur ${newInvoice.invoiceNumber} (${invoiceData.customerName}) tersimpan ke Firebase Cloud.`);
    }

    // Clear conflicting customer-level benefit override if invoice's explicit benefit differs
    const cleanName = normalizeCustomerName(invoiceData.customerName);
    const existingOverride = cleanName ? settings.customerBenefitOverrides?.[cleanName] : undefined;
    if (cleanName && existingOverride && invoiceData.benefitType && existingOverride !== invoiceData.benefitType) {
      const nextOverrides = { ...(settings.customerBenefitOverrides || {}) };
      delete nextOverrides[cleanName];
      const nextSettings: CashbackSettings = { ...settings, customerBenefitOverrides: nextOverrides };
      setSettings(nextSettings);
      saveStoredSettings(nextSettings);
      await saveSettingsToFirestore(nextSettings).catch((err) => console.warn('Sync override cleanup:', err));
    }
  };

  // Batch Save Multiple Invoices Handler (Admin Only)
  const handleSaveInvoicesBatch = async (
    invoicesData: Array<Omit<Invoice, 'id' | 'createdAt'>>
  ) => {
    if (appRole !== 'admin') {
      showToast('Akses ditolak: perubahan data faktur hanya untuk Mode Admin.');
      return;
    }
    if (!invoicesData || invoicesData.length === 0) return;

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    // 1. Build new/upgraded master customers safely without duplicates across the batch
    let workingCustomers = [...customers];
    const changedCustomersMap = new Map<string, CustomerMaster>();

    for (let i = 0; i < invoicesData.length; i++) {
      const item = invoicesData[i];
      const cleanTargetName = normalizeCustomerName(item.customerName);
      if (cleanTargetName) {
        suppressedCustomerNamesRef.current.delete(cleanTargetName);
      }

      const targetNormPhone = isValidRealPhone(item.customerPhone)
        ? normalizePhone(item.customerPhone)
        : '';

      const existingCust =
        workingCustomers.find((c) => normalizeCustomerName(c.name) === cleanTargetName) ||
        (targetNormPhone
          ? workingCustomers.find(
              (c) => isValidRealPhone(c.phone) && normalizePhone(c.phone) === targetNormPhone
            )
          : undefined);

      if (!existingCust) {
        const nextCode = getNextCustomerCode(workingCustomers);
        const newCust: CustomerMaster = {
          id: `cust-${nowMs}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          customerCode: nextCode,
          name: item.customerName.trim().replace(/\s+/g, ' '),
          phone: item.customerPhone.trim(),
          email: item.customerEmail,
          preferredPayoutMethod: item.payoutMethod,
          joinedDate: item.date,
          createdAt: nowIso,
          isActive: true,
        };
        workingCustomers = [...workingCustomers, newCust];
        changedCustomersMap.set(newCust.id, newCust);
      } else if (!isValidRealPhone(existingCust.phone) && isValidRealPhone(item.customerPhone)) {
        const upgradedCust: CustomerMaster = {
          ...existingCust,
          phone: item.customerPhone.trim(),
          email: existingCust.email || item.customerEmail,
        };
        workingCustomers = workingCustomers.map((c) =>
          c.id === existingCust.id ? upgradedCust : c
        );
        changedCustomersMap.set(upgradedCust.id, upgradedCust);
      }
    }

    if (changedCustomersMap.size > 0) {
      setCustomers(workingCustomers);
      saveStoredCustomers(workingCustomers);
      await batchUpdateCustomersInFirestore(Array.from(changedCustomersMap.values())).catch((err) =>
        console.warn('Firestore batch customer sync:', err)
      );
    }

    // 2. Create all Invoice documents in one batch
    const newInvoices: Invoice[] = invoicesData.map((data, idx) => ({
      ...data,
      id: `inv-${nowMs}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date(nowMs + idx).toISOString(),
    }));

    const updatedInvoices = [...newInvoices, ...invoices];
    setInvoices(updatedInvoices);
    saveStoredInvoices(updatedInvoices);
    await batchUpdateInvoicesInFirestore(newInvoices).catch((err) =>
      console.warn('Firestore batch invoice add:', err)
    );

    // 3. Clear conflicting customer-level benefit overrides if explicit benefit differs
    const nextOverrides = { ...(settings.customerBenefitOverrides || {}) };
    let overridesChanged = false;
    for (const item of invoicesData) {
      const cleanName = normalizeCustomerName(item.customerName);
      const existingOverride = cleanName ? nextOverrides[cleanName] : undefined;
      if (cleanName && existingOverride && item.benefitType && existingOverride !== item.benefitType) {
        delete nextOverrides[cleanName];
        overridesChanged = true;
      }
    }
    if (overridesChanged) {
      const nextSettings: CashbackSettings = {
        ...settings,
        customerBenefitOverrides: nextOverrides,
      };
      setSettings(nextSettings);
      saveStoredSettings(nextSettings);
      await saveSettingsToFirestore(nextSettings).catch((err) =>
        console.warn('Sync batch override cleanup:', err)
      );
    }

    // 4. Send summary notification across devices
    const totalBelanja = newInvoices.reduce((sum, inv) => sum + (Number(inv.purchaseAmount) || 0), 0);
    const totalCashback = newInvoices.reduce((sum, inv) => sum + (Number(inv.cashbackAmount) || 0), 0);
    const uniqueNames = Array.from(new Set(newInvoices.map((inv) => inv.customerName)));
    const namePreview =
      uniqueNames.length <= 2
        ? uniqueNames.join(', ')
        : `${uniqueNames.slice(0, 2).join(', ')} +${uniqueNames.length - 2} lainnya`;

    pushTransactionNotification({
      type: 'invoice_created',
      title: `Input Masal ${newInvoices.length} Faktur Baru`,
      message: `${newInvoices.length} faktur (${namePreview}) senilai total ${formatRupiah(totalBelanja)} · Cashback ${formatRupiah(totalCashback)}.`,
      invoiceNumber:
        newInvoices.length === 1
          ? newInvoices[0].invoiceNumber
          : `${newInvoices[0].invoiceNumber}..(+${newInvoices.length - 1})`,
      amount: totalCashback,
      actor: effectiveIsSuperUser ? 'Super User' : 'Admin',
      targetTab: 'invoices',
    });

    showToast(`${newInvoices.length} faktur berhasil disimpan sekaligus ke Firebase Cloud.`);
  };

  // Manual toggle benefit package directly from Rekap Faktur (Admin Only)
  const handleUpdateInvoiceBenefit = async (invoice: Invoice, nextBenefit: CustomerBenefitType) => {
    if (appRole !== 'admin') {
      showToast('Akses ditolak: perubahan paket hanya untuk Mode Admin.');
      return;
    }
    const calc = calculateCashback(invoice.purchaseAmount, settings);
    const updatedInv: Invoice = {
      ...invoice,
      benefitType: nextBenefit,
      getParcel: nextBenefit !== 'cashback_only',
      cashbackPercentage: nextBenefit === 'parcel_only' ? 0 : calc.effectivePercentage,
      cashbackAmount: nextBenefit === 'parcel_only' ? 0 : calc.cashbackAmount,
    };

    const updated = invoices.map((inv) => (inv.id === invoice.id ? updatedInv : inv));
    setInvoices(updated);
    saveStoredInvoices(updated);
    await saveInvoiceToFirestore(updatedInv).catch((err) => console.warn('Firestore benefit update:', err));

    const cleanName = normalizeCustomerName(invoice.customerName);
    const existingOverride = cleanName ? settings.customerBenefitOverrides?.[cleanName] : undefined;
    if (cleanName && existingOverride && existingOverride !== nextBenefit) {
      const nextOverrides = { ...(settings.customerBenefitOverrides || {}) };
      delete nextOverrides[cleanName];
      const nextSettings: CashbackSettings = { ...settings, customerBenefitOverrides: nextOverrides };
      setSettings(nextSettings);
      saveStoredSettings(nextSettings);
      await saveSettingsToFirestore(nextSettings).catch((err) => console.warn('Sync override cleanup:', err));
    }

    pushTransactionNotification({
      type: 'cashback_adjusted',
      title: `Paket Faktur Diubah (${invoice.invoiceNumber})`,
      message: `Paket faktur ${invoice.invoiceNumber} a.n. ${invoice.customerName} diubah menjadi "${getBenefitLabel(nextBenefit)}".`,
      customerName: invoice.customerName,
      invoiceNumber: invoice.invoiceNumber,
      amount: updatedInv.cashbackAmount,
      actor: effectiveIsSuperUser ? 'Super User' : 'Admin',
      targetTab: 'invoices',
    });

    showToast(`Paket faktur ${invoice.invoiceNumber} diubah menjadi: "${getBenefitLabel(nextBenefit)}"`);
  };

  // Bulk update benefit package across filtered/all invoices from Rekap Faktur (Admin Only)
  const handleBulkUpdateInvoiceBenefit = async (
    invoiceIds: string[],
    nextBenefit: CustomerBenefitType
  ) => {
    if (appRole !== 'admin') {
      showToast('Akses ditolak: perubahan paket massal hanya untuk Mode Admin.');
      return;
    }
    if (!invoiceIds || invoiceIds.length === 0) return;
    const idSet = new Set(invoiceIds);
    const affectedCustomerNames = new Set<string>();
    const changedInvoices: Invoice[] = [];

    const updated = invoices.map((inv) => {
      if (!idSet.has(inv.id)) return inv;
      const cleanName = normalizeCustomerName(inv.customerName);
      if (cleanName) affectedCustomerNames.add(cleanName);

      const calc = calculateCashback(inv.purchaseAmount, settings);
      const updatedInv: Invoice = {
        ...inv,
        benefitType: nextBenefit,
        getParcel: nextBenefit !== 'cashback_only',
        cashbackPercentage: nextBenefit === 'parcel_only' ? 0 : calc.effectivePercentage,
        cashbackAmount: nextBenefit === 'parcel_only' ? 0 : calc.cashbackAmount,
      };
      changedInvoices.push(updatedInv);
      return updatedInv;
    });

    if (changedInvoices.length === 0) return;

    setInvoices(updated);
    saveStoredInvoices(updated);
    await batchUpdateInvoicesInFirestore(changedInvoices).catch((err) =>
      console.warn('Firestore bulk benefit update:', err)
    );

    // Sync/clear conflicting customer-level benefit overrides for affected customers
    const currentOverrides = settings.customerBenefitOverrides || {};
    let overridesChanged = false;
    const nextOverrides = { ...currentOverrides };
    for (const cleanName of affectedCustomerNames) {
      if (nextOverrides[cleanName] && nextOverrides[cleanName] !== nextBenefit) {
        delete nextOverrides[cleanName];
        overridesChanged = true;
      }
    }
    if (overridesChanged) {
      const nextSettings: CashbackSettings = {
        ...settings,
        customerBenefitOverrides: nextOverrides,
      };
      setSettings(nextSettings);
      saveStoredSettings(nextSettings);
      await saveSettingsToFirestore(nextSettings).catch((err) =>
        console.warn('Sync bulk override cleanup:', err)
      );
    }

    pushTransactionNotification({
      type: 'cashback_adjusted',
      title: `Ubah Paket Massal (${changedInvoices.length} Faktur)`,
      message: `${changedInvoices.length} faktur diubah paket haknya menjadi "${getBenefitLabel(nextBenefit)}".`,
      actor: effectiveIsSuperUser ? 'Super User' : 'Admin',
      targetTab: 'invoices',
    });

    showToast(
      `Paket untuk ${changedInvoices.length} faktur berhasil diatur menjadi: "${getBenefitLabel(nextBenefit)}"`
    );
  };

  const handleDeleteInvoice = async (invoiceId: string) => {
    if (appRole !== 'admin') {
      showToast('Akses ditolak: hapus faktur hanya untuk Mode Admin.');
      return;
    }
    const targetInv = invoices.find((inv) => inv.id === invoiceId);
    const updated = invoices.filter((inv) => inv.id !== invoiceId);
    setInvoices(updated);
    saveStoredInvoices(updated);
    await deleteInvoiceFromFirestore(invoiceId).catch((err) => console.warn('Firestore invoice delete:', err));
    if (targetInv) {
      pushTransactionNotification({
        type: 'invoice_deleted',
        title: `Faktur Dihapus (${targetInv.invoiceNumber})`,
        message: `Faktur ${targetInv.invoiceNumber} a.n. ${targetInv.customerName} (${formatRupiah(targetInv.cashbackAmount)}) telah dihapus.`,
        customerName: targetInv.customerName,
        invoiceNumber: targetInv.invoiceNumber,
        amount: targetInv.cashbackAmount,
        actor: effectiveIsSuperUser ? 'Super User' : 'Admin',
        targetTab: 'invoices',
      });
    }
    showToast('Faktur berhasil dihapus dari Firebase Cloud.');
  };

  const handleUpdateStatus = async (invoiceId: string, newStatus: ClaimStatus) => {
    if (appRole !== 'admin') {
      showToast('Akses ditolak: perubahan status faktur hanya untuk Mode Admin.');
      return;
    }
    let updatedInv: Invoice | undefined;
    const updated = invoices.map((inv) => {
      if (inv.id === invoiceId) {
        updatedInv = {
          ...inv,
          claimStatus: newStatus,
          disbursedDate: newStatus === 'disbursed' ? (inv.disbursedDate || getTodayLocalYmd()) : undefined,
          disbursedAt: newStatus === 'disbursed' ? (inv.disbursedAt || new Date().toISOString()) : undefined,
        };
        return updatedInv;
      }
      return inv;
    });
    setInvoices(updated);
    saveStoredInvoices(updated);
    if (updatedInv) {
      await saveInvoiceToFirestore(updatedInv).catch((err) => console.warn('Firestore status update:', err));
      const statusLabel =
        newStatus === 'disbursed' ? 'Sudah Cair' : newStatus === 'ready' ? 'Siap Cair' : 'Menunggu';
      pushTransactionNotification({
        type: newStatus === 'disbursed' ? 'disbursement_completed' : 'status_updated',
        title: `Status Klaim: ${statusLabel}`,
        message: `Faktur ${updatedInv.invoiceNumber} a.n. ${updatedInv.customerName} diubah ke status "${statusLabel}".`,
        customerName: updatedInv.customerName,
        invoiceNumber: updatedInv.invoiceNumber,
        amount: updatedInv.cashbackAmount,
        actor: effectiveIsSuperUser ? 'Super User' : 'Admin',
        targetTab: newStatus === 'disbursed' ? 'payout_records' : 'invoices',
      });
    }
    showToast(`Status klaim faktur berhasil diperbarui di Firebase Cloud.`);
  };

  // Reset entire invoice transactions collection (Admin Only)
  const handleResetAllInvoices = async () => {
    if (appRole !== 'admin') {
      showToast('Akses ditolak: reset faktur hanya untuk Mode Admin.');
      return;
    }
    setIsSyncingWithCloud(true);
    try {
      const deletedCount = await deleteAllInvoicesFromFirestore();
      await deleteAllCancelRequestsFromFirestore().catch((err) =>
        console.warn('Reset cancel requests error:', err)
      );
      await deleteAllNotificationsFromFirestore().catch((err) =>
        console.warn('Reset notifications error:', err)
      );
      saveStoredInvoices([]);
      saveStoredCancelRequests([]);
      saveStoredNotifications([]);
      saveReadNotificationIds([]);
      clearOpenDisbursementTarget();
      clearAllDisbursementDrafts();
      setInvoices([]);
      setCancelRequests([]);
      setNotifications([]);
      setReadNotificationIds([]);
      setDisbursingCustomer(null);
      setDisbursingInvoice(null);
      setReceiptInvoice(null);
      pushTransactionNotification({
        type: 'data_synced',
        title: `Reset Seluruh Faktur (${deletedCount} Data)`,
        message: `${effectiveIsSuperUser ? 'Super User' : 'Admin'} mereset seluruh ${deletedCount} transaksi faktur dari Cloud & lokal.`,
        actor: effectiveIsSuperUser ? 'Super User' : 'Admin',
        targetTab: 'invoices',
      });
      showToast(`Seluruh data faktur (${deletedCount} transaksi) berhasil di-reset dan dibersihkan dari Firebase Cloud!`);
    } catch (err: any) {
      console.error('Reset invoices error:', err);
      showToast('Gagal mereset faktur: ' + (err?.message || 'Error'));
    } finally {
      setIsSyncingWithCloud(false);
    }
  };

  // Confirm cashback disbursement with photo proof & digital signature
  const handleConfirmDisbursement = async (
    invoiceId: string,
    data: {
      disbursedDate: string;
      disbursedAt: string;
      payoutMethod: any;
      recipientName: string;
      disbursedBy?: string;
      disbursementProofPhoto?: string;
      disbursementSignature?: string;
      disbursementNotes?: string;
    }
  ) => {
    const inv = invoices.find((i) => i.id === invoiceId);
    if (!inv) return;
    const updatedInv: Invoice = {
      ...inv,
      claimStatus: 'disbursed',
      disbursedDate: data.disbursedDate,
      disbursedAt: data.disbursedAt,
      payoutMethod: data.payoutMethod,
      recipientName: data.recipientName,
      disbursedBy: data.disbursedBy,
      disbursementProofPhoto: data.disbursementProofPhoto,
      disbursementSignature: data.disbursementSignature,
      disbursementNotes: data.disbursementNotes,
    };
    const updated = invoices.map((item) => (item.id === invoiceId ? updatedInv : item));
    setInvoices(updated);
    saveStoredInvoices(updated);
    await saveInvoiceToFirestore(updatedInv).catch((err) => console.warn('Firestore disbursement update:', err));
    pushTransactionNotification({
      type: 'disbursement_completed',
      title: `Pencairan Cashback (${inv.invoiceNumber})`,
      message: `Cashback a.n. ${inv.customerName} sebesar ${formatRupiah(inv.cashbackAmount)} diserahkan kepada ${data.recipientName}${data.disbursedBy ? ` oleh ${data.disbursedBy}` : ''}.`,
      customerName: inv.customerName,
      invoiceNumber: inv.invoiceNumber,
      amount: inv.cashbackAmount,
      actor: data.disbursedBy || (appRole === 'admin' ? 'Admin' : 'Petugas'),
      targetTab: 'payout_records',
    });
    showToast(`Penerimaan cashback faktur ${inv.invoiceNumber} (${inv.customerName}) tersimpan ke Cloud!`);
  };

  // Confirm cashback disbursement per customer (mencairkan faktur konsumen yang belum cair dalam cakupan aktif)
  const handleConfirmCustomerDisbursement = async (
    customerName: string,
    data: CustomerDisbursementData
  ) => {
    setIsSyncingWithCloud(true);
    try {
      const clean = normalizeCustomerName(customerName);
      const scopedIdSet =
        disbursingCustomer &&
        normalizeCustomerName(disbursingCustomer.customerName) === clean &&
        disbursingCustomer.invoices &&
        disbursingCustomer.invoices.length > 0
          ? new Set(disbursingCustomer.invoices.map((i) => i.id))
          : null;

      const isTargetInvoice = (inv: Invoice) => {
        if (normalizeCustomerName(inv.customerName) !== clean) return false;
        if (scopedIdSet && !scopedIdSet.has(inv.id)) return false;
        return true;
      };

      const targetInvoices = invoices.filter(isTargetInvoice);
      const hasUndisbursedInScope = targetInvoices.some((inv) => inv.claimStatus !== 'disbursed');

      const changedInvoices: Invoice[] = [];
      let mediaAttached = false;

      // Only transition pending/ready invoices when partial undisbursed invoices exist,
      // preserving historical disbursedDate/photo/officer on earlier completed invoices.
      const updatedInvoices = invoices.map((inv) => {
        if (!isTargetInvoice(inv)) return inv;
        if (hasUndisbursedInScope && inv.claimStatus === 'disbursed') {
          return inv;
        }
        const updatedInv: Invoice = {
          ...inv,
          claimStatus: 'disbursed' as const,
          disbursedDate: data.disbursedDate,
          disbursedAt: data.disbursedAt,
          payoutMethod: data.payoutMethod,
          recipientName: data.recipientName,
          disbursedBy: data.disbursedBy,
          disbursementProofPhoto: !mediaAttached ? data.disbursementProofPhoto : undefined,
          disbursementSignature: data.disbursementSignature,
          disbursementNotes: data.disbursementNotes,
        };
        mediaAttached = true;
        changedInvoices.push(updatedInv);
        return updatedInv;
      });

      setInvoices(updatedInvoices);
      saveStoredInvoices(updatedInvoices);
      if (changedInvoices.length > 0) {
        await batchUpdateInvoicesInFirestore(changedInvoices);
      }
      pushTransactionNotification({
        type: 'disbursement_completed',
        title: `Cashback Dicairkan: ${customerName}`,
        message: `Pencairan ${formatRupiah(data.totalCashbackPaid)} (${changedInvoices.length} faktur) diterima oleh ${data.recipientName}${data.disbursedBy ? ` · Petugas: ${data.disbursedBy}` : ''}.`,
        customerName,
        amount: data.totalCashbackPaid,
        actor: data.disbursedBy || (appRole === 'admin' ? 'Admin' : 'Petugas'),
        targetTab: 'payout_records',
      });
      showToast(
        `Pencairan cashback konsumen ${customerName} sebesar ${formatRupiah(data.totalCashbackPaid)} berhasil dicatat & disimpan ke Cloud!`
      );
    } catch (err: any) {
      console.error('Customer disbursement sync error:', err);
      showToast('Gagal mencatat pencairan: ' + (err?.message || 'Error'));
    } finally {
      setIsSyncingWithCloud(false);
    }
  };

  // Revert customer disbursement (batalkan status pencairan konsumen)
  const handleRevertCustomerDisbursement = async (customerName: string) => {
    setIsSyncingWithCloud(true);
    try {
      const clean = normalizeCustomerName(customerName);
      const changedInvoices: Invoice[] = [];
      const updatedInvoices = invoices.map((inv) => {
        if (normalizeCustomerName(inv.customerName) === clean && inv.claimStatus === 'disbursed') {
          const revertedInv: Invoice = {
            ...inv,
            claimStatus: 'ready' as const,
            disbursedDate: undefined,
            disbursedAt: undefined,
            disbursedBy: undefined,
            disbursementProofPhoto: undefined,
            disbursementSignature: undefined,
            disbursementNotes: undefined,
          };
          changedInvoices.push(revertedInv);
          return revertedInv;
        }
        return inv;
      });

      setInvoices(updatedInvoices);
      saveStoredInvoices(updatedInvoices);
      if (changedInvoices.length > 0) {
        await batchUpdateInvoicesInFirestore(changedInvoices);
      }

      // Clean up any active pending/approved cancel requests for this customer as executed
      const cleanTarget = normalizeCustomerName(customerName);
      const nowIso = new Date().toISOString();
      const touchedRequests: DisbursementCancelRequest[] = [];
      const nextRequests = cancelRequests.map((req) => {
        if (
          (req.status === 'pending' || req.status === 'approved') &&
          normalizeCustomerName(req.customerName) === cleanTarget
        ) {
          const closedReq: DisbursementCancelRequest = {
            ...req,
            status: 'executed',
            reviewedAt: req.reviewedAt || nowIso,
            reviewedBy: req.reviewedBy || 'Admin',
            executedAt: nowIso,
          };
          touchedRequests.push(closedReq);
          return closedReq;
        }
        return req;
      });
      if (touchedRequests.length > 0) {
        setCancelRequests(nextRequests);
        saveStoredCancelRequests(nextRequests);
        await Promise.all(
          touchedRequests.map((req) =>
            saveCancelRequestToFirestore(req).catch((err) => console.warn('Sync closed cancel req:', err))
          )
        );
      }

      const revertedSum = changedInvoices.reduce((s, inv) => s + (Number(inv.cashbackAmount) || 0), 0);
      pushTransactionNotification({
        type: 'disbursement_reverted',
        title: `Pencairan Dibatalkan: ${customerName}`,
        message: `Status pencairan ${changedInvoices.length} faktur (${formatRupiah(revertedSum)}) a.n. ${customerName} dikembalikan menjadi Siap Cair.`,
        customerName,
        amount: revertedSum,
        actor: appRole === 'admin' ? (effectiveIsSuperUser ? 'Super User' : 'Admin') : 'Petugas',
        targetTab: 'payout_records',
      });

      showToast(`Status pencairan untuk ${customerName} berhasil dibatalkan.`);
    } catch (err: any) {
      showToast('Gagal membatalkan pencairan: ' + (err?.message || 'Error'));
    } finally {
      setIsSyncingWithCloud(false);
    }
  };

  // Petugas: Submit cancellation request to Admin
  const handleRequestCancelDisbursement = async (
    customer: CustomerSummary,
    requestedBy: string,
    reason: string
  ) => {
    const newRequest: DisbursementCancelRequest = {
      id: `cancel-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      customerName: customer.customerName,
      customerCode: customer.customerCode,
      amount: customer.disbursedCashback,
      reason,
      requestedBy,
      requestedAt: new Date().toISOString(),
      status: 'pending',
    };

    const updatedRequests = [newRequest, ...cancelRequests];
    setCancelRequests(updatedRequests);
    saveStoredCancelRequests(updatedRequests);
    await saveCancelRequestToFirestore(newRequest);
    pushTransactionNotification({
      type: 'cancel_requested',
      title: `Pengajuan Batal Pencairan`,
      message: `${requestedBy} mengajukan pembatalan pencairan a.n. ${customer.customerName} (${formatRupiah(customer.disbursedCashback)}). Alasan: ${reason}`,
      customerName: customer.customerName,
      amount: customer.disbursedCashback,
      actor: requestedBy,
      targetTab: 'payout_records',
    });
    showToast(`Pengajuan pembatalan untuk ${customer.customerName} dikirim ke Admin untuk ACC.`);
  };

  // Admin: Approve cancellation request
  const handleApproveCancelRequest = async (requestId: string) => {
    if (appRole !== 'admin') return;
    let targetReq: DisbursementCancelRequest | undefined;
    const nextRequests = cancelRequests.map((req) => {
      if (req.id === requestId) {
        targetReq = {
          ...req,
          status: 'approved',
          reviewedAt: new Date().toISOString(),
          reviewedBy: 'Admin',
        };
        return targetReq;
      }
      return req;
    });
    setCancelRequests(nextRequests);
    saveStoredCancelRequests(nextRequests);
    if (targetReq) {
      await saveCancelRequestToFirestore(targetReq);
      pushTransactionNotification({
        type: 'cancel_approved',
        title: `Pengajuan Batal Di-ACC Admin`,
        message: `Pembatalan pencairan a.n. ${targetReq.customerName} (${formatRupiah(targetReq.amount)}) disetujui Admin.`,
        customerName: targetReq.customerName,
        amount: targetReq.amount,
        actor: effectiveIsSuperUser ? 'Super User' : 'Admin',
        targetTab: 'payout_records',
      });
      showToast(`Pengajuan batal pencairan ${targetReq.customerName} telah di-ACC. Petugas kini dapat membatalkan.`);
    }
  };

  // Admin: Reject cancellation request
  const handleRejectCancelRequest = async (requestId: string) => {
    if (appRole !== 'admin') return;
    let targetReq: DisbursementCancelRequest | undefined;
    const nextRequests = cancelRequests.map((req) => {
      if (req.id === requestId) {
        targetReq = {
          ...req,
          status: 'rejected',
          reviewedAt: new Date().toISOString(),
          reviewedBy: 'Admin',
        };
        return targetReq;
      }
      return req;
    });
    setCancelRequests(nextRequests);
    saveStoredCancelRequests(nextRequests);
    if (targetReq) {
      await saveCancelRequestToFirestore(targetReq);
      pushTransactionNotification({
        type: 'cancel_rejected',
        title: `Pengajuan Batal Ditolak`,
        message: `Pengajuan pembatalan pencairan a.n. ${targetReq.customerName} (${formatRupiah(targetReq.amount)}) ditolak oleh Admin.`,
        customerName: targetReq.customerName,
        amount: targetReq.amount,
        actor: effectiveIsSuperUser ? 'Super User' : 'Admin',
        targetTab: 'payout_records',
      });
      showToast(`Pengajuan batal pencairan ${targetReq.customerName} ditolak.`);
    }
  };

  // Petugas: Execute disbursement cancellation after Admin ACC
  const handleExecuteApprovedCancel = async (customerName: string, requestId: string) => {
    const targetReq = cancelRequests.find((r) => r.id === requestId);
    if (!targetReq || targetReq.status !== 'approved') {
      showToast('Pembatalan membutuhkan ACC Admin terlebih dahulu.');
      return;
    }
    await handleRevertCustomerDisbursement(customerName);
  };

  // Toggle disqualify/exclude customer from receiving cashback (Admin Only)
  const handleToggleExcludeCustomer = async (customerName: string) => {
    if (appRole !== 'admin') {
      showToast('Akses ditolak: pencoretan konsumen hanya untuk Mode Admin.');
      return;
    }
    const clean = normalizeCustomerName(customerName);
    const currentList = settings.excludedCustomerNames || [];
    const exists = currentList.some((n) => normalizeCustomerName(n) === clean);
    const nextList = exists
      ? currentList.filter((n) => normalizeCustomerName(n) !== clean)
      : [...currentList, customerName.trim()];
    const nextSettings: CashbackSettings = { ...settings, excludedCustomerNames: nextList };
    setSettings(nextSettings);
    saveStoredSettings(nextSettings);
    await saveSettingsToFirestore(nextSettings).catch((err) => console.warn('Sync excluded settings:', err));
    pushTransactionNotification({
      type: 'cashback_adjusted',
      title: exists ? `Hak Cashback Dipulihkan: ${customerName}` : `Konsumen Dicoret: ${customerName}`,
      message: exists
        ? `Hak cashback untuk ${customerName} dipulihkan kembali.`
        : `Konsumen ${customerName} dicoret sementara dari daftar penerima cashback.`,
      customerName,
      actor: effectiveIsSuperUser ? 'Super User' : 'Admin',
      targetTab: 'customers',
    });
    showToast(
      exists
        ? `Hak cashback untuk ${customerName} berhasil dipulihkan.`
        : `Konsumen ${customerName} dicoret dari daftar penerima cashback.`
    );
  };

  // Set customer benefit package (Admin Only)
  const handleSetCustomerBenefit = async (customerName: string, benefitType: CustomerBenefitType) => {
    if (appRole !== 'admin') {
      showToast('Akses ditolak: pengaturan paket konsumen hanya untuk Mode Admin.');
      return;
    }
    const clean = normalizeCustomerName(customerName);
    if (!clean) return;
    const currentOverrides = { ...(settings.customerBenefitOverrides || {}) };
    currentOverrides[clean] = benefitType;
    const nextSettings: CashbackSettings = { ...settings, customerBenefitOverrides: currentOverrides };
    setSettings(nextSettings);
    saveStoredSettings(nextSettings);
    await saveSettingsToFirestore(nextSettings).catch((err) => console.warn('Sync benefit settings:', err));
    pushTransactionNotification({
      type: 'cashback_adjusted',
      title: `Paket Konsumen Diubah: ${customerName}`,
      message: `Paket hak untuk ${customerName} diatur menjadi "${getBenefitLabel(benefitType)}".`,
      customerName,
      actor: effectiveIsSuperUser ? 'Super User' : 'Admin',
      targetTab: 'customers',
    });
    showToast(`Paket untuk ${customerName} berhasil diatur ke: "${getBenefitLabel(benefitType)}"`);
  };

  // Set or reset manual / rounded total cashback per customer (Admin Only)
  const handleSetCustomerCashback = async (customerName: string, manualAmount: number | null) => {
    if (appRole !== 'admin') {
      showToast('Akses ditolak: edit manual total cashback hanya untuk Mode Admin.');
      return;
    }
    const clean = normalizeCustomerName(customerName);
    if (!clean) return;
    const currentOverrides = { ...(settings.customerCashbackOverrides || {}) };
    if (manualAmount === null) {
      delete currentOverrides[clean];
    } else {
      const safeVal = Math.max(0, Math.round(Number(manualAmount) || 0));
      currentOverrides[clean] = safeVal;
    }
    const nextSettings: CashbackSettings = {
      ...settings,
      customerCashbackOverrides: currentOverrides,
    };
    setSettings(nextSettings);
    saveStoredSettings(nextSettings);
    await saveSettingsToFirestore(nextSettings).catch((err) =>
      console.warn('Sync manual cashback override settings:', err)
    );
    const roundedVal = manualAmount === null ? undefined : Math.max(0, Math.round(Number(manualAmount) || 0));
    pushTransactionNotification({
      type: 'cashback_adjusted',
      title:
        manualAmount === null
          ? `Reset Pembulatan Cashback: ${customerName}`
          : `Pembulatan Cashback: ${customerName}`,
      message:
        manualAmount === null
          ? `Total cashback ${customerName} dikembalikan ke hitungan otomatis faktur.`
          : `Total cashback ${customerName} diubah manual menjadi ${formatRupiah(roundedVal || 0)}.`,
      customerName,
      amount: roundedVal,
      actor: effectiveIsSuperUser ? 'Super User' : 'Admin',
      targetTab: 'customers',
    });
    showToast(
      manualAmount === null
        ? `Total cashback ${customerName} dikembalikan ke hitungan otomatis faktur.`
        : `Total cashback ${customerName} diperbarui manual menjadi ${formatRupiah(Math.max(0, Math.round(Number(manualAmount) || 0)))}.`
    );
  };

  // Master Customer Handlers (Admin Only)
  const handleSaveCustomer = async (customerData: Omit<CustomerMaster, 'id'>, customerId?: string) => {
    if (appRole !== 'admin') {
      showToast('Akses ditolak: perubahan Master Konsumen hanya untuk Mode Admin.');
      return;
    }
    if (customerId) {
      let updatedTarget: CustomerMaster | undefined;
      const updated = customers.map((c) => {
        if (c.id === customerId) {
          updatedTarget = { ...c, ...customerData };
          return updatedTarget;
        }
        return c;
      });
      setCustomers(updated);
      saveStoredCustomers(updated);
      if (updatedTarget) {
        await saveCustomerToFirestore(updatedTarget).catch((err) => console.warn('Firestore customer update:', err));
      }
      pushTransactionNotification({
        type: 'customer_updated',
        title: `Data Konsumen Diperbarui`,
        message: `Profil Master Konsumen a.n. ${customerData.name} telah diperbarui.`,
        customerName: customerData.name,
        actor: effectiveIsSuperUser ? 'Super User' : 'Admin',
        targetTab: 'master_customers',
      });
      showToast(`Data konsumen ${customerData.name} diperbarui di Firebase Cloud.`);
    } else {
      const newCust: CustomerMaster = {
        ...customerData,
        id: `cust-${Date.now()}`,
        createdAt: customerData.createdAt || new Date().toISOString(),
      };
      const updated = [newCust, ...customers];
      setCustomers(updated);
      saveStoredCustomers(updated);
      await saveCustomerToFirestore(newCust).catch((err) => console.warn('Firestore customer add:', err));
      pushTransactionNotification({
        type: 'customer_created',
        title: `Konsumen Baru (${newCust.customerCode})`,
        message: `Konsumen baru a.n. ${newCust.name} berhasil didaftarkan ke Master Data.`,
        customerName: newCust.name,
        actor: effectiveIsSuperUser ? 'Super User' : 'Admin',
        targetTab: 'master_customers',
      });
      showToast(`Konsumen ${newCust.name} (${newCust.customerCode}) tersimpan ke Firebase Cloud.`);
    }
  };

  const handleDeleteCustomer = async (customerId: string) => {
    if (appRole !== 'admin') {
      showToast('Akses ditolak: hapus Master Konsumen hanya untuk Mode Admin.');
      return;
    }
    const target = customers.find((c) => c.id === customerId);
    if (target?.name) {
      const clean = normalizeCustomerName(target.name);
      if (clean) suppressedCustomerNamesRef.current.add(clean);
    }
    const updated = customers.filter((c) => c.id !== customerId);
    setCustomers(updated);
    saveStoredCustomers(updated);
    await deleteCustomerFromFirestore(customerId).catch((err) => console.warn('Firestore customer delete:', err));
    if (target) {
      pushTransactionNotification({
        type: 'customer_deleted',
        title: `Konsumen Dihapus (${target.customerCode})`,
        message: `Data konsumen a.n. ${target.name} dihapus dari Master Konsumen.`,
        customerName: target.name,
        actor: effectiveIsSuperUser ? 'Super User' : 'Admin',
        targetTab: 'master_customers',
      });
    }
    showToast(`Konsumen ${target?.name || ''} berhasil dihapus dari Firebase Cloud.`);
  };

  // Manual full reconciliation between Master Konsumen & real Rekap Faktur (Admin Only)
  const handleSyncMasterWithInvoices = async () => {
    if (appRole !== 'admin') {
      showToast('Akses ditolak: sinkronisasi Master Konsumen hanya untuk Mode Admin.');
      return;
    }
    suppressedCustomerNamesRef.current.clear();
    const result = reconcileMasterCustomersWithInvoices(customers, invoices);
    if (!result.hasChanges) {
      showToast('Master Konsumen sudah 100% sinkron dengan data real Rekap Faktur.');
      return;
    }

    setIsSyncingWithCloud(true);
    try {
      setCustomers(result.syncedCustomers);
      saveStoredCustomers(result.syncedCustomers);

      const toSave = [...result.newCustomers, ...result.updatedCustomers];
      if (toSave.length > 0) {
        await batchUpdateCustomersInFirestore(toSave);
      }
      for (const dupId of result.duplicateIdsToDelete) {
        await deleteCustomerFromFirestore(dupId);
      }

      const parts: string[] = [];
      if (result.newCustomers.length > 0) parts.push(`${result.newCustomers.length} konsumen ditambahkan dari faktur`);
      if (result.updatedCustomers.length > 0) parts.push(`${result.updatedCustomers.length} profil kontak/tanggal dilengkapi`);
      if (result.duplicateIdsToDelete.length > 0) parts.push(`${result.duplicateIdsToDelete.length} duplikat dirapikan`);
      pushTransactionNotification({
        type: 'data_synced',
        title: `Sinkronisasi Master Konsumen`,
        message: `Sinkronisasi Master Konsumen dengan faktur: ${parts.join(', ')}.`,
        actor: effectiveIsSuperUser ? 'Super User' : 'Admin',
        targetTab: 'master_customers',
      });
      showToast(`Sinkronisasi selesai: ${parts.join(', ')}.`);
    } catch (err: any) {
      console.error('Manual master sync error:', err);
      showToast('Gagal sinkronisasi master konsumen ke cloud: ' + (err?.message || 'Error'));
    } finally {
      setIsSyncingWithCloud(false);
    }
  };

  const handleToggleCustomerStatus = async (customerId: string) => {
    if (appRole !== 'admin') {
      showToast('Akses ditolak: perubahan status konsumen hanya untuk Mode Admin.');
      return;
    }
    let targetCust: CustomerMaster | undefined;
    const updated = customers.map((c) => {
      if (c.id === customerId) {
        const nextActive = !c.isActive;
        targetCust = { ...c, isActive: nextActive };
        showToast(`Status ${c.name} diubah menjadi ${nextActive ? 'Aktif' : 'Non-Aktif'}.`);
        return targetCust;
      }
      return c;
    });
    setCustomers(updated);
    saveStoredCustomers(updated);
    if (targetCust) {
      await saveCustomerToFirestore(targetCust).catch((err) => console.warn('Firestore status toggle:', err));
      pushTransactionNotification({
        type: 'customer_updated',
        title: `Status Konsumen: ${targetCust.isActive ? 'Aktif' : 'Non-Aktif'}`,
        message: `Status konsumen ${targetCust.name} (${targetCust.customerCode}) diubah menjadi ${targetCust.isActive ? 'Aktif' : 'Non-Aktif'}.`,
        customerName: targetCust.name,
        actor: effectiveIsSuperUser ? 'Super User' : 'Admin',
        targetTab: 'master_customers',
      });
    }
  };

  const handleQuickAddMasterCustomer = async (newCustData: Omit<CustomerMaster, 'id'>) => {
    if (appRole !== 'admin') return;
    const newCust: CustomerMaster = {
      ...newCustData,
      id: `cust-${Date.now()}`,
      createdAt: newCustData.createdAt || new Date().toISOString(),
    };
    const updated = [...customers, newCust];
    setCustomers(updated);
    saveStoredCustomers(updated);
    await saveCustomerToFirestore(newCust).catch((err) => console.warn('Firestore quick add:', err));
    pushTransactionNotification({
      type: 'customer_created',
      title: `Konsumen Baru (${newCust.customerCode})`,
      message: `Konsumen baru a.n. ${newCust.name} didaftarkan saat penginputan faktur.`,
      customerName: newCust.name,
      actor: effectiveIsSuperUser ? 'Super User' : 'Admin',
      targetTab: 'master_customers',
    });
    showToast(`Konsumen ${newCust.name} (${newCust.customerCode}) didaftarkan ke Firebase Cloud.`);
  };

  // Settings Handlers (Admin Only)
  const handleSaveSettings = (newSettings: CashbackSettings) => {
    if (appRole !== 'admin') {
      showToast('Akses ditolak: Pengaturan hanya dapat diubah pada Mode Admin.');
      return;
    }
    setSettings(newSettings);
    saveStoredSettings(newSettings);
    saveSettingsToFirestore(newSettings).catch((err) => console.warn('Firestore settings save:', err));

    // Check whether any cashback calculation rule actually changed before recalculating invoices
    const rulesChanged =
      settings.mode !== newSettings.mode ||
      settings.flatPercentage !== newSettings.flatPercentage ||
      settings.minPurchaseAmount !== newSettings.minPurchaseAmount ||
      settings.maxCashbackPerTransaction !== newSettings.maxCashbackPerTransaction ||
      settings.rounding !== newSettings.rounding ||
      JSON.stringify(settings.tiers) !== JSON.stringify(newSettings.tiers);

    const changedInvoices: Invoice[] = [];
    if (rulesChanged && invoices.length > 0) {
      const updatedInvoices = invoices.map((inv) => {
        const resolvedBenefit: CustomerBenefitType =
          inv.benefitType ||
          (inv.getParcel === false
            ? 'cashback_only'
            : inv.cashbackAmount > 0
              ? 'cashback_parcel'
              : 'parcel_only');
        const calc = calculateCashback(inv.purchaseAmount, newSettings);
        const nextGetParcel = resolvedBenefit !== 'cashback_only';
        const nextPct = resolvedBenefit === 'parcel_only' ? 0 : calc.effectivePercentage;
        const nextAmt = resolvedBenefit === 'parcel_only' ? 0 : calc.cashbackAmount;

        if (
          inv.benefitType === resolvedBenefit &&
          inv.getParcel === nextGetParcel &&
          inv.cashbackPercentage === nextPct &&
          inv.cashbackAmount === nextAmt
        ) {
          return inv;
        }

        const updatedInv: Invoice = {
          ...inv,
          benefitType: resolvedBenefit,
          getParcel: nextGetParcel,
          cashbackPercentage: nextPct,
          cashbackAmount: nextAmt,
        };
        changedInvoices.push(updatedInv);
        return updatedInv;
      });

      if (changedInvoices.length > 0) {
        setInvoices(updatedInvoices);
        saveStoredInvoices(updatedInvoices);
        batchUpdateInvoicesInFirestore(changedInvoices).catch((err) =>
          console.warn('Firestore batch recalc:', err)
        );
      }
    }

    pushTransactionNotification({
      type: 'settings_updated',
      title: rulesChanged ? 'Pengaturan Cashback & Profil Diperbarui' : 'Pengaturan Aplikasi Diperbarui',
      message: rulesChanged
        ? newSettings.mode === 'tiered'
          ? `Skema cashback diubah ke Mode Bertingkat (Tiered) dan disinkronkan ke ${changedInvoices.length} faktur yang berubah.`
          : `Aturan cashback diperbarui (${newSettings.flatPercentage}% Flat, Min Rp${newSettings.minPurchaseAmount.toLocaleString('id-ID')}) dan disinkronkan ke ${changedInvoices.length} faktur.`
        : 'Profil, keamanan PIN, atau identitas toko berhasil disimpan ke Cloud.',
      actor: effectiveIsSuperUser ? 'Super User' : 'Admin',
      targetTab: 'dashboard',
    });

    showToast(
      rulesChanged
        ? changedInvoices.length > 0
          ? newSettings.mode === 'tiered'
            ? `Pengaturan disimpan! Mode Tiered aktif (${changedInvoices.length} faktur diperbarui).`
            : `Pengaturan disimpan! Cashback ${newSettings.flatPercentage}% diterapkan ke ${changedInvoices.length} faktur.`
          : 'Pengaturan cashback berhasil disimpan ke Cloud!'
        : 'Pengaturan profil & keamanan berhasil disimpan ke Cloud!'
    );
  };

  const handleForceSyncCloud = async () => {
    setIsSyncingWithCloud(true);
    try {
      await forceSyncAllToFirestore(invoices, customers, settings);
      await flushPendingNotifications();
      showToast('Seluruh tabel faktur, konsumen, & pengaturan berhasil disinkronkan ke Firebase Firestore!');
    } catch (err) {
      console.error('Force sync error:', err);
      showToast('Gagal sinkronisasi ke cloud: silakan periksa koneksi internet.');
    } finally {
      setIsSyncingWithCloud(false);
    }
  };

  // Backup & Restore Handlers
  const handleBackupData = () => {
    try {
      exportBackupJSON(invoices, customers, settings);
      showToast(
        `Cadangan data (${invoices.length} faktur, ${customers.length} konsumen) berhasil diunduh.`
      );
    } catch (err: any) {
      console.error('Backup error:', err);
      showToast('Gagal mengunduh backup data: ' + (err?.message || 'Error'));
    }
  };

  const handleRestoreBackup = async (backup: AppBackupData) => {
    setIsSyncingWithCloud(true);
    try {
      // 1. Update React state
      setInvoices(backup.invoices);
      setCustomers(backup.customers);
      setSettings(backup.settings);

      // 2. Save to local storage
      saveStoredInvoices(backup.invoices);
      saveStoredCustomers(backup.customers);
      saveStoredSettings(backup.settings);

      // 3. Restore to Firestore Cloud
      await restoreBackupToFirestore(backup.invoices, backup.customers, backup.settings);

      pushTransactionNotification({
        type: 'data_synced',
        title: `Data Dipulihkan dari Backup (.JSON)`,
        message: `${backup.invoices.length} faktur dan ${backup.customers.length} konsumen dipulihkan dari file backup ke Cloud.`,
        actor: effectiveIsSuperUser ? 'Super User' : 'Admin',
        targetTab: 'dashboard',
      });

      showToast(
        `Data berhasil dipulihkan dari backup: ${backup.invoices.length} faktur dan ${backup.customers.length} konsumen telah aktif di cloud & lokal!`
      );
    } catch (err: any) {
      console.error('Restore error:', err);
      showToast('Gagal memulihkan data dari file backup: ' + (err?.message || 'Error'));
    } finally {
      setIsSyncingWithCloud(false);
    }
  };

  // Permanent Total Wipe Handler (Hapus All Data Permanen)
  const handleWipeAllDataPermanent = async () => {
    setIsSyncingWithCloud(true);
    try {
      // 1. Delete all invoices, customers, and cancel requests from Cloud Firestore
      const wipeResult = await deleteAllDataFromFirestore();

      // 2. Clear local storage (preserving company settings)
      wipeAllLocalData();

      // 3. Clear local React & modal states
      suppressedCustomerNamesRef.current.clear();
      setInvoices([]);
      setCustomers([]);
      setCancelRequests([]);
      setNotifications([]);
      setReadNotificationIds([]);
      setDisbursingCustomer(null);
      setDisbursingInvoice(null);
      setReceiptInvoice(null);

      pushTransactionNotification({
        type: 'data_synced',
        title: `Seluruh Data Dihapus Permanen`,
        message: `${wipeResult?.deletedInvoices || 0} faktur dan ${wipeResult?.deletedCustomers || 0} konsumen telah dibersihkan dari Cloud & lokal.`,
        actor: effectiveIsSuperUser ? 'Super User' : 'Admin',
        targetTab: 'dashboard',
      });

      showToast(
        `Seluruh data berhasil dihapus permanen! (${wipeResult?.deletedInvoices || 0} faktur & ${wipeResult?.deletedCustomers || 0} konsumen telah dibersihkan dari Cloud & Lokal).`
      );
    } catch (err: any) {
      console.error('Wipe data error:', err);
      showToast('Gagal menghapus data di cloud: ' + (err?.message || 'Error'));
    } finally {
      setIsSyncingWithCloud(false);
    }
  };

  // Export to Excel Dialog Handler
  const handleExportExcel = () => {
    if (appRole !== 'admin') return;
    guardFeature('med_export_excel', () => {
      setIsExportModalOpen(true);
    });
  };

  // Cross-navigation
  const handleSelectCustomerForInvoices = (customerName: string) => {
    setCustomerFilterForInvoices(customerName);
    setActiveTab('invoices');
  };

  const navigateWithFeatureGuard = (tab: ActiveTab) => {
    if (tab === 'settings') {
      if (appRole !== 'admin') {
        showToast('Halaman Pengaturan hanya dapat diakses pada Mode Admin.');
        return;
      }
      guardFeature('tab_settings', () => setIsSettingsPageOpen(true));
      return;
    }
    const featureId = TAB_FEATURE_MAP[tab];
    const access = getFeatureAccess(featureId);
    if (access === 'disabled') {
      const fName = FEATURE_BY_ID[featureId]?.name || 'Halaman ini';
      showToast(`${fName} sedang dinonaktifkan oleh Developer.`);
      return;
    }
    setActiveTab(tab);
    if (access === 'locked_premium') {
      openPremiumModal(featureId);
    }
  };

  const activeTabAccess = getFeatureAccess(TAB_FEATURE_MAP[effectiveActiveTab]);
  const liveClockAccess = getFeatureAccess('mic_live_clock_banner');
  const dateFilterAccess = getFeatureAccess('mic_date_range_filter');

  // Separate full-screen page when Developer Console is open
  if (isDeveloperLoggedIn && isDeveloperConsoleOpen) {
    return (
      <FeatureGateProvider
        developerConfig={developerConfig}
        activeLicense={validActiveLicense}
        rawActiveLicense={activeLicense}
        currentDeviceId={currentDeviceId}
        activationCodes={activationCodes}
        hasSyncedCodes={hasSyncedActivationCodes}
        isDeveloperLoggedIn={isDeveloperLoggedIn}
        developerBypassLocks={developerBypassLocks}
        onOpenPremiumModal={openPremiumModal}
        onShowDisabledNotice={(featureName) => showToast(`${featureName} sedang dinonaktifkan oleh Developer.`)}
      >
        <Suspense fallback={<TabLoadingFallback />}>
          <DeveloperConsolePage
            developerConfig={developerConfig}
            settings={settings}
            invoices={invoices}
            customers={customers}
            purchaseRequests={purchaseRequests}
            activationCodes={activationCodes}
            errorLogs={errorLogs}
            authorizedStaffList={authorizedStaffList}
            currentAuthEmail={authUser?.email || null}
            isOwnerVerified={isOwnerVerified}
            isSavingCloud={isSavingDevConfig}
            developerBypassLocks={developerBypassLocks}
            onToggleBypassLocks={setDeveloperBypassLocks}
            onUpdateConfig={handleUpdateDeveloperConfig}
            onSaveAuthorizedStaff={handleSaveAuthorizedStaff}
            onDeleteAuthorizedStaff={handleDeleteAuthorizedStaff}
            onApprovePurchaseRequest={handleApprovePurchaseRequest}
            onRejectPurchaseRequest={handleRejectPurchaseRequest}
            onIssueSingleUseCode={handleIssueSingleUseCode}
            onRevokeActivationCode={handleRevokeActivationCode}
            onUpdateErrorLog={handleUpdateErrorLog}
            onDeleteErrorLog={handleDeleteErrorLog}
            onClearErrorLogs={handleClearErrorLogs}
            onTriggerTestErrorLog={handleTriggerTestErrorLog}
            onReturnToApp={() => setIsDeveloperConsoleOpen(false)}
            onLogoutDeveloper={handleDeveloperLogout}
          />
        </Suspense>

        {toastMessage && (
          <div className="fixed bottom-4 right-4 z-[90] p-3 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs font-medium flex items-center gap-2 shadow-xl animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{toastMessage}</span>
          </div>
        )}

        {premiumModalState.isOpen && (
          <Suspense fallback={null}>
            <PremiumLockModal
              isOpen={premiumModalState.isOpen}
              onClose={() => setPremiumModalState({ isOpen: false, featureId: null })}
              lockedFeatureId={premiumModalState.featureId}
              developerConfig={developerConfig}
              activeLicense={validActiveLicense}
              currentDeviceId={currentDeviceId}
              currentDeviceLabel={currentDeviceLabel}
              purchaseRequests={purchaseRequests}
              onSubmitPurchaseRequest={handleSubmitPurchaseRequest}
              onRedeemCode={handleRedeemCode}
              onDeactivateLicense={handleDeactivateLicense}
            />
          </Suspense>
        )}
      </FeatureGateProvider>
    );
  }

  // Separate full-screen page when Settings Page is open (Admin Only)
  if (appRole === 'admin' && isSettingsPageOpen && isFeatureAllowed('tab_settings')) {
    return (
      <FeatureGateProvider
        developerConfig={developerConfig}
        activeLicense={validActiveLicense}
        rawActiveLicense={activeLicense}
        currentDeviceId={currentDeviceId}
        activationCodes={activationCodes}
        hasSyncedCodes={hasSyncedActivationCodes}
        isDeveloperLoggedIn={isDeveloperLoggedIn}
        developerBypassLocks={developerBypassLocks}
        onOpenPremiumModal={openPremiumModal}
        onShowDisabledNotice={(featureName) => showToast(`${featureName} sedang dinonaktifkan oleh Developer.`)}
      >
        <Suspense fallback={<TabLoadingFallback />}>
          <SettingsPage
            onClose={() => setIsSettingsPageOpen(false)}
            settings={settings}
            onSaveSettings={handleSaveSettings}
            onForceSyncCloud={handleForceSyncCloud}
            isSyncingWithCloud={isSyncingWithCloud}
            navPosition={navPosition}
            onChangeNavPosition={handleChangeNavPosition}
            appTheme={appTheme}
            onChangeAppTheme={handleChangeAppTheme}
            clockStyle={clockStyle}
            onChangeClockStyle={handleChangeClockStyle}
            invoices={invoices}
            customers={customers}
            onBackupData={handleBackupData}
            onRestoreBackup={handleRestoreBackup}
            onWipeAllDataPermanent={handleWipeAllDataPermanent}
            onOpenGuide={() => guardFeature('med_interactive_guide', () => setIsGuideModalOpen(true))}
            onOpenPrintableBook={() =>
              guardFeature('med_printable_guide_book', () => setIsPrintableBookOpen(true))
            }
          />
        </Suspense>

        {toastMessage && (
          <div className="fixed bottom-4 right-4 z-[90] p-3 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs font-medium flex items-center gap-2 shadow-xl animate-in fade-in print:hidden">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{toastMessage}</span>
          </div>
        )}

        {isGuideModalOpen && (
          <Suspense fallback={null}>
            <UserGuideModal
              isOpen={isGuideModalOpen}
              onClose={() => setIsGuideModalOpen(false)}
              appRole={appRole}
              onOpenPrintableBook={() =>
                guardFeature('med_printable_guide_book', () => {
                  setIsGuideModalOpen(false);
                  setIsPrintableBookOpen(true);
                })
              }
              onOpenSettings={() => setIsGuideModalOpen(false)}
            />
          </Suspense>
        )}

        {isPrintableBookOpen && (
          <Suspense fallback={null}>
            <PrintableGuideBookModal
              isOpen={isPrintableBookOpen}
              onClose={() => setIsPrintableBookOpen(false)}
              storeName={settings.companyProfile?.companyName || settings.storeName}
              companyProfile={settings.companyProfile}
              settings={settings}
            />
          </Suspense>
        )}

        {premiumModalState.isOpen && (
          <Suspense fallback={null}>
            <PremiumLockModal
              isOpen={premiumModalState.isOpen}
              onClose={() => setPremiumModalState({ isOpen: false, featureId: null })}
              lockedFeatureId={premiumModalState.featureId}
              developerConfig={developerConfig}
              activeLicense={validActiveLicense}
              currentDeviceId={currentDeviceId}
              currentDeviceLabel={currentDeviceLabel}
              purchaseRequests={purchaseRequests}
              onSubmitPurchaseRequest={handleSubmitPurchaseRequest}
              onRedeemCode={handleRedeemCode}
              onDeactivateLicense={handleDeactivateLicense}
            />
          </Suspense>
        )}

        <OfflineIndicator />
      </FeatureGateProvider>
    );
  }

  return (
    <FeatureGateProvider
      developerConfig={developerConfig}
      activeLicense={validActiveLicense}
      rawActiveLicense={activeLicense}
      currentDeviceId={currentDeviceId}
      activationCodes={activationCodes}
      hasSyncedCodes={hasSyncedActivationCodes}
      isDeveloperLoggedIn={isDeveloperLoggedIn}
      developerBypassLocks={developerBypassLocks}
      onOpenPremiumModal={openPremiumModal}
      onShowDisabledNotice={(featureName) => showToast(`${featureName} sedang dinonaktifkan oleh Developer.`)}
    >
    <SmartNavigation
      activeTab={effectiveActiveTab}
      setActiveTab={navigateWithFeatureGuard}
      navPosition={navPosition}
      onChangeNavPosition={handleChangeNavPosition}
      appTheme={appTheme}
      onExportExcel={handleExportExcel}
      onOpenImportExcel={() =>
        appRole === 'admin' && guardFeature('med_import_invoices', () => setIsImportModalOpen(true))
      }
      onOpenAbout={() => guardFeature('mic_about_modal', () => setIsAboutModalOpen(true))}
      totalInvoicesCount={invoices.length}
      totalMasterCustomersCount={customers.length}
      totalCashbackSum={totalCashbackSum}
      storeName={settings.companyProfile?.companyName || settings.storeName}
      companyLogoUrl={settings.companyProfile?.logoUrl}
      isFirebaseConnected={isFirebaseConnected}
      appRole={effectiveAppRole}
      isSuperUser={effectiveIsSuperUser}
      onOpenAdminPinModal={() => guardFeature('med_admin_role', () => setIsAdminPinModalOpen(true))}
      onSwitchToPetugas={handleSwitchToPetugas}
      pendingCancelCount={pendingCancelRequestsCount}
      onOpenCancelApprovals={() =>
        guardFeature('med_cancel_workflow', () => setIsCancelApprovalsModalOpen(true))
      }
      unreadNotificationsCount={unreadNotificationsCount}
      onOpenNotifications={() =>
        guardFeature('mod_notifications', () => setIsNotificationModalOpen(true))
      }
      authEmail={authUser?.email || null}
      serverAccessRole={serverAccessRole}
      onLogoutGoogle={authUser ? handleGoogleSignOut : undefined}
    >
      {/* Main Viewport Container */}
      <main className={`flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-3.5 sm:py-6 ${receiptInvoice ? 'print:hidden' : ''}`}>
        {/* Developer Mode Active Banner when previewing main app */}
        {isDeveloperLoggedIn && (
          <div className="mb-3 px-3.5 py-2 rounded-xl bg-slate-900 text-white border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs print:hidden">
            <div className="flex items-center gap-2 min-w-0">
              <Terminal className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="font-bold">Mode Developer Aktif</span>
              <span className="text-slate-400 hidden sm:inline">
                &middot; {developerBypassLocks ? 'Pratinjau Penuh (Bypass Kunci ON)' : 'Simulasi Pembatasan Pengguna Aktif'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setDeveloperBypassLocks((v) => !v)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  developerBypassLocks
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-400/30'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {developerBypassLocks ? 'Bypass: ON' : 'Bypass: OFF'}
              </button>
              <button
                type="button"
                onClick={() => setIsDeveloperConsoleOpen(true)}
                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold transition-colors whitespace-nowrap"
              >
                Buka Console Developer
              </button>
            </div>
          </div>
        )}

        {/* Live Chronometer, Day & Full Date Banner */}
        {liveClockAccess === 'allowed' ? (
          <LiveClockBanner
            clockStyle={clockStyle}
            isTodayFilterActive={(() => {
              const today = getTodayLocalYmd();
              return startDateFilter === today && endDateFilter === today;
            })()}
            onToggleTodayFilter={() => {
              const today = getTodayLocalYmd();
              if (startDateFilter === today && endDateFilter === today) {
                setStartDateFilter('');
                setEndDateFilter('');
                showToast('Menampilkan seluruh periode tanggal transaksi.');
              } else {
                setStartDateFilter(today);
                setEndDateFilter(today);
                showToast('Menyaring data transaksi khusus hari ini.');
              }
            }}
          />
        ) : liveClockAccess === 'locked_premium' ? (
          <button
            type="button"
            onClick={() => openPremiumModal('mic_live_clock_banner')}
            className="w-full mb-3 px-3.5 py-2 rounded-xl bg-amber-50/80 hover:bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold flex items-center justify-between gap-2 transition-colors print:hidden"
          >
            <span className="flex items-center gap-2">
              <Crown className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Banner Jam Hidup &amp; Tanggal merupakan Fitur Premium</span>
            </span>
            <span className="text-[11px] font-bold text-amber-700 whitespace-nowrap shrink-0">
              Buka Paket &rarr;
            </span>
          </button>
        ) : null}

        {/* Global Date Range Filter Bar */}
        {dateFilterAccess === 'allowed' ? (
          <div className="print:hidden">
            <DateRangeFilterBar
              startDate={startDateFilter}
              endDate={endDateFilter}
              onChangeStartDate={setStartDateFilter}
              onChangeEndDate={setEndDateFilter}
              onResetDates={() => {
                setStartDateFilter('');
                setEndDateFilter('');
              }}
              totalFilteredCount={dateFilteredInvoices.length}
              totalAllCount={invoices.length}
            />
          </div>
        ) : dateFilterAccess === 'locked_premium' ? (
          <button
            type="button"
            onClick={() => openPremiumModal('mic_date_range_filter')}
            className="w-full mb-4 px-3.5 py-2 rounded-xl bg-amber-50/80 hover:bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold flex items-center justify-between gap-2 transition-colors print:hidden"
          >
            <span className="flex items-center gap-2">
              <Crown className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Filter Rentang Tanggal Global merupakan Fitur Premium</span>
            </span>
            <span className="text-[11px] font-bold text-amber-700 whitespace-nowrap shrink-0">
              Aktifkan Lisensi &rarr;
            </span>
          </button>
        ) : null}

        {/* Toast alert */}
        {toastMessage && (
          <div className="mb-4 p-3 rounded-lg bg-slate-900 text-white text-xs font-medium flex items-center justify-between shadow-md transition-all animate-in fade-in print:hidden">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>{toastMessage}</span>
            </div>
            <button
              onClick={() => setToastMessage(null)}
              className="text-slate-400 hover:text-white"
            >
              ×
            </button>
          </div>
        )}

        {showTransitionBeam && (
          <div
            key={`beam-${navTransition.key}`}
            aria-hidden="true"
            className="fixed top-0 left-0 right-0 h-[3px] z-[65] pointer-events-none overflow-hidden print:hidden"
          >
            <div className="h-full w-2/3 bg-gradient-to-r from-transparent via-emerald-400 to-teal-300 shadow-[0_0_12px_rgba(16,185,129,0.75)] page-transition-beam" />
          </div>
        )}

        {/* Choreographed Directional Smooth Page Transition Container */}
        <div className="page-transition-stage relative">
          <div
            key={`${effectiveActiveTab}-${navTransition.key}`}
            className={
              navTransition.key === 0
                ? 'animate-tab-panel'
                : navTransition.direction === 'forward'
                ? 'page-transition-forward'
                : 'page-transition-backward'
            }
          >
        {activeTabAccess !== 'allowed' ? (
          <FeatureBlockedNotice
            featureId={TAB_FEATURE_MAP[effectiveActiveTab]}
            accessStatus={activeTabAccess}
            developerName={developerConfig.developerName}
            onOpenActivateModal={
              activeTabAccess === 'locked_premium'
                ? () => openPremiumModal(TAB_FEATURE_MAP[effectiveActiveTab])
                : undefined
            }
            onBackToFallback={
              availableNonSettingsTabs.length > 0 &&
              availableNonSettingsTabs[0] !== effectiveActiveTab
                ? () => setActiveTab(availableNonSettingsTabs[0])
                : undefined
            }
          />
        ) : (
          <Suspense fallback={<TabLoadingFallback />}>
        {/* Tab 1: Dashboard Analytics (Admin Full / Petugas Read-Only) */}
        {effectiveActiveTab === 'dashboard' && (
          <DashboardAnalytics
            invoices={dateFilteredInvoices}
            settings={settings}
            customerSummaries={customerSummaries}
            isReadOnly={isPetugasReadOnly}
            onNavigateToTab={navigateWithFeatureGuard}
          />
        )}

        {/* Tab 2: Top 10 Leaderboard (Admin Full / Petugas Read-Only) */}
        {effectiveActiveTab === 'top10' && (
          <Top10Leaderboard
            customerSummaries={customerSummaries}
            invoices={dateFilteredInvoices}
            masterCustomers={customers}
            excludedCustomerNames={settings.excludedCustomerNames || []}
            benefitOverrides={settings.customerBenefitOverrides || {}}
            minSpendForParcel={settings.minSpendForParcel || 5000000}
            onSelectCustomer={handleSelectCustomerForInvoices}
            onExportExcel={
              appRole === 'admin' && isFeatureVisible('med_export_excel') ? handleExportExcel : undefined
            }
            isReadOnly={isPetugasReadOnly}
          />
        )}

        {/* Tab 3: Rekap Faktur List (Admin Full / Petugas Read-Only) */}
        {effectiveActiveTab === 'invoices' && (
          <InvoiceList
            invoices={dateFilteredInvoices}
            isReadOnly={isPetugasReadOnly}
            isSuperUser={effectiveIsSuperUser}
            onOpenNewInvoice={
              appRole === 'admin' && isFeatureVisible('med_invoice_crud')
                ? () =>
                    guardFeature('med_invoice_crud', () => {
                      setEditingInvoice(null);
                      setIsInvoiceModalOpen(true);
                    })
                : undefined
            }
            onEditInvoice={
              appRole === 'admin' && isFeatureVisible('med_invoice_crud')
                ? (inv) =>
                    guardFeature('med_invoice_crud', () => {
                      setEditingInvoice(inv);
                      setIsInvoiceModalOpen(true);
                    })
                : undefined
            }
            onDeleteInvoice={
              appRole === 'admin' && isFeatureVisible('med_invoice_crud')
                ? (id) => guardFeature('med_invoice_crud', () => handleDeleteInvoice(id))
                : undefined
            }
            onViewReceipt={(inv) =>
              guardFeature('med_single_receipt', () => setReceiptInvoice(inv))
            }
            onUpdateStatus={
              appRole === 'admin' && isFeatureVisible('med_invoice_status')
                ? (id, st) => guardFeature('med_invoice_status', () => handleUpdateStatus(id, st))
                : undefined
            }
            onUpdateInvoiceBenefit={
              appRole === 'admin' && isFeatureVisible('med_customer_benefit_override')
                ? (inv, b) =>
                    guardFeature('med_customer_benefit_override', () =>
                      handleUpdateInvoiceBenefit(inv, b)
                    )
                : undefined
            }
            onBulkUpdateInvoiceBenefit={
              appRole === 'admin' && isFeatureVisible('mic_bulk_benefit_update')
                ? (ids, b) =>
                    guardFeature('mic_bulk_benefit_update', () =>
                      handleBulkUpdateInvoiceBenefit(ids, b)
                    )
                : undefined
            }
            onExportExcel={
              appRole === 'admin' && isFeatureVisible('med_export_excel') ? handleExportExcel : undefined
            }
            onOpenImportExcel={
              appRole === 'admin' && isFeatureVisible('med_import_invoices')
                ? () => guardFeature('med_import_invoices', () => setIsImportModalOpen(true))
                : undefined
            }
            onResetAllInvoices={
              appRole === 'admin' && isFeatureVisible('med_settings_danger_zone')
                ? () => guardFeature('med_settings_danger_zone', () => handleResetAllInvoices())
                : undefined
            }
            onOpenDisbursementModal={
              appRole === 'admin' && isFeatureVisible('med_disbursement_process')
                ? (inv) => {
                    const matchedCust = customerSummaries.find(
                      (c) => normalizeCustomerName(c.customerName) === normalizeCustomerName(inv.customerName)
                    );
                    if (matchedCust) {
                      openCustomerDisbursement(matchedCust);
                    } else {
                      openInvoiceDisbursement(inv);
                    }
                  }
                : undefined
            }
            initialCustomerFilter={customerFilterForInvoices}
            onClearCustomerFilter={() => setCustomerFilterForInvoices('')}
          />
        )}

        {/* Tab 3.5: Rekap Penerimaan Cashback (Admin & Mode Petugas Interaktif Pencairan) */}
        {effectiveActiveTab === 'payout_records' && (
          <CashbackDisbursementRecords
            customerSummaries={customerSummaries}
            invoices={dateFilteredInvoices}
            onOpenCustomerDisbursement={openCustomerDisbursement}
            onRevertCustomerDisbursement={
              appRole === 'admin' && isFeatureVisible('med_disbursement_process')
                ? (name) =>
                    guardFeature('med_disbursement_process', () =>
                      handleRevertCustomerDisbursement(name)
                    )
                : undefined
            }
            onSelectCustomerForInvoices={handleSelectCustomerForInvoices}
            onExportExcel={isFeatureVisible('med_export_excel') ? handleExportExcel : undefined}
            companyProfile={settings.companyProfile}
            storeName={settings.companyProfile?.companyName || settings.storeName}
            appRole={appRole}
            isSuperUser={effectiveIsSuperUser}
            cancelRequests={cancelRequests}
            onRequestCancelDisbursement={
              isFeatureVisible('med_cancel_workflow')
                ? async (cust, by, reason) => {
                    let promise: Promise<void> | undefined;
                    guardFeature('med_cancel_workflow', () => {
                      promise = handleRequestCancelDisbursement(cust, by, reason);
                    });
                    if (promise) await promise;
                  }
                : undefined
            }
            onExecuteApprovedCancel={
              isFeatureVisible('med_cancel_workflow')
                ? async (custName, reqId) => {
                    let promise: Promise<void> | undefined;
                    guardFeature('med_cancel_workflow', () => {
                      promise = handleExecuteApprovedCancel(custName, reqId);
                    });
                    if (promise) await promise;
                  }
                : undefined
            }
            onOpenCancelApprovals={
              isFeatureVisible('med_cancel_workflow')
                ? () =>
                    guardFeature('med_cancel_workflow', () => setIsCancelApprovalsModalOpen(true))
                : undefined
            }
          />
        )}

        {/* Tab 4: Rekap Konsumen Aggregated (Admin Full / Petugas Read-Only) */}
        {effectiveActiveTab === 'customers' && (
          <CustomerSummaryView
            invoices={dateFilteredInvoices}
            customerSummaries={customerSummaries}
            excludedCustomerNames={settings.excludedCustomerNames || []}
            benefitOverrides={settings.customerBenefitOverrides || {}}
            cashbackOverrides={settings.customerCashbackOverrides || {}}
            isReadOnly={isPetugasReadOnly}
            isSuperUser={effectiveIsSuperUser}
            onSetCustomerBenefit={
              appRole === 'admin' && isFeatureVisible('med_customer_benefit_override')
                ? (name, b) =>
                    guardFeature('med_customer_benefit_override', () =>
                      handleSetCustomerBenefit(name, b)
                    )
                : undefined
            }
            onSetCustomerCashback={
              appRole === 'admin' && isFeatureVisible('med_customer_cashback_edit')
                ? (name, amt) =>
                    guardFeature('med_customer_cashback_edit', () =>
                      handleSetCustomerCashback(name, amt)
                    )
                : undefined
            }
            onToggleExcludeCustomer={
              appRole === 'admin' && isFeatureVisible('med_customer_exclude')
                ? (name) =>
                    guardFeature('med_customer_exclude', () => handleToggleExcludeCustomer(name))
                : undefined
            }
            onOpenCustomerDisbursement={
              appRole === 'admin' && isFeatureVisible('med_disbursement_process')
                ? openCustomerDisbursement
                : undefined
            }
            onSelectCustomerForInvoices={handleSelectCustomerForInvoices}
            onExportExcel={
              appRole === 'admin' && isFeatureVisible('med_export_excel') ? handleExportExcel : undefined
            }
            companyProfile={settings.companyProfile}
            storeName={settings.companyProfile?.companyName || settings.storeName}
          />
        )}

        {/* Tab 5: Master Data Konsumen (Admin Full / Petugas Read-Only) */}
        {effectiveActiveTab === 'master_customers' && (
          <MasterCustomerList
            customers={customers}
            invoices={dateFilteredInvoices}
            customerSummaries={customerSummaries}
            isReadOnly={isPetugasReadOnly}
            isSuperUser={effectiveIsSuperUser}
            onOpenNewCustomer={
              appRole === 'admin' && isFeatureVisible('med_master_customer_crud')
                ? () =>
                    guardFeature('med_master_customer_crud', () => {
                      setEditingCustomer(null);
                      setIsCustomerModalOpen(true);
                    })
                : undefined
            }
            onEditCustomer={
              appRole === 'admin' && isFeatureVisible('med_master_customer_crud')
                ? (cust) =>
                    guardFeature('med_master_customer_crud', () => {
                      setEditingCustomer(cust);
                      setIsCustomerModalOpen(true);
                    })
                : undefined
            }
            onDeleteCustomer={
              appRole === 'admin' && isFeatureVisible('med_master_customer_crud')
                ? (id) => guardFeature('med_master_customer_crud', () => handleDeleteCustomer(id))
                : undefined
            }
            onToggleStatus={
              appRole === 'admin' && isFeatureVisible('med_master_customer_crud')
                ? (id) =>
                    guardFeature('med_master_customer_crud', () => handleToggleCustomerStatus(id))
                : undefined
            }
            onSelectCustomerForInvoices={handleSelectCustomerForInvoices}
            onExportExcel={
              appRole === 'admin' && isFeatureVisible('med_export_excel') ? handleExportExcel : undefined
            }
            onOpenImportExcel={
              appRole === 'admin' && isFeatureVisible('med_import_customers')
                ? () =>
                    guardFeature('med_import_customers', () => setIsImportCustomerModalOpen(true))
                : undefined
            }
            onSyncWithInvoices={
              appRole === 'admin' && isFeatureVisible('med_master_sync')
                ? () => guardFeature('med_master_sync', () => handleSyncMasterWithInvoices())
                : undefined
            }
          />
        )}
          </Suspense>
        )}

          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="mt-auto border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-500 print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-2 gap-y-1">
            <span className="font-semibold text-slate-800">{settings.storeName}</span>
            <span aria-hidden="true">&middot;</span>
            <span>Hak Cipta &copy; 2026 {developerConfig.developerName || 'Denuda'}</span>
            <span aria-hidden="true">&middot;</span>
            <span>
              <span onClick={handleSecretDeveloperTap} className="select-none">
                Developer
              </span>
              : <strong className="text-slate-700">{developerConfig.developerName || 'Denuda'}</strong>
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-[11px]">
            {isFeatureVisible('tab_master_customers') && (
              <>
                <button
                  onClick={() => navigateWithFeatureGuard('master_customers')}
                  className="hover:text-slate-900"
                >
                  Master Data ({customers.length} Konsumen)
                </button>
                <span aria-hidden="true">&middot;</span>
              </>
            )}
            {appRole === 'admin' ? (
              <>
                {isFeatureVisible('tab_settings') && (
                  <>
                    <button
                      onClick={() => guardFeature('tab_settings', () => setIsSettingsPageOpen(true))}
                      className="hover:text-slate-900"
                    >
                      Pengaturan Aturan ({settings.mode === 'flat' ? `${settings.flatPercentage}% Flat` : 'Tiered'})
                    </button>
                    <span aria-hidden="true">&middot;</span>
                  </>
                )}
                {isFeatureVisible('med_import_invoices') && (
                  <>
                    <button
                      onClick={() => guardFeature('med_import_invoices', () => setIsImportModalOpen(true))}
                      className="text-emerald-700 hover:text-emerald-800 font-semibold flex items-center gap-1"
                    >
                      <Upload className="w-3.5 h-3.5" /> Import Excel
                    </button>
                    <span aria-hidden="true">&middot;</span>
                  </>
                )}
                {isFeatureVisible('med_export_excel') && (
                  <>
                    <button
                      onClick={handleExportExcel}
                      className="text-emerald-700 hover:text-emerald-800 font-semibold flex items-center gap-1"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" /> Unduh Format Excel
                    </button>
                    <span aria-hidden="true">&middot;</span>
                  </>
                )}
              </>
            ) : (
              isFeatureVisible('med_admin_role') && (
                <>
                  <button
                    type="button"
                    onClick={() => guardFeature('med_admin_role', () => setIsAdminPinModalOpen(true))}
                    className="text-slate-700 hover:text-slate-900 font-semibold flex items-center gap-1 bg-slate-100 hover:bg-slate-200 px-2 py-0.5 rounded-md transition-colors"
                  >
                    <Lock className="w-3 h-3 text-amber-600" /> Masuk Mode Admin
                  </button>
                  <span aria-hidden="true">&middot;</span>
                </>
              )
            )}
            {isFeatureVisible('med_interactive_guide') && (
              <>
                <button
                  onClick={() => guardFeature('med_interactive_guide', () => setIsGuideModalOpen(true))}
                  className="text-slate-800 hover:text-emerald-700 font-bold flex items-center gap-1 bg-slate-100 hover:bg-emerald-50 px-2 py-0.5 rounded-md transition-colors"
                >
                  <BookOpen className="w-3.5 h-3.5 text-emerald-600" /> Buku Panduan
                </button>
                <span aria-hidden="true">&middot;</span>
              </>
            )}
            {isFeatureVisible('mic_about_modal') && (
              <>
                <button
                  onClick={() => guardFeature('mic_about_modal', () => setIsAboutModalOpen(true))}
                  className="text-slate-800 hover:text-emerald-700 font-bold flex items-center gap-1 bg-slate-100 hover:bg-emerald-50 px-2 py-0.5 rounded-md transition-colors"
                >
                  <Info className="w-3.5 h-3.5 text-emerald-600" /> Tentang Aplikasi
                </button>
                <span aria-hidden="true">&middot;</span>
              </>
            )}
            {hasAnyPremiumOrPackage && (
              <>
                <button
                  type="button"
                  onClick={() => openPremiumModal()}
                  className={`font-bold flex items-center gap-1 px-2 py-0.5 rounded-md transition-colors ${
                    validActiveLicense
                      ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200'
                      : 'bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200'
                  }`}
                >
                  {validActiveLicense ? (
                    <>
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Lisensi: {validActiveLicense.packageName}</span>
                    </>
                  ) : (
                    <>
                      <Crown className="w-3.5 h-3.5 text-amber-600" />
                      <span>Paket Premium</span>
                    </>
                  )}
                </button>
                <span aria-hidden="true">&middot;</span>
              </>
            )}
          </div>
        </div>
      </footer>
    </SmartNavigation>

      {/* Admin-Only Modals (mounted on demand for zero idle overhead) */}
      {appRole === 'admin' && (
        <Suspense fallback={null}>
          {isInvoiceModalOpen && (
            <InvoiceModal
              isOpen={isInvoiceModalOpen}
              onClose={() => {
                setIsInvoiceModalOpen(false);
                setEditingInvoice(null);
              }}
              onSave={handleSaveInvoice}
              onSaveBatch={handleSaveInvoicesBatch}
              editingInvoice={editingInvoice}
              settings={settings}
              existingInvoices={invoices}
              masterCustomers={customers}
              onQuickAddMasterCustomer={handleQuickAddMasterCustomer}
            />
          )}

          {isImportModalOpen && (
            <ImportExcelModal
              isOpen={isImportModalOpen}
              onClose={() => setIsImportModalOpen(false)}
              settings={settings}
              masterCustomers={customers}
              onImportSuccess={handleImportSuccess}
            />
          )}

          {isImportCustomerModalOpen && (
            <ImportCustomerModal
              isOpen={isImportCustomerModalOpen}
              onClose={() => setIsImportCustomerModalOpen(false)}
              existingCustomers={customers}
              onImportSuccess={handleImportCustomersSuccess}
            />
          )}

          {isCustomerModalOpen && (
            <CustomerModal
              isOpen={isCustomerModalOpen}
              onClose={() => {
                setIsCustomerModalOpen(false);
                setEditingCustomer(null);
              }}
              onSave={handleSaveCustomer}
              editingCustomer={editingCustomer}
              existingCustomers={customers}
            />
          )}

          {isExportModalOpen && (
            <ExportModal
              isOpen={isExportModalOpen}
              onClose={() => setIsExportModalOpen(false)}
              invoices={dateFilteredInvoices}
              customerSummaries={customerSummaries}
              settings={settings}
              masterCustomers={customers}
              onSaveSettings={handleSaveSettings}
              onSuccessToast={showToast}
            />
          )}

          {isCancelApprovalsModalOpen && (
            <AdminCancelApprovalModal
              isOpen={isCancelApprovalsModalOpen}
              onClose={() => setIsCancelApprovalsModalOpen(false)}
              cancelRequests={cancelRequests}
              onApproveRequest={handleApproveCancelRequest}
              onRejectRequest={handleRejectCancelRequest}
            />
          )}
        </Suspense>
      )}

      <Suspense fallback={null}>
        {/* Admin PIN Unlock Modal */}
        {isAdminPinModalOpen && (
          <AdminPinModal
            isOpen={isAdminPinModalOpen}
            onClose={() => setIsAdminPinModalOpen(false)}
            settings={settings}
            onSetupInitialPin={canUseAdminMode ? handleSetupInitialAdminPin : undefined}
            onSuccessUnlock={handleUnlockAdmin}
          />
        )}

        {/* Comprehensive Step-by-Step User Guide Modal */}
        {isGuideModalOpen && (
          <UserGuideModal
            isOpen={isGuideModalOpen}
            onClose={() => setIsGuideModalOpen(false)}
            appRole={appRole}
            onOpenPrintableBook={() =>
              guardFeature('med_printable_guide_book', () => {
                setIsGuideModalOpen(false);
                setIsPrintableBookOpen(true);
              })
            }
            onOpenSettings={() => {
              if (appRole === 'admin') {
                guardFeature('tab_settings', () => {
                  setIsGuideModalOpen(false);
                  setIsSettingsPageOpen(true);
                });
              } else {
                guardFeature('med_admin_role', () => setIsAdminPinModalOpen(true));
              }
            }}
          />
        )}

        {/* Printable / Book-Bindable A4 User Guide Book Modal */}
        {isPrintableBookOpen && (
          <PrintableGuideBookModal
            isOpen={isPrintableBookOpen}
            onClose={() => setIsPrintableBookOpen(false)}
            storeName={settings.companyProfile?.companyName || settings.storeName}
            companyProfile={settings.companyProfile}
            settings={settings}
          />
        )}

        {/* About Application & Copyright Modal */}
        {isAboutModalOpen && (
          <AboutModal
            isOpen={isAboutModalOpen}
            onClose={() => setIsAboutModalOpen(false)}
            storeName={settings.storeName}
            onOpenDeveloperLogin={() => {
              setIsAboutModalOpen(false);
              if (isDeveloperLoggedIn) {
                setIsDeveloperConsoleOpen(true);
              } else {
                setIsDeveloperLoginOpen(true);
              }
            }}
          />
        )}

        {/* Digital Receipt Modal */}
        {receiptInvoice && (
          <ReceiptModal
            invoice={receiptInvoice}
            onClose={() => setReceiptInvoice(null)}
            settings={settings}
            isSuperUser={effectiveIsSuperUser}
            onMarkDisbursed={
              appRole === 'admin' && isFeatureVisible('med_invoice_status')
                ? (id) => guardFeature('med_invoice_status', () => handleUpdateStatus(id, 'disbursed'))
                : undefined
            }
          />
        )}

        {/* Cashback Disbursement Modal with Photo & E-Signature (Per Konsumen) */}
        {(disbursingCustomer || disbursingInvoice) && (
          <DisbursementModal
            isOpen={Boolean(disbursingCustomer || disbursingInvoice)}
            onClose={closeDisbursementModal}
            customer={disbursingCustomer}
            invoice={disbursingInvoice}
            onConfirmCustomerDisbursement={handleConfirmCustomerDisbursement}
            onConfirmInvoiceDisbursement={handleConfirmDisbursement}
          />
        )}

        {/* Notification Center Modal & Device Notification Controls */}
        {isNotificationModalOpen && (
          <NotificationCenterModal
            isOpen={isNotificationModalOpen}
            onClose={() => setIsNotificationModalOpen(false)}
            notifications={notifications}
            readIds={readNotificationIds}
            currentDeviceId={currentDeviceId}
            isCloudConnected={isFirebaseConnected}
            notifSyncError={notifSyncError}
            deviceNotifEnabled={deviceNotifEnabled}
            devicePermission={devicePermission}
            onEnableDeviceNotifications={handleEnableDeviceNotifications}
            onToggleDeviceNotifEnabled={handleToggleDeviceNotifEnabled}
            onTestDeviceNotification={async () => {
              if (!guardFeature('med_device_os_notifications')) return;
              const ok = await sendTestDeviceNotification();
              showToast(
                ok
                  ? 'Notifikasi uji coba dikirim ke sistem perangkat Anda.'
                  : 'Tidak dapat menampilkan popup perangkat pada jendela ini.'
              );
            }}
            onMarkAsRead={handleMarkNotificationAsRead}
            onMarkAllAsRead={handleMarkAllNotificationsAsRead}
            onDeleteNotification={handleDeleteNotification}
            onClearAllNotifications={handleClearAllNotifications}
            onNavigateNotification={handleNavigateFromNotification}
          />
        )}

        {/* Developer Login Modal & Premium Package Lock Modal */}
        {isDeveloperLoginOpen && (
          <DeveloperLoginModal
            isOpen={isDeveloperLoginOpen}
            onClose={() => setIsDeveloperLoginOpen(false)}
            developerConfig={developerConfig}
            canQuickAccessDeveloper={isOwnerVerified || serverAccessRole === 'developer'}
            onSetupInitialPassword={handleSetupInitialDeveloperPassword}
            onSuccessLogin={handleDeveloperSuccessLogin}
          />
        )}

        {premiumModalState.isOpen && (
          <PremiumLockModal
            isOpen={premiumModalState.isOpen}
            onClose={() => setPremiumModalState({ isOpen: false, featureId: null })}
            lockedFeatureId={premiumModalState.featureId}
            developerConfig={developerConfig}
            activeLicense={validActiveLicense}
            currentDeviceId={currentDeviceId}
            currentDeviceLabel={currentDeviceLabel}
            purchaseRequests={purchaseRequests}
            onSubmitPurchaseRequest={handleSubmitPurchaseRequest}
            onRedeemCode={handleRedeemCode}
            onDeactivateLicense={handleDeactivateLicense}
          />
        )}
      </Suspense>

      {/* Real-time Connectivity Indicator */}
      <OfflineIndicator />
    </FeatureGateProvider>
  );
}
