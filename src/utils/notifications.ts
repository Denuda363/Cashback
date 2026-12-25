import {
  DeviceNotificationPermissionStatus,
  TransactionNotification,
  TransactionNotificationType,
} from '../types/cashback';
import { loadDeviceNotifEnabled } from './storage';

export const DISBURSEMENT_NOTIFICATION_TYPES: ReadonlySet<TransactionNotificationType> = new Set([
  'disbursement_completed',
]);

/**
 * Returns true only for cashback disbursement notifications.
 */
export function isDisbursementNotification(
  notif: Pick<TransactionNotification, 'type'> | null | undefined
): boolean {
  return Boolean(notif && DISBURSEMENT_NOTIFICATION_TYPES.has(notif.type));
}

/**
 * Safely checks whether the Web Notification API exists in the current browser/PWA context.
 */
export function isDeviceNotificationSupported(): boolean {
  try {
    return typeof window !== 'undefined' && 'Notification' in window;
  } catch {
    return false;
  }
}

/**
 * Safely reads the current OS/browser notification permission status.
 */
export function getDeviceNotificationPermission(): DeviceNotificationPermissionStatus {
  if (!isDeviceNotificationSupported()) return 'unsupported';
  try {
    const perm = window.Notification.permission;
    if (perm === 'granted' || perm === 'denied' || perm === 'default') {
      return perm;
    }
    return 'default';
  } catch {
    return 'unsupported';
  }
}

/**
 * Prompts the user for OS/device notification permission (must be invoked from a user click/tap).
 */
export async function requestDeviceNotificationPermission(): Promise<DeviceNotificationPermissionStatus> {
  if (!isDeviceNotificationSupported()) return 'unsupported';
  try {
    const current = getDeviceNotificationPermission();
    if (current === 'granted' || current === 'denied') return current;
    const result = await window.Notification.requestPermission();
    if (result === 'granted' || result === 'denied' || result === 'default') {
      return result;
    }
    return getDeviceNotificationPermission();
  } catch (err) {
    console.warn('Notification.requestPermission failed:', err);
    return getDeviceNotificationPermission();
  }
}

/**
 * Dispatches an OS/device system notification via the PWA Service Worker first
 * (required on Android Chrome/Edge), falling back cleanly to `new Notification(...)`.
 */
export async function sendDeviceSystemNotification(
  notif: TransactionNotification,
  options?: { force?: boolean; onClick?: () => void }
): Promise<boolean> {
  if (!isDeviceNotificationSupported()) return false;
  if (getDeviceNotificationPermission() !== 'granted') return false;
  if (!options?.force && !loadDeviceNotifEnabled()) return false;

  const title = notif.title || 'Notifikasi Pencairan Cashback — CashbackPro';
  const body = notif.message || '';
  const notifOptions: NotificationOptions & { vibrate?: number[]; renotify?: boolean } = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: notif.id,
    renotify: false,
    vibrate: [120, 60, 120],
    data: {
      id: notif.id,
      targetTab: notif.targetTab || 'dashboard',
    },
  };

  // 1. Prefer Service Worker showNotification (works on Android PWA, iOS Home Screen PWA, and desktop)
  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1200)),
      ]);
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, notifOptions);
        return true;
      }
    }
  } catch (err) {
    console.warn('ServiceWorker showNotification fallback to Window Notification:', err);
  }

  // 2. Fallback to standard Desktop Notification constructor
  try {
    const n = new window.Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag: notif.id,
    });
    n.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignore focus restriction
      }
      if (options?.onClick) options.onClick();
      n.close();
    };
    return true;
  } catch (err) {
    console.warn('Window Notification constructor failed (likely restricted mobile or iframe context):', err);
    return false;
  }
}

/**
 * Sends a sample OS/device notification so the user can confirm alerts work right away.
 */
export async function sendTestDeviceNotification(): Promise<boolean> {
  const sample: TransactionNotification = {
    id: `test-notif-${Date.now()}`,
    type: 'disbursement_completed',
    title: 'Notifikasi Perangkat Aktif — CashbackPro',
    message: 'Setiap pencairan cashback akan muncul langsung di perangkat Anda.',
    createdAt: new Date().toISOString(),
    targetTab: 'dashboard',
  };
  return sendDeviceSystemNotification(sample, { force: true });
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

/**
 * Formats an ISO date string into a human-friendly Indonesian relative label ("Baru saja", "3 mnt lalu", etc.)
 * plus an exact DD MMM YYYY, HH:mm timestamp.
 */
export function formatNotificationTime(isoStr?: string): { relative: string; exact: string } {
  if (!isoStr) return { relative: '-', exact: '-' };
  const date = new Date(isoStr);
  if (Number.isNaN(date.getTime())) return { relative: isoStr, exact: isoStr };

  const dd = String(date.getDate()).padStart(2, '0');
  const mmm = SHORT_MONTHS[date.getMonth()] || '';
  const yyyy = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const exact = `${dd} ${mmm} ${yyyy}, ${hh}:${mm}`;

  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 45) return { relative: 'Baru saja', exact };
  if (diffSec < 3600) return { relative: `${Math.floor(diffSec / 60)} mnt lalu`, exact };
  if (diffSec < 86400) return { relative: `${Math.floor(diffSec / 3600)} jam lalu`, exact };
  if (diffSec < 172800) return { relative: 'Kemarin', exact };
  return { relative: `${dd} ${mmm}`, exact };
}
