import { getMessaging, getToken, isSupported, onMessage } from 'firebase/messaging';
import { app } from '../firebase';

export type BrowserPushPermission = 'granted' | 'denied' | 'default' | 'unsupported';

export function getBrowserPushPermissionStatus(): BrowserPushPermission {
  if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export function detectBrowserLabel(): { browserName: string; deviceLabel: string } {
  if (typeof navigator === 'undefined') {
    return { browserName: 'Unknown', deviceLabel: 'Server' };
  }
  const ua = navigator.userAgent;
  const isAndroid = /Android/i.test(ua);
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  const browserName = /Edg/i.test(ua)
    ? 'Edge'
    : /Chrome/i.test(ua)
    ? 'Chrome'
    : /Firefox/i.test(ua)
    ? 'Firefox'
    : /Safari/i.test(ua)
    ? 'Safari'
    : 'Browser';
  const deviceLabel = isAndroid ? 'Android Mobile' : isIos ? 'iOS Device' : 'Desktop / Web';
  return { browserName, deviceLabel };
}

export interface RegisterFcmResult {
  ok: boolean;
  token?: string;
  permission: BrowserPushPermission;
  errorMessage?: string;
}

export async function registerAdminFcmDevice(): Promise<RegisterFcmResult> {
  if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator)) {
    return {
      ok: false,
      permission: 'unsupported',
      errorMessage: 'This browser does not support Web Push / Service Workers.',
    };
  }

  const supported = await isSupported().catch(() => false);
  if (!supported) {
    return {
      ok: false,
      permission: getBrowserPushPermissionStatus(),
      errorMessage: 'Firebase Cloud Messaging is not supported in this browser context (HTTPS required).',
    };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return {
      ok: false,
      permission,
      errorMessage:
        permission === 'denied'
          ? 'Browser notification permission is blocked. Enable notifications in browser site settings.'
          : 'Notification permission prompt was dismissed.',
    };
  }

  const vapidKey = (import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined)?.trim();
  if (!vapidKey) {
    return {
      ok: false,
      permission: 'granted',
      errorMessage:
        'VITE_FIREBASE_VAPID_KEY is not configured. Add your Web Push VAPID key from Firebase Console -> Project Settings -> Cloud Messaging.',
    };
  }

  try {
    const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
    const messaging = getMessaging(app);
    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: registration,
    });
    if (!token) {
      return {
        ok: false,
        permission: 'granted',
        errorMessage: 'Could not retrieve an FCM registration token for this browser.',
      };
    }
    return { ok: true, token, permission: 'granted' };
  } catch (err) {
    return {
      ok: false,
      permission: getBrowserPushPermissionStatus(),
      errorMessage: err instanceof Error ? err.message : 'Failed to register FCM token.',
    };
  }
}

export async function subscribeForegroundFcmMessages(
  callback: (title: string, body: string) => void
): Promise<() => void> {
  if (typeof window === 'undefined') return () => undefined;
  const supported = await isSupported().catch(() => false);
  if (!supported) return () => undefined;
  try {
    const messaging = getMessaging(app);
    return onMessage(messaging, (payload) => {
      const title = payload.notification?.title || 'MP SARKARI UPDATE Alert';
      const body = payload.notification?.body || 'New official notification received.';
      callback(title, body);
    });
  } catch {
    return () => undefined;
  }
}
