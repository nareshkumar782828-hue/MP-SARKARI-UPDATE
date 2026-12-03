import React, { useEffect, useState } from 'react';
import {
  Bell,
  Loader2,
  Mail,
  RefreshCw,
  Save,
  Send,
  ShieldAlert,
  Smartphone,
} from 'lucide-react';
import {
  ALL_INDIA_NOTIFICATION_CATEGORIES,
  INDIA_STATES_AND_UTS,
} from '../../../data/indiaData';
import {
  getBrowserPushPermissionStatus,
  registerAdminFcmDevice,
  type BrowserPushPermission,
} from '../../../services/fcmService';
import {
  saveNotificationSettings,
  sendTestGmailAlert,
  sendTestPushAlert,
  togglePushSubscriptionActive,
  upsertPushSubscription,
} from '../../../services/notificationCenterService';
import type { NotificationSetting, PushSubscription } from '../../../types/portal';

interface NotificationSettingsTabProps {
  settings: NotificationSetting | null;
  pushSubscriptions: PushSubscription[];
  uid: string;
  adminEmail: string;
  refreshing: boolean;
  onRefreshAll: () => void;
  onMessage: (msg: string, isError?: boolean) => void;
}

export function NotificationSettingsTab({
  settings,
  pushSubscriptions,
  uid,
  adminEmail,
  refreshing,
  onRefreshAll,
  onMessage,
}: NotificationSettingsTabProps) {
  const [autoCheckEnabled, setAutoCheckEnabled] = useState(true);
  const [checkIntervalMinutes, setCheckIntervalMinutes] = useState(30);
  const [gmailAlertsEnabled, setGmailAlertsEnabled] = useState(false);
  const [gmailRecipient, setGmailRecipient] = useState(adminEmail);
  const [dailySummaryEnabled, setDailySummaryEnabled] = useState(false);
  const [errorAlertsEnabled, setErrorAlertsEnabled] = useState(true);
  const [browserPushEnabled, setBrowserPushEnabled] = useState(true);
  const [enabledCategories, setEnabledCategories] = useState<string[]>(
    ALL_INDIA_NOTIFICATION_CATEGORIES.map((c) => c.name)
  );
  const [enabledStates, setEnabledStates] = useState<string[]>(['All India', 'Madhya Pradesh']);

  const [emailStatus, setEmailStatus] = useState<{
    configured: boolean;
    senderMasked: string | null;
  } | null>(null);
  const [fcmStatus, setFcmStatus] = useState<{
    serverAdminConfigured: boolean;
    vapidKeyConfigured: boolean;
  } | null>(null);
  const [permission, setPermission] = useState<BrowserPushPermission>(() =>
    getBrowserPushPermissionStatus()
  );

  const [saving, setSaving] = useState(false);
  const [testingEmail, setTestingEmail] = useState(false);
  const [registeringPush, setRegisteringPush] = useState(false);
  const [testingPush, setTestingPush] = useState(false);

  useEffect(() => {
    if (settings) {
      setAutoCheckEnabled(settings.autoCheckEnabled);
      setCheckIntervalMinutes(settings.checkIntervalMinutes || 30);
      setGmailAlertsEnabled(settings.gmailAlertsEnabled);
      setGmailRecipient(settings.gmailRecipient || adminEmail);
      setDailySummaryEnabled(Boolean(settings.dailySummaryEnabled));
      setErrorAlertsEnabled(settings.errorAlertsEnabled ?? true);
      setBrowserPushEnabled(settings.browserPushEnabled);
      if (settings.enabledCategories?.length) setEnabledCategories(settings.enabledCategories);
      if (settings.enabledStates?.length) setEnabledStates(settings.enabledStates);
    }
  }, [settings, adminEmail]);

  useEffect(() => {
    fetch('/api/notifications/email-status')
      .then((r) => r.json())
      .then((d) => setEmailStatus(d))
      .catch(() => undefined);

    fetch('/api/notifications/fcm-status')
      .then((r) => r.json())
      .then((d) => setFcmStatus(d))
      .catch(() => undefined);
  }, []);

  const toggleCategory = (catName: string) => {
    setEnabledCategories((prev) =>
      prev.includes(catName) ? prev.filter((c) => c !== catName) : [...prev, catName]
    );
  };

  const toggleState = (stName: string) => {
    setEnabledStates((prev) =>
      prev.includes(stName) ? prev.filter((s) => s !== stName) : [...prev, stName]
    );
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveNotificationSettings(uid, adminEmail, {
        autoCheckEnabled,
        checkIntervalMinutes,
        gmailAlertsEnabled,
        gmailRecipient,
        dailySummaryEnabled,
        errorAlertsEnabled,
        browserPushEnabled,
        enabledCategories,
        enabledStates,
      });
      onMessage('सेटिंग्स सफलतापूर्वक सेव कर ली गईं।');
    } catch (err) {
      onMessage(err instanceof Error ? err.message : 'Failed to save settings.', true);
    } finally {
      setSaving(false);
    }
  };

  const handleTestEmail = async () => {
    if (!gmailRecipient.trim()) {
      onMessage('Enter a valid Gmail recipient address first.', true);
      return;
    }
    setTestingEmail(true);
    try {
      const res = await sendTestGmailAlert(uid, gmailRecipient.trim());
      onMessage(res.message, !res.sent);
    } catch (err) {
      onMessage(err instanceof Error ? err.message : 'Test email failed.', true);
    } finally {
      setTestingEmail(false);
    }
  };

  const handleEnablePush = async () => {
    setRegisteringPush(true);
    try {
      const res = await registerAdminFcmDevice();
      setPermission(res.permission);
      if (res.ok && res.token) {
        await upsertPushSubscription(uid, res.token);
        onMessage('मोबाइल/ब्राउज़र पुश नोटिफिकेशन सक्रिय हो गया और FCM टोकन सेव किया गया।');
      } else {
        onMessage(res.errorMessage || 'Could not enable browser push.', true);
      }
    } catch (err) {
      onMessage(err instanceof Error ? err.message : 'Push registration failed.', true);
    } finally {
      setRegisteringPush(false);
    }
  };

  const handleTestPush = async () => {
    setTestingPush(true);
    try {
      const res = await sendTestPushAlert(pushSubscriptions);
      onMessage(res.message, !res.sent);
    } catch (err) {
      onMessage(err instanceof Error ? err.message : 'Test push failed.', true);
    } finally {
      setTestingPush(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 30-Minute Automatic Source Check Card */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              स्वचालित जांच समय-सारणी (30-Minute Background Schedule)
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              प्रत्येक 30 मिनट में सक्रिय RSS एवं API स्रोतों की जांच करके डुप्लीकेट से बचाता है।
            </p>
          </div>
          <button
            type="button"
            onClick={onRefreshAll}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#0b1f3b] hover:bg-blue-900 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'जांच चल रही है...' : 'अभी जांच चलाएं (Run Check Now)'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200">
          <label className="flex items-center gap-2.5 text-sm font-medium text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={autoCheckEnabled}
              onChange={(e) => setAutoCheckEnabled(e.target.checked)}
            />
            <span>Automatic 30-Min Check सक्रिय करें</span>
          </label>

          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-700 whitespace-nowrap">
              Check Interval (Minutes):
            </label>
            <input
              type="number"
              min={5}
              max={1440}
              value={checkIntervalMinutes}
              onChange={(e) => setCheckIntervalMinutes(Number(e.target.value) || 30)}
              className="w-24 px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-sm tabular-nums"
            />
          </div>
        </div>
      </div>

      {/* Mobile Chrome Browser Push Notification (FCM) Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Smartphone className="w-5 h-5 text-[#0b1f3b] mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Mobile Chrome &amp; Desktop Browser Push Notification (FCM)
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                नई भर्ती या सरकारी आदेश मिलने पर Admin के Mobile Chrome Browser में तुरंत अलर्ट भेजें।
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded text-xs font-semibold bg-slate-100 text-slate-800 border border-slate-200">
            Permission: <strong className="uppercase">{permission}</strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm font-medium text-slate-800 cursor-pointer mr-2">
            <input
              type="checkbox"
              checked={browserPushEnabled}
              onChange={(e) => setBrowserPushEnabled(e.target.checked)}
            />
            <span>Enable Push Notifications</span>
          </label>

          <button
            type="button"
            onClick={() => void handleEnablePush()}
            disabled={registeringPush}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#0b1f3b] text-white hover:bg-blue-900 cursor-pointer disabled:opacity-60"
          >
            <Bell className="w-3.5 h-3.5" />
            <span>
              {registeringPush ? 'Registering...' : 'Mobile/Browser Push सक्रिय करें'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void handleTestPush()}
            disabled={testingPush}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer disabled:opacity-60"
          >
            <Send className="w-3.5 h-3.5" />
            <span>
              {testingPush ? 'Sending...' : 'Test Push Notification'}
            </span>
          </button>
        </div>

        {(!fcmStatus?.vapidKeyConfigured || !fcmStatus?.serverAdminConfigured) && (
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900 space-y-1">
            {!fcmStatus?.vapidKeyConfigured && (
              <p>
                • <code>VITE_FIREBASE_VAPID_KEY</code> सेट नहीं है — Firebase Console → Cloud Messaging से Web Push Certificate key जोड़ें।
              </p>
            )}
            {!fcmStatus?.serverAdminConfigured && (
              <p>
                • सर्वर से FCM भेजने के लिए <code>FIREBASE_SERVICE_ACCOUNT_JSON</code> पर्यावरण चर (या Cloud Functions Deploy) आवश्यक है।
              </p>
            )}
          </div>
        )}

        <div className="space-y-2">
          <h4 className="text-xs font-semibold text-slate-700">
            Registered Mobile &amp; Desktop Devices ({pushSubscriptions.length})
          </h4>
          {pushSubscriptions.length === 0 ? (
            <p className="text-xs text-slate-500">अभी कोई डिवाइस पुश के लिए पंजीकृत नहीं है।</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {pushSubscriptions.map((sub) => (
                <div
                  key={sub.id}
                  className="border border-slate-200 rounded-lg px-3 py-2 flex items-center justify-between text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-900">
                      {sub.deviceLabel || 'Device'} ({sub.browserName || 'Chrome'})
                    </p>
                    <p className="text-slate-500 truncate max-w-[200px]">
                      Token: ...{sub.token.slice(-14)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void togglePushSubscriptionActive(sub, !sub.isActive)}
                    className={`px-2 py-0.5 rounded font-semibold cursor-pointer ${
                      sub.isActive
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border border-slate-200'
                    }`}
                  >
                    {sub.isActive ? 'Active' : 'Paused'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Gmail SMTP Settings */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Mail className="w-5 h-5 text-[#0b1f3b] mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">Gmail Notification Alerts</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Server-side SMTP email alerts (no secrets stored in frontend).
              </p>
            </div>
          </div>
          <span
            className={`px-2.5 py-1 rounded text-xs font-semibold ${
              emailStatus?.configured
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-amber-50 text-amber-800 border border-amber-200'
            }`}
          >
            {emailStatus?.configured
              ? `SMTP Active (${emailStatus.senderMasked})`
              : 'SMTP Credentials Not Set'}
          </span>
        </div>

        {!emailStatus?.configured && (
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">
                AI Studio के <strong>Settings → Secrets</strong> में <code>GMAIL_USER</code> (आपका Gmail) और{' '}
                <code>GMAIL_APP_PASSWORD</code> (Google Account → Security → App Passwords से बना 16-अक्षरों का पासवर्ड) जोड़ें।
              </p>
              <p className="text-amber-800">
                सुरक्षा कारणों से पासवर्ड केवल सर्वर Environment Secrets में सुरक्षित रहते हैं।
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2.5">
            <label className="flex items-center gap-2 text-sm font-medium text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={gmailAlertsEnabled}
                onChange={(e) => setGmailAlertsEnabled(e.target.checked)}
              />
              <span>Gmail Alerts सक्रिय करें</span>
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={errorAlertsEnabled}
                onChange={(e) => setErrorAlertsEnabled(e.target.checked)}
              />
              <span>Source Failure पर Email Alert भेजें</span>
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={dailySummaryEnabled}
                onChange={(e) => setDailySummaryEnabled(e.target.checked)}
              />
              <span>Daily Summary Digest</span>
            </label>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              Recipient Gmail Address
            </label>
            <div className="flex gap-2">
              <input
                type="email"
                value={gmailRecipient}
                onChange={(e) => setGmailRecipient(e.target.value)}
                placeholder="admin@gmail.com"
                className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
              <button
                type="button"
                onClick={() => void handleTestEmail()}
                disabled={testingEmail}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 cursor-pointer disabled:opacity-60"
              >
                {testingEmail ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>Test Email</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Category & State Selection */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              Category-wise Alerts ({ALL_INDIA_NOTIFICATION_CATEGORIES.length})
            </h3>
            <button
              type="button"
              onClick={() =>
                setEnabledCategories(ALL_INDIA_NOTIFICATION_CATEGORIES.map((c) => c.name))
              }
              className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
            >
              Select All
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
            {ALL_INDIA_NOTIFICATION_CATEGORIES.map((cat) => (
              <label
                key={cat.name}
                className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={enabledCategories.includes(cat.name)}
                  onChange={() => toggleCategory(cat.name)}
                />
                <span>{cat.name}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              States &amp; Union Territories ({enabledStates.length} selected)
            </h3>
            <button
              type="button"
              onClick={() => setEnabledStates(INDIA_STATES_AND_UTS)}
              className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
            >
              Select All India (37)
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5 max-h-60 overflow-y-auto pr-1">
            {INDIA_STATES_AND_UTS.map((st) => (
              <label key={st} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enabledStates.includes(st)}
                  onChange={() => toggleState(st)}
                />
                <span className="truncate">{st}</span>
              </label>
            ))}
          </div>
        </div>
      </div>

      {/* Save Button */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-[#0b1f3b] hover:bg-blue-900 text-white cursor-pointer disabled:opacity-60"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          <span>सेटिंग्स सुरक्षित करें (Save Settings)</span>
        </button>
      </div>
    </div>
  );
}
