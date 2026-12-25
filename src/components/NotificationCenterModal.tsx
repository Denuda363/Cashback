import React, { useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  CheckCheck,
  CheckCircle2,
  FileEdit,
  FilePlus2,
  FileSpreadsheet,
  AlertCircle,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  X,
  XCircle,
  Sparkles,
  UserPlus,
  UserCheck,
  UserMinus,
  Users,
  SlidersHorizontal,
  Settings,
  Database,
  Smartphone,
  Wifi,
  WifiOff,
  Crown,
} from 'lucide-react';
import {
  DeviceNotificationPermissionStatus,
  TransactionNotification,
  TransactionNotificationType,
} from '../types/cashback';
import { formatRupiah } from '../utils/cashbackCalculator';
import { formatNotificationTime, isDisbursementNotification } from '../utils/notifications';
import { useFeatureGate } from '../context/FeatureGateContext';

interface NotificationCenterModalProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: TransactionNotification[];
  readIds: string[];
  currentDeviceId?: string;
  isCloudConnected?: boolean;
  notifSyncError?: string | null;
  deviceNotifEnabled: boolean;
  devicePermission: DeviceNotificationPermissionStatus;
  onEnableDeviceNotifications: () => Promise<void>;
  onToggleDeviceNotifEnabled: (enabled: boolean) => void;
  onTestDeviceNotification: () => Promise<void>;
  onMarkAsRead: (id: string) => void;
  onMarkAllAsRead: () => void;
  onDeleteNotification: (id: string) => void;
  onClearAllNotifications: () => void;
  onNavigateNotification: (notif: TransactionNotification) => void;
}

const getNotificationVisual = (type: TransactionNotificationType) => {
  switch (type) {
    case 'invoice_created':
      return {
        icon: <FilePlus2 className="w-4 h-4" />,
        badgeBg: 'bg-emerald-100 text-emerald-700 border-emerald-200',
        label: 'Faktur Baru',
      };
    case 'invoice_updated':
      return {
        icon: <FileEdit className="w-4 h-4" />,
        badgeBg: 'bg-sky-100 text-sky-700 border-sky-200',
        label: 'Edit Faktur',
      };
    case 'invoice_deleted':
      return {
        icon: <Trash2 className="w-4 h-4" />,
        badgeBg: 'bg-rose-100 text-rose-700 border-rose-200',
        label: 'Hapus Faktur',
      };
    case 'invoice_imported':
      return {
        icon: <FileSpreadsheet className="w-4 h-4" />,
        badgeBg: 'bg-teal-100 text-teal-700 border-teal-200',
        label: 'Impor Excel',
      };
    case 'status_updated':
      return {
        icon: <RefreshCw className="w-4 h-4" />,
        badgeBg: 'bg-indigo-100 text-indigo-700 border-indigo-200',
        label: 'Status Klaim',
      };
    case 'disbursement_completed':
      return {
        icon: <CheckCircle2 className="w-4 h-4" />,
        badgeBg: 'bg-emerald-100 text-emerald-800 border-emerald-300',
        label: 'Pencairan',
      };
    case 'disbursement_reverted':
      return {
        icon: <RotateCcw className="w-4 h-4" />,
        badgeBg: 'bg-amber-100 text-amber-800 border-amber-300',
        label: 'Batal Cair',
      };
    case 'cancel_requested':
      return {
        icon: <AlertCircle className="w-4 h-4" />,
        badgeBg: 'bg-orange-100 text-orange-800 border-orange-300',
        label: 'Pengajuan Batal',
      };
    case 'cancel_approved':
      return {
        icon: <ShieldCheck className="w-4 h-4" />,
        badgeBg: 'bg-emerald-100 text-emerald-700 border-emerald-200',
        label: 'ACC Batal',
      };
    case 'cancel_rejected':
      return {
        icon: <XCircle className="w-4 h-4" />,
        badgeBg: 'bg-rose-100 text-rose-700 border-rose-200',
        label: 'Ditolak',
      };
    case 'customer_created':
      return {
        icon: <UserPlus className="w-4 h-4" />,
        badgeBg: 'bg-emerald-100 text-emerald-700 border-emerald-200',
        label: 'Konsumen Baru',
      };
    case 'customer_updated':
      return {
        icon: <UserCheck className="w-4 h-4" />,
        badgeBg: 'bg-sky-100 text-sky-700 border-sky-200',
        label: 'Edit Konsumen',
      };
    case 'customer_deleted':
      return {
        icon: <UserMinus className="w-4 h-4" />,
        badgeBg: 'bg-rose-100 text-rose-700 border-rose-200',
        label: 'Hapus Konsumen',
      };
    case 'customer_imported':
      return {
        icon: <Users className="w-4 h-4" />,
        badgeBg: 'bg-teal-100 text-teal-700 border-teal-200',
        label: 'Impor Konsumen',
      };
    case 'cashback_adjusted':
      return {
        icon: <SlidersHorizontal className="w-4 h-4" />,
        badgeBg: 'bg-violet-100 text-violet-700 border-violet-200',
        label: 'Penyesuaian Hak',
      };
    case 'settings_updated':
      return {
        icon: <Settings className="w-4 h-4" />,
        badgeBg: 'bg-amber-100 text-amber-800 border-amber-300',
        label: 'Pengaturan',
      };
    case 'data_synced':
      return {
        icon: <Database className="w-4 h-4" />,
        badgeBg: 'bg-indigo-100 text-indigo-700 border-indigo-200',
        label: 'Sinkron / Backup',
      };
    default:
      return {
        icon: <Bell className="w-4 h-4" />,
        badgeBg: 'bg-slate-100 text-slate-700 border-slate-200',
        label: 'Perubahan Data',
      };
  }
};

export const NotificationCenterModal: React.FC<NotificationCenterModalProps> = ({
  isOpen,
  onClose,
  notifications,
  readIds,
  currentDeviceId,
  isCloudConnected = true,
  notifSyncError = null,
  deviceNotifEnabled,
  devicePermission,
  onEnableDeviceNotifications,
  onToggleDeviceNotifEnabled,
  onTestDeviceNotification,
  onMarkAsRead,
  onMarkAllAsRead,
  onDeleteNotification,
  onClearAllNotifications,
  onNavigateNotification,
}) => {
  const [filterMode, setFilterMode] = useState<'all' | 'unread'>('all');
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [isRequestingPermission, setIsRequestingPermission] = useState(false);
  const { isVisible, isPremiumLocked, openPremiumModal } = useFeatureGate();
  const showDeviceNotifBanner = isVisible('med_device_os_notifications');
  const isDeviceNotifPremiumLocked = isPremiumLocked('med_device_os_notifications');

  const readSet = useMemo(() => new Set(readIds), [readIds]);

  const disbursementNotifications = useMemo(
    () => notifications.filter(isDisbursementNotification),
    [notifications]
  );

  const unreadCount = useMemo(
    () => disbursementNotifications.reduce((acc, n) => acc + (readSet.has(n.id) ? 0 : 1), 0),
    [disbursementNotifications, readSet]
  );

  const visibleNotifications = useMemo(() => {
    if (filterMode === 'unread') {
      return disbursementNotifications.filter((n) => !readSet.has(n.id));
    }
    return disbursementNotifications;
  }, [disbursementNotifications, filterMode, readSet]);

  if (!isOpen) return null;

  const handleRequestDevicePermission = async () => {
    setIsRequestingPermission(true);
    try {
      await onEnableDeviceNotifications();
    } finally {
      setIsRequestingPermission(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-end bg-slate-900/45 backdrop-blur-xs p-2 sm:p-4 print:hidden"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Notifikasi Pencairan Cashback"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[calc(100vh-1rem)] sm:max-h-[calc(100vh-2rem)] animate-in fade-in slide-in-from-top-2 duration-200"
      >
        {/* Top Modal Header */}
        <div className="px-4 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300 shrink-0">
              <BellRing className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-slate-900" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold tracking-tight truncate">Notifikasi Pencairan Cashback</h2>
                {unreadCount > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold rounded-full bg-rose-500 text-white">
                    {unreadCount} baru
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-300 flex items-center gap-1.5 truncate">
                {notifSyncError ? (
                  <>
                    <WifiOff className="w-3 h-3 text-rose-400 shrink-0" />
                    <span className="text-rose-300 truncate">{notifSyncError}</span>
                  </>
                ) : isCloudConnected ? (
                  <>
                    <Wifi className="w-3 h-3 text-emerald-400 shrink-0" />
                    <span className="truncate">Sinkron real-time di semua perangkat</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3 h-3 text-amber-400 shrink-0" />
                    <span className="text-amber-200 truncate">Menunggu koneksi Cloud untuk sinkron...</span>
                  </>
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Pusat Notifikasi"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Device / OS System Notification Control Banner */}
        {showDeviceNotifBanner && (
          isDeviceNotifPremiumLocked ? (
            <div className="px-4 py-2.5 bg-amber-50/80 border-b border-amber-200 flex items-center justify-between gap-2.5 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Crown className="w-4 h-4 text-amber-600 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-amber-950 truncate">
                    Notifikasi Sistem Perangkat (Fitur Premium)
                  </div>
                  <div className="text-[10px] text-amber-800 truncate">
                    Aktifkan lisensi untuk popup notifikasi asli di HP &amp; Desktop
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => openPremiumModal('med_device_os_notifications')}
                className="px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-amber-500 hover:bg-amber-600 text-white shrink-0 transition-colors"
              >
                Aktivasi
              </button>
            </div>
          ) : (
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 shrink-0">
              {devicePermission === 'granted' ? (
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {deviceNotifEnabled ? (
                      <BellRing className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <BellOff className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-800 truncate">
                        {deviceNotifEnabled
                          ? 'Notifikasi Sistem Perangkat Aktif'
                          : 'Notifikasi Perangkat Dijeda'}
                      </div>
                      <div className="text-[10px] text-slate-500 truncate">
                        {deviceNotifEnabled
                          ? 'Alert muncul di layar HP/Desktop tiap ada pencairan cashback'
                          : 'Aktifkan untuk menerima popup sistem perangkat'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {deviceNotifEnabled && (
                      <button
                        type="button"
                        onClick={() => void onTestDeviceNotification()}
                        className="px-2 py-1 text-[10px] font-bold rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors flex items-center gap-1"
                        title="Kirim contoh notifikasi ke perangkat"
                      >
                        <Sparkles className="w-3 h-3" />
                        Tes
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onToggleDeviceNotifEnabled(!deviceNotifEnabled)}
                      className={`px-2.5 py-1 text-[10px] font-bold rounded-lg border transition-colors ${
                        deviceNotifEnabled
                          ? 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800'
                          : 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                      }`}
                    >
                      {deviceNotifEnabled ? 'Matikan' : 'Aktifkan'}
                    </button>
                  </div>
                </div>
              ) : devicePermission === 'default' ? (
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <Bell className="w-4 h-4 text-amber-600 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-800">
                        Notifikasi Sistem Perangkat
                      </div>
                      <div className="text-[10px] text-slate-600 leading-tight">
                        Izinkan agar pencairan cashback muncul di notifikasi HP/Desktop Anda
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isRequestingPermission}
                    onClick={handleRequestDevicePermission}
                    className="px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white shadow-xs shrink-0 transition-colors"
                  >
                    {isRequestingPermission ? 'Meminta...' : 'Aktifkan'}
                  </button>
                </div>
              ) : devicePermission === 'denied' ? (
                <div className="flex items-start gap-2 text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-2.5 py-2">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold">Izin notifikasi perangkat diblokir browser.</span>{' '}
                    Klik ikon gembok / pengaturan situs di address bar lalu ubah Notifikasi ke{' '}
                    <strong>Izinkan</strong>.
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-[11px] text-slate-600">
                  <BellOff className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>
                    Perangkat/iframe ini tidak mendukung Notifikasi OS langsung; semua riwayat tetap tercatat di sini.
                  </span>
                </div>
              )}
            </div>
          )
        )}

        {/* Filter & Bulk Action Toolbar */}
        <div className="px-4 py-2.5 border-b border-slate-100 bg-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-colors ${
                filterMode === 'all'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Semua ({disbursementNotifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('unread')}
              className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-colors ${
                filterMode === 'unread'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Belum Dibaca ({unreadCount})
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllAsRead}
                className="px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors flex items-center gap-1"
                title="Tandai semua notifikasi sudah dibaca"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Baca Semua</span>
              </button>
            )}

            {disbursementNotifications.length > 0 && (
              confirmClearAll ? (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      onClearAllNotifications();
                      setConfirmClearAll(false);
                    }}
                    className="px-2 py-1 text-[10px] font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-lg transition-colors"
                  >
                    Yakin Hapus?
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="px-2 py-1 text-[10px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition-colors"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 rounded-lg transition-colors flex items-center gap-1"
                  title="Hapus semua riwayat notifikasi"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Bersihkan</span>
                </button>
              )
            )}
          </div>
        </div>

        {/* Scrollable Notification List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {visibleNotifications.length === 0 ? (
            <div className="py-12 px-6 text-center">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
                <Bell className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-slate-800">
                {filterMode === 'unread'
                  ? 'Semua notifikasi pencairan sudah dibaca'
                  : 'Belum ada notifikasi pencairan cashback'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Setiap transaksi pencairan cashback konsumen akan otomatis muncul di sini.
              </p>
            </div>
          ) : (
            visibleNotifications.map((notif) => {
              const isUnread = !readSet.has(notif.id);
              const visual = getNotificationVisual(notif.type);
              const { relative, exact } = formatNotificationTime(notif.createdAt);

              return (
                <div
                  key={notif.id}
                  onClick={() => {
                    if (isUnread) onMarkAsRead(notif.id);
                    onNavigateNotification(notif);
                  }}
                  className={`group relative px-4 py-3 flex items-start gap-3 cursor-pointer transition-colors ${
                    isUnread
                      ? 'bg-emerald-50/45 hover:bg-emerald-50/80'
                      : 'bg-white hover:bg-slate-50'
                  }`}
                >
                  {/* Type Icon Badge */}
                  <div
                    className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${visual.badgeBg}`}
                  >
                    {visual.icon}
                  </div>

                  {/* Notification Body */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {isUnread && (
                          <span
                            aria-label="Belum dibaca"
                            className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"
                          />
                        )}
                        <span
                          className={`text-xs leading-snug truncate ${
                            isUnread ? 'font-extrabold text-slate-900' : 'font-semibold text-slate-800'
                          }`}
                        >
                          {notif.title}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteNotification(notif.id);
                        }}
                        aria-label="Hapus notifikasi ini"
                        title="Hapus notifikasi"
                        className="opacity-70 sm:opacity-0 group-hover:opacity-100 p-1 -mr-1 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50 transition-all shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <p className="text-[11.5px] text-slate-600 leading-relaxed mt-0.5 break-words">
                      {notif.message}
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5 mt-2">
                      <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-slate-100 text-slate-600">
                        {visual.label}
                      </span>

                      {typeof notif.amount === 'number' && notif.amount > 0 && (
                        <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold rounded bg-emerald-100/80 text-emerald-800">
                          {formatRupiah(notif.amount)}
                        </span>
                      )}

                      {notif.actor && (
                        <span className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-slate-100 text-slate-600">
                          oleh {notif.actor}
                        </span>
                      )}

                      {(notif.sourceDeviceLabel || notif.sourceDeviceId) && (
                        <span
                          className={`px-1.5 py-0.5 text-[10px] font-medium rounded inline-flex items-center gap-1 ${
                            currentDeviceId && notif.sourceDeviceId === currentDeviceId
                              ? 'bg-slate-100 text-slate-600'
                              : 'bg-sky-50 text-sky-700 border border-sky-200/80'
                          }`}
                        >
                          <Smartphone className="w-2.5 h-2.5 shrink-0" />
                          {currentDeviceId && notif.sourceDeviceId === currentDeviceId
                            ? 'Perangkat ini'
                            : notif.sourceDeviceLabel || 'Perangkat lain'}
                        </span>
                      )}

                      <span
                        title={exact}
                        className="ml-auto text-[10px] font-medium text-slate-400 tabular-nums"
                      >
                        {relative} &middot; {exact}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
