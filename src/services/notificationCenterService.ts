import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  ALL_INDIA_NOTIFICATION_CATEGORIES,
  DEFAULT_GOVERNMENT_SOURCES,
  INDIA_STATES_AND_UTS,
  type HindiPostDraft,
} from '../data/indiaData';
import type {
  AdminAuditLog,
  EmailLog,
  GovLevel,
  GovNotificationStatus,
  GovSourceType,
  GovernmentNotification,
  GovernmentSource,
  NotificationLog,
  NotificationSetting,
  Post,
  PushSubscription,
  SourceConnectionStatus,
} from '../types/portal';
import { createPost, sanitizeId, sanitizeSlug } from './firestoreService';
import { detectBrowserLabel } from './fcmService';
import { getAdminRequestHeaders } from '../utils/adminApiHeaders';

function clamp(val: string | undefined, max: number): string {
  return (val || '').trim().slice(0, max);
}

const LEGACY_BROKEN_URLS = new Set([
  'https://pib.gov.in/RssMain.aspx?ModId=6&Lang=2&Reg=3',
  'https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Reg=3',
  'https://ssc.gov.in/api/general-website/portal/notice-boards',
  'https://mponline.gov.in/',
  'https://educationportal.mp.gov.in/',
  'https://mpbhulekh.gov.in/',
  'https://scholarshipportal.mp.nic.in/',
]);

// ==========================================
// BOOTSTRAP & AUDIT LOGGING
// ==========================================
export async function ensureNotificationCenterBootstrap(
  uid: string,
  email: string,
  role: 'owner' | 'admin' = 'owner'
): Promise<void> {
  try {
    const srcSnap = await getDocs(collection(db, 'government_sources'));
    const existingById = new Map<string, GovernmentSource>();
    for (const d of srcSnap.docs) {
      existingById.set(d.id, { id: d.id, ...(d.data() as Omit<GovernmentSource, 'id'>) });
    }

    for (const src of DEFAULT_GOVERNMENT_SOURCES) {
      const existing = existingById.get(src.id);
      if (!existing) {
        await setDoc(doc(db, 'government_sources', src.id), {
          departmentName: clamp(src.departmentName, 180),
          govLevel: src.govLevel,
          state: clamp(src.state, 80),
          category: clamp(src.category, 100),
          officialUrl: clamp(src.officialUrl, 1000),
          rssFeedUrl: clamp(src.rssFeedUrl, 1000),
          apiEndpoint: clamp(src.apiEndpoint, 1000),
          sourceType: src.sourceType,
          isEnabled: src.isEnabled,
          lastCheckedAt: '',
          connectionStatus: src.connectionStatus,
          lastSuccessfulFetch: '',
          errorMessage: '',
          failureCount: 0,
          lastItemsFound: 0,
          updatedBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const hasLegacyBrokenUrl =
          LEGACY_BROKEN_URLS.has((existing.officialUrl || '').trim()) ||
          LEGACY_BROKEN_URLS.has((existing.rssFeedUrl || '').trim()) ||
          LEGACY_BROKEN_URLS.has((existing.apiEndpoint || '').trim());
        const needsDefaultEndpointUpgrade =
          (Boolean(src.apiEndpoint) && (existing.apiEndpoint || '').trim() !== src.apiEndpoint) ||
          (existing.sourceType === 'manual' && src.sourceType !== 'manual');

        if (hasLegacyBrokenUrl || needsDefaultEndpointUpgrade) {
          await updateDoc(doc(db, 'government_sources', src.id), {
            departmentName: clamp(src.departmentName, 180),
            govLevel: src.govLevel,
            state: clamp(src.state, 80),
            category: clamp(src.category, 100),
            officialUrl: clamp(src.officialUrl, 1000),
            rssFeedUrl: clamp(src.rssFeedUrl, 1000),
            apiEndpoint: clamp(src.apiEndpoint, 1000),
            sourceType: src.sourceType,
            isEnabled: existing.isEnabled,
            lastCheckedAt: existing.lastCheckedAt || '',
            connectionStatus: 'pending',
            lastSuccessfulFetch: existing.lastSuccessfulFetch || '',
            errorMessage: '',
            failureCount: 0,
            lastItemsFound: existing.lastItemsFound || 0,
            updatedBy: uid,
            createdAt: existing.createdAt,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    if (role === 'owner') {
      const settingsRef = doc(db, 'notification_settings', 'global');
      const settingsSnap = await getDoc(settingsRef);
      if (!settingsSnap.exists()) {
        await setDoc(settingsRef, {
          autoCheckEnabled: true,
          checkIntervalMinutes: 30,
          gmailAlertsEnabled: false,
          gmailRecipient: clamp(email, 200),
          dailySummaryEnabled: false,
          errorAlertsEnabled: true,
          browserPushEnabled: true,
          enabledCategories: ALL_INDIA_NOTIFICATION_CATEGORIES.map((c) => c.name),
          enabledStates: INDIA_STATES_AND_UTS.slice(0, 40),
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    console.warn('Notification Center bootstrap skipped or limited:', error);
  }
}

export async function logAdminAuditAction(
  uid: string,
  email: string,
  action: string,
  targetType: string,
  targetId: string,
  summary: string
): Promise<void> {
  const id = sanitizeId(`audit-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, 'audit');
  try {
    await setDoc(doc(db, 'admin_audit_logs', id), {
      action: clamp(action, 100),
      targetType: clamp(targetType, 80),
      targetId: clamp(targetId, 128),
      summary: clamp(summary, 400),
      adminUid: uid,
      adminEmail: clamp(email, 200),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `admin_audit_logs/${id}`);
  }
}

// ==========================================
// REALTIME SUBSCRIPTIONS
// ==========================================
export function subscribeGovernmentSources(
  onData: (sources: GovernmentSource[]) => void
): Unsubscribe {
  const q = query(collection(db, 'government_sources'));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<GovernmentSource, 'id'>),
      }));
      list.sort((a, b) => a.departmentName.localeCompare(b.departmentName));
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'government_sources')
  );
}

export function subscribeGovernmentNotifications(
  onData: (items: GovernmentNotification[]) => void
): Unsubscribe {
  const q = query(collection(db, 'government_notifications'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<GovernmentNotification, 'id'>),
        }))
      );
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'government_notifications')
  );
}

export function subscribeNotificationLogs(
  onData: (logs: NotificationLog[]) => void
): Unsubscribe {
  const q = query(collection(db, 'notification_logs'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.slice(0, 120).map((d) => ({
          id: d.id,
          ...(d.data() as Omit<NotificationLog, 'id'>),
        }))
      );
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'notification_logs')
  );
}

export function subscribeNotificationSettings(
  onData: (settings: NotificationSetting | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'notification_settings', 'global'),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData({ id: snap.id, ...(snap.data() as Omit<NotificationSetting, 'id'>) });
    },
    (error) => handleFirestoreError(error, OperationType.GET, 'notification_settings/global')
  );
}

export function subscribeEmailLogs(onData: (logs: EmailLog[]) => void): Unsubscribe {
  const q = query(collection(db, 'email_logs'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.slice(0, 100).map((d) => ({
          id: d.id,
          ...(d.data() as Omit<EmailLog, 'id'>),
        }))
      );
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'email_logs')
  );
}

export function subscribePushSubscriptions(
  onData: (subs: PushSubscription[]) => void
): Unsubscribe {
  const q = query(collection(db, 'push_subscriptions'), orderBy('updatedAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PushSubscription, 'id'>),
        }))
      );
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'push_subscriptions')
  );
}

export function subscribeAdminAuditLogs(onData: (logs: AdminAuditLog[]) => void): Unsubscribe {
  const q = query(collection(db, 'admin_audit_logs'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.slice(0, 100).map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AdminAuditLog, 'id'>),
        }))
      );
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'admin_audit_logs')
  );
}

// ==========================================
// GOVERNMENT SOURCES CRUD
// ==========================================
export async function saveGovernmentSource(
  uid: string,
  adminEmail: string,
  payload: {
    departmentName: string;
    govLevel: GovLevel;
    state: string;
    category: string;
    officialUrl: string;
    rssFeedUrl?: string;
    apiEndpoint?: string;
    sourceType: GovSourceType;
    isEnabled: boolean;
  },
  existing?: GovernmentSource
): Promise<void> {
  const id = existing?.id || sanitizeId(payload.departmentName, 'govsrc');
  try {
    if (existing) {
      const configChanged =
        existing.sourceType !== payload.sourceType ||
        (existing.officialUrl || '') !== clamp(payload.officialUrl, 1000) ||
        (existing.rssFeedUrl || '') !== clamp(payload.rssFeedUrl, 1000) ||
        (existing.apiEndpoint || '') !== clamp(payload.apiEndpoint, 1000);
      const nextStatus: SourceConnectionStatus =
        payload.sourceType === 'manual'
          ? 'manual'
          : configChanged
          ? 'pending'
          : existing.connectionStatus || 'pending';

      await updateDoc(doc(db, 'government_sources', id), {
        departmentName: clamp(payload.departmentName, 180),
        govLevel: payload.govLevel,
        state: clamp(payload.state, 80),
        category: clamp(payload.category, 100),
        officialUrl: clamp(payload.officialUrl, 1000),
        rssFeedUrl: clamp(payload.rssFeedUrl, 1000),
        apiEndpoint: clamp(payload.apiEndpoint, 1000),
        sourceType: payload.sourceType,
        isEnabled: payload.isEnabled,
        lastCheckedAt: existing.lastCheckedAt || '',
        connectionStatus: nextStatus,
        lastSuccessfulFetch: existing.lastSuccessfulFetch || '',
        errorMessage: configChanged ? '' : existing.errorMessage || '',
        failureCount: configChanged ? 0 : existing.failureCount || 0,
        lastItemsFound: existing.lastItemsFound || 0,
        updatedBy: uid,
        createdAt: existing.createdAt,
        updatedAt: serverTimestamp(),
      });
      await logAdminAuditAction(uid, adminEmail, 'UPDATE_SOURCE', 'government_sources', id, `Updated source ${payload.departmentName}`);
    } else {
      await setDoc(doc(db, 'government_sources', id), {
        departmentName: clamp(payload.departmentName, 180),
        govLevel: payload.govLevel,
        state: clamp(payload.state, 80),
        category: clamp(payload.category, 100),
        officialUrl: clamp(payload.officialUrl, 1000),
        rssFeedUrl: clamp(payload.rssFeedUrl, 1000),
        apiEndpoint: clamp(payload.apiEndpoint, 1000),
        sourceType: payload.sourceType,
        isEnabled: payload.isEnabled,
        lastCheckedAt: '',
        connectionStatus: payload.sourceType === 'manual' ? 'manual' : 'pending',
        lastSuccessfulFetch: '',
        errorMessage: '',
        failureCount: 0,
        lastItemsFound: 0,
        updatedBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logAdminAuditAction(uid, adminEmail, 'ADD_SOURCE', 'government_sources', id, `Added source ${payload.departmentName}`);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `government_sources/${id}`);
  }
}

export async function syncAllDefaultGovernmentSources(
  uid: string,
  adminEmail: string,
  existingSources: GovernmentSource[]
): Promise<{ added: number; updated: number }> {
  const existingById = new Map(existingSources.map((s) => [s.id, s]));
  let added = 0;
  let updated = 0;

  try {
    for (const src of DEFAULT_GOVERNMENT_SOURCES) {
      const existing = existingById.get(src.id);
      if (!existing) {
        await setDoc(doc(db, 'government_sources', src.id), {
          departmentName: clamp(src.departmentName, 180),
          govLevel: src.govLevel,
          state: clamp(src.state, 80),
          category: clamp(src.category, 100),
          officialUrl: clamp(src.officialUrl, 1000),
          rssFeedUrl: clamp(src.rssFeedUrl, 1000),
          apiEndpoint: clamp(src.apiEndpoint, 1000),
          sourceType: src.sourceType,
          isEnabled: src.isEnabled,
          lastCheckedAt: '',
          connectionStatus: src.connectionStatus,
          lastSuccessfulFetch: '',
          errorMessage: '',
          failureCount: 0,
          lastItemsFound: 0,
          updatedBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        added++;
      } else {
        const needsSync =
          existing.sourceType !== src.sourceType ||
          (existing.officialUrl || '') !== clamp(src.officialUrl, 1000) ||
          (existing.rssFeedUrl || '') !== clamp(src.rssFeedUrl, 1000) ||
          (existing.apiEndpoint || '') !== clamp(src.apiEndpoint, 1000) ||
          existing.category !== clamp(src.category, 100);
        if (needsSync) {
          await updateDoc(doc(db, 'government_sources', src.id), {
            departmentName: clamp(src.departmentName, 180),
            govLevel: src.govLevel,
            state: clamp(src.state, 80),
            category: clamp(src.category, 100),
            officialUrl: clamp(src.officialUrl, 1000),
            rssFeedUrl: clamp(src.rssFeedUrl, 1000),
            apiEndpoint: clamp(src.apiEndpoint, 1000),
            sourceType: src.sourceType,
            isEnabled: true,
            lastCheckedAt: existing.lastCheckedAt || '',
            connectionStatus: src.sourceType === 'manual' ? 'manual' : 'pending',
            lastSuccessfulFetch: existing.lastSuccessfulFetch || '',
            errorMessage: '',
            failureCount: 0,
            lastItemsFound: existing.lastItemsFound || 0,
            updatedBy: uid,
            createdAt: existing.createdAt,
            updatedAt: serverTimestamp(),
          });
          updated++;
        }
      }
    }
    await logAdminAuditAction(
      uid,
      adminEmail,
      'SYNC_DEFAULT_SOURCES',
      'government_sources',
      'defaults',
      `Synced official MP & Central Govt portals (${added} added, ${updated} updated).`
    );
    return { added, updated };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'government_sources/sync_defaults');
  }
}

export async function deleteGovernmentSource(
  uid: string,
  adminEmail: string,
  src: GovernmentSource
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'government_sources', src.id));
    await logAdminAuditAction(uid, adminEmail, 'DELETE_SOURCE', 'government_sources', src.id, `Deleted source ${src.departmentName}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `government_sources/${src.id}`);
  }
}

// ==========================================
// GOVERNMENT NOTIFICATIONS CRUD
// ==========================================
export async function createManualGovernmentNotification(
  uid: string,
  adminEmail: string,
  payload: {
    title: string;
    description?: string;
    department: string;
    category: string;
    govLevel: GovLevel;
    state: string;
    sourceUrl: string;
    pdfUrl?: string;
    applyUrl?: string;
    importantDates?: string;
    publishDate?: string;
  }
): Promise<string> {
  const uniqueId = sanitizeId(`manual-${Date.now().toString(36)}-${payload.title.slice(0, 24)}`, 'manual');
  const nowIso = new Date().toISOString();
  try {
    await setDoc(doc(db, 'government_notifications', uniqueId), {
      uniqueId,
      title: clamp(payload.title, 350),
      description: clamp(payload.description, 3000),
      department: clamp(payload.department, 180),
      category: clamp(payload.category, 100),
      govLevel: payload.govLevel,
      state: clamp(payload.state, 80),
      sourceId: 'manual-admin',
      sourceUrl: clamp(payload.sourceUrl, 1000),
      pdfUrl: clamp(payload.pdfUrl, 1000),
      applyUrl: clamp(payload.applyUrl, 1000),
      importantDates: clamp(payload.importantDates, 500),
      publishDate: clamp(payload.publishDate || nowIso.split('T')[0], 60),
      detectedAt: nowIso,
      verificationMethod: 'manual',
      status: 'new',
      reviewedBy: '',
      createdPostId: '',
      emailSent: false,
      pushSent: false,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logAdminAuditAction(uid, adminEmail, 'ADD_MANUAL_NOTIFICATION', 'government_notifications', uniqueId, `Logged notice: ${payload.title}`);
    return uniqueId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `government_notifications/${uniqueId}`);
  }
}

export async function updateGovernmentNotification(
  uid: string,
  adminEmail: string,
  existing: GovernmentNotification,
  patch: Partial<GovernmentNotification>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'government_notifications', existing.id), {
      uniqueId: existing.uniqueId,
      title: clamp(patch.title ?? existing.title, 350),
      description: clamp(patch.description ?? existing.description, 3000),
      department: clamp(patch.department ?? existing.department, 180),
      category: clamp(patch.category ?? existing.category, 100),
      govLevel: patch.govLevel ?? existing.govLevel,
      state: clamp(patch.state ?? existing.state, 80),
      sourceId: existing.sourceId || 'manual-admin',
      sourceUrl: clamp(patch.sourceUrl ?? existing.sourceUrl, 1000),
      pdfUrl: clamp(patch.pdfUrl ?? existing.pdfUrl, 1000),
      applyUrl: clamp(patch.applyUrl ?? existing.applyUrl, 1000),
      importantDates: clamp(patch.importantDates ?? existing.importantDates, 500),
      publishDate: clamp(patch.publishDate ?? existing.publishDate, 60),
      detectedAt: existing.detectedAt || '',
      verificationMethod: existing.verificationMethod || 'manual',
      status: (patch.status ?? existing.status) as GovNotificationStatus,
      reviewedBy: clamp(patch.reviewedBy ?? (patch.status ? adminEmail : existing.reviewedBy), 180),
      createdPostId: clamp(patch.createdPostId ?? existing.createdPostId, 128),
      emailSent: patch.emailSent ?? existing.emailSent,
      pushSent: patch.pushSent ?? existing.pushSent,
      createdBy: existing.createdBy,
      createdAt: existing.createdAt,
      updatedAt: serverTimestamp(),
    });
    if (patch.status && patch.status !== existing.status) {
      await logAdminAuditAction(uid, adminEmail, `NOTIFICATION_${patch.status.toUpperCase()}`, 'government_notifications', existing.id, `Marked "${existing.title.slice(0, 80)}" as ${patch.status}`);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `government_notifications/${existing.id}`);
  }
}

export async function deleteGovernmentNotification(
  uid: string,
  adminEmail: string,
  notif: GovernmentNotification
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'government_notifications', notif.id));
    await logAdminAuditAction(uid, adminEmail, 'DELETE_NOTIFICATION', 'government_notifications', notif.id, `Deleted "${notif.title.slice(0, 80)}"`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `government_notifications/${notif.id}`);
  }
}

// ==========================================
// SETTINGS, GMAIL & FCM PUSH
// ==========================================
export async function saveNotificationSettings(
  uid: string,
  adminEmail: string,
  settings: Omit<NotificationSetting, 'id' | 'updatedBy' | 'updatedAt'>
): Promise<void> {
  try {
    await setDoc(doc(db, 'notification_settings', 'global'), {
      autoCheckEnabled: Boolean(settings.autoCheckEnabled),
      checkIntervalMinutes: Math.max(5, Math.min(1440, Number(settings.checkIntervalMinutes || 30))),
      gmailAlertsEnabled: Boolean(settings.gmailAlertsEnabled),
      gmailRecipient: clamp(settings.gmailRecipient, 200),
      dailySummaryEnabled: Boolean(settings.dailySummaryEnabled),
      errorAlertsEnabled: Boolean(settings.errorAlertsEnabled),
      browserPushEnabled: Boolean(settings.browserPushEnabled),
      enabledCategories: (settings.enabledCategories || []).slice(0, 30),
      enabledStates: (settings.enabledStates || []).slice(0, 45),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
    await logAdminAuditAction(uid, adminEmail, 'UPDATE_NOTIFICATION_SETTINGS', 'notification_settings', 'global', 'Updated Notification Center alert settings');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'notification_settings/global');
  }
}

export async function upsertPushSubscription(uid: string, token: string): Promise<string> {
  const id = sanitizeId(`fcm_${uid.slice(0, 12)}_${token.slice(-18)}`, 'fcm');
  const { browserName, deviceLabel } = detectBrowserLabel();
  const nowIso = new Date().toISOString();
  try {
    const ref = doc(db, 'push_subscriptions', id);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        token: clamp(token, 600),
        deviceLabel,
        browserName,
        isActive: true,
        userId: uid,
        lastVerifiedAt: nowIso,
        createdAt: snap.data().createdAt,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        token: clamp(token, 600),
        deviceLabel,
        browserName,
        isActive: true,
        userId: uid,
        lastVerifiedAt: nowIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `push_subscriptions/${id}`);
  }
}

export async function togglePushSubscriptionActive(sub: PushSubscription, isActive: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'push_subscriptions', sub.id), {
      token: sub.token,
      deviceLabel: sub.deviceLabel || '',
      browserName: sub.browserName || '',
      isActive,
      userId: sub.userId,
      lastVerifiedAt: new Date().toISOString(),
      createdAt: sub.createdAt,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `push_subscriptions/${sub.id}`);
  }
}

export async function recordEmailLog(
  uid: string,
  payload: Omit<EmailLog, 'id' | 'createdBy' | 'createdAt'>
): Promise<void> {
  const id = sanitizeId(`em-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`, 'em');
  try {
    await setDoc(doc(db, 'email_logs', id), {
      notificationId: clamp(payload.notificationId, 128),
      recipient: clamp(payload.recipient, 200),
      subject: clamp(payload.subject, 300),
      eventType: payload.eventType,
      status: payload.status,
      errorMessage: clamp(payload.errorMessage, 500),
      sentAt: clamp(payload.sentAt, 60),
      createdBy: uid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `email_logs/${id}`);
  }
}

export async function sendTestGmailAlert(uid: string, recipient: string): Promise<{ sent: boolean; message: string }> {
  const headers = await getAdminRequestHeaders();
  const resp = await fetch('/api/notifications/test-email', {
    method: 'POST',
    credentials: 'include',
    headers,
    body: JSON.stringify({ to: recipient }),
  });
  const data = (await resp.json()) as { sent?: boolean; message?: string; subject?: string };
  if (!auth.currentUser || !auth.currentUser.emailVerified) {
    return {
      sent: Boolean(data.sent),
      message: `${data.message || 'Unknown email response'} — ईमेल लॉग Firestore में सेव करने के लिए कृपया ऊपर दिए गए "Verify Now with Google" बटन से अपना ईमेल सत्यापित करें।`,
    };
  }
  await recordEmailLog(uid, {
    recipient,
    subject: data.subject || '[TEST ALERT] MP SARKARI UPDATE',
    eventType: 'test',
    status: data.sent ? 'sent' : 'failed',
    errorMessage: data.sent ? '' : data.message || 'Delivery failed',
    sentAt: new Date().toISOString(),
  });
  return { sent: Boolean(data.sent), message: data.message || 'Unknown email response' };
}

export async function sendTestPushAlert(subscriptions: PushSubscription[]): Promise<{ sent: boolean; message: string }> {
  const activeSubs = subscriptions.filter((s) => s.isActive);
  if (activeSubs.length === 0) {
    return { sent: false, message: 'No active browser push subscriptions found. Click "Enable Browser Push" first.' };
  }
  const headers = await getAdminRequestHeaders();
  const resp = await fetch('/api/notifications/test-push', {
    method: 'POST',
    credentials: 'include',
    headers,
    body: JSON.stringify({ tokens: activeSubs.map((s) => s.token) }),
  });
  const data = (await resp.json()) as { sent?: boolean; message?: string; invalidTokens?: string[] };
  if (Array.isArray(data.invalidTokens) && data.invalidTokens.length > 0) {
    for (const bad of data.invalidTokens) {
      const target = activeSubs.find((s) => s.token === bad);
      if (target) await togglePushSubscriptionActive(target, false);
    }
  }
  return { sent: Boolean(data.sent), message: data.message || 'Unknown push response' };
}

// ==========================================
// SINGLE SOURCE LIVE TEST ENGINE
// ==========================================
export interface CheckedSourceOutcomePayload {
  sourceId: string;
  sourceName: string;
  status: 'success' | 'blocked' | 'error' | 'unsupported' | 'needs_config' | 'manual';
  connectionStatus: SourceConnectionStatus;
  itemsFound: number;
  errorMessage: string;
  durationMs: number;
  checkedAt: string;
}

export interface CheckedNotificationPayload {
  uniqueId: string;
  sourceId: string;
  department: string;
  govLevel: GovLevel;
  state: string;
  category: string;
  title: string;
  description: string;
  sourceUrl: string;
  pdfUrl: string;
  publishDate: string;
  detectedAt: string;
  verificationMethod: GovSourceType;
}

export async function testSingleGovernmentSource(
  uid: string,
  adminEmail: string,
  source: GovernmentSource,
  existingNotifications: GovernmentNotification[]
): Promise<{
  outcome: CheckedSourceOutcomePayload;
  newItemsAdded: number;
  duplicatesSkipped: number;
}> {
  const headers = await getAdminRequestHeaders();
  const resp = await fetch('/api/notifications/test-source', {
    method: 'POST',
    credentials: 'include',
    headers,
    body: JSON.stringify({ source }),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Test source failed (${resp.status}): ${errText.slice(0, 160)}`);
  }

  const data = (await resp.json()) as {
    outcome: CheckedSourceOutcomePayload;
    notifications: CheckedNotificationPayload[];
  };

  const existingIds = new Set(existingNotifications.map((n) => n.uniqueId));
  const existingUrls = new Set(existingNotifications.map((n) => n.sourceUrl.toLowerCase()));
  let newItemsAdded = 0;
  let duplicatesSkipped = 0;

  for (const item of data.notifications || []) {
    if (existingIds.has(item.uniqueId) || existingUrls.has(item.sourceUrl.toLowerCase())) {
      duplicatesSkipped++;
      continue;
    }
    const docRef = doc(db, 'government_notifications', item.uniqueId);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      duplicatesSkipped++;
      continue;
    }
    await setDoc(docRef, {
      uniqueId: item.uniqueId,
      title: clamp(item.title, 350),
      description: clamp(item.description, 3000),
      department: clamp(item.department, 180),
      category: clamp(item.category, 100),
      govLevel: item.govLevel,
      state: clamp(item.state, 80),
      sourceId: item.sourceId,
      sourceUrl: clamp(item.sourceUrl, 1000),
      pdfUrl: clamp(item.pdfUrl, 1000),
      applyUrl: '',
      importantDates: '',
      publishDate: clamp(item.publishDate, 60),
      detectedAt: clamp(item.detectedAt, 60),
      verificationMethod: item.verificationMethod,
      status: 'new',
      reviewedBy: '',
      createdPostId: '',
      emailSent: false,
      pushSent: false,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    existingIds.add(item.uniqueId);
    existingUrls.add(item.sourceUrl.toLowerCase());
    newItemsAdded++;
  }

  const out = data.outcome;
  const nextFailureCount = out.status === 'error' || out.status === 'blocked' ? (source.failureCount || 0) + 1 : 0;

  await updateDoc(doc(db, 'government_sources', source.id), {
    departmentName: source.departmentName,
    govLevel: source.govLevel,
    state: source.state,
    category: source.category,
    officialUrl: source.officialUrl,
    rssFeedUrl: source.rssFeedUrl || '',
    apiEndpoint: source.apiEndpoint || '',
    sourceType: source.sourceType,
    isEnabled: source.isEnabled,
    lastCheckedAt: out.checkedAt,
    connectionStatus: out.connectionStatus,
    lastSuccessfulFetch: out.status === 'success' ? out.checkedAt : source.lastSuccessfulFetch || '',
    errorMessage: clamp(out.errorMessage, 500),
    failureCount: nextFailureCount,
    lastItemsFound: out.itemsFound,
    updatedBy: uid,
    createdAt: source.createdAt,
    updatedAt: serverTimestamp(),
  });

  const logId = sanitizeId(`log-${out.sourceId.slice(0, 20)}-${Date.now().toString(36)}`, 'log');
  await setDoc(doc(db, 'notification_logs', logId), {
    sourceId: out.sourceId,
    sourceName: clamp(out.sourceName, 180),
    status: out.status,
    itemsFound: out.itemsFound,
    newItemsAdded,
    duplicatesSkipped,
    errorMessage: clamp(out.errorMessage, 500),
    durationMs: out.durationMs,
    checkedAt: out.checkedAt,
    triggeredBy: 'source_test',
    createdAt: serverTimestamp(),
  });

  await logAdminAuditAction(
    uid,
    adminEmail,
    'TEST_SOURCE',
    'government_sources',
    source.id,
    `Tested ${source.departmentName}: ${out.connectionStatus} (${out.itemsFound} found, ${newItemsAdded} new)`
  );

  return { outcome: out, newItemsAdded, duplicatesSkipped };
}

// ==========================================
// REFRESH ALL SOURCES ENGINE
// ==========================================
export interface RefreshAllSummary {
  checkedCount: number;
  newAddedCount: number;
  duplicatesSkipped: number;
  errorCount: number;
  emailsSent: number;
  pushSent: boolean;
  checkedAt: string;
}

export async function refreshAllGovernmentSources(
  uid: string,
  adminEmail: string,
  sources: GovernmentSource[],
  existingNotifications: GovernmentNotification[],
  settings: NotificationSetting | null,
  pushSubs: PushSubscription[],
  triggeredBy = 'manual'
): Promise<RefreshAllSummary> {
  const enabledSources = sources.filter((s) => s.isEnabled);
  if (enabledSources.length === 0) {
    return {
      checkedCount: 0,
      newAddedCount: 0,
      duplicatesSkipped: 0,
      errorCount: 0,
      emailsSent: 0,
      pushSent: false,
      checkedAt: new Date().toISOString(),
    };
  }

  const headers = await getAdminRequestHeaders();
  const resp = await fetch('/api/notifications/refresh-all', {
    method: 'POST',
    credentials: 'include',
    headers,
    body: JSON.stringify({ sources: enabledSources }),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Refresh failed (${resp.status}): ${errText.slice(0, 160)}`);
  }

  const payload = (await resp.json()) as {
    notifications: CheckedNotificationPayload[];
    outcomes: CheckedSourceOutcomePayload[];
    checkedAt: string;
  };

  const existingIds = new Set(existingNotifications.map((n) => n.uniqueId));
  const existingUrls = new Set(existingNotifications.map((n) => n.sourceUrl.toLowerCase()));
  const newCountBySource = new Map<string, number>();
  const skipCountBySource = new Map<string, number>();
  const newlySaved: GovernmentNotification[] = [];

  for (const item of payload.notifications) {
    if (existingIds.has(item.uniqueId) || existingUrls.has(item.sourceUrl.toLowerCase())) {
      skipCountBySource.set(item.sourceId, (skipCountBySource.get(item.sourceId) || 0) + 1);
      continue;
    }

    const docRef = doc(db, 'government_notifications', item.uniqueId);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      skipCountBySource.set(item.sourceId, (skipCountBySource.get(item.sourceId) || 0) + 1);
      continue;
    }

    await setDoc(docRef, {
      uniqueId: item.uniqueId,
      title: clamp(item.title, 350),
      description: clamp(item.description, 3000),
      department: clamp(item.department, 180),
      category: clamp(item.category, 100),
      govLevel: item.govLevel,
      state: clamp(item.state, 80),
      sourceId: item.sourceId,
      sourceUrl: clamp(item.sourceUrl, 1000),
      pdfUrl: clamp(item.pdfUrl, 1000),
      applyUrl: '',
      importantDates: '',
      publishDate: clamp(item.publishDate, 60),
      detectedAt: clamp(item.detectedAt, 60),
      verificationMethod: item.verificationMethod,
      status: 'new',
      reviewedBy: '',
      createdPostId: '',
      emailSent: false,
      pushSent: false,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    existingIds.add(item.uniqueId);
    existingUrls.add(item.sourceUrl.toLowerCase());
    newCountBySource.set(item.sourceId, (newCountBySource.get(item.sourceId) || 0) + 1);
    newlySaved.push({
      id: item.uniqueId,
      ...item,
      status: 'new',
      emailSent: false,
      pushSent: false,
      createdBy: uid,
    });
  }

  let errorCount = 0;
  let totalSkipped = 0;
  for (const out of payload.outcomes) {
    const src = enabledSources.find((s) => s.id === out.sourceId);
    if (!src) continue;
    const newItemsAdded = newCountBySource.get(out.sourceId) || 0;
    const duplicatesSkipped = skipCountBySource.get(out.sourceId) || 0;
    totalSkipped += duplicatesSkipped;

    const nextFailureCount = out.status === 'error' || out.status === 'blocked' ? (src.failureCount || 0) + 1 : 0;
    if (out.status === 'error' || out.status === 'blocked') errorCount++;

    await updateDoc(doc(db, 'government_sources', src.id), {
      departmentName: src.departmentName,
      govLevel: src.govLevel,
      state: src.state,
      category: src.category,
      officialUrl: src.officialUrl,
      rssFeedUrl: src.rssFeedUrl || '',
      apiEndpoint: src.apiEndpoint || '',
      sourceType: src.sourceType,
      isEnabled: src.isEnabled,
      lastCheckedAt: out.checkedAt,
      connectionStatus: out.connectionStatus,
      lastSuccessfulFetch: out.status === 'success' ? out.checkedAt : src.lastSuccessfulFetch || '',
      errorMessage: clamp(out.errorMessage, 500),
      failureCount: nextFailureCount,
      lastItemsFound: out.itemsFound,
      updatedBy: uid,
      createdAt: src.createdAt,
      updatedAt: serverTimestamp(),
    });

    const logId = sanitizeId(`log-${out.sourceId.slice(0, 20)}-${Date.now().toString(36)}`, 'log');
    await setDoc(doc(db, 'notification_logs', logId), {
      sourceId: out.sourceId,
      sourceName: clamp(out.sourceName, 180),
      status: out.status,
      itemsFound: out.itemsFound,
      newItemsAdded,
      duplicatesSkipped,
      errorMessage: clamp(out.errorMessage, 500),
      durationMs: out.durationMs,
      checkedAt: out.checkedAt,
      triggeredBy,
      createdAt: serverTimestamp(),
    });

    // Repeated source error email notification
    if (
      out.status === 'error' &&
      nextFailureCount >= 2 &&
      settings?.gmailAlertsEnabled &&
      settings?.errorAlertsEnabled &&
      settings.gmailRecipient
    ) {
      const errResp = await fetch('/api/notifications/send-email', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          to: settings.gmailRecipient,
          eventType: 'error_alert',
          title: `Repeated Fetch Error: ${src.departmentName}`,
          department: src.departmentName,
          category: src.category,
          state: src.state,
          govLevel: src.govLevel,
          sourceUrl: src.officialUrl,
          extraNote: `Failure #${nextFailureCount}: ${out.errorMessage}`,
        }),
      });
      const errData = (await errResp.json()) as { sent?: boolean; message?: string; subject?: string };
      await recordEmailLog(uid, {
        recipient: settings.gmailRecipient,
        subject: errData.subject || `[SOURCE ERROR] ${src.departmentName}`,
        eventType: 'error_alert',
        status: errData.sent ? 'sent' : 'failed',
        errorMessage: errData.sent ? '' : errData.message || '',
        sentAt: new Date().toISOString(),
      });
    }
  }

  // Filter new items by enabledCategories and enabledStates
  const alertable = newlySaved.filter((item) => {
    const catOk =
      !settings?.enabledCategories?.length || settings.enabledCategories.includes(item.category);
    const stateOk =
      !settings?.enabledStates?.length ||
      settings.enabledStates.includes(item.state) ||
      settings.enabledStates.includes('All India');
    return catOk && stateOk;
  });

  let emailsSent = 0;
  if (alertable.length > 0 && settings?.gmailAlertsEnabled && settings.gmailRecipient) {
    for (const item of alertable.slice(0, 5)) {
      const emailResp = await fetch('/api/notifications/send-email', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          to: settings.gmailRecipient,
          eventType: 'alert',
          title: item.title,
          department: item.department,
          category: item.category,
          state: item.state,
          govLevel: item.govLevel,
          publishDate: item.publishDate,
          sourceUrl: item.sourceUrl,
          pdfUrl: item.pdfUrl,
        }),
      });
      const emailJson = (await emailResp.json()) as { sent?: boolean; message?: string; subject?: string };
      await recordEmailLog(uid, {
        notificationId: item.id,
        recipient: settings.gmailRecipient,
        subject: emailJson.subject || `[GOVT NOTIFICATION] ${item.title}`,
        eventType: 'alert',
        status: emailJson.sent ? 'sent' : 'failed',
        errorMessage: emailJson.sent ? '' : emailJson.message || '',
        sentAt: new Date().toISOString(),
      });
      if (emailJson.sent) {
        emailsSent++;
        await updateDoc(doc(db, 'government_notifications', item.id), { emailSent: true });
      }
    }
  }

  let pushSent = false;
  const activeTokens = pushSubs.filter((s) => s.isActive).map((s) => s.token);
  if (alertable.length > 0 && settings?.browserPushEnabled && activeTokens.length > 0) {
    const first = alertable[0];
    const pushResp = await fetch('/api/notifications/send-push', {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify({
        tokens: activeTokens,
        title: `${first.department}: ${first.category}`,
        body:
          alertable.length > 1
            ? `${first.title} (+${alertable.length - 1} more updates)`
            : first.title,
      }),
    });
    const pushJson = (await pushResp.json()) as { sent?: boolean };
    pushSent = Boolean(pushJson.sent);
    if (pushSent) {
      for (const item of alertable) {
        await updateDoc(doc(db, 'government_notifications', item.id), { pushSent: true });
      }
    }
  }

  await logAdminAuditAction(
    uid,
    adminEmail,
    'REFRESH_SOURCES',
    'government_sources',
    'batch',
    `Checked ${enabledSources.length} sources (${triggeredBy}): ${newlySaved.length} new, ${totalSkipped} duplicates, ${errorCount} errors.`
  );

  return {
    checkedCount: enabledSources.length,
    newAddedCount: newlySaved.length,
    duplicatesSkipped: totalSkipped,
    errorCount,
    emailsSent,
    pushSent,
    checkedAt: payload.checkedAt,
  };
}

// ==========================================
// DIRECT CREATE POST PUBLICATION
// ==========================================
export async function saveOrPublishPostFromNotification(
  uid: string,
  adminEmail: string,
  notif: GovernmentNotification,
  draft: HindiPostDraft,
  targetStatus: 'draft' | 'published'
): Promise<{ postId: string; slug: string }> {
  const cleanSlug = sanitizeSlug(draft.title, 'sarkari-update');
  const postPayload: Omit<Post, 'id' | 'authorId' | 'createdAt' | 'updatedAt'> = {
    title: draft.title,
    slug: cleanSlug,
    thumbnail: draft.thumbnail,
    categorySlug: draft.categorySlug,
    categoryNameHi: draft.categoryNameHi,
    categoryNameEn: draft.categoryNameEn,
    summary: draft.summary,
    content: draft.content,
    importantDates: draft.importantDates,
    eligibility: draft.eligibility,
    officialWebsiteLink: draft.officialWebsiteLink,
    notificationPdfLink: draft.notificationPdfLink,
    applyOnlineLink: draft.applyOnlineLink,
    seoTitle: draft.seoTitle,
    seoDescription: draft.seoDescription,
    keywords: draft.keywords,
    status: targetStatus,
    isBreaking: targetStatus === 'published',
    isFeatured: false,
    viewCount: 0,
    sourceUrl: draft.sourceUrl,
  };

  const postId = await createPost(uid, postPayload);

  if (targetStatus === 'published') {
    const refId = sanitizeId(`pub_${postId}`, 'pub');
    await setDoc(doc(db, 'published_posts', refId), {
      postId,
      notificationId: notif.id,
      slug: postId,
      title: clamp(draft.title, 240),
      categorySlug: clamp(draft.categorySlug, 120),
      publishedBy: uid,
      publishedAt: serverTimestamp(),
    });
  }

  await updateGovernmentNotification(uid, adminEmail, notif, {
    status: targetStatus === 'published' ? 'published' : 'approved',
    createdPostId: postId,
    reviewedBy: adminEmail,
  });

  await logAdminAuditAction(
    uid,
    adminEmail,
    targetStatus === 'published' ? 'DIRECT_PUBLISH_POST' : 'DIRECT_SAVE_DRAFT',
    'posts',
    postId,
    `${targetStatus === 'published' ? 'Published' : 'Saved draft'} Hindi post from notification: ${draft.title}`
  );

  return { postId, slug: postId };
}
