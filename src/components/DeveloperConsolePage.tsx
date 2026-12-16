import React, { useEffect, useMemo, useState } from 'react';
import {
  Terminal,
  Sliders,
  Package,
  Shield,
  ArrowLeft,
  LogOut,
  Search,
  CheckCircle2,
  Crown,
  Ban,
  Plus,
  Trash2,
  Copy,
  Check,
  Edit3,
  RotateCcw,
  Eye,
  EyeOff,
  Save,
  KeyRound,
  Menu,
  X,
  RefreshCw,
  AlertCircle,
  ShoppingBag,
  Smartphone,
  Clock,
  Ban as BanIcon,
  Bug,
  ShieldAlert,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  ActivationCodeRecord,
  ActivationPackage,
  AppErrorLog,
  AppErrorStatus,
  AuthorizedStaffRecord,
  CashbackSettings,
  CustomerMaster,
  DeveloperConfig,
  FeatureCategory,
  FeatureSize,
  FeatureState,
  Invoice,
  PackagePurchaseRequest,
  PurchaseRequestStatus,
  ServerAccessRole,
} from '../types/cashback';
import {
  FEATURE_CATEGORY_LABELS,
  FEATURE_REGISTRY,
  FEATURE_SIZE_LABELS,
} from '../data/featureRegistry';
import { formatRupiah } from '../utils/cashbackCalculator';
import { hashSecretPbkdf2 } from '../utils/cryptoAuth';
import {
  DEFAULT_DEVELOPER_CONFIG,
  isDeveloperPasswordConfigured,
  isLegacyDefaultPinOrPass,
} from '../utils/storage';
import { ConfirmDialog } from './ConfirmDialog';
import { DeveloperErrorLogPanel } from './DeveloperErrorLogPanel';
import { DeveloperSecurityAuditPanel } from './DeveloperSecurityAuditPanel';

type ConsoleSection = 'features' | 'packages' | 'orders' | 'errors' | 'security' | 'account';

interface DeveloperConsolePageProps {
  developerConfig: DeveloperConfig;
  settings: CashbackSettings;
  invoices: Invoice[];
  customers: CustomerMaster[];
  purchaseRequests: PackagePurchaseRequest[];
  activationCodes: ActivationCodeRecord[];
  errorLogs: AppErrorLog[];
  authorizedStaffList?: AuthorizedStaffRecord[];
  currentAuthEmail?: string | null;
  isOwnerVerified?: boolean;
  isSavingCloud?: boolean;
  developerBypassLocks: boolean;
  onToggleBypassLocks: (bypass: boolean) => void;
  onUpdateConfig: (nextConfig: DeveloperConfig, toastText?: string) => Promise<void>;
  onSaveAuthorizedStaff?: (record: AuthorizedStaffRecord) => Promise<void>;
  onDeleteAuthorizedStaff?: (emailId: string) => Promise<void>;
  onApprovePurchaseRequest: (request: PackagePurchaseRequest, developerNote?: string) => Promise<void>;
  onRejectPurchaseRequest: (request: PackagePurchaseRequest, developerNote?: string) => Promise<void>;
  onIssueSingleUseCode: (pkg: ActivationPackage, issuedToName?: string) => Promise<ActivationCodeRecord>;
  onRevokeActivationCode: (codeRecord: ActivationCodeRecord) => Promise<void>;
  onUpdateErrorLog: (
    logId: string,
    updates: { status: AppErrorStatus; developerNote: string }
  ) => Promise<void>;
  onDeleteErrorLog: (logId: string) => Promise<void>;
  onClearErrorLogs: (mode: 'resolved' | 'all') => Promise<void>;
  onTriggerTestErrorLog: () => void;
  onReturnToApp: () => void;
  onLogoutDeveloper: () => void;
}

const generateRandomCode = (prefix = 'DENUDA') => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const pick = (len: number) =>
    Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `${prefix}-${pick(4)}-${pick(4)}`;
};

export const DeveloperConsolePage: React.FC<DeveloperConsolePageProps> = ({
  developerConfig,
  settings,
  invoices,
  customers,
  purchaseRequests,
  activationCodes,
  errorLogs,
  authorizedStaffList = [],
  currentAuthEmail = null,
  isOwnerVerified = false,
  isSavingCloud = false,
  developerBypassLocks,
  onToggleBypassLocks,
  onUpdateConfig,
  onSaveAuthorizedStaff,
  onDeleteAuthorizedStaff,
  onApprovePurchaseRequest,
  onRejectPurchaseRequest,
  onIssueSingleUseCode,
  onRevokeActivationCode,
  onUpdateErrorLog,
  onDeleteErrorLog,
  onClearErrorLogs,
  onTriggerTestErrorLog,
  onReturnToApp,
  onLogoutDeveloper,
}) => {
  const [section, setSection] = useState<ConsoleSection>('features');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  // Orders & Single-Use Codes State
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | PurchaseRequestStatus>('all');
  const [noteByRequestId, setNoteByRequestId] = useState<Record<string, string>>({});
  const [processingRequestId, setProcessingRequestId] = useState<string | null>(null);
  const [manualPkgId, setManualPkgId] = useState<string>(() => developerConfig.packages[0]?.id || '');
  const [manualBuyerName, setManualBuyerName] = useState('');
  const [isIssuingManual, setIsIssuingManual] = useState(false);
  const [copiedCodeStr, setCopiedCodeStr] = useState<string | null>(null);
  const [revokingCode, setRevokingCode] = useState<ActivationCodeRecord | null>(null);
  const [orderActionFeedback, setOrderActionFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Feature Catalog Filters
  const [sizeFilter, setSizeFilter] = useState<'all' | FeatureSize>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | FeatureState>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | FeatureCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Package Editor State
  const [editingPackageId, setEditingPackageId] = useState<string | null>(null);
  const [pkgName, setPkgName] = useState('');
  const [pkgCode, setPkgCode] = useState(() => generateRandomCode('DENUDA'));
  const [pkgDescription, setPkgDescription] = useState('');
  const [pkgPrice, setPkgPrice] = useState('150000');
  const [pkgIsLifetime, setPkgIsLifetime] = useState(true);
  const [pkgDurationDays, setPkgDurationDays] = useState('30');
  const [pkgUnlockAll, setPkgUnlockAll] = useState(true);
  const [pkgFeatureIds, setPkgFeatureIds] = useState<string[]>([]);
  const [pkgIsActive, setPkgIsActive] = useState(true);
  const [pkgFormError, setPkgFormError] = useState<string | null>(null);
  const [deletingPackage, setDeletingPackage] = useState<ActivationPackage | null>(null);
  const [copiedPkgId, setCopiedPkgId] = useState<string | null>(null);
  const [isPackageFormOpen, setIsPackageFormOpen] = useState(false);

  // Account & Paywall Settings State (never prefill raw password from stored hash)
  const [devUsername, setDevUsername] = useState(developerConfig.username);
  const [devPassword, setDevPassword] = useState('');
  const [devPasswordConfirm, setDevPasswordConfirm] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [devDisplayName, setDevDisplayName] = useState(developerConfig.developerName);
  const [devDisplayTitle, setDevDisplayTitle] = useState(developerConfig.developerTitle);
  const [devWhatsapp, setDevWhatsapp] = useState(developerConfig.developerWhatsapp);
  const [devInstructions, setDevInstructions] = useState(developerConfig.purchaseInstructions);
  const [accountFeedback, setAccountFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Authorized Staff Management State
  const [staffEmailInput, setStaffEmailInput] = useState('');
  const [staffNameInput, setStaffNameInput] = useState('');
  const [staffRoleInput, setStaffRoleInput] = useState<ServerAccessRole>('petugas');
  const [isSavingStaff, setIsSavingStaff] = useState(false);
  const [staffFeedback, setStaffFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setDevUsername(developerConfig.username);
  }, [developerConfig.username]);

  const getState = (featureId: string): FeatureState =>
    developerConfig.featureStates?.[featureId] || 'enabled';

  // Live Feature Counts
  const stats = useMemo(() => {
    let enabled = 0;
    let premium = 0;
    let disabled = 0;
    for (const f of FEATURE_REGISTRY) {
      const s = developerConfig.featureStates?.[f.id] || 'enabled';
      if (s === 'enabled') enabled += 1;
      else if (s === 'premium') premium += 1;
      else disabled += 1;
    }
    return {
      total: FEATURE_REGISTRY.length,
      enabled,
      premium,
      disabled,
      activePackages: developerConfig.packages.filter((p) => p.isActive).length,
    };
  }, [developerConfig]);

  // Filtered Feature List
  const filteredFeatures = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return FEATURE_REGISTRY.filter((f) => {
      if (sizeFilter !== 'all' && f.size !== sizeFilter) return false;
      if (categoryFilter !== 'all' && f.category !== categoryFilter) return false;
      const st = getState(f.id);
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (q) {
        const match =
          f.name.toLowerCase().includes(q) ||
          f.description.toLowerCase().includes(q) ||
          f.id.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [sizeFilter, categoryFilter, statusFilter, searchQuery, developerConfig.featureStates]);

  const groupedFeatures = useMemo(() => {
    const groups = new Map<FeatureCategory, typeof filteredFeatures>();
    for (const item of filteredFeatures) {
      const list = groups.get(item.category) || [];
      list.push(item);
      groups.set(item.category, list);
    }
    return Array.from(groups.entries());
  }, [filteredFeatures]);

  const handleSetFeatureState = async (featureId: string, nextState: FeatureState) => {
    const nextStates = { ...(developerConfig.featureStates || {}) };
    if (nextState === 'enabled') {
      delete nextStates[featureId];
    } else {
      nextStates[featureId] = nextState;
    }
    await onUpdateConfig(
      {
        ...developerConfig,
        featureStates: nextStates,
        updatedAt: new Date().toISOString(),
      },
      undefined
    );
  };

  const handleBulkSetFiltered = async (targetState: FeatureState) => {
    const nextStates = { ...(developerConfig.featureStates || {}) };
    for (const f of filteredFeatures) {
      if (targetState === 'enabled') {
        delete nextStates[f.id];
      } else {
        nextStates[f.id] = targetState;
      }
    }
    const labelMap: Record<FeatureState, string> = {
      enabled: 'Aktif Gratis',
      premium: 'Premium',
      disabled: 'Dinonaktifkan',
    };
    await onUpdateConfig(
      {
        ...developerConfig,
        featureStates: nextStates,
        updatedAt: new Date().toISOString(),
      },
      `${filteredFeatures.length} fitur tersaring diatur menjadi ${labelMap[targetState]}.`
    );
  };

  const handleResetAllFeatures = async () => {
    await onUpdateConfig(
      {
        ...developerConfig,
        featureStates: {},
        updatedAt: new Date().toISOString(),
      },
      'Seluruh fitur dikembalikan ke status Aktif Gratis.'
    );
  };

  // Package Helpers
  const openCreatePackageForm = () => {
    setEditingPackageId(null);
    setPkgName('');
    setPkgCode(generateRandomCode('DENUDA'));
    setPkgDescription('');
    setPkgPrice('150000');
    setPkgIsLifetime(true);
    setPkgDurationDays('30');
    setPkgUnlockAll(true);
    setPkgFeatureIds(
      FEATURE_REGISTRY.filter((f) => getState(f.id) === 'premium').map((f) => f.id)
    );
    setPkgIsActive(true);
    setPkgFormError(null);
    setIsPackageFormOpen(true);
  };

  const openEditPackageForm = (pkg: ActivationPackage) => {
    setEditingPackageId(pkg.id);
    setPkgName(pkg.name);
    setPkgCode(pkg.code);
    setPkgDescription(pkg.description || '');
    setPkgPrice(String(pkg.price ?? 0));
    setPkgIsLifetime(!pkg.durationDays || pkg.durationDays <= 0);
    setPkgDurationDays(pkg.durationDays ? String(pkg.durationDays) : '30');
    setPkgUnlockAll(pkg.unlockAllPremium);
    setPkgFeatureIds([...(pkg.featureIds || [])]);
    setPkgIsActive(pkg.isActive);
    setPkgFormError(null);
    setIsPackageFormOpen(true);
  };

  const handleSavePackage = async (e: React.FormEvent) => {
    e.preventDefault();
    setPkgFormError(null);
    const cleanName = pkgName.trim();
    const cleanCode = pkgCode.trim().toUpperCase().replace(/\s+/g, '-');
    if (!cleanName) {
      setPkgFormError('Nama paket aktivasi wajib diisi.');
      return;
    }
    if (!cleanCode || cleanCode.length < 4) {
      setPkgFormError('Kode aktivasi minimal 4 karakter.');
      return;
    }
    const duplicate = developerConfig.packages.find(
      (p) => p.code.trim().toUpperCase() === cleanCode && p.id !== editingPackageId
    );
    if (duplicate) {
      setPkgFormError(`Kode "${cleanCode}" sudah dipakai pada paket "${duplicate.name}".`);
      return;
    }
    if (!pkgUnlockAll && pkgFeatureIds.length === 0) {
      setPkgFormError('Pilih minimal 1 fitur atau aktifkan opsi "Buka Semua Fitur Premium".');
      return;
    }

    const parsedPrice = Math.max(0, Math.round(Number(pkgPrice) || 0));
    const parsedDays = pkgIsLifetime ? null : Math.max(1, Math.round(Number(pkgDurationDays) || 30));
    const nowIso = new Date().toISOString();

    let nextPackages: ActivationPackage[];
    if (editingPackageId) {
      nextPackages = developerConfig.packages.map((p) =>
        p.id === editingPackageId
          ? {
              ...p,
              name: cleanName,
              code: cleanCode,
              description: pkgDescription.trim(),
              price: parsedPrice,
              durationDays: parsedDays,
              unlockAllPremium: pkgUnlockAll,
              featureIds: pkgUnlockAll ? [] : pkgFeatureIds,
              isActive: pkgIsActive,
              updatedAt: nowIso,
            }
          : p
      );
    } else {
      const newPkg: ActivationPackage = {
        id: `pkg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: cleanName,
        code: cleanCode,
        description: pkgDescription.trim(),
        price: parsedPrice,
        durationDays: parsedDays,
        unlockAllPremium: pkgUnlockAll,
        featureIds: pkgUnlockAll ? [] : pkgFeatureIds,
        isActive: pkgIsActive,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      nextPackages = [newPkg, ...developerConfig.packages];
    }

    await onUpdateConfig(
      {
        ...developerConfig,
        packages: nextPackages,
        updatedAt: nowIso,
      },
      editingPackageId
        ? `Paket "${cleanName}" berhasil diperbarui.`
        : `Paket aktivasi "${cleanName}" berhasil dibuat.`
    );
    setIsPackageFormOpen(false);
    setEditingPackageId(null);
  };

  const handleTogglePackageActive = async (pkgId: string) => {
    const nextPackages = developerConfig.packages.map((p) =>
      p.id === pkgId ? { ...p, isActive: !p.isActive, updatedAt: new Date().toISOString() } : p
    );
    await onUpdateConfig(
      {
        ...developerConfig,
        packages: nextPackages,
        updatedAt: new Date().toISOString(),
      },
      'Status paket aktivasi diperbarui.'
    );
  };

  const handleConfirmDeletePackage = async () => {
    if (!deletingPackage) return;
    const nextPackages = developerConfig.packages.filter((p) => p.id !== deletingPackage.id);
    await onUpdateConfig(
      {
        ...developerConfig,
        packages: nextPackages,
        updatedAt: new Date().toISOString(),
      },
      `Paket "${deletingPackage.name}" dihapus.`
    );
    setDeletingPackage(null);
  };

  const handleCopyCode = async (pkg: ActivationPackage) => {
    try {
      await navigator.clipboard.writeText(pkg.code);
      setCopiedPkgId(pkg.id);
      setTimeout(() => setCopiedPkgId(null), 1600);
    } catch {
      // ignore
    }
  };

  // Account & Paywall Settings Handler
  const handleSaveAccountSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setAccountFeedback(null);

    const cleanUser = devUsername.trim();
    const cleanPass = devPassword.trim();
    const cleanConfirm = devPasswordConfirm.trim();
    const alreadyHasPassword = isDeveloperPasswordConfigured(developerConfig);

    if (cleanUser.length < 3) {
      setAccountFeedback({ type: 'err', text: 'Username Developer minimal 3 karakter.' });
      return;
    }

    if (!cleanPass && !alreadyHasPassword) {
      setAccountFeedback({
        type: 'err',
        text: 'Password Developer belum diatur. Masukkan password baru minimal 10 karakter.',
      });
      return;
    }

    if (cleanPass) {
      if (cleanPass.length < 10) {
        setAccountFeedback({
          type: 'err',
          text: 'Password Developer baru minimal 10 karakter kombinasi huruf/angka/simbol.',
        });
        return;
      }
      if (isLegacyDefaultPinOrPass(cleanPass)) {
        setAccountFeedback({
          type: 'err',
          text: 'Jangan gunakan password bawaan lama.',
        });
        return;
      }
      if (cleanPass !== cleanConfirm) {
        setAccountFeedback({ type: 'err', text: 'Konfirmasi password tidak cocok.' });
        return;
      }
    }

    let nextHash = developerConfig.passwordHash;
    let nextSalt = developerConfig.passwordSalt;
    if (cleanPass) {
      const hashed = await hashSecretPbkdf2(cleanPass);
      nextHash = hashed.hashHex;
      nextSalt = hashed.saltHex;
    }

    await onUpdateConfig(
      {
        ...developerConfig,
        username: cleanUser,
        password: '',
        passwordHash: nextHash,
        passwordSalt: nextSalt,
        hasPasswordConfigured: Boolean(nextHash && nextSalt),
        developerName: devDisplayName.trim() || 'Denuda',
        developerTitle: devDisplayTitle.trim() || 'Developer & Pencipta Aplikasi',
        developerWhatsapp: devWhatsapp.trim(),
        purchaseInstructions:
          devInstructions.trim() || DEFAULT_DEVELOPER_CONFIG.purchaseInstructions,
        updatedAt: new Date().toISOString(),
      },
      'Pengaturan akun Developer & info Paywall berhasil disimpan.'
    );
    setDevPassword('');
    setDevPasswordConfirm('');
    setAccountFeedback({
      type: 'ok',
      text: cleanPass
        ? 'Password Developer berhasil di-hash (PBKDF2-SHA256) dan info Paywall disinkronkan ke Cloud.'
        : 'Informasi profil Developer & Paywall berhasil diperbarui.',
    });
  };

  const handleAddAuthorizedStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveAuthorizedStaff) return;
    setStaffFeedback(null);
    const emailClean = staffEmailInput.trim().toLowerCase();
    if (!emailClean || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailClean)) {
      setStaffFeedback({ type: 'err', text: 'Masukkan alamat email Google yang valid.' });
      return;
    }
    setIsSavingStaff(true);
    try {
      const nowIso = new Date().toISOString();
      await onSaveAuthorizedStaff({
        id: emailClean,
        email: emailClean,
        displayName: staffNameInput.trim() || undefined,
        role: staffRoleInput,
        isActive: true,
        addedBy: currentAuthEmail || developerConfig.developerName || 'Owner',
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      setStaffEmailInput('');
      setStaffNameInput('');
      setStaffFeedback({
        type: 'ok',
        text: `Akun Google "${emailClean}" ditambahkan dengan peran ${staffRoleInput.toUpperCase()}.`,
      });
    } catch (err) {
      setStaffFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan daftar staf terotorisasi.',
      });
    } finally {
      setIsSavingStaff(false);
    }
  };

  const pendingOrdersCount = useMemo(
    () => purchaseRequests.filter((r) => r.status === 'pending').length,
    [purchaseRequests]
  );

  const unresolvedErrorsCount = useMemo(
    () => errorLogs.filter((l) => l.status !== 'resolved').length,
    [errorLogs]
  );

  const securityHighlightCount = useMemo(() => {
    let count = 0;
    const hasDevHash = Boolean(developerConfig.passwordHash && developerConfig.passwordSalt);
    const hasAdminHash = Boolean(settings.adminPinHash && settings.adminPinSalt);
    if (!hasDevHash || !hasAdminHash) count += 1;
    if (developerBypassLocks) count += 1;
    return count;
  }, [
    developerConfig.passwordHash,
    developerConfig.passwordSalt,
    settings.adminPinHash,
    settings.adminPinSalt,
    developerBypassLocks,
  ]);

  const filteredOrders = useMemo(() => {
    if (orderStatusFilter === 'all') return purchaseRequests;
    return purchaseRequests.filter((r) => r.status === orderStatusFilter);
  }, [purchaseRequests, orderStatusFilter]);

  const handleCopySingleCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCodeStr(code);
      setTimeout(() => setCopiedCodeStr(null), 1600);
    } catch {
      // ignore
    }
  };

  const handleApproveOrder = async (req: PackagePurchaseRequest) => {
    setOrderActionFeedback(null);
    setProcessingRequestId(req.id);
    try {
      await onApprovePurchaseRequest(req, noteByRequestId[req.id]);
      setOrderActionFeedback({
        type: 'ok',
        text: `Pembelian dari ${req.buyerName} berhasil di-ACC dan kode unik 1x pakai telah diterbitkan ke perangkat pembeli.`,
      });
    } catch (err) {
      setOrderActionFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memproses ACC pembelian.',
      });
    } finally {
      setProcessingRequestId(null);
    }
  };

  const handleRejectOrder = async (req: PackagePurchaseRequest) => {
    setOrderActionFeedback(null);
    setProcessingRequestId(req.id);
    try {
      await onRejectPurchaseRequest(req, noteByRequestId[req.id]);
      setOrderActionFeedback({
        type: 'ok',
        text: `Pengajuan dari ${req.buyerName} ditolak.`,
      });
    } catch (err) {
      setOrderActionFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menolak pengajuan.',
      });
    } finally {
      setProcessingRequestId(null);
    }
  };

  const handleIssueManualCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setOrderActionFeedback(null);
    const targetPkg =
      developerConfig.packages.find((p) => p.id === manualPkgId) || developerConfig.packages[0];
    if (!targetPkg) {
      setOrderActionFeedback({ type: 'err', text: 'Buat paket aktivasi terlebih dahulu.' });
      return;
    }
    setIsIssuingManual(true);
    try {
      const created = await onIssueSingleUseCode(targetPkg, manualBuyerName.trim() || undefined);
      setManualBuyerName('');
      setOrderActionFeedback({
        type: 'ok',
        text: `Kode unik 1x pakai "${created.code}" untuk paket "${targetPkg.name}" berhasil diterbitkan.`,
      });
    } catch (err) {
      setOrderActionFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menerbitkan kode 1x pakai.',
      });
    } finally {
      setIsIssuingManual(false);
    }
  };

  const sectionLabelMap: Record<ConsoleSection, string> = {
    features: 'Kontrol Fitur (Kecil – Besar)',
    packages: 'Paket Aktivasi & Katalog',
    orders: 'Pesanan Pembelian & Kode 1x Pakai (ACC)',
    errors: 'Log Error & Diagnosa Bug',
    security: 'Audit Celah Keamanan & Solusi',
    account: 'Akun & Pengaturan Paywall',
  };

  const renderSidebarBody = () => (
    <div className="flex flex-col h-full justify-between">
      <div>
        {/* Brand Header */}
        <div className="px-4 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-slate-900 text-emerald-400 flex items-center justify-center shrink-0">
              <Terminal className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-slate-900 tracking-tight truncate">
                Console Developer
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {developerConfig.developerName} &middot; Root Kontrol
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsMobileSidebarOpen(false)}
            className="md:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
            aria-label="Tutup menu developer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="p-3 space-y-1">
          <button
            type="button"
            onClick={() => {
              setSection('features');
              setIsMobileSidebarOpen(false);
            }}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
              section === 'features'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Sliders className={`w-4 h-4 shrink-0 ${section === 'features' ? 'text-emerald-400' : 'text-slate-500'}`} />
              <span className="truncate">Kontrol Fitur</span>
            </span>
            <span className={`font-mono tabular-nums text-[11px] ${section === 'features' ? 'text-emerald-300' : 'text-slate-400'}`}>
              {stats.total}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSection('packages');
              setIsMobileSidebarOpen(false);
            }}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
              section === 'packages'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Package className={`w-4 h-4 shrink-0 ${section === 'packages' ? 'text-amber-300' : 'text-slate-500'}`} />
              <span className="truncate">Paket Aktivasi</span>
            </span>
            <span className={`font-mono tabular-nums text-[11px] ${section === 'packages' ? 'text-amber-300' : 'text-slate-400'}`}>
              {developerConfig.packages.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSection('orders');
              setIsMobileSidebarOpen(false);
            }}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
              section === 'orders'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <ShoppingBag className={`w-4 h-4 shrink-0 ${section === 'orders' ? 'text-emerald-400' : 'text-slate-500'}`} />
              <span className="truncate">Pesanan &amp; ACC</span>
            </span>
            <span
              className={`font-mono tabular-nums text-[11px] ${
                pendingOrdersCount > 0
                  ? 'px-1.5 py-0.5 rounded-full bg-amber-500 text-white font-bold'
                  : section === 'orders'
                    ? 'text-emerald-300'
                    : 'text-slate-400'
              }`}
            >
              {pendingOrdersCount > 0 ? pendingOrdersCount : activationCodes.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSection('errors');
              setIsMobileSidebarOpen(false);
            }}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
              section === 'errors'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Bug className={`w-4 h-4 shrink-0 ${section === 'errors' ? 'text-rose-400' : 'text-slate-500'}`} />
              <span className="truncate">Log Error &amp; Bug</span>
            </span>
            <span
              className={`font-mono tabular-nums text-[11px] ${
                unresolvedErrorsCount > 0
                  ? 'px-1.5 py-0.5 rounded-full bg-rose-600 text-white font-bold'
                  : section === 'errors'
                    ? 'text-emerald-300'
                    : 'text-slate-400'
              }`}
            >
              {unresolvedErrorsCount > 0 ? unresolvedErrorsCount : errorLogs.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSection('security');
              setIsMobileSidebarOpen(false);
            }}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
              section === 'security'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <ShieldAlert className={`w-4 h-4 shrink-0 ${section === 'security' ? 'text-amber-300' : 'text-slate-500'}`} />
              <span className="truncate">Cek Keamanan</span>
            </span>
            <span
              className={`font-mono tabular-nums text-[11px] font-bold ${
                section === 'security' ? 'text-amber-300' : 'text-amber-700'
              }`}
            >
              {securityHighlightCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSection('account');
              setIsMobileSidebarOpen(false);
            }}
            className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
              section === 'account'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Shield className={`w-4 h-4 shrink-0 ${section === 'account' ? 'text-emerald-400' : 'text-slate-500'}`} />
            <span className="truncate">Akun &amp; Paywall</span>
          </button>
        </nav>

        {/* Live Status Summary Table */}
        <div className="mx-3 mt-2 p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2 text-[11px]">
          <div className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
            Ringkasan Status Fitur
          </div>
          <div className="space-y-1.5 font-mono tabular-nums">
            <div className="flex items-center justify-between">
              <span className="font-sans text-slate-600">Aktif Gratis</span>
              <span className="font-bold text-emerald-700">{stats.enabled}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-sans text-slate-600">Mode Premium</span>
              <span className="font-bold text-amber-700">{stats.premium}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-sans text-slate-600">Dinonaktifkan</span>
              <span className="font-bold text-rose-700">{stats.disabled}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Sidebar Bottom Controls */}
      <div className="p-3 border-t border-slate-200 space-y-2 bg-slate-50/70">
        <button
          type="button"
          onClick={onReturnToApp}
          className="w-full px-3 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-xs font-bold text-slate-800 flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Lihat Aplikasi</span>
        </button>
        <button
          type="button"
          onClick={onLogoutDeveloper}
          className="w-full px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-xs font-bold text-rose-700 flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Keluar Mode Developer</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex font-sans">
      {/* Mobile Sidebar Backdrop */}
      {isMobileSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 md:hidden"
          onClick={() => setIsMobileSidebarOpen(false)}
        />
      )}

      {/* Left Workspace Sidebar (256px) */}
      <aside
        className={`fixed md:sticky top-0 left-0 z-50 md:z-30 h-screen w-64 bg-white border-r border-slate-200 shrink-0 transition-transform duration-200 ${
          isMobileSidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        {renderSidebarBody()}
      </aside>

      {/* Main Content Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on Left, max 2 Primary Actions on Right */}
        <header className="sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-3 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              className="md:hidden p-2 -ml-1 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100"
              aria-label="Buka sidebar developer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-xs flex items-center gap-1.5 min-w-0">
              <span className="text-slate-400 font-medium hidden sm:inline">Developer Console</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-bold text-slate-900 truncate">{sectionLabelMap[section]}</span>
              {isSavingCloud && (
                <span className="text-[11px] text-emerald-700 font-medium flex items-center gap-1 ml-2 shrink-0">
                  <RefreshCw className="w-3 h-3 animate-spin" />
                  <span className="hidden sm:inline">Menyimpan...</span>
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onReturnToApp}
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Buka Aplikasi</span>
            </button>
            <button
              type="button"
              onClick={onLogoutDeveloper}
              className="hidden sm:flex px-3 py-1.5 rounded-lg bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-slate-700 hover:text-rose-700 text-xs font-semibold items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-3 sm:p-6 max-w-6xl w-full mx-auto space-y-5">
          {/* ===============================================================
           * SECTION 1: GRANULAR FEATURE CATALOG (MICRO -> MAJOR)
           * =============================================================== */}
          {section === 'features' && (
            <>
              {/* Flat 1px Bordered Metric Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                  <div className="text-[11px] font-medium text-slate-500">Total Fitur Terdaftar</div>
                  <div className="text-xl font-extrabold text-slate-900 font-mono tabular-nums mt-1">
                    {stats.total}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Kecil, Menengah &amp; Besar</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                  <div className="text-[11px] font-medium text-slate-500">Aktif Gratis</div>
                  <div className="text-xl font-extrabold text-emerald-700 font-mono tabular-nums mt-1">
                    {stats.enabled}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Terbuka untuk semua pengguna</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                  <div className="text-[11px] font-medium text-slate-500">Berbayar / Premium</div>
                  <div className="text-xl font-extrabold text-amber-700 font-mono tabular-nums mt-1">
                    {stats.premium}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Wajib kode paket aktivasi</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                  <div className="text-[11px] font-medium text-slate-500">Dinonaktifkan</div>
                  <div className="text-xl font-extrabold text-rose-700 font-mono tabular-nums mt-1">
                    {stats.disabled}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Disembunyikan / diblokir</div>
                </div>
              </div>

              {stats.premium > 0 && stats.activePackages === 0 && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-900">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      Ada <strong>{stats.premium} fitur Premium</strong> namun belum ada Paket Aktivasi yang aktif. Buat paket di menu <strong>Paket Aktivasi</strong> agar pengguna dapat membuka kunci.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSection('packages')}
                    className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold whitespace-nowrap shrink-0"
                  >
                    Kelola Paket
                  </button>
                </div>
              )}

              {/* Search, Size & Status Filter Toolbar */}
              <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  {/* Size Filter Segmented Control */}
                  <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    {(
                      [
                        { id: 'all', label: 'Semua Skala' },
                        { id: 'major', label: 'Fitur Besar' },
                        { id: 'medium', label: 'Fitur Menengah' },
                        { id: 'micro', label: 'Fitur Kecil' },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSizeFilter(item.id)}
                        className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          sizeFilter === item.id
                            ? 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>

                  {/* Search + Category + Status */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[200px] sm:w-56">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Cari nama atau fungsi fitur..."
                        className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                      />
                    </div>

                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value as 'all' | FeatureState)}
                      className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                    >
                      <option value="all">Semua Status</option>
                      <option value="enabled">Aktif Gratis</option>
                      <option value="premium">Premium</option>
                      <option value="disabled">Dinonaktifkan</option>
                    </select>

                    <select
                      value={categoryFilter}
                      onChange={(e) => setCategoryFilter(e.target.value as 'all' | FeatureCategory)}
                      className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                    >
                      <option value="all">Semua Kategori</option>
                      {(Object.keys(FEATURE_CATEGORY_LABELS) as FeatureCategory[]).map((cat) => (
                        <option key={cat} value={cat}>
                          {FEATURE_CATEGORY_LABELS[cat]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Bulk Actions */}
                <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-500 font-mono tabular-nums">
                    Menampilkan <strong className="text-slate-900">{filteredFeatures.length}</strong> dari {stats.total} fitur
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-slate-500 mr-1">Aksi massal hasil filter:</span>
                    <button
                      type="button"
                      onClick={() => handleBulkSetFiltered('enabled')}
                      className="px-2.5 py-1 rounded-md border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold whitespace-nowrap shrink-0 transition-colors"
                    >
                      Aktifkan Semua
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBulkSetFiltered('premium')}
                      className="px-2.5 py-1 rounded-md border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 font-semibold whitespace-nowrap shrink-0 transition-colors"
                    >
                      Jadikan Premium
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBulkSetFiltered('disabled')}
                      className="px-2.5 py-1 rounded-md border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 font-semibold whitespace-nowrap shrink-0 transition-colors"
                    >
                      Nonaktifkan Semua
                    </button>
                    <button
                      type="button"
                      onClick={handleResetAllFeatures}
                      className="px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset Default</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Grouped Feature List */}
              {groupedFeatures.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
                  <div className="text-sm font-bold text-slate-800">Tidak ada fitur yang cocok</div>
                  <p className="text-xs text-slate-500">Ubah kata kunci pencarian atau reset filter skala dan status.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {groupedFeatures.map(([cat, items]) => (
                    <section key={cat} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                        <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                          {FEATURE_CATEGORY_LABELS[cat]}
                        </h2>
                        <span className="text-[11px] font-mono tabular-nums text-slate-500">
                          {items.length} fitur
                        </span>
                      </div>

                      <div className="divide-y divide-slate-100">
                        {items.map((feature) => {
                          const currentState = getState(feature.id);
                          return (
                            <div
                              key={feature.id}
                              className="px-4 py-3 hover:bg-slate-50/80 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                  <span className="text-xs font-bold text-slate-900">
                                    {feature.name}
                                  </span>
                                  <span className="text-slate-300 text-xs">&middot;</span>
                                  <span
                                    className={`text-[11px] font-semibold ${
                                      feature.size === 'major'
                                        ? 'text-indigo-700'
                                        : feature.size === 'medium'
                                          ? 'text-slate-600'
                                          : 'text-slate-500'
                                    }`}
                                  >
                                    {FEATURE_SIZE_LABELS[feature.size]}
                                  </span>
                                  <span className="hidden lg:inline text-[10px] font-mono text-slate-400">
                                    [{feature.id}]
                                  </span>
                                </div>
                                <p className="text-[11.5px] text-slate-500 leading-snug">
                                  {feature.description}
                                </p>
                              </div>

                              {/* 3-State Segmented Control */}
                              <div className="inline-flex items-center p-0.5 bg-slate-100 border border-slate-200 rounded-lg shrink-0 self-start sm:self-center">
                                <button
                                  type="button"
                                  onClick={() => handleSetFeatureState(feature.id, 'enabled')}
                                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
                                    currentState === 'enabled'
                                      ? 'bg-emerald-600 text-white shadow-2xs'
                                      : 'text-slate-600 hover:text-slate-900'
                                  }`}
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>Aktif</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSetFeatureState(feature.id, 'premium')}
                                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
                                    currentState === 'premium'
                                      ? 'bg-amber-600 text-white shadow-2xs'
                                      : 'text-slate-600 hover:text-slate-900'
                                  }`}
                                >
                                  <Crown className="w-3 h-3" />
                                  <span>Premium</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSetFeatureState(feature.id, 'disabled')}
                                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
                                    currentState === 'disabled'
                                      ? 'bg-rose-600 text-white shadow-2xs'
                                      : 'text-slate-600 hover:text-slate-900'
                                  }`}
                                >
                                  <Ban className="w-3 h-3" />
                                  <span>Nonaktif</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  ))}
                </div>
              )}
            </>
          )}

          {/* ===============================================================
           * SECTION 2: ACTIVATION PACKAGES & LICENSE CODES
           * =============================================================== */}
          {section === 'packages' && (
            <>
              <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="text-sm font-extrabold text-slate-900">
                    Manajemen Paket Aktivasi &amp; Kode Lisensi
                  </h1>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Buat paket pembelian fitur premium beserta kode aktivasi unik untuk diberikan kepada pembeli.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openCreatePackageForm}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>Buat Paket Baru</span>
                </button>
              </div>

              {/* Create / Edit Package Form */}
              {isPackageFormOpen && (
                <form
                  onSubmit={handleSavePackage}
                  className="bg-white border border-slate-300 rounded-xl p-4 sm:p-5 space-y-4"
                >
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                      {editingPackageId ? 'Edit Paket Aktivasi' : 'Tambah Paket Aktivasi Baru'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setIsPackageFormOpen(false)}
                      className="p-1 text-slate-400 hover:text-slate-700"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {pkgFormError && (
                    <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{pkgFormError}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Nama Paket *
                      </label>
                      <input
                        type="text"
                        value={pkgName}
                        onChange={(e) => setPkgName(e.target.value)}
                        placeholder="Misal: Paket Bisnis Pro"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Kode Aktivasi Lisensi *
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={pkgCode}
                          onChange={(e) => setPkgCode(e.target.value.toUpperCase())}
                          placeholder="DENUDA-XXXX-XXXX"
                          className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono font-bold uppercase focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                        />
                        <button
                          type="button"
                          onClick={() => setPkgCode(generateRandomCode('DENUDA'))}
                          className="px-2.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold whitespace-nowrap shrink-0"
                        >
                          Acak
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Harga Paket (Rp)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={pkgPrice}
                        onChange={(e) => setPkgPrice(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono tabular-nums focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Masa Berlaku Paket
                      </label>
                      <div className="flex items-center gap-2">
                        <label className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={pkgIsLifetime}
                            onChange={(e) => setPkgIsLifetime(e.target.checked)}
                          />
                          <span className="font-medium text-slate-800">Selamanya</span>
                        </label>
                        {!pkgIsLifetime && (
                          <div className="flex items-center gap-1.5 flex-1">
                            <input
                              type="number"
                              min={1}
                              value={pkgDurationDays}
                              onChange={(e) => setPkgDurationDays(e.target.value)}
                              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono tabular-nums"
                            />
                            <span className="text-slate-500">Hari</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-slate-700 mb-1">
                        Deskripsi Singkat Paket
                      </label>
                      <input
                        type="text"
                        value={pkgDescription}
                        onChange={(e) => setPkgDescription(e.target.value)}
                        placeholder="Penjelasan manfaat paket bagi pembeli..."
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                      />
                    </div>
                  </div>

                  {/* Scope Selection */}
                  <div className="space-y-2.5 pt-2 border-t border-slate-100 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-800">Cakupan Fitur yang Dibuka:</span>
                      <div className="inline-flex p-0.5 bg-slate-100 rounded-lg border border-slate-200">
                        <button
                          type="button"
                          onClick={() => setPkgUnlockAll(true)}
                          className={`px-3 py-1 rounded-md font-semibold transition-colors ${
                            pkgUnlockAll ? 'bg-slate-900 text-white' : 'text-slate-600'
                          }`}
                        >
                          Semua Fitur Premium
                        </button>
                        <button
                          type="button"
                          onClick={() => setPkgUnlockAll(false)}
                          className={`px-3 py-1 rounded-md font-semibold transition-colors ${
                            !pkgUnlockAll ? 'bg-slate-900 text-white' : 'text-slate-600'
                          }`}
                        >
                          Pilih Fitur Tertentu
                        </button>
                      </div>
                    </div>

                    {!pkgUnlockAll && (
                      <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 bg-slate-50/50">
                        {FEATURE_REGISTRY.map((f) => {
                          const isChecked = pkgFeatureIds.includes(f.id);
                          const isMarkedPrem = getState(f.id) === 'premium';
                          return (
                            <label
                              key={f.id}
                              className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-white cursor-pointer"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => {
                                    setPkgFeatureIds((prev) =>
                                      prev.includes(f.id)
                                        ? prev.filter((id) => id !== f.id)
                                        : [...prev, f.id]
                                    );
                                  }}
                                />
                                <span className="font-semibold text-slate-800 truncate">{f.name}</span>
                              </div>
                              <span className="text-[10px] font-mono shrink-0 text-slate-500">
                                {FEATURE_SIZE_LABELS[f.size]}
                                {isMarkedPrem ? ' · Saat Ini Premium' : ''}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={pkgIsActive}
                        onChange={(e) => setPkgIsActive(e.target.checked)}
                      />
                      <span>Paket Aktif (Dapat Diredeem Pengguna)</span>
                    </label>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsPackageFormOpen(false)}
                        className="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Simpan Paket</span>
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {/* Packages List */}
              {developerConfig.packages.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
                  <Package className="w-8 h-8 text-slate-300 mx-auto" />
                  <div className="text-sm font-bold text-slate-800">Belum Ada Paket Aktivasi</div>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Buat paket aktivasi pertama Anda agar pengguna yang membeli fitur premium dapat memasukkan kode lisensi.
                  </p>
                  <button
                    type="button"
                    onClick={openCreatePackageForm}
                    className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
                  >
                    Buat Paket Pertama
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {developerConfig.packages.map((pkg) => (
                    <div
                      key={pkg.id}
                      className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="text-sm font-extrabold text-slate-900 truncate">{pkg.name}</h3>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {pkg.description || 'Paket pembuka fitur premium aplikasi.'}
                            </p>
                          </div>
                          <span
                            className={`text-[11px] font-bold shrink-0 ${
                              pkg.isActive ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {pkg.isActive ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </div>

                        <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <KeyRound className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                            <span className="font-mono font-bold text-xs text-slate-900 truncate">
                              {pkg.code}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyCode(pkg)}
                            className="px-2 py-1 rounded bg-white hover:bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700 flex items-center gap-1 shrink-0"
                          >
                            {copiedPkgId === pkg.id ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600" />
                                <span>Disalin</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Salin</span>
                              </>
                            )}
                          </button>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-[11px] pt-1">
                          <div>
                            <div className="text-slate-400">Harga</div>
                            <div className="font-mono font-bold text-slate-900 tabular-nums">
                              {formatRupiah(pkg.price)}
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-400">Masa Aktif</div>
                            <div className="font-mono font-semibold text-slate-800 tabular-nums">
                              {pkg.durationDays ? `${pkg.durationDays} Hari` : 'Selamanya'}
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-400">Cakupan</div>
                            <div className="font-semibold text-slate-800 truncate">
                              {pkg.unlockAllPremium
                                ? 'Semua Premium'
                                : `${pkg.featureIds.length} Fitur`}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => handleTogglePackageActive(pkg.id)}
                          className={`px-2.5 py-1.5 rounded-lg border font-semibold transition-colors ${
                            pkg.isActive
                              ? 'border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800'
                              : 'border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {pkg.isActive ? 'Nonaktifkan' : 'Aktifkan Kembali'}
                        </button>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              const created = await onIssueSingleUseCode(pkg);
                              setOrderActionFeedback({
                                type: 'ok',
                                text: `Kode 1x pakai "${created.code}" untuk "${pkg.name}" berhasil diterbitkan.`,
                              });
                              setSection('orders');
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold flex items-center gap-1"
                            title="Terbitkan kode unik 1x pakai untuk 1 perangkat"
                          >
                            <KeyRound className="w-3 h-3 text-emerald-400" />
                            <span>Terbitkan Kode 1x</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditPackageForm(pkg)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                            title="Edit Paket"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingPackage(pkg)}
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700"
                            title="Hapus Paket"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {/* ===============================================================
           * SECTION 2B: PURCHASE REQUESTS (ACC) & SINGLE-USE 1-DEVICE CODES
           * =============================================================== */}
          {section === 'orders' && (
            <div className="space-y-5">
              {/* Metrics */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                  <div className="text-[11px] font-medium text-slate-500">Menunggu ACC</div>
                  <div className="text-xl font-extrabold text-amber-700 font-mono tabular-nums mt-1">
                    {purchaseRequests.filter((r) => r.status === 'pending').length}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                  <div className="text-[11px] font-medium text-slate-500">Di-ACC (Siap Klaim)</div>
                  <div className="text-xl font-extrabold text-emerald-700 font-mono tabular-nums mt-1">
                    {purchaseRequests.filter((r) => r.status === 'approved').length}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                  <div className="text-[11px] font-medium text-slate-500">Kode Terpakai (1/1)</div>
                  <div className="text-xl font-extrabold text-slate-900 font-mono tabular-nums mt-1">
                    {activationCodes.filter((c) => c.status === 'redeemed').length}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                  <div className="text-[11px] font-medium text-slate-500">Kode Belum Diklaim</div>
                  <div className="text-xl font-extrabold text-indigo-700 font-mono tabular-nums mt-1">
                    {activationCodes.filter((c) => c.status === 'available').length}
                  </div>
                </div>
              </div>

              {orderActionFeedback && (
                <div
                  className={`p-3 rounded-xl border flex items-center gap-2 text-xs font-semibold ${
                    orderActionFeedback.type === 'ok'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-700'
                  }`}
                >
                  {orderActionFeedback.type === 'ok' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{orderActionFeedback.text}</span>
                </div>
              )}

              {/* Panel 1: Antrean Pengajuan Pembelian Pengguna */}
              <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                      Antrean Pembelian Paket Pengguna (Butuh ACC Developer)
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      ACC pembelian akan otomatis menerbitkan kode unik 1x klaim. Setelah diklaim, paket aktif otomatis di semua perangkat aplikasi.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg text-[11px]">
                    {(
                      [
                        { id: 'all', label: 'Semua' },
                        { id: 'pending', label: 'Menunggu ACC' },
                        { id: 'approved', label: 'Disetujui' },
                        { id: 'claimed', label: 'Sudah Diklaim' },
                        { id: 'rejected', label: 'Ditolak' },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setOrderStatusFilter(item.id)}
                        className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                          orderStatusFilter === item.id
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredOrders.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500 space-y-1">
                    <ShoppingBag className="w-7 h-7 text-slate-300 mx-auto" />
                    <div className="font-semibold text-slate-700">Belum ada pengajuan pembelian pada filter ini.</div>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {filteredOrders.map((req) => (
                      <div key={req.id} className="p-4 space-y-3 text-xs">
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-extrabold text-slate-900 text-sm">
                                {req.buyerName}
                              </span>
                              <span className="font-mono text-slate-600">WA: {req.buyerWhatsapp}</span>
                              <span
                                className={`text-[11px] font-bold ${
                                  req.status === 'pending'
                                    ? 'text-amber-700'
                                    : req.status === 'approved'
                                      ? 'text-emerald-700'
                                      : req.status === 'claimed'
                                        ? 'text-indigo-700'
                                        : 'text-rose-700'
                                }`}
                              >
                                &middot;{' '}
                                {req.status === 'pending'
                                  ? 'Menunggu ACC'
                                  : req.status === 'approved'
                                    ? 'Di-ACC · Menunggu Klaim'
                                    : req.status === 'claimed'
                                      ? 'Sudah Diklaim (Aktif)'
                                      : 'Ditolak'}
                              </span>
                            </div>

                            <div className="text-slate-700 font-semibold">
                              Paket: {req.packageName} ({formatRupiah(req.packagePrice)}) &middot;{' '}
                              {req.durationDays ? `${req.durationDays} Hari` : 'Selamanya'}
                            </div>

                            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                              <span className="flex items-center gap-1">
                                <Smartphone className="w-3 h-3" />
                                {req.deviceLabel} (ID: {req.deviceId})
                              </span>
                              <span className="flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {new Date(req.requestedAt).toLocaleString('id-ID')}
                              </span>
                            </div>

                            {req.buyerNote && (
                              <div className="p-2 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 text-[11px]">
                                Catatan pembeli: {req.buyerNote}
                              </div>
                            )}
                          </div>

                          {req.issuedCode && (
                            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center gap-2 shrink-0">
                              <KeyRound className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                              <span className="font-mono font-bold text-slate-900">
                                {req.issuedCode}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopySingleCode(req.issuedCode!)}
                                className="px-2 py-0.5 rounded bg-white border border-emerald-200 text-[10.5px] font-semibold text-emerald-800"
                              >
                                {copiedCodeStr === req.issuedCode ? 'Disalin' : 'Salin'}
                              </button>
                            </div>
                          )}
                        </div>

                        {req.status === 'pending' && (
                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                            <input
                              type="text"
                              value={noteByRequestId[req.id] || ''}
                              onChange={(e) =>
                                setNoteByRequestId((prev) => ({ ...prev, [req.id]: e.target.value }))
                              }
                              placeholder="Catatan Developer / alasan penolakan (opsional)"
                              className="flex-1 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                            />
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                disabled={processingRequestId === req.id}
                                onClick={() => handleApproveOrder(req)}
                                className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>ACC &amp; Terbitkan Kode 1x</span>
                              </button>
                              <button
                                type="button"
                                disabled={processingRequestId === req.id}
                                onClick={() => handleRejectOrder(req)}
                                className="px-3 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-semibold whitespace-nowrap shrink-0"
                              >
                                Tolak
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Panel 2: Manual Single-Use Code Generator + Issued Codes Registry */}
              <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 space-y-3">
                  <div>
                    <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                      Registri Kode Aktivasi 1x Klaim (Sinkron Semua Perangkat)
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Setiap kode hanya dapat diklaim 1 kali. Setelah diklaim, paket lisensi langsung aktif dan tersinkron ke seluruh perangkat atau browser aplikasi dibuka.
                    </p>
                  </div>

                  <form
                    onSubmit={handleIssueManualCode}
                    className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1"
                  >
                    <select
                      value={manualPkgId}
                      onChange={(e) => setManualPkgId(e.target.value)}
                      className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800"
                    >
                      {developerConfig.packages.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({formatRupiah(p.price)})
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={manualBuyerName}
                      onChange={(e) => setManualBuyerName(e.target.value)}
                      placeholder="Nama pembeli (opsional untuk penjualan WA manual)"
                      className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                    />
                    <button
                      type="submit"
                      disabled={isIssuingManual}
                      className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Terbitkan Kode 1x Pakai</span>
                    </button>
                  </form>
                </div>

                {activationCodes.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    Belum ada kode akses 1x pakai yang diterbitkan.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {activationCodes.map((rec) => (
                      <div
                        key={rec.id}
                        className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-extrabold text-slate-900 text-sm">
                              {rec.code}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopySingleCode(rec.code)}
                              className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-[10.5px] font-semibold text-slate-700"
                            >
                              {copiedCodeStr === rec.code ? 'Disalin' : 'Salin'}
                            </button>
                            <span
                              className={`text-[11px] font-bold ${
                                rec.status === 'available'
                                  ? 'text-indigo-700'
                                  : rec.status === 'redeemed'
                                    ? 'text-emerald-700'
                                    : 'text-rose-700'
                              }`}
                            >
                              &middot;{' '}
                              {rec.status === 'available'
                                ? 'Tersedia (Belum Diklaim)'
                                : rec.status === 'redeemed'
                                  ? 'Terpakai (1/1 Terkunci)'
                                  : 'Dicabut'}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600">
                            Paket: <strong>{rec.packageName}</strong>
                            {rec.issuedToName ? ` · Pembeli: ${rec.issuedToName}` : ''}
                            {rec.durationDays ? ` · ${rec.durationDays} Hari` : ' · Selamanya'}
                          </div>
                          {rec.status === 'redeemed' && (
                            <div className="text-[11px] text-emerald-800 font-mono">
                              Diklaim dari: {rec.redeemedDeviceLabel || '-'} ({rec.redeemedByDeviceId}) &middot; Aktif Global &middot;{' '}
                              {rec.redeemedAt ? new Date(rec.redeemedAt).toLocaleString('id-ID') : ''}
                            </div>
                          )}
                          {rec.status === 'available' && rec.assignedDeviceId && (
                            <div className="text-[11px] text-slate-500 font-mono">
                              Diajukan dari perangkat: {rec.assignedDeviceId} (bisa diklaim dari mana saja)
                            </div>
                          )}
                        </div>

                        {rec.status !== 'revoked' && (
                          <button
                            type="button"
                            onClick={() => setRevokingCode(rec)}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-semibold flex items-center gap-1 self-start sm:self-center shrink-0"
                          >
                            <BanIcon className="w-3 h-3" />
                            <span>Cabut Kode</span>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* ===============================================================
           * SECTION 4: DEVELOPER ERROR & BUG DIAGNOSTIC LOGS
           * =============================================================== */}
          {section === 'errors' && (
            <DeveloperErrorLogPanel
              errorLogs={errorLogs}
              developerName={developerConfig.developerName || 'Denuda'}
              onUpdateErrorLog={onUpdateErrorLog}
              onDeleteErrorLog={onDeleteErrorLog}
              onClearErrorLogs={onClearErrorLogs}
              onTriggerTestErrorLog={onTriggerTestErrorLog}
            />
          )}

          {/* ===============================================================
           * SECTION 5: SECURITY VULNERABILITY AUDIT & REMEDIATION
           * =============================================================== */}
          {section === 'security' && (
            <DeveloperSecurityAuditPanel
              developerConfig={developerConfig}
              settings={settings}
              invoices={invoices}
              customers={customers}
              activationCodes={activationCodes}
              purchaseRequests={purchaseRequests}
              errorLogs={errorLogs}
              developerBypassLocks={developerBypassLocks}
              onToggleBypassLocks={onToggleBypassLocks}
              onUpdateConfig={onUpdateConfig}
              onJumpToAccountSection={() => setSection('account')}
            />
          )}

          {/* ===============================================================
           * SECTION 6: DEVELOPER ACCOUNT, CREDENTIALS & PAYWALL SETTINGS
           * =============================================================== */}
          {section === 'account' && (
            <div className="space-y-5">
              {/* Preview Behavior Switcher */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">
                    Perilaku Pembatasan Saat Developer Kembali ke Aplikasi
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Pilih apakah aplikasi tetap menampilkan penguncian fitur saat Anda menekan tombol &ldquo;Buka Aplikasi&rdquo; untuk pengujian, atau otomatis membuka seluruh kunci.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => onToggleBypassLocks(false)}
                    className={`p-3.5 rounded-xl border text-left transition-colors ${
                      !developerBypassLocks
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <div className="font-bold">Simulasi Tampilan Pengguna Nyata</div>
                    <p className={`text-[11px] mt-1 ${!developerBypassLocks ? 'text-slate-300' : 'text-slate-500'}`}>
                      Fitur Nonaktif &amp; Premium tetap terblokir persis seperti pengalaman pengguna sebelum membeli paket aktivasi.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleBypassLocks(true)}
                    className={`p-3.5 rounded-xl border text-left transition-colors ${
                      developerBypassLocks
                        ? 'border-emerald-700 bg-emerald-700 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <div className="font-bold">Bypass Developer (Akses Penuh)</div>
                    <p className={`text-[11px] mt-1 ${developerBypassLocks ? 'text-emerald-100' : 'text-slate-500'}`}>
                      Selama sesi Developer aktif, Anda tetap dapat mengakses semua fitur meskipun ditandai Nonaktif atau Premium.
                    </p>
                  </button>
                </div>
              </div>

              {/* Credentials & Contact Form */}
              <form
                onSubmit={handleSaveAccountSettings}
                className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4 text-xs"
              >
                <div className="pb-3 border-b border-slate-100">
                  <h2 className="text-sm font-extrabold text-slate-900">
                    Kredensial Login Developer &amp; Info Pembelian Paket
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Ubah Username, Password login Mode Developer, serta kontak Developer yang tampil di layar Paywall Premium.
                  </p>
                </div>

                {accountFeedback && (
                  <div
                    className={`p-3 rounded-xl border flex items-center gap-2 font-medium ${
                      accountFeedback.type === 'ok'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-rose-50 border-rose-200 text-rose-700'
                    }`}
                  >
                    {accountFeedback.type === 'ok' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{accountFeedback.text}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Username Login Developer
                    </label>
                    <input
                      type="text"
                      value={devUsername}
                      onChange={(e) => setDevUsername(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Nama Tampilan Developer
                    </label>
                    <input
                      type="text"
                      value={devDisplayName}
                      onChange={(e) => setDevDisplayName(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Password Developer Baru (Min. 10 Karakter)
                    </label>
                    <div className="relative">
                      <input
                        type={showPass ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={devPassword}
                        onChange={(e) => setDevPassword(e.target.value)}
                        placeholder={
                          isDeveloperPasswordConfigured(developerConfig)
                            ? 'Kosongkan untuk mempertahankan password hash saat ini'
                            : 'Masukkan password baru minimal 10 karakter...'
                        }
                        className="w-full pl-3 pr-9 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono font-bold text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass((p) => !p)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      >
                        {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Konfirmasi Password Baru
                    </label>
                    <input
                      type={showPass ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={devPasswordConfirm}
                      onChange={(e) => setDevPasswordConfirm(e.target.value)}
                      placeholder="Ulangi password baru..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono font-bold text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Nomor WhatsApp Penjualan Paket
                    </label>
                    <input
                      type="text"
                      value={devWhatsapp}
                      onChange={(e) => setDevWhatsapp(e.target.value)}
                      placeholder="Contoh: 081234567890"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Jabatan / Keterangan Pencipta
                    </label>
                    <input
                      type="text"
                      value={devDisplayTitle}
                      onChange={(e) => setDevDisplayTitle(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block font-bold text-slate-700 mb-1">
                      Instruksi Pembelian Paket (Ditampilkan pada Layar Kunci Premium)
                    </label>
                    <textarea
                      rows={3}
                      value={devInstructions}
                      onChange={(e) => setDevInstructions(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDevUsername(DEFAULT_DEVELOPER_CONFIG.username);
                      setDevPassword('');
                      setDevPasswordConfirm('');
                      setDevDisplayName(DEFAULT_DEVELOPER_CONFIG.developerName);
                      setDevDisplayTitle(DEFAULT_DEVELOPER_CONFIG.developerTitle);
                    }}
                    className="px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Identitas Profil</span>
                  </button>

                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Simpan Pengaturan Developer</span>
                  </button>
                </div>
              </form>

              {/* Authorized Google Accounts (Optional RBAC Allowlist when Google Owner Auth is active) */}
              {isOwnerVerified && onSaveAuthorizedStaff && (
                <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4 text-xs">
                  <div className="pb-3 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                        <Users className="w-4 h-4 text-emerald-700" />
                        <span>Daftar Akun Google Staf &amp; Admin Terotorisasi</span>
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Hanya akun Google terverifikasi yang terdaftar di bawah ini (atau pemilik utama{' '}
                        <span className="font-mono font-semibold text-slate-700">assyfachanel99@gmail.com</span>) yang diizinkan masuk dan membaca database Firestore.
                      </p>
                    </div>
                    <span className="font-mono text-[11px] font-bold text-slate-600 whitespace-nowrap shrink-0">
                      {authorizedStaffList.length} Akun Terdaftar
                    </span>
                  </div>

                  {staffFeedback && (
                    <div
                      className={`p-3 rounded-xl border flex items-center gap-2 font-medium ${
                        staffFeedback.type === 'ok'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-rose-50 border-rose-200 text-rose-700'
                      }`}
                    >
                      {staffFeedback.type === 'ok' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <AlertCircle className="w-4 h-4 shrink-0" />
                      )}
                      <span>{staffFeedback.text}</span>
                    </div>
                  )}

                  <form
                    onSubmit={handleAddAuthorizedStaff}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
                  >
                    <div className="sm:col-span-5">
                      <label className="block font-bold text-slate-700 mb-1">
                        Email Akun Google Staf
                      </label>
                      <input
                        type="email"
                        value={staffEmailInput}
                        onChange={(e) => setStaffEmailInput(e.target.value)}
                        placeholder="contoh: kasir.toko@gmail.com"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-medium text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block font-bold text-slate-700 mb-1">
                        Nama / Label Staf
                      </label>
                      <input
                        type="text"
                        value={staffNameInput}
                        onChange={(e) => setStaffNameInput(e.target.value)}
                        placeholder="Contoh: Kasir Cabang 1"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-bold text-slate-700 mb-1">Peran Server</label>
                      <select
                        value={staffRoleInput}
                        onChange={(e) => setStaffRoleInput(e.target.value as ServerAccessRole)}
                        className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold text-slate-800 focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                      >
                        <option value="petugas">Petugas</option>
                        <option value="admin">Admin</option>
                        {isOwnerVerified && <option value="developer">Developer</option>}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <button
                        type="submit"
                        disabled={isSavingStaff}
                        className="w-full px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold flex items-center justify-center gap-1.5 whitespace-nowrap"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>{isSavingStaff ? 'Menyimpan...' : 'Tambah'}</span>
                      </button>
                    </div>
                  </form>

                  <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
                    {authorizedStaffList.length === 0 ? (
                      <div className="p-4 text-center text-slate-500">
                        Belum ada akun staf tambahan. Pemilik utama ({currentAuthEmail || 'assyfachanel99@gmail.com'}) tetap terverifikasi otomatis oleh aturan Firestore.
                      </div>
                    ) : (
                      authorizedStaffList.map((staff) => {
                        const isPrimaryOwner =
                          staff.email.trim().toLowerCase() === 'assyfachanel99@gmail.com';
                        return (
                          <div
                            key={staff.id}
                            className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono font-bold text-slate-900">
                                  {staff.email}
                                </span>
                                <span className="text-[11px] font-bold uppercase text-emerald-700">
                                  &middot; {staff.role}
                                </span>
                                <span
                                  className={`text-[11px] font-semibold ${
                                    staff.isActive ? 'text-emerald-700' : 'text-rose-700'
                                  }`}
                                >
                                  &middot; {staff.isActive ? 'Aktif' : 'Nonaktif'}
                                </span>
                              </div>
                              {staff.displayName && (
                                <div className="text-[11px] text-slate-500 mt-0.5">
                                  {staff.displayName}
                                </div>
                              )}
                            </div>

                            {!isPrimaryOwner && (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onSaveAuthorizedStaff({
                                      ...staff,
                                      isActive: !staff.isActive,
                                    })
                                  }
                                  className="px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 whitespace-nowrap"
                                >
                                  {staff.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                                </button>
                                {onDeleteAuthorizedStaff && (
                                  <button
                                    type="button"
                                    onClick={() => onDeleteAuthorizedStaff(staff.id)}
                                    className="px-2.5 py-1 rounded-md border border-rose-200 bg-rose-50 hover:bg-rose-100 text-[11px] font-semibold text-rose-700 whitespace-nowrap"
                                  >
                                    Hapus
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </section>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Confirm Delete Package */}
      <ConfirmDialog
        isOpen={Boolean(deletingPackage)}
        title="Hapus Paket Aktivasi?"
        message={`Paket "${deletingPackage?.name}" akan dihapus dari daftar katalog penawaran.`}
        confirmLabel="Hapus Paket"
        isDestructive
        onConfirm={handleConfirmDeletePackage}
        onCancel={() => setDeletingPackage(null)}
      />

      {/* Confirm Revoke Activation Code */}
      <ConfirmDialog
        isOpen={Boolean(revokingCode)}
        title="Cabut Kode Aktivasi?"
        message={`Kode "${revokingCode?.code}" akan dicabut permanen dan perangkat yang memakai kode ini langsung kehilangan akses fitur premium.`}
        confirmLabel="Cabut Akses"
        isDestructive
        onConfirm={async () => {
          if (revokingCode) {
            await onRevokeActivationCode(revokingCode);
            setRevokingCode(null);
          }
        }}
        onCancel={() => setRevokingCode(null)}
      />
    </div>
  );
};
