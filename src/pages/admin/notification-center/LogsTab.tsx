import React, { useEffect, useState } from 'react';
import { Loader2, Mail, Save, Send } from 'lucide-react';
import { ALL_INDIA_NOTIFICATION_CATEGORIES, INDIA_STATES_AND_UTS } from '../../../data/indiaData';
import {
  saveNotificationSettings,
  sendTestGmailAlert,
} from '../../../services/notificationCenterService';
import type {
  AdminAuditLog,
  EmailLog,
  NotificationLog,
  NotificationSetting,
} from '../../../types/portal';

interface LogsTabProps {
  sourceLogs: NotificationLog[];
  emailLogs: EmailLog[];
  auditLogs: AdminAuditLog[];
  settings: NotificationSetting | null;
  uid: string;
  adminEmail: string;
  onMessage: (msg: string, isError?: boolean) => void;
}

const JOB_CATEGORIES = [
  'Central Government Jobs',
  'All State Government Jobs',
  'Railway Recruitment',
  'Banking Recruitment',
  'Police Recruitment',
  'Defence Recruitment',
  'Teaching Jobs',
];

const ORDER_CATEGORIES = [
  'Government Orders',
  'Department Notices',
  'Important Government Circulars',
  'Government Announcements',
  'School & College Updates',
  'University Notifications',
  'Scholarship Updates',
  'Education Department Notices',
];

const SCHEME_CATEGORIES = ['Government Schemes'];

export function LogsTab({
  sourceLogs,
  emailLogs,
  auditLogs,
  settings,
  uid,
  adminEmail,
  onMessage,
}: LogsTabProps) {
  const [subTab, setSubTab] = useState<'sources' | 'emails' | 'audit'>('sources');
  const [gmailEnabled, setGmailEnabled] = useState(false);
  const [gmailRecipient, setGmailRecipient] = useState(adminEmail);
  const [errorAlerts, setErrorAlerts] = useState(true);
  const [enabledCats, setEnabledCats] = useState<string[]>(
    ALL_INDIA_NOTIFICATION_CATEGORIES.map((c) => c.name)
  );
  const [smtpConfigured, setSmtpConfigured] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    if (settings) {
      setGmailEnabled(settings.gmailAlertsEnabled);
      setGmailRecipient(settings.gmailRecipient || adminEmail);
      setErrorAlerts(settings.errorAlertsEnabled ?? true);
      if (settings.enabledCategories?.length) {
        setEnabledCats(settings.enabledCategories);
      }
    }
  }, [settings, adminEmail]);

  useEffect(() => {
    fetch('/api/notifications/email-status')
      .then((r) => r.json())
      .then((d: { configured?: boolean }) => setSmtpConfigured(Boolean(d.configured)))
      .catch(() => undefined);
  }, []);

  const hasGroup = (group: string[]) => group.some((g) => enabledCats.includes(g));
  const toggleGroup = (group: string[]) => {
    const active = hasGroup(group);
    setEnabledCats((prev) =>
      active
        ? prev.filter((c) => !group.includes(c))
        : Array.from(new Set([...prev, ...group]))
    );
  };

  const handleSaveGmail = async () => {
    setSaving(true);
    try {
      await saveNotificationSettings(uid, adminEmail, {
        autoCheckEnabled: settings?.autoCheckEnabled ?? true,
        checkIntervalMinutes: settings?.checkIntervalMinutes || 30,
        gmailAlertsEnabled: gmailEnabled,
        gmailRecipient,
        dailySummaryEnabled: settings?.dailySummaryEnabled ?? false,
        errorAlertsEnabled: errorAlerts,
        browserPushEnabled: settings?.browserPushEnabled ?? true,
        enabledCategories: enabledCats,
        enabledStates: settings?.enabledStates || INDIA_STATES_AND_UTS,
      });
      onMessage('Gmail अलर्ट सेटिंग्स सुरक्षित कर ली गईं।');
    } catch (err) {
      onMessage(err instanceof Error ? err.message : 'Settings save failed', true);
    } finally {
      setSaving(false);
    }
  };

  const handleTestEmail = async () => {
    if (!gmailRecipient.trim()) {
      onMessage('कृपया मान्य Gmail पता दर्ज करें।', true);
      return;
    }
    setTesting(true);
    try {
      const res = await sendTestGmailAlert(uid, gmailRecipient.trim());
      onMessage(res.message, !res.sent);
    } catch (err) {
      onMessage(err instanceof Error ? err.message : 'Test email failed', true);
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Gmail Alerts Control Card */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <Mail className="w-5 h-5 text-[#0b1f3b]" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Gmail अलर्ट सेटिंग्स (Email Alerts)
              </h3>
              <p className="text-xs text-slate-600">
                नई भर्ती, सरकारी आदेश, योजना या सोर्स त्रुटि होने पर तुरंत ईमेल भेजें।
              </p>
            </div>
          </div>
          <span
            className={`text-xs font-semibold px-2.5 py-1 rounded-md border ${
              smtpConfigured
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}
          >
            {smtpConfigured ? 'SMTP Server Ready' : 'SMTP Secrets Pending'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2.5">
            <label className="block text-xs font-semibold text-slate-700">
              Admin Gmail Address
            </label>
            <div className="flex gap-2">
              <input
                type="email"
                value={gmailRecipient}
                onChange={(e) => setGmailRecipient(e.target.value)}
                placeholder="admin@gmail.com"
                className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
              />
              <button
                type="button"
                onClick={() => void handleTestEmail()}
                disabled={testing}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#0b1f3b] hover:bg-blue-900 text-white whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                {testing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>Test Email</span>
              </button>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={gmailEnabled}
                onChange={(e) => setGmailEnabled(e.target.checked)}
              />
              <span>Gmail Alerts Enable / Disable ({gmailEnabled ? 'ON' : 'OFF'})</span>
            </label>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-700">
              Category-wise Email Alert Triggers:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-700">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasGroup(JOB_CATEGORIES)}
                  onChange={() => toggleGroup(JOB_CATEGORIES)}
                />
                <span>नई भर्ती आने पर Email</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasGroup(ORDER_CATEGORIES)}
                  onChange={() => toggleGroup(ORDER_CATEGORIES)}
                />
                <span>नया सरकारी आदेश आने पर Email</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasGroup(SCHEME_CATEGORIES)}
                  onChange={() => toggleGroup(SCHEME_CATEGORIES)}
                />
                <span>नई योजना आने पर Email</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={errorAlerts}
                  onChange={(e) => setErrorAlerts(e.target.checked)}
                />
                <span>Source Failure पर Email</span>
              </label>
            </div>
            <div className="pt-1 flex justify-end">
              <button
                type="button"
                onClick={() => void handleSaveGmail()}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Gmail Settings Save करें'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Sub-Tabs for Logs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSubTab('sources')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
            subTab === 'sources'
              ? 'bg-[#0b1f3b] text-white'
              : 'bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100'
          }`}
        >
          Source Monitoring Logs ({sourceLogs.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('emails')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
            subTab === 'emails'
              ? 'bg-[#0b1f3b] text-white'
              : 'bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100'
          }`}
        >
          Gmail Delivery Logs ({emailLogs.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('audit')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
            subTab === 'audit'
              ? 'bg-[#0b1f3b] text-white'
              : 'bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100'
          }`}
        >
          Admin Security Audit ({auditLogs.length})
        </button>
      </div>

      {subTab === 'sources' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Source Name</th>
                  <th className="px-4 py-3 font-semibold">Last Checked</th>
                  <th className="px-4 py-3 font-semibold">Success / Failed</th>
                  <th className="px-4 py-3 font-semibold">New Notifications Found</th>
                  <th className="px-4 py-3 font-semibold">Duplicates Skipped</th>
                  <th className="px-4 py-3 font-semibold">Error Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sourceLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                      अभी तक कोई जांच लॉग दर्ज नहीं हुआ है। ऊपर &ldquo;अभी जांच चलाएं (Run Check Now)&rdquo; पर क्लिक करें।
                    </td>
                  </tr>
                ) : (
                  sourceLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-semibold text-slate-900">{log.sourceName}</td>
                      <td className="px-4 py-2.5 text-slate-600 tabular-nums">
                        {new Date(log.checkedAt).toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`font-semibold ${
                            log.status === 'success'
                              ? 'text-emerald-700'
                              : log.status === 'blocked'
                              ? 'text-rose-700'
                              : log.status === 'error'
                              ? 'text-red-700'
                              : log.status === 'unsupported'
                              ? 'text-amber-700'
                              : log.status === 'needs_config'
                              ? 'text-orange-700'
                              : 'text-slate-600'
                          }`}
                        >
                          {log.status === 'success'
                            ? 'Success'
                            : log.status === 'blocked'
                            ? 'Blocked / WAF'
                            : log.status === 'error'
                            ? 'Failed'
                            : log.status === 'unsupported'
                            ? 'Unsupported RSS/API'
                            : log.status === 'needs_config'
                            ? 'Needs Config'
                            : 'Manual Source'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-emerald-700 tabular-nums">
                        {log.newItemsAdded} (Found: {log.itemsFound})
                      </td>
                      <td className="px-4 py-2.5 text-slate-600 tabular-nums">
                        {log.duplicatesSkipped}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600 max-w-xs truncate">
                        {log.errorMessage || '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'emails' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Event Type</th>
                  <th className="px-4 py-3 font-semibold">Recipient</th>
                  <th className="px-4 py-3 font-semibold">Subject</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Sent At</th>
                  <th className="px-4 py-3 font-semibold">Error / Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {emailLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                      अभी तक कोई Gmail लॉग दर्ज नहीं है।
                    </td>
                  </tr>
                ) : (
                  emailLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-semibold text-slate-700">{log.eventType}</td>
                      <td className="px-4 py-2.5">{log.recipient}</td>
                      <td className="px-4 py-2.5 font-medium text-slate-900 max-w-xs truncate">
                        {log.subject}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`font-semibold ${
                            log.status === 'sent' ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {log.status === 'sent' ? 'Sent' : 'Failed'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-600 tabular-nums">
                        {new Date(log.sentAt).toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600 max-w-xs truncate">
                        {log.errorMessage || 'Delivered'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'audit' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Action</th>
                  <th className="px-4 py-3 font-semibold">Summary</th>
                  <th className="px-4 py-3 font-semibold">Admin Email</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-4 py-6 text-center text-slate-500">
                      No admin actions logged yet.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-semibold text-[#0b1f3b]">{log.action}</td>
                      <td className="px-4 py-2.5 text-slate-800">{log.summary}</td>
                      <td className="px-4 py-2.5 text-slate-500">{log.adminEmail}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
