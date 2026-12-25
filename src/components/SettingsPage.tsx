import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Settings as SettingsIcon,
  Save,
  Plus,
  Trash2,
  Percent,
  CheckCircle2,
  Layers,
  Calculator,
  RefreshCw,
  ShieldCheck,
  Sidebar as SidebarIcon,
  LayoutTemplate,
  AlignVerticalSpaceAround,
  Cloud,
  Download,
  Upload,
  AlertTriangle,
  Archive,
  Database,
  FileJson,
  BookOpen,
  Smartphone,
  Building2,
  MapPin,
  Phone,
  Mail,
  Globe,
  CreditCard,
  User,
  Shield,
  Image as ImageIcon,
  Lock,
  KeyRound,
  Eye,
  EyeOff,
  Palette,
  Sparkles,
  Box,
  Gem,
  Orbit,
  Clock,
  Watch,
  Flame,
  Cpu,
  Type,
  CircleDot,
  Crown,
  Sun,
  Printer,
  ArrowLeft,
  Hexagon,
} from 'lucide-react';
import {
  AppTheme,
  CashbackSettings,
  ClockStyle,
  CustomerMaster,
  Invoice,
  NavPosition,
  TierRule,
  CompanyProfile,
} from '../types/cashback';
import { calculateCashback, formatRupiah } from '../utils/cashbackCalculator';
import { ConfirmDialog } from './ConfirmDialog';
import { AppBackupData, isLegacyDefaultPinOrPass, parseBackupJSON } from '../utils/storage';
import { hashSecretPbkdf2, verifySecretPbkdf2 } from '../utils/cryptoAuth';
import { PWAInstallModal, PWAInstallButton } from './PWAInstallPrompt';
import { SupabaseDatabasePanel } from './SupabaseDatabasePanel';
import { useFeatureGate } from '../context/FeatureGateContext';

export type SettingsSectionId =
  | 'rules'
  | 'appearance'
  | 'company'
  | 'license'
  | 'system'
  | 'guide';

interface SettingsPageProps {
  onClose: () => void;
  settings: CashbackSettings;
  onSaveSettings: (newSettings: CashbackSettings) => void;
  onForceSyncCloud?: () => void;
  isSyncingWithCloud?: boolean;
  navPosition?: NavPosition;
  onChangeNavPosition?: (pos: NavPosition) => void;
  appTheme?: AppTheme;
  onChangeAppTheme?: (theme: AppTheme) => void;
  clockStyle?: ClockStyle;
  onChangeClockStyle?: (style: ClockStyle) => void;
  invoices: Invoice[];
  customers: CustomerMaster[];
  onBackupData: () => void;
  onRestoreBackup: (backup: AppBackupData) => Promise<void>;
  onWipeAllDataPermanent: () => Promise<void>;
  onOpenGuide?: () => void;
  onOpenPrintableBook?: () => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  onClose,
  settings,
  onSaveSettings,
  onForceSyncCloud,
  isSyncingWithCloud = false,
  navPosition,
  onChangeNavPosition,
  appTheme = 'classic',
  onChangeAppTheme,
  clockStyle = 'chronograph',
  onChangeClockStyle,
  invoices,
  customers,
  onBackupData,
  onRestoreBackup,
  onWipeAllDataPermanent,
  onOpenGuide,
  onOpenPrintableBook,
}) => {
  const {
    isVisible,
    isAllowed,
    isPremiumLocked,
    openPremiumModal,
    activeLicense,
    rawActiveLicense,
    activationCodes,
    developerConfig,
    currentDeviceId,
  } = useFeatureGate();

  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const showBook = Boolean(onOpenPrintableBook && isVisible('med_printable_guide_book'));
  const showGuide = Boolean(onOpenGuide && isVisible('med_interactive_guide'));
  const showNavLayout = Boolean(onChangeNavPosition && navPosition && isVisible('med_settings_nav_layout'));
  const showThemes = Boolean(onChangeAppTheme && isVisible('med_settings_themes'));
  const showClocks = Boolean(onChangeClockStyle && isVisible('med_settings_clock_styles'));
  const showCashbackRules = isVisible('med_settings_cashback_rules');
  const showCompanyProfile = isVisible('med_settings_company_profile');
  const showCloudSync = isVisible('med_settings_cloud_sync');
  const showPwa = isVisible('mic_pwa_install');
  const showBackupRestore = isVisible('med_settings_backup_restore');
  const showDangerZone = isVisible('med_settings_danger_zone');
  const showAdminPinSection = isVisible('med_admin_role');
  const showSuperUserPinSection = isVisible('med_superuser');

  const hasRulesSection = showCashbackRules;
  const hasAppearanceSection = showNavLayout || showThemes || showClocks;
  const hasCompanySection = showCompanyProfile;
  const hasLicenseSection = true;
  const hasSystemSection = showCloudSync || showPwa || showBackupRestore || showDangerZone || showAdminPinSection || showSuperUserPinSection;
  const hasGuideSection = showBook || showGuide;

  const availableSections = useMemo(
    () =>
      (
        [
          {
            id: 'rules',
            label: 'Aturan Cashback',
            desc: 'Skema %, Min/Max & simulasi',
            icon: Percent,
            visible: hasRulesSection,
          },
          {
            id: 'appearance',
            label: 'Tampilan & Navigasi',
            desc: 'Posisi menu, tema 3D & jam',
            icon: Palette,
            visible: hasAppearanceSection,
          },
          {
            id: 'company',
            label: 'Profil Perusahaan',
            desc: 'Logo, kop surat & rekening',
            icon: Building2,
            visible: hasCompanySection,
          },
          {
            id: 'license',
            label: 'Lisensi & Masa Aktif',
            desc: 'Paket aktif & status waktu',
            icon: ShieldCheck,
            visible: hasLicenseSection,
          },
          {
            id: 'system',
            label: 'Cloud, Cadangan & PIN',
            desc: 'Firestore, JSON, PWA & PIN',
            icon: Database,
            visible: hasSystemSection,
          },
          {
            id: 'guide',
            label: 'Buku Panduan & Bantuan',
            desc: 'Cetak A4 PDF & panduan cepat',
            icon: BookOpen,
            visible: hasGuideSection,
          },
        ] as const
      ).filter((s) => s.visible),
    [
      hasRulesSection,
      hasAppearanceSection,
      hasCompanySection,
      hasLicenseSection,
      hasSystemSection,
      hasGuideSection,
    ]
  );

  const [activeSection, setActiveSection] = useState<SettingsSectionId>('rules');

  useEffect(() => {
    if (activeSection !== 'license') return;
    setNowMs(Date.now());
    let timer: number | undefined;

    const start = () => {
      if (timer !== undefined || document.hidden) return;
      timer = window.setInterval(() => {
        setNowMs(Date.now());
      }, 1000);
    };

    const stop = () => {
      if (timer !== undefined) {
        window.clearInterval(timer);
        timer = undefined;
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        stop();
      } else {
        setNowMs(Date.now());
        start();
      }
    };

    start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [activeSection]);

  useEffect(() => {
    if (availableSections.length === 0) return;
    if (!availableSections.some((s) => s.id === activeSection)) {
      setActiveSection(availableSections[0].id);
    }
  }, [activeSection, availableSections]);

  // Cashback Rules State
  const [mode, setMode] = useState<'flat' | 'tiered'>(settings.mode);
  const [flatPercentage, setFlatPercentage] = useState<number>(settings.flatPercentage);
  const [tiers, setTiers] = useState<TierRule[]>(settings.tiers);
  const [tierError, setTierError] = useState<string | null>(null);
  const [minPurchaseAmount, setMinPurchaseAmount] = useState<number>(settings.minPurchaseAmount || 0);
  const [hasMaxCap, setHasMaxCap] = useState<boolean>(settings.maxCashbackPerTransaction !== null);
  const [maxCapValue, setMaxCapValue] = useState<number>(settings.maxCashbackPerTransaction || 1000000);
  const [minSpendForParcel, setMinSpendForParcel] = useState<number>(settings.minSpendForParcel ?? 5000000);
  const [rounding, setRounding] = useState<'exact' | 'round_hundred' | 'round_thousand'>(settings.rounding);
  const [claimValidityDays, setClaimValidityDays] = useState<number>(settings.claimValidityDays);
  const [storeName, setStoreName] = useState<string>(settings.storeName || 'Mitra Niaga Utama');

  // Company Profile State
  const initialCompany: CompanyProfile = useMemo(
    () =>
      settings.companyProfile || {
        companyName: settings.storeName || 'Mitra Niaga Utama',
        tagline: 'Distributor & Retail Produk Berkualitas',
        address: 'Jl. Jenderal Sudirman No. 88, Kawasan Niaga Terpadu',
        city: 'Jakarta Pusat',
        phone: '0812-3456-7890',
        email: 'info@mitraniagautama.com',
        website: 'www.mitraniagautama.com',
        taxNumber: '01.234.567.8-012.000',
        picName: 'H. Sudirman, S.E.',
        picTitle: 'Finance & Store Manager',
        bankName: 'BCA',
        bankAccountNumber: '8830-1928-11',
        bankAccountHolder: 'PT Mitra Niaga Utama',
        footerNotes: 'Terima kasih atas kerja sama dan kemitraan setia Anda.',
      },
    [settings]
  );

  const [companyName, setCompanyName] = useState<string>(initialCompany.companyName || settings.storeName || '');
  const [logoUrl, setLogoUrl] = useState<string>(initialCompany.logoUrl || '');
  const [logoError, setLogoError] = useState<string | null>(null);
  const logoFileInputRef = useRef<HTMLInputElement>(null);
  const [tagline, setTagline] = useState<string>(initialCompany.tagline || '');
  const [address, setAddress] = useState<string>(initialCompany.address || '');
  const [city, setCity] = useState<string>(initialCompany.city || '');
  const [phone, setPhone] = useState<string>(initialCompany.phone || '');
  const [email, setEmail] = useState<string>(initialCompany.email || '');
  const [website, setWebsite] = useState<string>(initialCompany.website || '');
  const [taxNumber, setTaxNumber] = useState<string>(initialCompany.taxNumber || '');
  const [picName, setPicName] = useState<string>(initialCompany.picName || '');
  const [picTitle, setPicTitle] = useState<string>(initialCompany.picTitle || '');
  const [bankName, setBankName] = useState<string>(initialCompany.bankName || 'BCA');
  const [bankAccountNumber, setBankAccountNumber] = useState<string>(initialCompany.bankAccountNumber || '');
  const [bankAccountHolder, setBankAccountHolder] = useState<string>(initialCompany.bankAccountHolder || '');
  const [footerNotes, setFooterNotes] = useState<string>(initialCompany.footerNotes || '');

  // Danger zone & Backup states
  const [isConfirmWipeOpen, setIsConfirmWipeOpen] = useState(false);
  const [isWiping, setIsWiping] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [pendingBackupToRestore, setPendingBackupToRestore] = useState<AppBackupData | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const restoreFileInputRef = useRef<HTMLInputElement>(null);

  // Live Simulator state
  const [simSpend, setSimSpend] = useState<number>(1500000);
  const [isPwaModalOpen, setIsPwaModalOpen] = useState(false);

  // Admin & Super User PIN Configuration State (never prefill raw PIN into inputs)
  const [isSecurityExpanded, setIsSecurityExpanded] = useState(false);
  const [adminPinDraft, setAdminPinDraft] = useState<string>('');
  const [confirmAdminPinDraft, setConfirmAdminPinDraft] = useState<string>('');
  const [clearAdminPinRequested, setClearAdminPinRequested] = useState(false);
  const [showAdminPinInput, setShowAdminPinInput] = useState(false);
  const [superUserPinDraft, setSuperUserPinDraft] = useState<string>('');
  const [confirmSuperUserPinDraft, setConfirmSuperUserPinDraft] = useState<string>('');
  const [clearSuperUserPinRequested, setClearSuperUserPinRequested] = useState(false);
  const [showSuperUserPinInput, setShowSuperUserPinInput] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);

  const hasConfiguredHashedOrCustomPin = Boolean(
    (settings.adminPinHash && settings.adminPinSalt) ||
      settings.hasAdminPinConfigured ||
      (settings.adminPin &&
        settings.adminPin.trim().length >= 4 &&
        !isLegacyDefaultPinOrPass(settings.adminPin))
  );
  const hasConfiguredSuperUserPin = Boolean(
    (settings.superUserPinHash && settings.superUserPinSalt) ||
      settings.hasSuperUserPinConfigured
  );

  // Save Feedback State
  const [justSaved, setJustSaved] = useState(false);

  // Sync draft state when settings update externally from Firestore
  useEffect(() => {
    setMode(settings.mode);
    setFlatPercentage(settings.flatPercentage);
    setTiers(settings.tiers);
    setTierError(null);
    setMinPurchaseAmount(settings.minPurchaseAmount || 0);
    setHasMaxCap(settings.maxCashbackPerTransaction !== null);
    setMaxCapValue(settings.maxCashbackPerTransaction || 1000000);
    setMinSpendForParcel(settings.minSpendForParcel ?? 5000000);
    setRounding(settings.rounding);
    setClaimValidityDays(settings.claimValidityDays);
    setStoreName(settings.storeName || 'Mitra Niaga Utama');

    const cp = settings.companyProfile;
    setLogoUrl(cp?.logoUrl || '');
    setLogoError(null);
    setAdminPinDraft('');
    setConfirmAdminPinDraft('');
    setClearAdminPinRequested(false);
    setSuperUserPinDraft('');
    setConfirmSuperUserPinDraft('');
    setClearSuperUserPinRequested(false);
    setPinError(null);
    setCompanyName(cp?.companyName || settings.storeName || '');
    setTagline(cp?.tagline || '');
    setAddress(cp?.address || '');
    setCity(cp?.city || '');
    setPhone(cp?.phone || '');
    setEmail(cp?.email || '');
    setWebsite(cp?.website || '');
    setTaxNumber(cp?.taxNumber || '');
    setPicName(cp?.picName || '');
    setPicTitle(cp?.picTitle || '');
    setBankName(cp?.bankName || 'BCA');
    setBankAccountNumber(cp?.bankAccountNumber || '');
    setBankAccountHolder(cp?.bankAccountHolder || '');
    setFooterNotes(cp?.footerNotes || '');
  }, [settings]);

  const renderSettingsPremiumCard = (featureId: string, title: string, desc: string) => (
    <div className="p-5 rounded-xl border border-amber-200 bg-amber-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        <div className="p-2.5 rounded-lg bg-amber-100 text-amber-700 shrink-0">
          <Crown className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div className="text-xs sm:text-sm font-bold text-amber-950">
            {title} &middot; <span className="text-amber-700 font-semibold">Fitur Premium</span>
          </div>
          <p className="text-xs text-amber-800 mt-0.5 leading-relaxed">{desc}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => openPremiumModal(featureId)}
        className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shrink-0 whitespace-nowrap transition-colors"
      >
        Aktivasi Lisensi
      </button>
    </div>
  );

  const handleLogoFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoError(null);

    if (!file.type.startsWith('image/')) {
      setLogoError('File harus berupa gambar (PNG, JPG, WebP, atau SVG).');
      if (logoFileInputRef.current) logoFileInputRef.current.value = '';
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setLogoError('Ukuran file gambar maksimal 5 MB.');
      if (logoFileInputRef.current) logoFileInputRef.current.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      if (!dataUrl) {
        setLogoError('Gagal membaca file gambar.');
        return;
      }

      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 240;
          let width = img.naturalWidth || 240;
          let height = img.naturalHeight || 240;

          if (width > maxDim || height > maxDim) {
            const ratio = Math.min(maxDim / width, maxDim / height);
            width = Math.max(1, Math.round(width * ratio));
            height = Math.max(1, Math.round(height * ratio));
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            setLogoError('Browser tidak mendukung pemrosesan gambar logo.');
            return;
          }

          ctx.clearRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);

          let compressed = canvas.toDataURL('image/png');
          if (compressed.length > 120_000) {
            compressed = canvas.toDataURL('image/webp', 0.85);
          }
          if (compressed.length > 120_000) {
            const jpegCanvas = document.createElement('canvas');
            jpegCanvas.width = width;
            jpegCanvas.height = height;
            const jCtx = jpegCanvas.getContext('2d');
            if (jCtx) {
              jCtx.fillStyle = '#ffffff';
              jCtx.fillRect(0, 0, width, height);
              jCtx.drawImage(img, 0, 0, width, height);
              compressed = jpegCanvas.toDataURL('image/jpeg', 0.82);
            }
          }

          setLogoUrl(compressed);
        } catch (err) {
          console.error('Logo compression error:', err);
          setLogoError('Gagal memproses logo perusahaan.');
        } finally {
          if (logoFileInputRef.current) logoFileInputRef.current.value = '';
        }
      };
      img.onerror = () => {
        setLogoError('Format gambar tidak dapat dimuat.');
        if (logoFileInputRef.current) logoFileInputRef.current.value = '';
      };
      img.src = dataUrl;
    };
    reader.onerror = () => {
      setLogoError('Gagal membaca file dari perangkat.');
      if (logoFileInputRef.current) logoFileInputRef.current.value = '';
    };
    reader.readAsDataURL(file);
  };

  const handleRestoreFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;
    setRestoreError(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const backup = parseBackupJSON(text);
        setPendingBackupToRestore(backup);
      } catch (err: any) {
        console.error('Failed to parse backup file:', err);
        setRestoreError(
          err?.message || 'File backup tidak valid. Pastikan file berformat .JSON cadangan dari sistem ini.'
        );
      } finally {
        if (restoreFileInputRef.current) restoreFileInputRef.current.value = '';
      }
    };
    reader.onerror = () => {
      setRestoreError('Gagal membaca file dari penyimpanan perangkat.');
      if (restoreFileInputRef.current) restoreFileInputRef.current.value = '';
    };
    reader.readAsText(selectedFile);
  };

  const handleConfirmRestore = async () => {
    if (!pendingBackupToRestore) return;
    try {
      setIsRestoring(true);
      await onRestoreBackup(pendingBackupToRestore);
      setPendingBackupToRestore(null);
    } catch (err) {
      console.error('Restore error:', err);
    } finally {
      setIsRestoring(false);
    }
  };

  const handleConfirmWipe = async () => {
    try {
      setIsWiping(true);
      await onWipeAllDataPermanent();
      setIsConfirmWipeOpen(false);
    } catch (err) {
      console.error('Wipe error:', err);
    } finally {
      setIsWiping(false);
    }
  };

  const currentDraftSettings: CashbackSettings = {
    mode,
    flatPercentage,
    tiers,
    minPurchaseAmount: Math.max(0, Math.round(Number(minPurchaseAmount) || 0)),
    maxCashbackPerTransaction: hasMaxCap ? Math.max(0, Math.round(Number(maxCapValue) || 0)) : null,
    minSpendForParcel: Math.max(0, Math.round(Number(minSpendForParcel) || 0)),
    rounding,
    claimValidityDays,
    storeName: companyName.trim() || storeName.trim(),
    currency: 'IDR',
  };

  const simResult = calculateCashback(simSpend, currentDraftSettings);

  const handleAddTier = () => {
    setTierError(null);
    const lastTier = tiers[tiers.length - 1];
    const newMin = lastTier ? (lastTier.maxSpend || lastTier.minSpend) + 1 : 1000000;
    const newTier: TierRule = {
      id: `tier-${Date.now()}`,
      minSpend: newMin,
      maxSpend: newMin + 2000000,
      percentage: Math.min(15, (lastTier?.percentage || 5) + 2.5),
      label: `Tier Baru (> Rp ${(newMin / 1000).toFixed(0)}rb)`,
    };
    setTiers([...tiers, newTier]);
  };

  const handleUpdateTier = (index: number, field: keyof TierRule, value: any) => {
    setTierError(null);
    const updated = [...tiers];
    updated[index] = { ...updated[index], [field]: value };
    setTiers(updated);
  };

  const handleDeleteTier = (index: number) => {
    if (tiers.length <= 1) {
      setTierError('Minimal harus ada 1 tier aturan cashback.');
      return;
    }
    setTierError(null);
    const updated = tiers.filter((_: TierRule, idx: number) => idx !== index);
    setTiers(updated);
  };

  const handleSave = async (closeAfter = false) => {
    const canEditRules = isAllowed('med_settings_cashback_rules');
    const canEditCompany = isAllowed('med_settings_company_profile');
    const canEditAdminPin = isAllowed('med_admin_role');
    const canEditSuperUserPin = isAllowed('med_superuser');

    const cleanedPin = canEditAdminPin ? adminPinDraft.trim() : '';
    const cleanedConfirmPin = confirmAdminPinDraft.trim();
    if (canEditAdminPin && cleanedPin) {
      if (cleanedPin.length < 6) {
        setPinError('PIN Admin baru minimal 6 digit/karakter demi keamanan.');
        setActiveSection('system');
        setIsSecurityExpanded(true);
        return;
      }
      if (isLegacyDefaultPinOrPass(cleanedPin)) {
        setPinError('Jangan gunakan kombinasi PIN default lama.');
        setActiveSection('system');
        setIsSecurityExpanded(true);
        return;
      }
      if (cleanedPin !== cleanedConfirmPin) {
        setPinError('Konfirmasi PIN Admin tidak cocok.');
        setActiveSection('system');
        setIsSecurityExpanded(true);
        return;
      }
    }

    const cleanedSuperPin = canEditSuperUserPin ? superUserPinDraft.trim() : '';
    const cleanedConfirmSuperPin = confirmSuperUserPinDraft.trim();
    if (canEditSuperUserPin && cleanedSuperPin) {
      if (cleanedSuperPin.length < 6) {
        setPinError('PIN Super User baru minimal 6 digit/karakter demi keamanan.');
        setActiveSection('system');
        setIsSecurityExpanded(true);
        return;
      }
      if (isLegacyDefaultPinOrPass(cleanedSuperPin)) {
        setPinError('Jangan gunakan kombinasi PIN default lama.');
        setActiveSection('system');
        setIsSecurityExpanded(true);
        return;
      }
      if (cleanedSuperPin !== cleanedConfirmSuperPin) {
        setPinError('Konfirmasi PIN Super User tidak cocok.');
        setActiveSection('system');
        setIsSecurityExpanded(true);
        return;
      }
    }

    if (cleanedPin && cleanedSuperPin && cleanedPin === cleanedSuperPin) {
      setPinError('PIN Super User harus berbeda dengan PIN Admin agar peran dapat dibedakan.');
      setActiveSection('system');
      setIsSecurityExpanded(true);
      return;
    }

    if (
      cleanedSuperPin &&
      !cleanedPin &&
      !clearAdminPinRequested &&
      settings.adminPinHash &&
      settings.adminPinSalt
    ) {
      const sameAsAdmin = await verifySecretPbkdf2(
        cleanedSuperPin,
        settings.adminPinHash,
        settings.adminPinSalt
      );
      if (sameAsAdmin) {
        setPinError('PIN Super User tidak boleh sama dengan PIN Admin yang sedang aktif.');
        setActiveSection('system');
        setIsSecurityExpanded(true);
        return;
      }
    }

    if (
      cleanedPin &&
      !cleanedSuperPin &&
      !clearSuperUserPinRequested &&
      settings.superUserPinHash &&
      settings.superUserPinSalt
    ) {
      const sameAsSuper = await verifySecretPbkdf2(
        cleanedPin,
        settings.superUserPinHash,
        settings.superUserPinSalt
      );
      if (sameAsSuper) {
        setPinError('PIN Admin tidak boleh sama dengan PIN Super User yang sedang aktif.');
        setActiveSection('system');
        setIsSecurityExpanded(true);
        return;
      }
    }

    setPinError(null);

    let nextPinHash = settings.adminPinHash;
    let nextPinSalt = settings.adminPinSalt;
    let nextLegacyPin = settings.adminPin;
    let nextHasPinConfigured = Boolean(
      (settings.adminPinHash && settings.adminPinSalt) ||
        settings.hasAdminPinConfigured ||
        (settings.adminPin && !isLegacyDefaultPinOrPass(settings.adminPin))
    );

    if (canEditAdminPin) {
      if (cleanedPin) {
        const hashed = await hashSecretPbkdf2(cleanedPin);
        nextPinHash = hashed.hashHex;
        nextPinSalt = hashed.saltHex;
        nextLegacyPin = undefined;
        nextHasPinConfigured = true;
      } else if (clearAdminPinRequested) {
        nextPinHash = undefined;
        nextPinSalt = undefined;
        nextLegacyPin = undefined;
        nextHasPinConfigured = false;
      }
    }

    let nextSuperPinHash = settings.superUserPinHash;
    let nextSuperPinSalt = settings.superUserPinSalt;
    let nextHasSuperPinConfigured = Boolean(
      (settings.superUserPinHash && settings.superUserPinSalt) ||
        settings.hasSuperUserPinConfigured
    );

    if (canEditSuperUserPin) {
      if (cleanedSuperPin) {
        const hashedSuper = await hashSecretPbkdf2(cleanedSuperPin);
        nextSuperPinHash = hashedSuper.hashHex;
        nextSuperPinSalt = hashedSuper.saltHex;
        nextHasSuperPinConfigured = true;
      } else if (clearSuperUserPinRequested) {
        nextSuperPinHash = undefined;
        nextSuperPinSalt = undefined;
        nextHasSuperPinConfigured = false;
      }
    }

    const finalCompanyName = canEditCompany
      ? companyName.trim() || storeName.trim()
      : settings.companyProfile?.companyName || settings.storeName;

    const updatedCompanyProfile: CompanyProfile = canEditCompany
      ? {
          companyName: finalCompanyName,
          logoUrl: logoUrl || '',
          tagline: tagline.trim(),
          address: address.trim(),
          city: city.trim(),
          phone: phone.trim(),
          email: email.trim(),
          website: website.trim(),
          taxNumber: taxNumber.trim(),
          picName: picName.trim(),
          picTitle: picTitle.trim(),
          bankName: bankName.trim(),
          bankAccountNumber: bankAccountNumber.trim(),
          bankAccountHolder: bankAccountHolder.trim(),
          footerNotes: footerNotes.trim(),
        }
      : settings.companyProfile || initialCompany;

    const safeFlatPercentage =
      Number.isFinite(flatPercentage) && flatPercentage > 0
        ? Math.min(100, flatPercentage)
        : settings.flatPercentage > 0
          ? settings.flatPercentage
          : 2;
    const safeValidityDays =
      Number.isFinite(claimValidityDays) && claimValidityDays >= 1
        ? Math.min(365, Math.round(claimValidityDays))
        : 30;
    const safeMinPurchase =
      Number.isFinite(minPurchaseAmount) && minPurchaseAmount > 0 ? Math.round(minPurchaseAmount) : 0;
    const safeMinSpendParcel =
      Number.isFinite(minSpendForParcel) && minSpendForParcel >= 0 ? Math.round(minSpendForParcel) : 0;
    const safeMaxCap =
      hasMaxCap && Number.isFinite(maxCapValue) && maxCapValue > 0 ? Math.round(maxCapValue) : null;

    const sanitizedTiers = tiers.map((t) => {
      const safeMinSpend = Number.isFinite(t.minSpend) && t.minSpend >= 0 ? Math.round(t.minSpend) : 0;
      const safeMaxSpend =
        t.maxSpend !== null && Number.isFinite(t.maxSpend) && t.maxSpend >= 0 ? Math.round(t.maxSpend) : null;
      return {
        ...t,
        label: t.label.trim() || 'Tier Cashback',
        minSpend: safeMinSpend,
        maxSpend: safeMaxSpend,
        percentage: Number.isFinite(t.percentage) && t.percentage >= 0 ? Math.min(100, t.percentage) : 0,
      };
    });

    if (canEditRules && mode === 'tiered') {
      const invalidTier = sanitizedTiers.find((t) => t.maxSpend !== null && t.maxSpend < t.minSpend);
      if (invalidTier) {
        setTierError(`Nilai Max pada "${invalidTier.label}" tidak boleh lebih kecil dari nilai Min.`);
        setActiveSection('rules');
        return;
      }
    }

    const finalSettings: CashbackSettings = canEditRules
      ? {
          ...settings,
          mode,
          flatPercentage: safeFlatPercentage,
          tiers: sanitizedTiers,
          minPurchaseAmount: safeMinPurchase,
          maxCashbackPerTransaction: safeMaxCap,
          minSpendForParcel: safeMinSpendParcel,
          rounding,
          claimValidityDays: safeValidityDays,
          storeName: finalCompanyName,
          companyProfile: updatedCompanyProfile,
          adminPin: nextLegacyPin,
          adminPinHash: nextPinHash,
          adminPinSalt: nextPinSalt,
          hasAdminPinConfigured: nextHasPinConfigured,
          superUserPinHash: nextSuperPinHash,
          superUserPinSalt: nextSuperPinSalt,
          hasSuperUserPinConfigured: nextHasSuperPinConfigured,
        }
      : {
          ...settings,
          storeName: finalCompanyName,
          companyProfile: updatedCompanyProfile,
          adminPin: nextLegacyPin,
          adminPinHash: nextPinHash,
          adminPinSalt: nextPinSalt,
          hasAdminPinConfigured: nextHasPinConfigured,
          superUserPinHash: nextSuperPinHash,
          superUserPinSalt: nextSuperPinSalt,
          hasSuperUserPinConfigured: nextHasSuperPinConfigured,
        };

    onSaveSettings(finalSettings);
    setAdminPinDraft('');
    setConfirmAdminPinDraft('');
    setClearAdminPinRequested(false);
    setSuperUserPinDraft('');
    setConfirmSuperUserPinDraft('');
    setClearSuperUserPinRequested(false);
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 3000);
    if (closeAfter) {
      onClose();
    }
  };

  // Live License Summary Computation
  const licenseSummary = (() => {
    const targetLicense = activeLicense || rawActiveLicense;
    const cleanCode = targetLicense?.code?.trim().toUpperCase();
    const codeRecord = cleanCode
      ? activationCodes.find((c) => c.code.trim().toUpperCase() === cleanCode)
      : undefined;
    const isRevoked = codeRecord?.status === 'revoked';
    const hasPremiumConfigured =
      Object.values(developerConfig.featureStates || {}).some((s) => s === 'premium') ||
      developerConfig.packages.some((p) => p.isActive);

    const expiresAtIso = codeRecord?.expiresAt ?? targetLicense?.expiresAt ?? null;
    const expiresAtMs = expiresAtIso ? new Date(expiresAtIso).getTime() : null;
    const activatedAtIso = codeRecord?.redeemedAt ?? targetLicense?.activatedAt ?? null;
    const activatedAtMs = activatedAtIso ? new Date(activatedAtIso).getTime() : null;
    const isExpired = expiresAtMs !== null && !Number.isNaN(expiresAtMs) && expiresAtMs <= nowMs;

    let tone: 'emerald' | 'amber' | 'rose' | 'slate' = 'slate';
    let title = 'Belum Aktivasi Paket';
    let statusLabel = 'Belum Diaktivasi';
    let remainingLabel = 'Versi Dasar / Standar';
    let subNote = 'Klik Aktivasi untuk membuka fitur premium';

    if (isRevoked) {
      tone = 'rose';
      title = `Lisensi Dicabut (${targetLicense?.packageName || 'Paket'})`;
      statusLabel = 'Dicabut Developer';
      remainingLabel = '0 Hari (Akses Dicabut)';
      subNote = 'Kode akses telah dicabut oleh Developer';
    } else if (activeLicense && !expiresAtMs) {
      tone = 'emerald';
      title = activeLicense.packageName;
      statusLabel = 'Aktif Selamanya';
      remainingLabel = 'Aktif Selamanya (Lifetime)';
      subNote = `Kode ${activeLicense.code} · Tanpa batas waktu`;
    } else if (activeLicense && expiresAtMs && !Number.isNaN(expiresAtMs)) {
      const diffMs = Math.max(0, expiresAtMs - nowMs);
      const days = Math.floor(diffMs / 86_400_000);
      const hours = Math.floor((diffMs % 86_400_000) / 3_600_000);
      const mins = Math.floor((diffMs % 3_600_000) / 60_000);
      const secs = Math.floor((diffMs % 60_000) / 1000);

      tone = diffMs <= 7 * 86_400_000 ? 'amber' : 'emerald';
      title = activeLicense.packageName;
      statusLabel = diffMs <= 7 * 86_400_000 ? 'Segera Berakhir' : 'Aktif';
      if (days > 0) {
        remainingLabel = `${days} Hari ${hours} Jam ${mins} Menit lagi`;
      } else if (hours > 0) {
        remainingLabel = `${hours} Jam ${mins} Menit ${secs} Detik lagi`;
      } else {
        remainingLabel = `${mins} Menit ${secs} Detik lagi`;
      }
      subNote = `Berlaku s/d ${new Date(expiresAtMs).toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })}`;
    } else if (targetLicense && isExpired && expiresAtMs) {
      tone = 'rose';
      title = `Masa Aktif Berakhir (${targetLicense.packageName})`;
      statusLabel = 'Kedaluwarsa';
      remainingLabel = '0 Hari (Kedaluwarsa)';
      subNote = `Berakhir pada ${new Date(expiresAtMs).toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })}`;
    } else if (!hasPremiumConfigured) {
      tone = 'emerald';
      title = 'Akses Penuh Standar';
      statusLabel = 'Aktif Gratis';
      remainingLabel = 'Aktif Tanpa Batas Waktu';
      subNote = 'Seluruh fitur aktif gratis di aplikasi';
    }

    const progressPct =
      activeLicense &&
      expiresAtMs &&
      activatedAtMs &&
      !Number.isNaN(expiresAtMs) &&
      !Number.isNaN(activatedAtMs) &&
      expiresAtMs > activatedAtMs
        ? Math.max(0, Math.min(100, ((expiresAtMs - nowMs) / (expiresAtMs - activatedAtMs)) * 100))
        : null;

    return {
      targetLicense,
      expiresAtMs,
      activatedAtIso,
      hasPremiumConfigured,
      tone,
      title,
      statusLabel,
      remainingLabel,
      subNote,
      progressPct,
    };
  })();

  const currentSectionMeta = availableSections.find((s) => s.id === activeSection) || availableSections[0];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar Contract: 3 clean zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Kembali ke Aplikasi</span>
            <span className="sm:hidden">Kembali</span>
          </button>
          <span aria-hidden="true" className="text-slate-300 hidden sm:inline">
            /
          </span>
          <h1 className="text-sm sm:text-base font-bold tracking-tight text-slate-900 truncate whitespace-nowrap">
            Pengaturan Sistem
          </h1>
        </div>

        <div className="hidden md:flex items-center gap-2 text-xs text-slate-500 truncate">
          <span className="font-medium text-slate-700 truncate max-w-[220px]">
            {companyName || settings.storeName}
          </span>
          <span aria-hidden="true">&middot;</span>
          <span className="whitespace-nowrap">
            {justSaved ? (
              <span className="text-emerald-700 font-semibold">Tersimpan ke Cloud</span>
            ) : (
              'Sinkron Otomatis Cloud'
            )}
          </span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => handleSave(false)}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{justSaved ? 'Tersimpan' : 'Simpan Pengaturan'}</span>
          </button>
        </div>
      </header>

      {/* Mobile & Tablet Horizontal Category Switcher */}
      <nav
        aria-label="Kategori Pengaturan"
        className="lg:hidden bg-white border-b border-slate-200 px-3 py-2.5 flex items-center gap-1.5 overflow-x-auto"
      >
        {availableSections.map((sec) => {
          const Icon = sec.icon;
          const isActive = activeSection === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              onClick={() => setActiveSection(sec.id)}
              className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                isActive
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{sec.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Main Workspace Body */}
      <div className="flex-1 flex min-h-0">
        {/* Desktop Sidebar Navigation (260px) */}
        <aside className="hidden lg:flex w-64 shrink-0 flex-col justify-between bg-white border-r border-slate-200 p-4">
          <div className="space-y-1">
            <div className="px-3 pb-2 text-xs font-semibold text-slate-400">
              Menu Konfigurasi
            </div>
            {availableSections.map((sec) => {
              const Icon = sec.icon;
              const isActive = activeSection === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setActiveSection(sec.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors flex items-start gap-3 ${
                    isActive
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      isActive ? 'text-emerald-400' : 'text-slate-500'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold leading-tight whitespace-nowrap truncate">
                      {sec.label}
                    </div>
                    <div
                      className={`text-[11px] mt-0.5 leading-snug truncate ${
                        isActive ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {sec.desc}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Quiet License Status Summary at bottom of Sidebar */}
          <div className="pt-4 mt-6 border-t border-slate-200 space-y-2 px-1">
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span>Masa Aktif</span>
              <span
                className={`font-semibold ${
                  licenseSummary.tone === 'emerald'
                    ? 'text-emerald-700'
                    : licenseSummary.tone === 'amber'
                      ? 'text-amber-700'
                      : licenseSummary.tone === 'rose'
                        ? 'text-rose-700'
                        : 'text-slate-700'
                }`}
              >
                {licenseSummary.statusLabel}
              </span>
            </div>
            <div className="text-xs font-mono font-bold text-slate-900 tabular-nums">
              {licenseSummary.remainingLabel}
            </div>
            <div className="text-[11px] text-slate-500 truncate">{licenseSummary.title}</div>
            <button
              type="button"
              onClick={() => setActiveSection('license')}
              className="w-full mt-1 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 transition-colors whitespace-nowrap"
            >
              Kelola Lisensi
            </button>
          </div>
        </aside>

        {/* Main Content Viewport */}
        <main className="flex-1 min-w-0 overflow-y-auto">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSave(false);
            }}
            className="max-w-4xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6"
          >
            {/* Section Header */}
            {currentSectionMeta && (
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-slate-200">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 text-balance">
                    {currentSectionMeta.label}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 mt-1">
                    {currentSectionMeta.desc}
                  </p>
                </div>
                <span className="text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap">
                  {invoices.length} Faktur &middot; {customers.length} Konsumen
                </span>
              </div>
            )}

            {availableSections.length === 0 && (
              <div className="p-8 text-center text-slate-500 bg-white border border-slate-200 rounded-xl text-xs">
                Seluruh sub-fitur pengaturan sedang dinonaktifkan oleh Developer.
              </div>
            )}

            {/* ===============================================================
             * ACTIVE SETTINGS SECTION (Animated Tab Switch)
             * =============================================================== */}
            <div key={activeSection} className="animate-tab-panel space-y-6">
            {/* ===============================================================
             * SECTION 1: ATURAN CASHBACK
             * =============================================================== */}
            {activeSection === 'rules' && hasRulesSection && (
              <div className="space-y-6">
                {isPremiumLocked('med_settings_cashback_rules') ? (
                  renderSettingsPremiumCard(
                    'med_settings_cashback_rules',
                    'Aturan Persentase, Tiered, Min/Max & Simulator',
                    'Aktifkan lisensi untuk mengubah skema perhitungan cashback, pembulatan, dan syarat parsel.'
                  )
                ) : (
                  <>
                    {/* Panel 1: Metode Perhitungan */}
                    <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">Metode Perhitungan Cashback</h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Pilih skema tarif tetap untuk semua faktur atau tarif bertingkat berdasarkan total belanja.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => setMode('flat')}
                          className={`p-4 rounded-xl border text-left transition-colors flex items-start justify-between gap-3 ${
                            mode === 'flat'
                              ? 'border-emerald-600 bg-emerald-50/50'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <Percent className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                            <div>
                              <span className="text-xs font-bold text-slate-900 block">
                                Flat (Tetap Sama)
                              </span>
                              <span className="text-[11px] text-slate-500 mt-0.5 block">
                                1 tarif % berlaku seragam untuk semua faktur
                              </span>
                            </div>
                          </div>
                          {mode === 'flat' && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => setMode('tiered')}
                          className={`p-4 rounded-xl border text-left transition-colors flex items-start justify-between gap-3 ${
                            mode === 'tiered'
                              ? 'border-emerald-600 bg-emerald-50/50'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <Layers className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                            <div>
                              <span className="text-xs font-bold text-slate-900 block">
                                Tiered (Bertingkat)
                              </span>
                              <span className="text-[11px] text-slate-500 mt-0.5 block">
                                Persentase naik otomatis mengikuti nominal belanja
                              </span>
                            </div>
                          </div>
                          {mode === 'tiered' && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          )}
                        </button>
                      </div>

                      {/* Flat Percentage Controls */}
                      {mode === 'flat' && (
                        <div className="pt-4 border-t border-slate-100 space-y-3">
                          <div className="flex items-center justify-between">
                            <label className="text-xs font-bold text-slate-800">
                              Persentase Cashback Flat (%)
                            </label>
                            <span className="text-lg font-extrabold text-emerald-700 font-mono tabular-nums">
                              {flatPercentage}%
                            </span>
                          </div>
                          <div className="flex items-center gap-3">
                            <input
                              type="range"
                              min={0.5}
                              max={20}
                              step={0.5}
                              value={flatPercentage}
                              onChange={(e) => setFlatPercentage(parseFloat(e.target.value))}
                              className="flex-1 accent-emerald-600 cursor-pointer"
                            />
                            <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5">
                              <input
                                type="number"
                                min={0.1}
                                max={100}
                                step={0.1}
                                value={flatPercentage}
                                onChange={(e) => setFlatPercentage(parseFloat(e.target.value) || 0)}
                                className="w-14 text-right font-mono font-bold text-xs bg-transparent focus:outline-hidden tabular-nums"
                              />
                              <span className="text-slate-500 font-bold text-xs">%</span>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {[1, 2, 2.5, 3, 5, 7.5, 10].map((quick) => (
                              <button
                                key={quick}
                                type="button"
                                onClick={() => setFlatPercentage(quick)}
                                className={`px-2.5 py-1 rounded-md text-[11px] font-bold font-mono tabular-nums transition-colors ${
                                  flatPercentage === quick
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                }`}
                              >
                                {quick}%
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Tiered Rules Controls */}
                      {mode === 'tiered' && (
                        <div className="pt-4 border-t border-slate-100 space-y-3">
                          <div className="flex items-center justify-between">
                            <label className="text-xs font-bold text-slate-800">
                              Tingkatan Nilai Belanja (Tiers)
                            </label>
                            <button
                              type="button"
                              onClick={handleAddTier}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800 transition-colors whitespace-nowrap"
                            >
                              <Plus className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Tambah Tingkatan</span>
                            </button>
                          </div>

                          {tierError && (
                            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center justify-between gap-2">
                              <span>{tierError}</span>
                              <button
                                type="button"
                                onClick={() => setTierError(null)}
                                className="text-rose-600 hover:text-rose-800 font-bold px-1"
                              >
                                ×
                              </button>
                            </div>
                          )}

                          <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
                            {tiers.map((t, idx) => (
                              <div key={t.id} className="p-3.5 bg-white space-y-2.5">
                                <div className="flex items-center justify-between gap-3">
                                  <input
                                    type="text"
                                    value={t.label}
                                    onChange={(e) => handleUpdateTier(idx, 'label', e.target.value)}
                                    className="font-bold text-xs text-slate-900 border-b border-transparent hover:border-slate-300 focus:border-slate-900 focus:outline-hidden flex-1 py-0.5"
                                    placeholder="Nama tier..."
                                  />
                                  <div className="flex items-center gap-2 shrink-0">
                                    <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1">
                                      <input
                                        type="number"
                                        min={0}
                                        max={100}
                                        step={0.5}
                                        value={t.percentage}
                                        onChange={(e) =>
                                          handleUpdateTier(idx, 'percentage', parseFloat(e.target.value) || 0)
                                        }
                                        className="w-12 text-right font-mono font-bold text-xs bg-transparent focus:outline-hidden tabular-nums"
                                      />
                                      <span className="text-slate-500 font-bold text-xs">%</span>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteTier(idx)}
                                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors"
                                      title="Hapus tier"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                                  <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5">
                                    <span className="font-semibold text-slate-500 shrink-0">Min Rp</span>
                                    <input
                                      type="number"
                                      min={0}
                                      step={50000}
                                      value={t.minSpend}
                                      onChange={(e) =>
                                        handleUpdateTier(
                                          idx,
                                          'minSpend',
                                          Math.max(0, parseInt(e.target.value, 10) || 0)
                                        )
                                      }
                                      className="w-full font-mono font-semibold text-slate-800 bg-transparent focus:outline-hidden tabular-nums"
                                    />
                                  </div>

                                  <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5">
                                    <span className="font-semibold text-slate-500 shrink-0">Max Rp</span>
                                    {t.maxSpend === null ? (
                                      <span className="flex-1 font-mono font-semibold text-emerald-700">
                                        Tak Terbatas
                                      </span>
                                    ) : (
                                      <input
                                        type="number"
                                        min={0}
                                        step={50000}
                                        value={t.maxSpend}
                                        onChange={(e) =>
                                          handleUpdateTier(
                                            idx,
                                            'maxSpend',
                                            Math.max(0, parseInt(e.target.value, 10) || 0)
                                          )
                                        }
                                        className="w-full font-mono font-semibold text-slate-800 bg-transparent focus:outline-hidden tabular-nums"
                                      />
                                    )}
                                    <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600 cursor-pointer shrink-0 pl-2 border-l border-slate-200">
                                      <input
                                        type="checkbox"
                                        checked={t.maxSpend === null}
                                        onChange={(e) =>
                                          handleUpdateTier(
                                            idx,
                                            'maxSpend',
                                            e.target.checked ? null : (t.minSpend || 0) + 2000000
                                          )
                                        }
                                        className="rounded text-emerald-600"
                                      />
                                      <span>∞</span>
                                    </label>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </section>

                    {/* Panel 2: Batas Minimal, Maksimal, Parsel & Pembulatan */}
                    <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">
                          Batas Nominal, Parsel &amp; Pembulatan
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Atur batas minimal belanja, plafon maksimal cashback per faktur, serta aturan pembulatan Rupiah.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        {/* Minimal Belanja Cashback */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <label className="font-semibold text-slate-800 text-xs">
                              Minimal Belanja Cashback
                            </label>
                            <span className="text-xs font-mono font-bold text-emerald-700 tabular-nums">
                              {minPurchaseAmount > 0 ? formatRupiah(minPurchaseAmount) : 'Tanpa Minimal'}
                            </span>
                          </div>
                          <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 font-mono">
                              Rp
                            </span>
                            <input
                              type="number"
                              min={0}
                              step={10000}
                              value={minPurchaseAmount}
                              onChange={(e) =>
                                setMinPurchaseAmount(Math.max(0, parseInt(e.target.value, 10) || 0))
                              }
                              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono font-bold text-xs text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-slate-900 tabular-nums"
                            />
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {[
                              { label: 'Rp 0 (Semua)', val: 0 },
                              { label: '50rb', val: 50000 },
                              { label: '100rb', val: 100000 },
                              { label: '500rb', val: 500000 },
                            ].map((preset) => (
                              <button
                                key={preset.val}
                                type="button"
                                onClick={() => setMinPurchaseAmount(preset.val)}
                                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                                  minPurchaseAmount === preset.val
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                }`}
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>
                          <p className="text-[11px] text-slate-500">
                            Transaksi di bawah nilai ini mendapat cashback Rp 0.
                          </p>
                        </div>

                        {/* Maksimal Cashback per Faktur */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <label className="font-semibold text-slate-800 text-xs">
                              Maksimal Cashback / Faktur
                            </label>
                            <span className="text-xs font-mono font-bold text-amber-700 tabular-nums">
                              {hasMaxCap ? formatRupiah(maxCapValue) : 'Tak Terbatas'}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setHasMaxCap(false)}
                              className={`py-2 px-3 rounded-lg text-xs font-semibold border transition-colors ${
                                !hasMaxCap
                                  ? 'bg-slate-900 text-white border-slate-900'
                                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              Tak Terbatas (∞)
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setHasMaxCap(true);
                                if (!maxCapValue || maxCapValue <= 0) setMaxCapValue(500000);
                              }}
                              className={`py-2 px-3 rounded-lg text-xs font-semibold border transition-colors ${
                                hasMaxCap
                                  ? 'bg-emerald-600 text-white border-emerald-600'
                                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              Batasi Nominal
                            </button>
                          </div>

                          {hasMaxCap ? (
                            <>
                              <div className="relative">
                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 font-mono">
                                  Rp
                                </span>
                                <input
                                  type="number"
                                  min={1000}
                                  step={50000}
                                  value={maxCapValue}
                                  onChange={(e) =>
                                    setMaxCapValue(Math.max(0, parseInt(e.target.value, 10) || 0))
                                  }
                                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono font-bold text-xs text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-slate-900 tabular-nums"
                                />
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {[
                                  { label: '100rb', val: 100000 },
                                  { label: '250rb', val: 250000 },
                                  { label: '500rb', val: 500000 },
                                  { label: '1 Jt', val: 1000000 },
                                ].map((preset) => (
                                  <button
                                    key={preset.val}
                                    type="button"
                                    onClick={() => setMaxCapValue(preset.val)}
                                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                                      maxCapValue === preset.val
                                        ? 'bg-emerald-600 text-white'
                                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                    }`}
                                  >
                                    {preset.label}
                                  </button>
                                ))}
                              </div>
                            </>
                          ) : (
                            <p className="text-[11px] text-slate-500 pt-1">
                              Cashback dihitung penuh sesuai persentase tanpa batasan nominal atas.
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-3 gap-4">
                        {/* Batas Minimal Parsel */}
                        <div>
                          <label className="block font-semibold text-slate-800 text-xs mb-1.5">
                            Minimal Belanja Parsel
                          </label>
                          <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 font-mono">
                              Rp
                            </span>
                            <input
                              type="number"
                              min={0}
                              step={500000}
                              value={minSpendForParcel}
                              onChange={(e) =>
                                setMinSpendForParcel(Math.max(0, parseInt(e.target.value, 10) || 0))
                              }
                              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono font-bold text-xs text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-slate-900 tabular-nums"
                            />
                          </div>
                        </div>

                        {/* Masa Berlaku Klaim */}
                        <div>
                          <label className="block font-semibold text-slate-800 text-xs mb-1.5">
                            Masa Berlaku Klaim (Hari)
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={365}
                            value={claimValidityDays}
                            onChange={(e) => setClaimValidityDays(parseInt(e.target.value, 10) || 30)}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono font-bold text-xs text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-slate-900 tabular-nums"
                          />
                        </div>

                        {/* Pembulatan */}
                        <div>
                          <label className="block font-semibold text-slate-800 text-xs mb-1.5">
                            Pembulatan Nilai Rupiah
                          </label>
                          <select
                            value={rounding}
                            onChange={(e) => setRounding(e.target.value as any)}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                          >
                            <option value="exact">Tepat Sesuai Hitungan</option>
                            <option value="round_hundred">Bulatkan ke Rp 100</option>
                            <option value="round_thousand">Bulatkan ke Rp 1.000</option>
                          </select>
                        </div>
                      </div>
                    </section>

                    {/* Panel 3: Live Calculator Simulator */}
                    <section className="p-5 sm:p-6 bg-slate-900 text-white rounded-xl space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                        <span className="flex items-center gap-2 text-emerald-400">
                          <Calculator className="w-4 h-4" />
                          <span>Simulasi Hitungan Langsung</span>
                        </span>
                        <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                          {simResult.appliedTier?.label ||
                            (mode === 'flat' ? `${flatPercentage}% Flat` : 'Tiered')}{' '}
                          ({simResult.effectivePercentage}%)
                        </span>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                        <label className="text-xs text-slate-300 whitespace-nowrap">
                          Simulasi Total Belanja (Rp):
                        </label>
                        <input
                          type="number"
                          step={100000}
                          value={simSpend}
                          onChange={(e) => setSimSpend(parseInt(e.target.value, 10) || 0)}
                          className="flex-1 bg-slate-800 text-white font-mono px-3 py-2 rounded-lg border border-slate-700 text-xs focus:outline-hidden tabular-nums"
                        />
                      </div>

                      <div className="pt-3 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="space-y-0.5">
                          <div className="text-xs text-slate-300 flex flex-wrap items-center gap-2">
                            <span>Estimasi Cashback Diperoleh</span>
                            {simResult.isBelowMinimum && (
                              <span className="text-[11px] font-semibold text-amber-300">
                                &middot; Di bawah Minimal
                              </span>
                            )}
                            {simResult.isCapped && (
                              <span className="text-[11px] font-semibold text-sky-300">
                                &middot; Terbatas Maksimal
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono">
                            {simResult.breakdown}
                          </div>
                        </div>
                        <span className="text-xl font-extrabold text-emerald-400 font-mono tabular-nums">
                          {formatRupiah(simResult.cashbackAmount)}
                        </span>
                      </div>
                    </section>
                  </>
                )}
              </div>
            )}

            {/* ===============================================================
             * SECTION 2: TAMPILAN & TATA LETAK
             * =============================================================== */}
            {activeSection === 'appearance' && hasAppearanceSection && (
              <div className="space-y-6">
                {/* Nav Layout Picker */}
                {showNavLayout && onChangeNavPosition && navPosition && (
                  isPremiumLocked('med_settings_nav_layout') ? (
                    renderSettingsPremiumCard(
                      'med_settings_nav_layout',
                      'Ubah Tata Letak Navigasi (Sidebar / Atas / Bawah)',
                      'Aktifkan lisensi untuk memindahkan posisi menu navigasi aplikasi.'
                    )
                  ) : (
                    <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">
                          Tata Letak Posisi Navigasi
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Berubah langsung saat dipilih &middot; Pilih posisi menu yang paling nyaman untuk perangkat Anda.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <button
                          type="button"
                          onClick={() => onChangeNavPosition('sidebar')}
                          className={`p-4 rounded-xl border text-left transition-colors flex flex-col justify-between gap-2 ${
                            navPosition === 'sidebar'
                              ? 'border-emerald-600 bg-emerald-50/50'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <SidebarIcon className="w-4 h-4 text-emerald-600" />
                            {navPosition === 'sidebar' && (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            )}
                          </div>
                          <div>
                            <span className="text-xs font-bold text-slate-900 block">
                              Samping (Sidebar)
                            </span>
                            <span className="text-[11px] text-slate-500">
                              Standar Desktop &amp; Tablet
                            </span>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => onChangeNavPosition('top')}
                          className={`p-4 rounded-xl border text-left transition-colors flex flex-col justify-between gap-2 ${
                            navPosition === 'top'
                              ? 'border-emerald-600 bg-emerald-50/50'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <LayoutTemplate className="w-4 h-4 text-emerald-600" />
                            {navPosition === 'top' && (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            )}
                          </div>
                          <div>
                            <span className="text-xs font-bold text-slate-900 block">
                              Atas (Top Bar)
                            </span>
                            <span className="text-[11px] text-slate-500">Bilah Header Penuh</span>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => onChangeNavPosition('bottom')}
                          className={`p-4 rounded-xl border text-left transition-colors flex flex-col justify-between gap-2 ${
                            navPosition === 'bottom'
                              ? 'border-emerald-600 bg-emerald-50/50'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <AlignVerticalSpaceAround className="w-4 h-4 text-emerald-600" />
                            {navPosition === 'bottom' && (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            )}
                          </div>
                          <div>
                            <span className="text-xs font-bold text-slate-900 block">
                              Bawah (Dock Jempol)
                            </span>
                            <span className="text-[11px] text-slate-500">
                              Ideal Layar HP / Mobile
                            </span>
                          </div>
                        </button>
                      </div>
                    </section>
                  )
                )}

                {/* Visual Theme Picker (10 Tema 3D) */}
                {showThemes && onChangeAppTheme && (
                  isPremiumLocked('med_settings_themes') ? (
                    renderSettingsPremiumCard(
                      'med_settings_themes',
                      '10 Pilihan Tema Visual 3D',
                      'Aktifkan lisensi untuk membuka seluruh pilihan tema tampilan 3D.'
                    )
                  ) : (
                    <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-slate-900">
                            Tema Tampilan Aplikasi (10 Tema 3D)
                          </h3>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Diterapkan langsung ke seluruh halaman aplikasi saat dipilih.
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {/* Theme 1: Klasik 3D */}
                        <button
                          type="button"
                          onClick={() => onChangeAppTheme('classic')}
                          className={`group p-3.5 rounded-xl border text-left transition-colors flex flex-col justify-between ${
                            appTheme === 'classic'
                              ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div>
                            <div className="h-12 rounded-lg bg-slate-100 border border-slate-200 p-2 mb-2.5 flex items-center gap-2">
                              <div
                                className="w-4 h-full rounded bg-slate-900"
                                style={{ boxShadow: '0 2px 0 0 #334155, 0 3px 5px rgba(15,23,42,0.22)' }}
                              />
                              <div
                                className="flex-1 h-full rounded bg-white border border-slate-200 p-1.5 flex flex-col justify-between transition-transform group-hover:-translate-y-0.5"
                                style={{ boxShadow: '0 2.5px 0 0 #cbd5e1, 0 5px 8px rgba(15,23,42,0.14)' }}
                              >
                                <div className="h-1.5 w-3/4 rounded bg-slate-800/80" />
                                <div className="h-1.5 w-1/2 rounded bg-emerald-500" />
                              </div>
                            </div>
                            <div className="flex items-center justify-between mb-0.5">
                              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                                <Palette className="w-3.5 h-3.5 text-slate-600" />
                                Klasik 3D
                              </span>
                              {appTheme === 'classic' && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              )}
                            </div>
                          </div>
                          <span className="text-[11px] text-slate-500 leading-snug">
                            Bersih, terang &amp; kartu timbul 3D ringan
                          </span>
                        </button>

                        {/* Theme 2: Glass 3D Hidup */}
                        <button
                          type="button"
                          onClick={() => onChangeAppTheme('glass')}
                          className={`group p-3.5 rounded-xl border text-left transition-colors flex flex-col justify-between ${
                            appTheme === 'glass'
                              ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div>
                            <div className="relative h-12 rounded-lg overflow-hidden border border-white/80 bg-gradient-to-br from-emerald-100 via-sky-100 to-teal-100 p-2 mb-2.5 flex items-center gap-2 shadow-inner">
                              <div
                                aria-hidden="true"
                                className="absolute -top-3 -left-2 w-10 h-10 rounded-full bg-emerald-400/50 blur-md animate-glass-orb-1"
                              />
                              <div
                                aria-hidden="true"
                                className="absolute -bottom-3 right-1 w-10 h-10 rounded-full bg-sky-400/50 blur-md animate-glass-orb-2"
                              />
                              <div
                                className="relative z-10 w-4 h-full rounded bg-white/65 backdrop-blur-md border border-white/95"
                                style={{ boxShadow: '0 2.5px 0 0 rgba(255,255,255,0.65), 0 4px 8px rgba(15,23,42,0.12)' }}
                              />
                              <div
                                className="relative z-10 flex-1 h-full rounded bg-white/65 backdrop-blur-md border border-white/95 p-1.5 flex flex-col justify-between transition-transform group-hover:-translate-y-0.5"
                                style={{ boxShadow: '0 2.5px 0 0 rgba(255,255,255,0.7), 0 5px 10px rgba(16,185,129,0.16)' }}
                              >
                                <div className="h-1.5 w-3/4 rounded-full bg-slate-700/75" />
                                <div className="h-1.5 w-1/2 rounded-full bg-emerald-600/85" />
                              </div>
                            </div>
                            <div className="flex items-center justify-between mb-0.5">
                              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                                <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                                Glass 3D Hidup
                              </span>
                              {appTheme === 'glass' && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              )}
                            </div>
                          </div>
                          <span className="text-[11px] text-slate-500 leading-snug">
                            Kaca 3D kristal + aurora bergerak hidup
                          </span>
                        </button>

                        {/* Theme 3: 3D Spasial */}
                        <button
                          type="button"
                          onClick={() => onChangeAppTheme('3d')}
                          className={`group p-3.5 rounded-xl border text-left transition-colors flex flex-col justify-between ${
                            appTheme === '3d'
                              ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div>
                            <div className="h-12 rounded-lg bg-gradient-to-br from-slate-200 to-slate-300/80 border border-slate-300 p-2 mb-2.5 flex items-center gap-2">
                              <div
                                className="w-4 h-full rounded bg-white border border-slate-300"
                                style={{ boxShadow: '0 2.5px 0 0 #94a3b8, 0 4px 6px rgba(15,23,42,0.18)' }}
                              />
                              <div
                                className="flex-1 h-full rounded bg-white border border-slate-300 p-1.5 flex flex-col justify-between transition-transform group-hover:-translate-y-0.5"
                                style={{ boxShadow: '0 3px 0 0 #94a3b8, 0 6px 10px rgba(15,23,42,0.18)' }}
                              >
                                <div className="h-1.5 w-3/4 rounded bg-slate-800" />
                                <div className="h-1.5 w-1/2 rounded bg-emerald-600" />
                              </div>
                            </div>
                            <div className="flex items-center justify-between mb-0.5">
                              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                                <Box className="w-3.5 h-3.5 text-indigo-600" />
                                3D Spasial
                              </span>
                              {appTheme === '3d' && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              )}
                            </div>
                          </div>
                          <span className="text-[11px] text-slate-500 leading-snug">
                            Panel timbul berdimensi &amp; panggung perspektif
                          </span>
                        </button>

                        {/* Theme 4: Glossy 3D */}
                        <button
                          type="button"
                          onClick={() => onChangeAppTheme('glossy')}
                          className={`group p-3.5 rounded-xl border text-left transition-colors flex flex-col justify-between ${
                            appTheme === 'glossy'
                              ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div>
                            <div className="relative h-12 rounded-lg overflow-hidden border border-white bg-gradient-to-br from-sky-100 via-white to-indigo-100 p-2 mb-2.5 flex items-center gap-2 shadow-inner">
                              <div
                                aria-hidden="true"
                                className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/95 to-white/10 pointer-events-none"
                              />
                              <div
                                className="relative z-10 w-4 h-full rounded border border-white"
                                style={{
                                  background: 'linear-gradient(180deg, #475569 0%, #0f172a 52%, #020617 100%)',
                                  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.45), 0 2.5px 0 0 #334155, 0 4px 8px rgba(15,23,42,0.22)',
                                }}
                              />
                              <div
                                className="relative z-10 flex-1 h-full rounded border border-white p-1.5 flex flex-col justify-between transition-transform group-hover:-translate-y-0.5 overflow-hidden"
                                style={{
                                  background: 'linear-gradient(180deg, #ffffff 0%, #ffffff 48%, #f1f5f9 100%)',
                                  boxShadow: 'inset 0 1.5px 0 rgba(255,255,255,1), 0 3px 0 0 #cbd5e1, 0 6px 12px rgba(14,116,144,0.16)',
                                }}
                              >
                                <div className="h-1.5 w-3/4 rounded-full bg-slate-800" />
                                <div
                                  className="h-1.5 w-1/2 rounded-full"
                                  style={{ background: 'linear-gradient(180deg, #34d399 0%, #059669 100%)' }}
                                />
                              </div>
                            </div>
                            <div className="flex items-center justify-between mb-0.5">
                              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                                <Gem className="w-3.5 h-3.5 text-sky-600" />
                                Glossy 3D
                              </span>
                              {appTheme === 'glossy' && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              )}
                            </div>
                          </div>
                          <span className="text-[11px] text-slate-500 leading-snug">
                            Kilap akrilik cermin, kilau atas &amp; tombol jelly 3D
                          </span>
                        </button>

                        {/* Theme 5: Full Animasi 3D */}
                        <button
                          type="button"
                          onClick={() => onChangeAppTheme('motion3d')}
                          className={`group p-3.5 rounded-xl border text-left transition-colors flex flex-col justify-between ${
                            appTheme === 'motion3d'
                              ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div>
                            <div className="relative h-12 rounded-lg overflow-hidden border border-white/90 bg-gradient-to-br from-slate-200 via-sky-100 to-emerald-100 p-2 mb-2.5 flex items-center gap-2 shadow-inner">
                              <div
                                aria-hidden="true"
                                className="absolute -right-2 -top-2 w-10 h-10 rounded-full border border-dashed border-emerald-500/45 animate-motion3d-spin-slow"
                              />
                              <div
                                className="relative z-10 w-4 h-full rounded bg-slate-900 border border-slate-700 animate-motion3d-levitate-alt"
                                style={{ boxShadow: '0 2.5px 0 0 #334155, 0 5px 8px rgba(15,23,42,0.24)' }}
                              />
                              <div
                                className="relative z-10 flex-1 h-full rounded bg-white/95 border border-white p-1.5 flex flex-col justify-between animate-motion3d-levitate"
                                style={{ boxShadow: '0 3px 0 0 #94a3b8, 0 8px 14px rgba(16,185,129,0.2)' }}
                              >
                                <div className="h-1.5 w-3/4 rounded-full bg-slate-800" />
                                <div className="h-1.5 w-1/2 rounded-full bg-emerald-500" />
                              </div>
                            </div>
                            <div className="flex items-center justify-between mb-0.5">
                              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                                <Orbit className="w-3.5 h-3.5 text-emerald-600" />
                                Full Animasi 3D
                              </span>
                              {appTheme === 'motion3d' && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              )}
                            </div>
                          </div>
                          <span className="text-[11px] text-slate-500 leading-snug">
                            Kartu 3D melayang hidup, cahaya sapu &amp; latar kinetik
                          </span>
                        </button>

                        {/* Theme 6: Neumorfik 3D */}
                        <button
                          type="button"
                          onClick={() => onChangeAppTheme('neomorph')}
                          className={`group p-3.5 rounded-xl border text-left transition-colors flex flex-col justify-between ${
                            appTheme === 'neomorph'
                              ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div>
                            <div className="h-12 rounded-lg bg-slate-200/80 border border-white p-2 mb-2.5 flex items-center gap-2">
                              <div
                                className="w-4 h-full rounded bg-slate-100"
                                style={{ boxShadow: '-2px -2px 5px rgba(255,255,255,0.9), 2px 3px 6px rgba(148,163,184,0.45)' }}
                              />
                              <div
                                className="flex-1 h-full rounded bg-slate-100 p-1.5 flex flex-col justify-between transition-transform group-hover:-translate-y-0.5"
                                style={{ boxShadow: '-3px -3px 6px rgba(255,255,255,0.95), 3px 4px 8px rgba(148,163,184,0.45), 0 2px 0 #cbd5e1' }}
                              >
                                <div className="h-1.5 w-3/4 rounded-full bg-slate-700" />
                                <div className="h-1.5 w-1/2 rounded-full bg-emerald-500" />
                              </div>
                            </div>
                            <div className="flex items-center justify-between mb-0.5">
                              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                                <CircleDot className="w-3.5 h-3.5 text-slate-600" />
                                Neumorfik 3D
                              </span>
                              {appTheme === 'neomorph' && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              )}
                            </div>
                          </div>
                          <span className="text-[11px] text-slate-500 leading-snug">
                            Pahatan clay lembut timbal balik &amp; tombol cekung
                          </span>
                        </button>

                        {/* Theme 7: Zamrud Emas 3D */}
                        <button
                          type="button"
                          onClick={() => onChangeAppTheme('emerald_gold')}
                          className={`group p-3.5 rounded-xl border text-left transition-colors flex flex-col justify-between ${
                            appTheme === 'emerald_gold'
                              ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div>
                            <div className="h-12 rounded-lg bg-gradient-to-br from-emerald-50 via-amber-50 to-stone-100 border border-amber-300/70 p-2 mb-2.5 flex items-center gap-2">
                              <div
                                className="w-4 h-full rounded bg-emerald-900 border border-amber-400/60"
                                style={{ boxShadow: '0 2.5px 0 0 #92712b, 0 4px 6px rgba(6,78,59,0.25)' }}
                              />
                              <div
                                className="flex-1 h-full rounded bg-[#fffdf8] border border-amber-300/80 p-1.5 flex flex-col justify-between transition-transform group-hover:-translate-y-0.5"
                                style={{ boxShadow: '0 3px 0 0 #d4b876, 0 6px 10px rgba(6,78,59,0.16)' }}
                              >
                                <div className="h-1.5 w-3/4 rounded-full bg-emerald-900" />
                                <div className="h-1.5 w-1/2 rounded-full bg-amber-500" />
                              </div>
                            </div>
                            <div className="flex items-center justify-between mb-0.5">
                              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                                <Crown className="w-3.5 h-3.5 text-amber-600" />
                                Zamrud Emas 3D
                              </span>
                              {appTheme === 'emerald_gold' && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              )}
                            </div>
                          </div>
                          <span className="text-[11px] text-slate-500 leading-snug">
                            Lis bevel emas sampanye mewah &amp; aksen zamrud
                          </span>
                        </button>

                        {/* Theme 8: Prismatik 3D */}
                        <button
                          type="button"
                          onClick={() => onChangeAppTheme('cyber_prism')}
                          className={`group p-3.5 rounded-xl border text-left transition-colors flex flex-col justify-between ${
                            appTheme === 'cyber_prism'
                              ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div>
                            <div className="h-12 rounded-lg bg-gradient-to-br from-indigo-100 via-sky-100 to-emerald-100 border border-indigo-300/80 p-2 mb-2.5 flex items-center gap-2">
                              <div
                                className="w-4 h-full rounded bg-indigo-950 border border-indigo-400/70"
                                style={{ boxShadow: '0 2.5px 0 0 #4f46e5, 0 4px 6px rgba(79,70,229,0.24)' }}
                              />
                              <div
                                className="flex-1 h-full rounded bg-white/95 border border-indigo-300 p-1.5 flex flex-col justify-between transition-transform group-hover:-translate-y-0.5"
                                style={{ boxShadow: '0 3px 0 0 #a5b4fc, 0 6px 10px rgba(79,70,229,0.18)' }}
                              >
                                <div className="h-1.5 w-3/4 rounded-full bg-indigo-900" />
                                <div className="h-1.5 w-1/2 rounded-full bg-cyan-500" />
                              </div>
                            </div>
                            <div className="flex items-center justify-between mb-0.5">
                              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                                <Hexagon className="w-3.5 h-3.5 text-indigo-600" />
                                Prismatik 3D
                              </span>
                              {appTheme === 'cyber_prism' && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              )}
                            </div>
                          </div>
                          <span className="text-[11px] text-slate-500 leading-snug">
                            Tepi holografik indigo-sian &amp; cincin prisma berputar
                          </span>
                        </button>

                        {/* Theme 9: Titanium Logam 3D */}
                        <button
                          type="button"
                          onClick={() => onChangeAppTheme('titanium')}
                          className={`group p-3.5 rounded-xl border text-left transition-colors flex flex-col justify-between ${
                            appTheme === 'titanium'
                              ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div>
                            <div className="h-12 rounded-lg bg-gradient-to-br from-slate-300 via-slate-200 to-slate-300 border border-slate-400 p-2 mb-2.5 flex items-center gap-2">
                              <div
                                className="w-4 h-full rounded bg-slate-800 border border-slate-500"
                                style={{ boxShadow: '0 2.5px 0 0 #0f172a, 0 4px 6px rgba(15,23,42,0.28)' }}
                              />
                              <div
                                className="flex-1 h-full rounded bg-gradient-to-b from-white to-slate-200 border border-slate-400 p-1.5 flex flex-col justify-between transition-transform group-hover:-translate-y-0.5"
                                style={{ boxShadow: '0 3px 0 0 #64748b, 0 6px 10px rgba(15,23,42,0.22)' }}
                              >
                                <div className="h-1.5 w-3/4 rounded-full bg-slate-800" />
                                <div className="h-1.5 w-1/2 rounded-full bg-emerald-600" />
                              </div>
                            </div>
                            <div className="flex items-center justify-between mb-0.5">
                              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                                <Shield className="w-3.5 h-3.5 text-slate-700" />
                                Titanium Logam 3D
                              </span>
                              {appTheme === 'titanium' && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              )}
                            </div>
                          </div>
                          <span className="text-[11px] text-slate-500 leading-snug">
                            Pelat aluminium perak tegas &amp; bezel baja gunmetal
                          </span>
                        </button>

                        {/* Theme 10: Kuarsa Hangat 3D */}
                        <button
                          type="button"
                          onClick={() => onChangeAppTheme('sunset_warm')}
                          className={`group p-3.5 rounded-xl border text-left transition-colors flex flex-col justify-between ${
                            appTheme === 'sunset_warm'
                              ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div>
                            <div className="h-12 rounded-lg bg-gradient-to-br from-orange-100 via-amber-50 to-stone-200 border border-orange-300/80 p-2 mb-2.5 flex items-center gap-2">
                              <div
                                className="w-4 h-full rounded bg-stone-900 border border-orange-400/50"
                                style={{ boxShadow: '0 2.5px 0 0 #7c2d12, 0 4px 6px rgba(124,45,18,0.24)' }}
                              />
                              <div
                                className="flex-1 h-full rounded bg-[#fffaf4] border border-orange-300/80 p-1.5 flex flex-col justify-between transition-transform group-hover:-translate-y-0.5"
                                style={{ boxShadow: '0 3px 0 0 #d9aa82, 0 6px 10px rgba(120,53,15,0.16)' }}
                              >
                                <div className="h-1.5 w-3/4 rounded-full bg-stone-800" />
                                <div className="h-1.5 w-1/2 rounded-full bg-orange-500" />
                              </div>
                            </div>
                            <div className="flex items-center justify-between mb-0.5">
                              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                                <Sun className="w-3.5 h-3.5 text-orange-500" />
                                Kuarsa Hangat 3D
                              </span>
                              {appTheme === 'sunset_warm' && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              )}
                            </div>
                          </div>
                          <span className="text-[11px] text-slate-500 leading-snug">
                            Kuarsa travertine hangat &amp; bayangan tembaga senja
                          </span>
                        </button>
                      </div>
                    </section>
                  )
                )}

                {/* Live Clock Style Picker */}
                {showClocks && onChangeClockStyle && (
                  isPremiumLocked('med_settings_clock_styles') ? (
                    renderSettingsPremiumCard(
                      'med_settings_clock_styles',
                      '6 Pilihan Gaya Jam Kronometer',
                      'Aktifkan lisensi untuk mengganti desain tampilan jam langsung aplikasi.'
                    )
                  ) : (
                    <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">
                          Gaya Jam, Hari &amp; Tanggal Hidup (6 Gaya)
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Pilih tampilan panel waktu kronometer pada bagian atas aplikasi.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {/* Clock 1: Kronograf Gelap */}
                        <button
                          type="button"
                          onClick={() => onChangeClockStyle('chronograph')}
                          className={`group p-3.5 rounded-xl border text-left transition-colors flex flex-col justify-between ${
                            clockStyle === 'chronograph'
                              ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div>
                            <div className="relative h-9 rounded-lg bg-slate-900 border border-slate-700 px-2.5 mb-2 flex items-center justify-between overflow-hidden">
                              <div className="flex items-center gap-1.5">
                                <div className="w-4 h-4 rounded-full border border-emerald-400/80 bg-slate-950 flex items-center justify-center">
                                  <div className="w-1.5 h-[1.5px] bg-emerald-400 rotate-[-35deg] origin-left" />
                                </div>
                                <span className="text-[9px] font-bold text-emerald-300">Selasa</span>
                              </div>
                              <span className="text-[11px] font-mono font-extrabold text-white tabular-nums">
                                09:45<span className="text-emerald-300 text-[9px]">:12</span>
                              </span>
                              <div className="absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-emerald-400 to-sky-400 w-3/4" />
                            </div>
                            <div className="flex items-center justify-between mb-0.5">
                              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                                <Watch className="w-3.5 h-3.5 text-slate-700" />
                                Kronograf Gelap
                              </span>
                              {clockStyle === 'chronograph' && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              )}
                            </div>
                          </div>
                          <span className="text-[11px] text-slate-500 leading-snug">
                            Dial analog presisi &amp; garis progres zamrud
                          </span>
                        </button>

                        {/* Clock 2: Plakat Putih */}
                        <button
                          type="button"
                          onClick={() => onChangeClockStyle('ivory_card')}
                          className={`group p-3.5 rounded-xl border text-left transition-colors flex flex-col justify-between ${
                            clockStyle === 'ivory_card'
                              ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div>
                            <div className="relative h-9 rounded-lg bg-white border border-slate-200 px-2.5 mb-2 flex items-center justify-between overflow-hidden shadow-2xs">
                              <div className="flex items-center gap-1.5">
                                <div className="w-4 h-4 rounded-full border border-emerald-500 bg-slate-50 flex items-center justify-center">
                                  <div className="w-1.5 h-[1.5px] bg-slate-800 rotate-[-35deg] origin-left" />
                                </div>
                                <span className="text-[9px] font-bold text-emerald-700">Selasa</span>
                              </div>
                              <span className="text-[11px] font-mono font-extrabold text-slate-900 tabular-nums">
                                09:45<span className="text-emerald-600 text-[9px]">:12</span>
                              </span>
                              <div className="absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-emerald-600 to-teal-400 w-3/4" />
                            </div>
                            <div className="flex items-center justify-between mb-0.5">
                              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                                <Clock className="w-3.5 h-3.5 text-emerald-600" />
                                Plakat Putih
                              </span>
                              {clockStyle === 'ivory_card' && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              )}
                            </div>
                          </div>
                          <span className="text-[11px] text-slate-500 leading-snug">
                            Terang, rapi &amp; menyatu dengan kartu aplikasi
                          </span>
                        </button>

                        {/* Clock 3: Kartu Flip Retro */}
                        <button
                          type="button"
                          onClick={() => onChangeClockStyle('flip_split')}
                          className={`group p-3.5 rounded-xl border text-left transition-colors flex flex-col justify-between ${
                            clockStyle === 'flip_split'
                              ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div>
                            <div className="relative h-9 rounded-lg bg-slate-900 border border-slate-700 px-2.5 mb-2 flex items-center justify-between overflow-hidden">
                              <div className="w-4 h-4 rounded bg-slate-800 border border-slate-600 flex flex-col overflow-hidden">
                                <div className="h-1 bg-emerald-500 w-full" />
                                <div className="flex-1 flex items-center justify-center text-[6px] font-mono font-bold text-white">
                                  17
                                </div>
                              </div>
                              <div className="flex items-center gap-0.5 font-mono text-[9px] font-extrabold text-white">
                                <span className="relative px-1 py-0.5 rounded bg-slate-800 border border-slate-600">
                                  09
                                </span>
                                <span className="text-emerald-400">:</span>
                                <span className="relative px-1 py-0.5 rounded bg-slate-800 border border-slate-600">
                                  45
                                </span>
                                <span className="text-emerald-400">:</span>
                                <span className="relative px-1 py-0.5 rounded bg-emerald-950 border border-emerald-500/40 text-emerald-300">
                                  12
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center justify-between mb-0.5">
                              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                                <Layers className="w-3.5 h-3.5 text-indigo-600" />
                                Kartu Flip Retro
                              </span>
                              {clockStyle === 'flip_split' && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              )}
                            </div>
                          </div>
                          <span className="text-[11px] text-slate-500 leading-snug">
                            Kotak angka papan jadwal mekanik &amp; kalender
                          </span>
                        </button>

                        {/* Clock 4: Tabung Nixie Hangat */}
                        <button
                          type="button"
                          onClick={() => onChangeClockStyle('nixie_amber')}
                          className={`group p-3.5 rounded-xl border text-left transition-colors flex flex-col justify-between ${
                            clockStyle === 'nixie_amber'
                              ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div>
                            <div className="relative h-9 rounded-lg bg-stone-950 border border-amber-900/60 px-2.5 mb-2 flex items-center justify-between overflow-hidden">
                              <div className="flex items-center gap-1.5">
                                <div className="w-4 h-4 rounded-full border border-amber-500 bg-stone-900 flex items-center justify-center">
                                  <div className="w-1.5 h-[1.5px] bg-amber-400 rotate-[-35deg] origin-left" />
                                </div>
                                <span className="text-[9px] font-bold text-amber-300">Selasa</span>
                              </div>
                              <span className="text-[11px] font-mono font-extrabold text-amber-300 tabular-nums">
                                09:45<span className="text-orange-400 text-[9px]">:12</span>
                              </span>
                              <div className="absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-amber-500 to-orange-400 w-3/4" />
                            </div>
                            <div className="flex items-center justify-between mb-0.5">
                              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                                <Flame className="w-3.5 h-3.5 text-amber-600" />
                                Tabung Nixie Hangat
                              </span>
                              {clockStyle === 'nixie_amber' && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              )}
                            </div>
                          </div>
                          <span className="text-[11px] text-slate-500 leading-snug">
                            Sasis obsidian vintage dengan kilau kuning hangat
                          </span>
                        </button>

                        {/* Clock 5: HUD Zamrud */}
                        <button
                          type="button"
                          onClick={() => onChangeClockStyle('emerald_matrix')}
                          className={`group p-3.5 rounded-xl border text-left transition-colors flex flex-col justify-between ${
                            clockStyle === 'emerald_matrix'
                              ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div>
                            <div className="relative h-9 rounded-lg bg-gradient-to-r from-emerald-950 via-slate-900 to-teal-950 border border-emerald-500/40 px-2.5 mb-2 flex items-center justify-between overflow-hidden">
                              <div className="flex items-center gap-1.5">
                                <div className="w-4 h-4 rounded-full border border-emerald-400/70 bg-emerald-900/50 flex items-center justify-center">
                                  <div className="w-2 h-2 rounded-full border border-emerald-300/60" />
                                </div>
                                <span className="text-[9px] font-bold text-emerald-300">Selasa</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <div className="flex items-end gap-[1.5px] h-2.5">
                                  <span className="w-[2px] h-1 bg-emerald-600 rounded-full" />
                                  <span className="w-[2px] h-2.5 bg-emerald-300 rounded-full" />
                                  <span className="w-[2px] h-1.5 bg-emerald-600 rounded-full" />
                                </div>
                                <span className="text-[11px] font-mono font-extrabold text-emerald-100 tabular-nums">
                                  09:45<span className="text-teal-300 text-[9px]">:12</span>
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center justify-between mb-0.5">
                              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                                <Cpu className="w-3.5 h-3.5 text-teal-600" />
                                HUD Zamrud
                              </span>
                              {clockStyle === 'emerald_matrix' && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              )}
                            </div>
                          </div>
                          <span className="text-[11px] text-slate-500 leading-snug">
                            Radar sapu konsentris &amp; bar ritme detik modern
                          </span>
                        </button>

                        {/* Clock 6: Tipografi Editorial */}
                        <button
                          type="button"
                          onClick={() => onChangeClockStyle('ultra_typo')}
                          className={`group p-3.5 rounded-xl border text-left transition-colors flex flex-col justify-between ${
                            clockStyle === 'ultra_typo'
                              ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div>
                            <div className="relative h-9 rounded-lg bg-white/90 border border-slate-200/90 px-2.5 mb-2 flex items-center justify-between overflow-hidden">
                              <div className="flex items-center gap-1.5">
                                <span className="w-[2.5px] h-3.5 rounded-full bg-emerald-600" />
                                <span className="text-[9px] font-extrabold text-slate-800">
                                  Selasa, 17 Nov
                                </span>
                              </div>
                              <span className="text-[11px] font-mono font-extrabold text-slate-900 tabular-nums">
                                09:45<span className="text-emerald-600 text-[9px]">:12</span>
                              </span>
                            </div>
                            <div className="flex items-center justify-between mb-0.5">
                              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                                <Type className="w-3.5 h-3.5 text-slate-600" />
                                Tipografi Editorial
                              </span>
                              {clockStyle === 'ultra_typo' && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              )}
                            </div>
                          </div>
                          <span className="text-[11px] text-slate-500 leading-snug">
                            Garis tipis ultra-bersih, lapang &amp; hemat ruang
                          </span>
                        </button>
                      </div>
                    </section>
                  )
                )}
              </div>
            )}

            {/* ===============================================================
             * SECTION 3: PROFIL PERUSAHAAN
             * =============================================================== */}
            {activeSection === 'company' && hasCompanySection && (
              <div className="space-y-6">
                {isPremiumLocked('med_settings_company_profile') ? (
                  renderSettingsPremiumCard(
                    'med_settings_company_profile',
                    'Profil Perusahaan, Logo & Rekening Resmi',
                    'Aktifkan lisensi untuk mengubah logo usaha, nama toko, dan kop surat tanda terima.'
                  )
                ) : (
                  <>
                    {/* Logo Upload Panel */}
                    <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                        <div className="w-20 h-20 rounded-xl border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                          {logoUrl ? (
                            <img
                              src={logoUrl}
                              alt="Preview Logo Perusahaan"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-contain p-1.5"
                            />
                          ) : (
                            <div className="flex flex-col items-center justify-center text-slate-400 text-center px-1">
                              <ImageIcon className="w-6 h-6 mb-0.5 text-slate-300" />
                              <span className="text-[10px] font-semibold leading-tight">
                                Tanpa Logo
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="flex-1 min-w-0 space-y-2.5">
                          <div>
                            <h3 className="text-sm font-bold text-slate-900">
                              Logo Perusahaan / Usaha
                            </h3>
                            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                              Otomatis tampil di sidebar, header aplikasi, kop surat Tanda Terima Resmi, dan bukti struk. Format PNG, JPG, SVG, atau WebP.
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              ref={logoFileInputRef}
                              type="file"
                              accept="image/png,image/jpeg,image/webp,image/svg+xml"
                              onChange={handleLogoFileSelected}
                              className="hidden"
                            />
                            <button
                              type="button"
                              onClick={() => logoFileInputRef.current?.click()}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              <span>{logoUrl ? 'Ganti Logo' : 'Upload Logo'}</span>
                            </button>

                            {logoUrl && (
                              <button
                                type="button"
                                onClick={() => {
                                  setLogoUrl('');
                                  setLogoError(null);
                                }}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors whitespace-nowrap"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Hapus Logo</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {logoError && (
                        <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span>{logoError}</span>
                        </div>
                      )}
                    </section>

                    {/* Identitas Usaha & Kontak */}
                    <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">
                          Identitas Usaha &amp; Kop Surat Tanda Terima
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Ditampilkan pada kop surat dokumen resmi, bukti struk konsumen, dan ekspor laporan.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="sm:col-span-2">
                          <label className="block font-semibold text-slate-700 text-xs mb-1.5">
                            Nama Resmi Perusahaan / Usaha / Toko <span className="text-rose-500">*</span>
                          </label>
                          <div className="relative">
                            <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                            <input
                              type="text"
                              value={companyName}
                              onChange={(e) => {
                                setCompanyName(e.target.value);
                                setStoreName(e.target.value);
                              }}
                              placeholder="Contoh: PT Mitra Niaga Utama / Toko Berkah Jaya"
                              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                            />
                          </div>
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block font-semibold text-slate-700 text-xs mb-1.5">
                            Slogan / Tagline Usaha (Opsional)
                          </label>
                          <input
                            type="text"
                            value={tagline}
                            onChange={(e) => setTagline(e.target.value)}
                            placeholder="Contoh: Solusi Pengadaan Bahan Pokok & Grosir Terpercaya"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block font-semibold text-slate-700 text-xs mb-1.5">
                            Alamat Lengkap Kantor / Toko
                          </label>
                          <div className="relative">
                            <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                            <textarea
                              rows={2}
                              value={address}
                              onChange={(e) => setAddress(e.target.value)}
                              placeholder="Contoh: Jl. Jenderal Sudirman No. 88, Kawasan Niaga Terpadu"
                              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block font-semibold text-slate-700 text-xs mb-1.5">
                            Kota / Wilayah
                          </label>
                          <input
                            type="text"
                            value={city}
                            onChange={(e) => setCity(e.target.value)}
                            placeholder="Contoh: Jakarta Pusat"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                          />
                        </div>

                        <div>
                          <label className="block font-semibold text-slate-700 text-xs mb-1.5">
                            Nomor Telepon / WhatsApp Bisnis
                          </label>
                          <div className="relative">
                            <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                            <input
                              type="text"
                              value={phone}
                              onChange={(e) => setPhone(e.target.value)}
                              placeholder="Contoh: 0812-3456-7890"
                              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block font-semibold text-slate-700 text-xs mb-1.5">
                            Email Resmi Perusahaan
                          </label>
                          <div className="relative">
                            <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                            <input
                              type="email"
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              placeholder="Contoh: finance@perusahaan.com"
                              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block font-semibold text-slate-700 text-xs mb-1.5">
                            Website Resmi
                          </label>
                          <div className="relative">
                            <Globe className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                            <input
                              type="text"
                              value={website}
                              onChange={(e) => setWebsite(e.target.value)}
                              placeholder="Contoh: www.perusahaan.com"
                              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                            />
                          </div>
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block font-semibold text-slate-700 text-xs mb-1.5">
                            Nomor Pokok Wajib Pajak (NPWP) / NIB
                          </label>
                          <div className="relative">
                            <Shield className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                            <input
                              type="text"
                              value={taxNumber}
                              onChange={(e) => setTaxNumber(e.target.value)}
                              placeholder="Contoh: 01.234.567.8-012.000"
                              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                            />
                          </div>
                        </div>
                      </div>
                    </section>

                    {/* Penanggung Jawab & Rekening Operasional */}
                    <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">
                          Penanggung Jawab, Rekening &amp; Catatan Kaki
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Digunakan pada bagian tanda tangan dan instruksi rekening di bukti tanda terima.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block font-semibold text-slate-700 text-xs mb-1.5">
                            Nama Penanggung Jawab / Pimpinan
                          </label>
                          <div className="relative">
                            <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                            <input
                              type="text"
                              value={picName}
                              onChange={(e) => setPicName(e.target.value)}
                              placeholder="Contoh: H. Sudirman, S.E."
                              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block font-semibold text-slate-700 text-xs mb-1.5">
                            Jabatan Pimpinan / Kasir
                          </label>
                          <input
                            type="text"
                            value={picTitle}
                            onChange={(e) => setPicTitle(e.target.value)}
                            placeholder="Contoh: Finance & Operational Manager"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                          />
                        </div>
                      </div>

                      <div className="pt-4 border-t border-slate-100 space-y-3">
                        <span className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                          <CreditCard className="w-4 h-4 text-emerald-600" />
                          <span>Rekening Operasional Toko / Perusahaan</span>
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                              Bank
                            </label>
                            <input
                              type="text"
                              value={bankName}
                              onChange={(e) => setBankName(e.target.value)}
                              placeholder="BCA / Mandiri / BRI"
                              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                              Nomor Rekening
                            </label>
                            <input
                              type="text"
                              value={bankAccountNumber}
                              onChange={(e) => setBankAccountNumber(e.target.value)}
                              placeholder="Contoh: 8830-1928-11"
                              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                              Atas Nama Rekening
                            </label>
                            <input
                              type="text"
                              value={bankAccountHolder}
                              onChange={(e) => setBankAccountHolder(e.target.value)}
                              placeholder="Contoh: PT Mitra Niaga Utama"
                              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="pt-2">
                        <label className="block font-semibold text-slate-700 text-xs mb-1.5">
                          Catatan Kaki Tanda Terima / Kwitansi
                        </label>
                        <textarea
                          rows={2}
                          value={footerNotes}
                          onChange={(e) => setFooterNotes(e.target.value)}
                          placeholder="Contoh: Terima kasih atas kerja sama dan kemitraan setia Anda."
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                        />
                      </div>
                    </section>
                  </>
                )}
              </div>
            )}

            {/* ===============================================================
             * SECTION 4: LISENSI & MASA AKTIF APLIKASI
             * =============================================================== */}
            {activeSection === 'license' && (
              <div className="space-y-6">
                <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`p-2.5 rounded-xl shrink-0 ${
                          licenseSummary.tone === 'emerald'
                            ? 'bg-emerald-50 text-emerald-700'
                            : licenseSummary.tone === 'amber'
                              ? 'bg-amber-50 text-amber-700'
                              : licenseSummary.tone === 'rose'
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        <Clock className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-slate-500">
                          Status Lisensi &middot; {licenseSummary.statusLabel}
                        </div>
                        <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 font-mono tabular-nums mt-0.5">
                          {licenseSummary.remainingLabel}
                        </h3>
                        <p className="text-xs text-slate-600 mt-1">
                          {licenseSummary.title} &middot; {licenseSummary.subNote}
                        </p>
                      </div>
                    </div>

                    {(licenseSummary.hasPremiumConfigured || Boolean(licenseSummary.targetLicense)) && (
                      <button
                        type="button"
                        onClick={() => openPremiumModal()}
                        className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
                      >
                        <Crown className="w-3.5 h-3.5 text-amber-400" />
                        <span>{activeLicense ? 'Detail & Kelola Lisensi' : 'Aktivasi / Perpanjang'}</span>
                      </button>
                    )}
                  </div>

                  {licenseSummary.progressPct !== null && (
                    <div className="space-y-1.5">
                      <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full transition-all duration-500 ${
                            licenseSummary.tone === 'amber' ? 'bg-amber-500' : 'bg-emerald-600'
                          }`}
                          style={{ width: `${licenseSummary.progressPct.toFixed(1)}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                    <div>
                      <div className="text-slate-500 text-[11px]">Sisa Masa Aktif</div>
                      <div className="font-mono font-bold text-slate-900 tabular-nums mt-0.5">
                        {licenseSummary.remainingLabel}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500 text-[11px]">Paket &amp; Kode Aktivasi</div>
                      <div className="font-bold text-slate-900 mt-0.5 truncate">
                        {licenseSummary.targetLicense
                          ? `${licenseSummary.targetLicense.packageName} (${licenseSummary.targetLicense.code})`
                          : 'Mode Standar'}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500 text-[11px]">Tanggal Aktivasi</div>
                      <div className="font-mono font-semibold text-slate-800 mt-0.5 tabular-nums">
                        {licenseSummary.activatedAtIso
                          ? new Date(licenseSummary.activatedAtIso).toLocaleString('id-ID')
                          : '-'}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500 text-[11px]">Berlaku Sampai / ID Perangkat</div>
                      <div className="font-mono font-semibold text-slate-800 mt-0.5 truncate tabular-nums">
                        {licenseSummary.expiresAtMs && !Number.isNaN(licenseSummary.expiresAtMs)
                          ? new Date(licenseSummary.expiresAtMs).toLocaleString('id-ID')
                          : licenseSummary.targetLicense
                            ? `Selamanya · ${currentDeviceId || licenseSummary.targetLicense.deviceId}`
                            : currentDeviceId || '-'}
                      </div>
                    </div>
                  </div>
                </section>
              </div>
            )}

            {/* ===============================================================
             * SECTION 5: CLOUD, CADANGAN, PWA & KEAMANAN PIN
             * =============================================================== */}
            {activeSection === 'system' && hasSystemSection && (
              <div className="space-y-6">
                {/* Dual Database Switcher & Supabase Setup */}
                {showCloudSync && (
                  <SupabaseDatabasePanel
                    invoices={invoices}
                    customers={customers}
                    settings={settings}
                  />
                )}

                {/* Cloud Sync Status */}
                {showCloudSync && (
                  isPremiumLocked('med_settings_cloud_sync') ? (
                    renderSettingsPremiumCard(
                      'med_settings_cloud_sync',
                      'Sinkronisasi Paksa Database Firebase Cloud',
                      'Aktifkan lisensi untuk memantau status detail & sinkronisasi paksa database cloud.'
                    )
                  ) : (
                    <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <Cloud className="w-4 h-4 text-emerald-700 shrink-0" />
                          <div>
                            <h3 className="font-bold text-slate-900 text-sm">
                              Koneksi Firebase Cloud Firestore
                            </h3>
                            <p className="text-xs text-slate-500">
                              Aktif &amp; Otomatis &middot; Sinkron real-time di seluruh perangkat
                            </p>
                          </div>
                        </div>
                        {onForceSyncCloud && (
                          <button
                            type="button"
                            disabled={isSyncingWithCloud}
                            onClick={onForceSyncCloud}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${isSyncingWithCloud ? 'animate-spin' : ''}`} />
                            <span>{isSyncingWithCloud ? 'Menyinkronkan...' : 'Sinkronkan Sekarang'}</span>
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-2 border-t border-slate-100">
                        <div className="py-1">
                          <div className="font-mono font-bold text-slate-800">/invoices</div>
                          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                            Rekap Faktur ({invoices.length}) &middot; Siap
                          </div>
                        </div>
                        <div className="py-1">
                          <div className="font-mono font-bold text-slate-800">/customers</div>
                          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                            Master Konsumen ({customers.length}) &middot; Siap
                          </div>
                        </div>
                        <div className="py-1">
                          <div className="font-mono font-bold text-slate-800">/settings</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Aturan &amp; Profil &middot; Siap
                          </div>
                        </div>
                        <div className="py-1">
                          <div className="font-mono font-bold text-slate-800">/system</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Metadata Sistem &middot; Siap
                          </div>
                        </div>
                      </div>
                    </section>
                  )
                )}

                {/* Install PWA Section */}
                {showPwa && (
                  isPremiumLocked('mic_pwa_install') ? (
                    renderSettingsPremiumCard(
                      'mic_pwa_install',
                      'Instal Aplikasi ke Perangkat (PWA)',
                      'Aktifkan lisensi untuk memasang aplikasi ke layar utama HP atau Desktop.'
                    )
                  ) : (
                    <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <Smartphone className="w-4 h-4 text-emerald-700 shrink-0" />
                          <div>
                            <h3 className="font-bold text-slate-900 text-sm">
                              Instal Aplikasi ke Perangkat (PWA)
                            </h3>
                            <p className="text-xs text-slate-500">
                              Android &middot; iOS Safari &middot; Windows &middot; macOS
                            </p>
                          </div>
                        </div>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Pasang CashbackPro ke layar utama HP atau desktop komputer tanpa perlu toko aplikasi, bekerja lebih cepat dan terasa seperti aplikasi native.
                      </p>
                      <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2.5">
                        <PWAInstallButton variant="primary" />
                        <button
                          type="button"
                          onClick={() => setIsPwaModalOpen(true)}
                          className="px-3.5 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
                        >
                          Lihat Panduan Instalasi Semua OS
                        </button>
                      </div>
                    </section>
                  )
                )}

                {/* Backup & Restore Data */}
                {showBackupRestore && (
                  isPremiumLocked('med_settings_backup_restore') ? (
                    renderSettingsPremiumCard(
                      'med_settings_backup_restore',
                      'Cadangkan (.JSON) & Pulihkan Data Backup',
                      'Aktifkan lisensi untuk mengunduh atau memulihkan file cadangan database.'
                    )
                  ) : (
                    <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <Archive className="w-4 h-4 text-blue-700 shrink-0" />
                          <div>
                            <h3 className="font-bold text-slate-900 text-sm">
                              Backup &amp; Pemulihan Data
                            </h3>
                            <p className="text-xs text-slate-500 font-mono tabular-nums">
                              Format .JSON &middot; {invoices.length} Faktur &middot; {customers.length} Konsumen
                            </p>
                          </div>
                        </div>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Unduh salinan lengkap faktur, master konsumen, dan profil perusahaan ke penyimpanan lokal perangkat, atau pulihkan dari file backup sebelumnya.
                      </p>

                      {restoreError && (
                        <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-xs flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span>{restoreError}</span>
                        </div>
                      )}

                      <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={onBackupData}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5 text-blue-700" />
                          <span>Unduh File Cadangan (JSON)</span>
                        </button>

                        <input
                          ref={restoreFileInputRef}
                          type="file"
                          accept=".json"
                          onChange={handleRestoreFileSelected}
                          className="hidden"
                        />

                        <button
                          type="button"
                          onClick={() => restoreFileInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
                        >
                          <Upload className="w-3.5 h-3.5 text-slate-600" />
                          <span>Pulihkan dari File Backup</span>
                        </button>
                      </div>
                    </section>
                  )
                )}

                {/* Keamanan PIN Admin & Super User */}
                {(showAdminPinSection || showSuperUserPinSection) && (
                  isPremiumLocked('med_admin_role') && !showSuperUserPinSection ? (
                    renderSettingsPremiumCard(
                      'med_admin_role',
                      'Keamanan PIN Akses Mode Admin & Super User',
                      'Aktifkan lisensi untuk mengonfigurasi PIN keamanan Mode Admin & Super User.'
                    )
                  ) : (
                    <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-3">
                      <button
                        type="button"
                        onClick={() => setIsSecurityExpanded((prev) => !prev)}
                        className="w-full flex items-center justify-between text-left gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <KeyRound className="w-4 h-4 text-slate-700 shrink-0" />
                          <div className="min-w-0">
                            <h3 className="font-bold text-slate-900 text-sm">
                              Keamanan PIN Mode Admin &amp; Super User
                            </h3>
                            <p className="text-xs text-slate-500">
                              Admin:{' '}
                              <span className="font-semibold text-slate-700">
                                {clearAdminPinRequested
                                  ? 'Akan direset'
                                  : settings.adminPinHash && settings.adminPinSalt
                                    ? 'Aktif (PBKDF2)'
                                    : hasConfiguredHashedOrCustomPin
                                      ? 'Aktif'
                                      : 'Belum diatur'}
                              </span>
                              {showSuperUserPinSection && (
                                <>
                                  {' '}&middot; Super User:{' '}
                                  <span className="font-semibold text-amber-700">
                                    {clearSuperUserPinRequested
                                      ? 'Akan direset'
                                      : settings.superUserPinHash && settings.superUserPinSalt
                                        ? 'Aktif (PBKDF2)'
                                        : 'Belum diatur'}
                                  </span>
                                </>
                              )}
                            </p>
                          </div>
                        </div>
                        <span className="text-xs font-semibold text-slate-600 whitespace-nowrap">
                          {isSecurityExpanded ? 'Tutup' : 'Atur PIN'}
                        </span>
                      </button>

                      {isSecurityExpanded && (
                        <div className="pt-4 border-t border-slate-100 space-y-5">
                          {pinError && (
                            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                              {pinError}
                            </div>
                          )}

                          {/* PIN Mode Admin */}
                          {showAdminPinSection && (
                            isPremiumLocked('med_admin_role') ? (
                              renderSettingsPremiumCard(
                                'med_admin_role',
                                'PIN Akses Mode Admin',
                                'Aktifkan lisensi untuk mengatur PIN Mode Admin.'
                              )
                            ) : (
                              <div className="space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2">
                                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                                    <span className="text-xs font-bold text-slate-900">
                                      PIN Mode Admin
                                    </span>
                                  </div>
                                  <span className="text-[11px] font-medium text-slate-500">
                                    {clearAdminPinRequested
                                      ? 'PIN Admin akan dihapus saat disimpan'
                                      : settings.adminPinHash && settings.adminPinSalt
                                        ? 'Terenkripsi PBKDF2-SHA256'
                                        : hasConfiguredHashedOrCustomPin
                                          ? 'PIN Kustom Aktif'
                                          : 'Belum Diatur'}
                                  </span>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                      PIN Admin Baru (Min. 6 Digit)
                                    </label>
                                    <div className="relative">
                                      <input
                                        type={showAdminPinInput ? 'text' : 'password'}
                                        inputMode="numeric"
                                        autoComplete="new-password"
                                        value={adminPinDraft}
                                        onChange={(e) => {
                                          setAdminPinDraft(e.target.value);
                                          setClearAdminPinRequested(false);
                                          if (pinError) setPinError(null);
                                        }}
                                        placeholder={
                                          hasConfiguredHashedOrCustomPin
                                            ? 'Kosongkan untuk mempertahankan PIN Admin'
                                            : 'Masukkan minimal 6 digit angka...'
                                        }
                                        className="w-full px-3 pr-9 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono tracking-wider focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => setShowAdminPinInput((v) => !v)}
                                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                                        aria-label="Toggle lihat PIN Admin"
                                      >
                                        {showAdminPinInput ? (
                                          <EyeOff className="w-3.5 h-3.5" />
                                        ) : (
                                          <Eye className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                    </div>
                                  </div>

                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                      Konfirmasi PIN Admin Baru
                                    </label>
                                    <input
                                      type={showAdminPinInput ? 'text' : 'password'}
                                      inputMode="numeric"
                                      autoComplete="new-password"
                                      value={confirmAdminPinDraft}
                                      onChange={(e) => {
                                        setConfirmAdminPinDraft(e.target.value);
                                        if (pinError) setPinError(null);
                                      }}
                                      placeholder="Ulangi PIN Admin baru..."
                                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono tracking-wider focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                                    />
                                  </div>
                                </div>

                                {(adminPinDraft || hasConfiguredHashedOrCustomPin) && (
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-[11px] text-slate-500 flex items-center gap-1">
                                      <Lock className="w-3 h-3" />
                                      {adminPinDraft
                                        ? 'Tekan "Simpan Pengaturan" untuk meng-hash & menerapkan PIN Admin baru.'
                                        : clearAdminPinRequested
                                          ? 'Tekan "Simpan Pengaturan" untuk mereset PIN Admin.'
                                          : 'PIN Admin tersimpan aman dalam bentuk hash PBKDF2-SHA256.'}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setAdminPinDraft('');
                                        setConfirmAdminPinDraft('');
                                        setClearAdminPinRequested(true);
                                        setPinError(null);
                                      }}
                                      className="text-xs font-semibold text-rose-600 hover:text-rose-700 whitespace-nowrap"
                                    >
                                      Reset PIN Admin
                                    </button>
                                  </div>
                                )}
                              </div>
                            )
                          )}

                          {/* PIN Mode Super User */}
                          {showSuperUserPinSection && (
                            <div className="pt-4 border-t border-slate-100 space-y-3">
                              {isPremiumLocked('med_superuser') ? (
                                renderSettingsPremiumCard(
                                  'med_superuser',
                                  'PIN Mode Super User (Waktu & Jam Input)',
                                  'Aktifkan lisensi untuk mengatur PIN Super User yang membuka detail tanggal dan jam penginputan.'
                                )
                              ) : (
                                <>
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                      <Crown className="w-4 h-4 text-amber-600 shrink-0" />
                                      <div>
                                        <span className="text-xs font-bold text-slate-900">
                                          PIN Mode Super User
                                        </span>
                                        <p className="text-[11px] text-slate-500">
                                          Membuka akses Mode Admin penuh sekaligus menampilkan tanggal &amp; jam penginputan transaksi secara detail.
                                        </p>
                                      </div>
                                    </div>
                                    <span className="text-[11px] font-medium text-amber-700">
                                      {clearSuperUserPinRequested
                                        ? 'PIN Super User akan direset saat disimpan'
                                        : settings.superUserPinHash && settings.superUserPinSalt
                                          ? 'Terenkripsi PBKDF2-SHA256'
                                          : 'Belum Diatur'}
                                    </span>
                                  </div>

                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                        PIN Super User Baru (Min. 6 Digit)
                                      </label>
                                      <div className="relative">
                                        <input
                                          type={showSuperUserPinInput ? 'text' : 'password'}
                                          inputMode="numeric"
                                          autoComplete="new-password"
                                          value={superUserPinDraft}
                                          onChange={(e) => {
                                            setSuperUserPinDraft(e.target.value);
                                            setClearSuperUserPinRequested(false);
                                            if (pinError) setPinError(null);
                                          }}
                                          placeholder={
                                            hasConfiguredSuperUserPin
                                              ? 'Kosongkan untuk mempertahankan PIN Super User'
                                              : 'Masukkan minimal 6 digit angka...'
                                          }
                                          className="w-full px-3 pr-9 py-2 bg-amber-50/50 border border-amber-200 rounded-lg text-xs font-mono tracking-wider focus:outline-hidden focus:ring-1 focus:ring-amber-600"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => setShowSuperUserPinInput((v) => !v)}
                                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                                          aria-label="Toggle lihat PIN Super User"
                                        >
                                          {showSuperUserPinInput ? (
                                            <EyeOff className="w-3.5 h-3.5" />
                                          ) : (
                                            <Eye className="w-3.5 h-3.5" />
                                          )}
                                        </button>
                                      </div>
                                    </div>

                                    <div>
                                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                        Konfirmasi PIN Super User Baru
                                      </label>
                                      <input
                                        type={showSuperUserPinInput ? 'text' : 'password'}
                                        inputMode="numeric"
                                        autoComplete="new-password"
                                        value={confirmSuperUserPinDraft}
                                        onChange={(e) => {
                                          setConfirmSuperUserPinDraft(e.target.value);
                                          if (pinError) setPinError(null);
                                        }}
                                        placeholder="Ulangi PIN Super User baru..."
                                        className="w-full px-3 py-2 bg-amber-50/50 border border-amber-200 rounded-lg text-xs font-mono tracking-wider focus:outline-hidden focus:ring-1 focus:ring-amber-600"
                                      />
                                    </div>
                                  </div>

                                  {(superUserPinDraft || hasConfiguredSuperUserPin) && (
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span className="text-[11px] text-slate-500 flex items-center gap-1">
                                        <Lock className="w-3 h-3" />
                                        {superUserPinDraft
                                          ? 'Tekan "Simpan Pengaturan" untuk meng-hash & menerapkan PIN Super User baru.'
                                          : clearSuperUserPinRequested
                                            ? 'Tekan "Simpan Pengaturan" untuk menonaktifkan PIN Super User.'
                                            : 'Masukkan PIN ini pada dialog Masuk Mode Admin untuk mengaktifkan Mode Super User.'}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSuperUserPinDraft('');
                                          setConfirmSuperUserPinDraft('');
                                          setClearSuperUserPinRequested(true);
                                          setPinError(null);
                                        }}
                                        className="text-xs font-semibold text-rose-600 hover:text-rose-700 whitespace-nowrap"
                                      >
                                        Reset PIN Super User
                                      </button>
                                    </div>
                                  )}
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </section>
                  )
                )}

                {/* Danger Zone: Total Wipe */}
                {showDangerZone && (
                  isPremiumLocked('med_settings_danger_zone') ? (
                    renderSettingsPremiumCard(
                      'med_settings_danger_zone',
                      'Zona Bahaya: Hapus SEMUA Data Permanen',
                      'Fitur pembersihan database permanen dikunci sebagai fitur premium.'
                    )
                  ) : (
                    <section className="bg-white border border-rose-200 rounded-xl p-5 sm:p-6 space-y-3">
                      <div className="flex items-center gap-2 text-rose-700">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <h3 className="font-bold text-sm">
                          Zona Bahaya: Hapus Semua Data Permanen
                        </h3>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Menghapus seluruh transaksi faktur dan master konsumen secara permanen dari browser dan Cloud Firebase Firestore. Harap unduh file cadangan terlebih dahulu sebelum melanjutkan.
                      </p>
                      <div className="pt-3 border-t border-rose-100 flex flex-wrap items-center justify-between gap-3">
                        <span className="text-[11px] text-rose-700 font-medium">
                          Tindakan ini tidak dapat dibatalkan setelah dikonfirmasi.
                        </span>
                        <button
                          type="button"
                          onClick={() => setIsConfirmWipeOpen(true)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors whitespace-nowrap"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus Semua Data Permanen</span>
                        </button>
                      </div>
                    </section>
                  )
                )}
              </div>
            )}

            {/* ===============================================================
             * SECTION 6: BUKU PANDUAN & BANTUAN
             * =============================================================== */}
            {activeSection === 'guide' && hasGuideSection && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {showBook && onOpenPrintableBook && (
                  <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <div className="w-10 h-10 rounded-xl bg-slate-900 text-emerald-400 flex items-center justify-center">
                        <Printer className="w-5 h-5" />
                      </div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Buku Panduan Penggunaan (Cetak A4 &amp; Export PDF)
                      </h3>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Buku panduan lengkap bergambar dengan format siap cetak kertas A4 &amp; export PDF: Cover resmi, Kata Pengantar, Daftar Isi, materi langkah demi langkah penggunaan aplikasi, hingga Penutup.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onOpenPrintableBook}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Printer className="w-4 h-4 text-emerald-400" />
                      <span>Buka Buku Panduan A4 / Export PDF</span>
                      {isPremiumLocked('med_printable_guide_book') && (
                        <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      )}
                    </button>
                  </section>
                )}

                {showGuide && onOpenGuide && (
                  <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                        <BookOpen className="w-5 h-5" />
                      </div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Panduan Interaktif Cepat
                      </h3>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Ringkasan interaktif alur kerja Mode Admin &amp; Mode Petugas, pencairan cashback, ekspor laporan Excel, hingga sinkronisasi antar perangkat.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onOpenGuide}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <BookOpen className="w-4 h-4 text-emerald-600" />
                      <span>Buka Panduan Interaktif</span>
                      {isPremiumLocked('med_interactive_guide') && (
                        <Crown className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      )}
                    </button>
                  </section>
                )}
              </div>
            )}
            </div>

            {/* Bottom Action Strip */}
            <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-500">
                Pengaturan tersimpan otomatis ke perangkat dan Firebase Cloud Firestore.
              </span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
                >
                  Kembali ke Aplikasi
                </button>
                <button
                  type="button"
                  onClick={() => handleSave(true)}
                  className="px-4 py-2 text-xs font-bold text-slate-900 bg-slate-200 hover:bg-slate-300 rounded-lg transition-colors whitespace-nowrap"
                >
                  Simpan &amp; Kembali
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Simpan Pengaturan</span>
                </button>
              </div>
            </div>
          </form>
        </main>
      </div>

      {/* Restore Confirmation Dialog */}
      <ConfirmDialog
        isOpen={pendingBackupToRestore !== null}
        title="Konfirmasi Pemulihan Data (Restore)"
        message={`Pulihkan ${pendingBackupToRestore?.totalInvoices} faktur dan ${pendingBackupToRestore?.totalCustomers} konsumen dari file cadangan (${pendingBackupToRestore?.storeName})? Seluruh data faktur dan konsumen saat ini akan digantikan dan disinkronkan ke Cloud Firebase.`}
        confirmLabel="Ya, Pulihkan Sekarang"
        cancelLabel="Batal"
        isDestructive={false}
        isLoading={isRestoring}
        loadingText="Memulihkan ke Cloud & Lokal..."
        onConfirm={handleConfirmRestore}
        onCancel={() => setPendingBackupToRestore(null)}
      />

      {/* Permanent Wipe Confirmation Dialog */}
      <ConfirmDialog
        isOpen={isConfirmWipeOpen}
        title="Hapus SEMUA Data Secara Permanen"
        message={`PERINGATAN: Tindakan ini akan menghapus permanen ${invoices.length} faktur transaksi dan ${customers.length} master konsumen dari penyimpanan lokal (browser) serta Cloud Firebase Firestore. Data yang terhapus TIDAK DAPAT DIPULIHKAN.`}
        confirmLabel="Hapus Semua Data Permanen"
        cancelLabel="Batal"
        isDestructive={true}
        requireText="HAPUS"
        isLoading={isWiping}
        loadingText="Menghapus Cloud & Lokal..."
        onConfirm={handleConfirmWipe}
        onCancel={() => setIsConfirmWipeOpen(false)}
      />

      {/* PWA Installation Modal */}
      <PWAInstallModal isOpen={isPwaModalOpen} onClose={() => setIsPwaModalOpen(false)} />
    </div>
  );
};
