/**
 * Admin-only notification helper for both Capacitor Android APK (@capacitor/local-notifications)
 * and Web browsers (Notification API).
 * Customer Display NEVER imports or triggers any notification permission prompt.
 */
import { formatBdtBn, maskMobileBn } from './bn';
import type { TransactionRecord } from './types';

export type AdminNotificationPermission = 'granted' | 'denied' | 'prompt' | 'unsupported';

const ANDROID_CHANNEL_ID = 'rubaiya_admin_requests';

interface LocalNotificationsPluginLike {
  checkPermissions(): Promise<{ display?: string }>;
  requestPermissions(): Promise<{ display?: string }>;
  createChannel(options: {
    id: string;
    name: string;
    description?: string;
    importance: 1 | 2 | 3 | 4 | 5;
    visibility?: -1 | 0 | 1;
    sound?: string;
    vibration?: boolean;
    lights?: boolean;
  }): Promise<void>;
  schedule(options: {
    notifications: Array<{
      id: number;
      title: string;
      body: string;
      largeBody?: string;
      channelId?: string;
      extra?: Record<string, string>;
      smallIcon?: string;
      sound?: string;
      schedule?: { at: Date; allowWhileIdle?: boolean };
    }>;
  }): Promise<void>;
  addListener(
    eventName: 'localNotificationActionPerformed',
    listenerFunc: (action: { notification?: { extra?: Record<string, string> } }) => void
  ): Promise<{ remove: () => Promise<void> }>;
}

let channelReady = false;
let notifSeq = 1000;

function getNativeLocalNotifications(): LocalNotificationsPluginLike | null {
  if (typeof window === 'undefined') return null;
  const cap = (
    window as unknown as {
      Capacitor?: {
        isNativePlatform?: () => boolean;
        Plugins?: { LocalNotifications?: LocalNotificationsPluginLike };
      };
    }
  ).Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  return cap.Plugins?.LocalNotifications || null;
}

function nextNotificationId(seed?: string): number {
  if (seed) {
    let hash = 0;
    for (let i = 0; i < seed.length; i += 1) {
      hash = (hash * 31 + seed.charCodeAt(i)) | 0;
    }
    return Math.abs(hash % 2_000_000_000) + 1;
  }
  notifSeq = (notifSeq + 1) % 2_000_000_000;
  return notifSeq;
}

async function ensureAndroidChannel(): Promise<void> {
  if (channelReady) return;
  const plugin = getNativeLocalNotifications();
  if (!plugin) return;
  try {
    await plugin.createChannel({
      id: ANDROID_CHANNEL_ID,
      name: 'নতুন রিকোয়েস্ট অ্যালার্ট',
      description: 'কাস্টমার নতুন রিকোয়েস্ট পাঠালে শব্দ ও ভাইব্রেশনসহ নোটিফিকেশন দেখায়।',
      importance: 5, // IMPORTANCE_HIGH -> heads-up banner + sound
      visibility: 1, // VISIBILITY_PUBLIC
      vibration: true,
      lights: true,
    });
    channelReady = true;
  } catch {
    // Ignore on older Android or if channel already exists
  }
}

export async function getAdminNotificationPermission(): Promise<AdminNotificationPermission> {
  const nativePlugin = getNativeLocalNotifications();
  if (nativePlugin) {
    try {
      const res = await nativePlugin.checkPermissions();
      if (res?.display === 'granted') return 'granted';
      if (res?.display === 'denied') return 'denied';
      return 'prompt';
    } catch {
      return 'unsupported';
    }
  }

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  return 'prompt';
}

export async function requestAdminNotificationPermission(): Promise<AdminNotificationPermission> {
  const nativePlugin = getNativeLocalNotifications();
  if (nativePlugin) {
    try {
      const res = await nativePlugin.requestPermissions();
      if (res?.display === 'granted') {
        await ensureAndroidChannel();
        return 'granted';
      }
      return res?.display === 'denied' ? 'denied' : 'prompt';
    } catch {
      return 'unsupported';
    }
  }

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const perm = await Notification.requestPermission();
    return perm === 'granted' ? 'granted' : perm === 'denied' ? 'denied' : 'prompt';
  } catch {
    return 'unsupported';
  }
}

export async function sendAdminSystemNotification(params: {
  title: string;
  body: string;
  tag?: string;
  route?: string;
  onWebClick?: () => void;
}): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([180, 80, 180]);
    }
  } catch {
    // Ignore vibration errors
  }

  const nativePlugin = getNativeLocalNotifications();
  if (nativePlugin) {
    try {
      const perm = await nativePlugin.checkPermissions();
      if (perm?.display !== 'granted') return false;
      await ensureAndroidChannel();
      await nativePlugin.schedule({
        notifications: [
          {
            id: nextNotificationId(params.tag),
            title: params.title,
            body: params.body,
            largeBody: params.body,
            channelId: ANDROID_CHANNEL_ID,
            extra: { route: params.route || '/admin/requests' },
            schedule: { at: new Date(Date.now() + 150), allowWhileIdle: true },
          },
        ],
      });
      return true;
    } catch {
      return false;
    }
  }

  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      const n = new Notification(params.title, {
        body: params.body,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        tag: params.tag || 'rubaiya-admin-alert',
      });
      n.onclick = () => {
        try {
          window.focus();
        } catch {
          // ignore
        }
        if (params.onWebClick) params.onWebClick();
        n.close();
      };
      return true;
    } catch {
      return false;
    }
  }

  return false;
}

export async function sendAdminTransactionNotification(
  tx: TransactionRecord,
  onWebClick?: () => void
): Promise<boolean> {
  const displayAmount = tx.serviceCategory === 'CASHOUT' ? tx.cashPayoutAmount : tx.amount;
  const title = `নতুন ${tx.serviceTypeLabelBn} অনুরোধ`;
  const body = `${tx.providerNameBn} · ${formatBdtBn(displayAmount)} · ${maskMobileBn(tx.mobileNumber)}`;
  return sendAdminSystemNotification({
    title,
    body,
    tag: tx.transactionId,
    route: '/admin/requests',
    onWebClick,
  });
}

export async function sendTestAdminNotification(onWebClick?: () => void): Promise<boolean> {
  return sendAdminSystemNotification({
    title: 'রুবাইয়া সেবা — টেস্ট নোটিফিকেশন',
    body: 'অ্যাডমিন প্যানেলের নোটিফিকেশন সফলভাবে চালু আছে। নতুন রিকোয়েস্ট এলে ঠিক এভাবেই অ্যালার্ট পাবেন।',
    tag: `test-${Date.now()}`,
    route: '/admin/requests',
    onWebClick,
  });
}

export function bindAdminNotificationTap(onNavigate: (route: string) => void): () => void {
  const nativePlugin = getNativeLocalNotifications();
  if (!nativePlugin) return () => {};
  let removed = false;
  let handle: { remove: () => Promise<void> } | null = null;
  void nativePlugin
    .addListener('localNotificationActionPerformed', (action) => {
      const target = action?.notification?.extra?.route || '/admin/requests';
      onNavigate(target);
    })
    .then((h) => {
      if (removed) void h.remove().catch(() => {});
      else handle = h;
    })
    .catch(() => {});

  return () => {
    removed = true;
    if (handle) void handle.remove().catch(() => {});
  };
}
