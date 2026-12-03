import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  BellRing,
  CheckCircle2,
  Database,
  Edit3,
  ExternalLink,
  FileText,
  Filter,
  History,
  Plus,
  RefreshCw,
  Settings,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import {
  ALL_INDIA_NOTIFICATION_CATEGORIES,
  INDIA_STATES_AND_UTS,
} from '../../../data/indiaData';
import { subscribeAllCategoriesAdmin } from '../../../services/firestoreService';
import { subscribeForegroundFcmMessages } from '../../../services/fcmService';
import {
  createManualGovernmentNotification,
  deleteGovernmentNotification,
  ensureNotificationCenterBootstrap,
  refreshAllGovernmentSources,
  subscribeAdminAuditLogs,
  subscribeEmailLogs,
  subscribeGovernmentNotifications,
  subscribeGovernmentSources,
  subscribeNotificationLogs,
  subscribeNotificationSettings,
  subscribePushSubscriptions,
  updateGovernmentNotification,
} from '../../../services/notificationCenterService';
import type {
  AdminAuditLog,
  Category,
  EmailLog,
  GovLevel,
  GovernmentNotification,
  GovernmentSource,
  NotificationLog,
  NotificationSetting,
  PushSubscription,
} from '../../../types/portal';
import { DirectCreatePostModal } from './DirectCreatePostModal';
import { LogsTab } from './LogsTab';
import { NotificationSettingsTab } from './NotificationSettingsTab';
import { SourceManagerTab } from './SourceManagerTab';

type CenterTab = 'pending' | 'approved' | 'rejected' | 'logs' | 'sources' | 'settings';
const VALID_TABS: CenterTab[] = ['pending', 'approved', 'rejected', 'logs', 'sources', 'settings'];

export function NotificationCenterPage() {
  const { user, role } = useAuth();
  const uid = user?.uid || '';
  const adminEmail = user?.email || '';
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab') as CenterTab | null;

  const [activeTab, setActiveTabState] = useState<CenterTab>(
    tabParam && VALID_TABS.includes(tabParam) ? tabParam : 'pending'
  );

  useEffect(() => {
    if (tabParam && VALID_TABS.includes(tabParam) && tabParam !== activeTab) {
      setActiveTabState(tabParam);
    } else if (!tabParam && (activeTab === 'sources' || activeTab === 'logs' || activeTab === 'settings')) {
      setActiveTabState('pending');
    }
  }, [tabParam, activeTab]);

  const setActiveTab = (next: CenterTab) => {
    setActiveTabState(next);
    if (next === 'pending') {
      setSearchParams({}, { replace: true });
    } else {
      setSearchParams({ tab: next }, { replace: true });
    }
  };

  const [sources, setSources] = useState<GovernmentSource[]>([]);
  const [notifications, setNotifications] = useState<GovernmentNotification[]>([]);
  const [sourceLogs, setSourceLogs] = useState<NotificationLog[]>([]);
  const [emailLogs, setEmailLogs] = useState<EmailLog[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [settings, setSettings] = useState<NotificationSetting | null>(null);
  const [pushSubs, setPushSubs] = useState<PushSubscription[]>([]);
  const [publicCategories, setPublicCategories] = useState<Category[]>([]);

  const [bootstrapped, setBootstrapped] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [banner, setBanner] = useState<{ text: string; isError: boolean } | null>(null);
  const [foregroundAlert, setForegroundAlert] = useState<{ title: string; body: string } | null>(
    null
  );

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState('ALL');
  const [filterDept, setFilterDept] = useState('ALL');
  const [filterState, setFilterState] = useState('ALL');
  const [filterDate, setFilterDate] = useState('');

  // Modals
  const [createPostModal, setCreatePostModal] = useState<{
    item: GovernmentNotification;
    initialPreview: boolean;
  } | null>(null);
  const [editItem, setEditItem] = useState<GovernmentNotification | null>(null);
  const [manualModalOpen, setManualModalOpen] = useState(false);

  // Manual / Edit Notification Form
  const [formTitle, setFormTitle] = useState('');
  const [formDept, setFormDept] = useState('');
  const [formGovLevel, setFormGovLevel] = useState<GovLevel>('Central');
  const [formState, setFormState] = useState('All India');
  const [formCategory, setFormCategory] = useState(ALL_INDIA_NOTIFICATION_CATEGORIES[0].name);
  const [formSourceUrl, setFormSourceUrl] = useState('');
  const [formPdfUrl, setFormPdfUrl] = useState('');
  const [formApplyUrl, setFormApplyUrl] = useState('');
  const [formPublishDate, setFormPublishDate] = useState('');
  const [formImportantDates, setFormImportantDates] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formSaving, setFormSaving] = useState(false);

  const showMessage = useCallback((text: string, isError = false) => {
    setBanner({ text, isError });
  }, []);

  useEffect(() => {
    if (!uid || !adminEmail) return;
    void ensureNotificationCenterBootstrap(uid, adminEmail, role || 'admin')
      .then(() => setBootstrapped(true))
      .catch((err) => showMessage(err instanceof Error ? err.message : 'Bootstrap error', true));
  }, [uid, adminEmail, role, showMessage]);

  useEffect(() => {
    const unsubs = [
      subscribeGovernmentSources(setSources),
      subscribeGovernmentNotifications(setNotifications),
      subscribeNotificationLogs(setSourceLogs),
      subscribeEmailLogs(setEmailLogs),
      subscribeAdminAuditLogs(setAuditLogs),
      subscribeNotificationSettings(setSettings),
      subscribePushSubscriptions(setPushSubs),
      subscribeAllCategoriesAdmin(setPublicCategories),
    ];
    return () => {
      unsubs.forEach((u) => u());
    };
  }, []);

  useEffect(() => {
    let cleanup: () => void = () => undefined;
    void subscribeForegroundFcmMessages((title, body) => {
      setForegroundAlert({ title, body });
    }).then((fn) => {
      cleanup = fn;
    });
    return () => cleanup();
  }, []);

  const stateRef = useRef({
    sources,
    notifications,
    settings,
    pushSubs,
    refreshing,
    bootstrapped,
  });
  stateRef.current = { sources, notifications, settings, pushSubs, refreshing, bootstrapped };

  const handleRefreshAll = useCallback(
    async (triggeredBy = 'manual') => {
      if (!uid || !adminEmail) return;
      if (stateRef.current.refreshing) return;
      setRefreshing(true);
      try {
        const res = await refreshAllGovernmentSources(
          uid,
          adminEmail,
          stateRef.current.sources,
          stateRef.current.notifications,
          stateRef.current.settings,
          stateRef.current.pushSubs,
          triggeredBy
        );
        showMessage(
          `जांच पूर्ण: ${res.checkedCount} स्रोतों की जांच हुई · ${res.newAddedCount} नई सूचनाएं · ${res.duplicatesSkipped} डुप्लीकेट छोड़ी गईं · ${res.errorCount} त्रुटि।`
        );
      } catch (err) {
        showMessage(err instanceof Error ? err.message : 'Source refresh failed.', true);
      } finally {
        setRefreshing(false);
      }
    },
    [uid, adminEmail, showMessage]
  );

  // Automatic 30-minute background interval while Admin panel is open
  useEffect(() => {
    if (!uid || !settings?.autoCheckEnabled) return;
    const intervalMins = Math.max(5, settings.checkIntervalMinutes || 30);
    const timer = setInterval(() => {
      if (stateRef.current.bootstrapped && stateRef.current.sources.length > 0) {
        void handleRefreshAll('auto_30min');
      }
    }, intervalMins * 60 * 1000);
    return () => clearInterval(timer);
  }, [uid, settings?.autoCheckEnabled, settings?.checkIntervalMinutes, handleRefreshAll]);

  // Real Firebase Statistics (7 Cards — Zero Fake Numbers)
  const stats = useMemo(() => {
    const monitoredSourcesCount = sources.filter((s) => s.isEnabled).length;

    let latestCheckIso = sourceLogs[0]?.checkedAt || '';
    for (const s of sources) {
      if (s.lastCheckedAt && (!latestCheckIso || s.lastCheckedAt > latestCheckIso)) {
        latestCheckIso = s.lastCheckedAt;
      }
    }
    const lastCheckFormatted = latestCheckIso
      ? new Date(latestCheckIso).toLocaleString('en-IN', {
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        })
      : 'अभी जांच नहीं हुई';

    const newlyFoundCount = notifications.filter((n) => n.status === 'new').length;
    const pendingApprovalCount = notifications.filter(
      (n) => n.status === 'new' || n.status === 'reviewed'
    ).length;
    const publishedCount = notifications.filter(
      (n) => n.status === 'published' || n.status === 'approved'
    ).length;
    const failedOrManualCount = sources.filter(
      (s) =>
        s.connectionStatus === 'error' ||
        s.connectionStatus === 'failed' ||
        s.connectionStatus === 'blocked' ||
        s.connectionStatus === 'unsupported' ||
        s.connectionStatus === 'needs_config' ||
        s.sourceType === 'manual'
    ).length;
    const duplicatesSkippedCount = sourceLogs.reduce(
      (acc, l) => acc + (l.duplicatesSkipped || 0),
      0
    );

    return {
      monitoredSourcesCount,
      lastCheckFormatted,
      newlyFoundCount,
      pendingApprovalCount,
      publishedCount,
      failedOrManualCount,
      duplicatesSkippedCount,
    };
  }, [sources, notifications, sourceLogs]);

  const tabCounts = useMemo(() => {
    const pending = notifications.filter(
      (n) => n.status === 'new' || n.status === 'reviewed'
    ).length;
    const approved = notifications.filter(
      (n) => n.status === 'approved' || n.status === 'published'
    ).length;
    const rejected = notifications.filter((n) => n.status === 'rejected').length;
    return { pending, approved, rejected };
  }, [notifications]);

  const departmentOptions = useMemo(() => {
    const set = new Set<string>();
    sources.forEach((s) => set.add(s.departmentName));
    notifications.forEach((n) => set.add(n.department));
    return Array.from(set).sort();
  }, [sources, notifications]);

  const filteredList = useMemo(() => {
    return notifications.filter((n) => {
      if (activeTab === 'pending' && n.status !== 'new' && n.status !== 'reviewed') return false;
      if (activeTab === 'approved' && n.status !== 'approved' && n.status !== 'published')
        return false;
      if (activeTab === 'rejected' && n.status !== 'rejected') return false;

      if (filterCategory !== 'ALL' && n.category !== filterCategory) return false;
      if (filterDept !== 'ALL' && n.department !== filterDept) return false;
      if (filterState !== 'ALL' && n.state !== filterState) return false;
      if (filterDate) {
        const pd = (n.publishDate || n.detectedAt || '').slice(0, 10);
        if (pd !== filterDate) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const match =
          n.title.toLowerCase().includes(q) ||
          n.department.toLowerCase().includes(q) ||
          n.state.toLowerCase().includes(q) ||
          (n.description || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [
    notifications,
    activeTab,
    filterCategory,
    filterDept,
    filterState,
    filterDate,
    searchQuery,
  ]);

  const resetFilters = () => {
    setSearchQuery('');
    setFilterCategory('ALL');
    setFilterDept('ALL');
    setFilterState('ALL');
    setFilterDate('');
  };

  const openManualAdd = () => {
    setEditItem(null);
    setFormTitle('');
    setFormDept('');
    setFormGovLevel('Central');
    setFormState('All India');
    setFormCategory(ALL_INDIA_NOTIFICATION_CATEGORIES[0].name);
    setFormSourceUrl('');
    setFormPdfUrl('');
    setFormApplyUrl('');
    setFormPublishDate(new Date().toISOString().split('T')[0]);
    setFormImportantDates('');
    setFormDescription('');
    setManualModalOpen(true);
  };

  const handleSaveManualOrEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || !formDept.trim() || !formSourceUrl.trim().startsWith('http')) {
      showMessage('शीर्षक, विभाग और मान्य आधिकारिक URL (http/https) आवश्यक हैं।', true);
      return;
    }
    setFormSaving(true);
    try {
      if (editItem) {
        await updateGovernmentNotification(uid, adminEmail, editItem, {
          title: formTitle,
          department: formDept,
          govLevel: formGovLevel,
          state: formState,
          category: formCategory,
          sourceUrl: formSourceUrl,
          pdfUrl: formPdfUrl,
          applyUrl: formApplyUrl,
          publishDate: formPublishDate,
          importantDates: formImportantDates,
          description: formDescription,
        });
        showMessage('सूचना सफलतापूर्वक अपडेट की गई।');
      } else {
        await createManualGovernmentNotification(uid, adminEmail, {
          title: formTitle,
          department: formDept,
          govLevel: formGovLevel,
          state: formState,
          category: formCategory,
          sourceUrl: formSourceUrl,
          pdfUrl: formPdfUrl,
          applyUrl: formApplyUrl,
          publishDate: formPublishDate,
          importantDates: formImportantDates,
          description: formDescription,
        });
        showMessage('सत्यापित आधिकारिक सूचना लंबित (Pending) सूची में जोड़ी गई।');
      }
      setManualModalOpen(false);
    } catch (err) {
      showMessage(err instanceof Error ? err.message : 'Save failed.', true);
    } finally {
      setFormSaving(false);
    }
  };

  const handleReject = async (item: GovernmentNotification) => {
    try {
      await updateGovernmentNotification(uid, adminEmail, item, { status: 'rejected' });
      showMessage(`सूचना अस्वीकृत की गई: ${item.title.slice(0, 60)}`);
    } catch (err) {
      showMessage(err instanceof Error ? err.message : 'Reject failed.', true);
    }
  };

  const handleDelete = async (item: GovernmentNotification) => {
    try {
      await deleteGovernmentNotification(uid, adminEmail, item);
      showMessage('सूचना डेटाबेस से हटाई गई।');
    } catch (err) {
      showMessage(err instanceof Error ? err.message : 'Delete failed.', true);
    }
  };

  return (
    <div className="space-y-5">
      {/* Section Heading & Primary Check Button */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">
            Government Live Alerts &amp; स्वचालित सरकारी सूचना प्रणाली
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            प्रत्येक 30 मिनट में आधिकारिक RSS, JSON API, XML Sitemap एवं सरकारी पोर्टल की लाइव जांच। नई सूचनाएं बिना एडमिन स्वीकृति के प्रकाशित नहीं होंगी।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={openManualAdd}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>आधिकारिक सूचना जोड़ें</span>
          </button>

          <button
            type="button"
            onClick={() => void handleRefreshAll('manual')}
            disabled={refreshing}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold text-white bg-[#0b1f3b] hover:bg-blue-900 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            <span>
              {refreshing ? 'जांच चल रही है...' : 'अभी जांच चलाएं (Run Check Now)'}
            </span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-medium flex items-center justify-between gap-3 border ${
            banner.isError
              ? 'bg-red-50 text-red-900 border-red-200'
              : 'bg-emerald-50 text-emerald-900 border-emerald-200'
          }`}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="p-1 hover:opacity-70 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Foreground Mobile/Desktop FCM Notification Banner */}
      {foregroundAlert && (
        <div className="bg-[#0b1f3b] text-white rounded-xl px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <BellRing className="w-4 h-4 text-amber-300 shrink-0" />
            <div className="text-xs">
              <strong className="block">{foregroundAlert.title}</strong>
              <span className="text-blue-100">{foregroundAlert.body}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setForegroundAlert(null)}
            className="p-1 text-blue-200 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 7 Light Grey Statistics Cards (Real Firestore Data) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
          <p className="text-[11px] font-semibold text-slate-500">1. मॉनिटर स्रोत</p>
          <p className="text-xl font-bold text-slate-900 tabular-nums mt-1">
            {stats.monitoredSourcesCount}
          </p>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
          <p className="text-[11px] font-semibold text-slate-500">2. अंतिम जांच समय</p>
          <p className="text-xs font-bold text-[#0b1f3b] tabular-nums mt-1.5 leading-snug">
            {stats.lastCheckFormatted}
          </p>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
          <p className="text-[11px] font-semibold text-slate-500">3. नई खोजी गई सूचनाएं</p>
          <p className="text-xl font-bold text-blue-700 tabular-nums mt-1">
            {stats.newlyFoundCount}
          </p>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
          <p className="text-[11px] font-semibold text-slate-500">4. लंबित स्वीकृति</p>
          <p className="text-xl font-bold text-amber-600 tabular-nums mt-1">
            {stats.pendingApprovalCount}
          </p>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
          <p className="text-[11px] font-semibold text-slate-500">5. प्रकाशित सूचनाएं</p>
          <p className="text-xl font-bold text-emerald-700 tabular-nums mt-1">
            {stats.publishedCount}
          </p>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
          <p className="text-[11px] font-semibold text-slate-500">6. असफल / मैनुअल स्रोत</p>
          <p className="text-xl font-bold text-red-700 tabular-nums mt-1">
            {stats.failedOrManualCount}
          </p>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 col-span-2 sm:col-span-1">
          <p className="text-[11px] font-semibold text-slate-500">7. डुप्लीकेट छोड़ी गई</p>
          <p className="text-xl font-bold text-slate-700 tabular-nums mt-1">
            {stats.duplicatesSkippedCount}
          </p>
        </div>
      </div>

      {/* Horizontal Notification Management & Monitoring Tabs */}
      <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('pending')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            activeTab === 'pending'
              ? 'bg-white text-amber-700 shadow-sm'
              : 'text-slate-700 hover:text-slate-900'
          }`}
        >
          <Bell className="w-3.5 h-3.5" />
          <span>लंबित (Pending) · {tabCounts.pending}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('approved')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            activeTab === 'approved'
              ? 'bg-white text-emerald-700 shadow-sm'
              : 'text-slate-700 hover:text-slate-900'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>स्वीकृत (Approved) · {tabCounts.approved}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('rejected')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            activeTab === 'rejected'
              ? 'bg-white text-red-700 shadow-sm'
              : 'text-slate-700 hover:text-slate-900'
          }`}
        >
          <XCircle className="w-3.5 h-3.5" />
          <span>अस्वीकृत (Rejected) · {tabCounts.rejected}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('logs')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            activeTab === 'logs'
              ? 'bg-white text-[#0b1f3b] shadow-sm'
              : 'text-slate-700 hover:text-slate-900'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>Monitoring Logs &amp; Email Alerts</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('sources')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            activeTab === 'sources'
              ? 'bg-white text-[#0b1f3b] shadow-sm'
              : 'text-slate-700 hover:text-slate-900'
          }`}
        >
          <Database className="w-3.5 h-3.5" />
          <span>All India Sources ({sources.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            activeTab === 'settings'
              ? 'bg-white text-[#0b1f3b] shadow-sm'
              : 'text-slate-700 hover:text-slate-900'
          }`}
        >
          <Settings className="w-3.5 h-3.5" />
          <span>Push Notification &amp; Schedule</span>
        </button>
      </div>

      {/* INBOX VIEWS: PENDING / APPROVED / REJECTED */}
      {(activeTab === 'pending' || activeTab === 'approved' || activeTab === 'rejected') && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Filter className="w-3.5 h-3.5 text-[#0b1f3b]" />
                <span>खोज एवं फ़िल्टर (All India Filters)</span>
              </div>
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
              >
                फ़िल्टर रीसेट करें
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, department, keyword..."
                className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
              />

              <select
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
              >
                <option value="ALL">सभी श्रेणियां (All Categories)</option>
                {ALL_INDIA_NOTIFICATION_CATEGORIES.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>

              <select
                value={filterDept}
                onChange={(e) => setFilterDept(e.target.value)}
                className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
              >
                <option value="ALL">सभी विभाग (All Departments)</option>
                {departmentOptions.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>

              <select
                value={filterState}
                onChange={(e) => setFilterState(e.target.value)}
                className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
              >
                <option value="ALL">सभी राज्य / केंद्र शासित प्रदेश</option>
                {INDIA_STATES_AND_UTS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>

              <input
                type="date"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs tabular-nums"
              />
            </div>
          </div>

          {/* Scrollable Notification List */}
          <div className="max-h-[680px] overflow-y-auto space-y-3 pr-1">
            {filteredList.length === 0 ? (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-10 text-center space-y-2.5">
                <AlertTriangle className="w-7 h-7 text-slate-400 mx-auto" />
                <p className="text-sm font-bold text-slate-900">
                  इस श्रेणी में कोई सूचना उपलब्ध नहीं है
                </p>
                <p className="text-xs text-slate-600 max-w-md mx-auto">
                  नवीनतम आधिकारिक अपडेट लाने के लिए ऊपर &ldquo;अभी जांच चलाएं (Run Check Now)&rdquo; पर क्लिक करें या &ldquo;आधिकारिक सूचना जोड़ें&rdquo; का उपयोग करें।
                </p>
              </div>
            ) : (
              filteredList.map((item) => {
                const isPending = item.status === 'new' || item.status === 'reviewed';
                const isApproved = item.status === 'approved' || item.status === 'published';

                return (
                  <div
                    key={item.id}
                    className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 hover:border-slate-300 transition-colors"
                  >
                    {/* Left Content */}
                    <div className="space-y-1.5 min-w-0 flex-1">
                      {/* Clean Metadata Line (Orange Pending / Green Approved / Red Rejected) */}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                        <span
                          className={`font-bold ${
                            isPending
                              ? 'text-amber-600'
                              : isApproved
                              ? 'text-emerald-700'
                              : 'text-red-700'
                          }`}
                        >
                          {item.status === 'published'
                            ? 'प्रकाशित (Published)'
                            : item.status === 'approved'
                            ? 'स्वीकृत (Approved)'
                            : item.status === 'rejected'
                            ? 'अस्वीकृत (Rejected)'
                            : 'लंबित (Pending)'}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-semibold text-[#0b1f3b]">{item.category}</span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-slate-700 font-medium">{item.department}</span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-slate-600">
                          {item.govLevel} ({item.state})
                        </span>
                        {item.verificationMethod && (
                          <>
                            <span className="text-slate-300" aria-hidden="true">
                              ·
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold uppercase text-[10px]">
                              {item.verificationMethod === 'html' ? 'PORTAL' : item.verificationMethod}
                            </span>
                          </>
                        )}
                      </div>

                      <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
                        {item.title}
                      </h3>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                        <span>
                          <strong>Official Source:</strong> {item.department}
                        </span>
                        <span className="tabular-nums">
                          <strong>Publish Date:</strong>{' '}
                          {item.publishDate
                            ? item.publishDate.slice(0, 16)
                            : item.detectedAt?.slice(0, 10) || '—'}
                        </span>
                      </div>

                      {/* Blue Official Links */}
                      <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-semibold">
                        <a
                          href={item.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-blue-700 hover:underline"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Official Website Link</span>
                        </a>

                        {item.pdfUrl && (
                          <a
                            href={item.pdfUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-blue-700 hover:underline"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>Original PDF Link</span>
                          </a>
                        )}

                        {item.createdPostId && (
                          <Link
                            to={`/post/${item.createdPostId}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-emerald-700 hover:underline"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>लाइव पोस्ट देखें</span>
                          </Link>
                        )}
                      </div>
                    </div>

                    {/* Right Side 3 Primary Buttons */}
                    <div className="flex flex-wrap lg:flex-col items-stretch sm:items-center lg:items-stretch gap-2 shrink-0 lg:w-52">
                      <button
                        type="button"
                        onClick={() =>
                          setCreatePostModal({ item, initialPreview: false })
                        }
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-900 border border-slate-300 whitespace-nowrap cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Preview व संपादन</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setCreatePostModal({ item, initialPreview: true })
                        }
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white whitespace-nowrap cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>स्वीकृत व प्रकाशित</span>
                      </button>

                      {item.status !== 'rejected' ? (
                        <button
                          type="button"
                          onClick={() => void handleReject(item)}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-red-600 hover:bg-red-700 text-white whitespace-nowrap cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>अस्वीकार</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleDelete(item)}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-red-600 hover:bg-red-700 text-white whitespace-nowrap cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>हटाएं (Delete)</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB: MONITORING LOGS & EMAIL ALERTS */}
      {activeTab === 'logs' && (
        <LogsTab
          sourceLogs={sourceLogs}
          emailLogs={emailLogs}
          auditLogs={auditLogs}
          settings={settings}
          uid={uid}
          adminEmail={adminEmail}
          onMessage={showMessage}
        />
      )}

      {/* TAB: ALL INDIA GOVERNMENT SOURCES */}
      {activeTab === 'sources' && (
        <SourceManagerTab
          sources={sources}
          notifications={notifications}
          uid={uid}
          adminEmail={adminEmail}
          onMessage={showMessage}
        />
      )}

      {/* TAB: PUSH NOTIFICATION & 30-MIN SCHEDULE SETTINGS */}
      {activeTab === 'settings' && (
        <NotificationSettingsTab
          settings={settings}
          pushSubscriptions={pushSubs}
          uid={uid}
          adminEmail={adminEmail}
          refreshing={refreshing}
          onRefreshAll={() => void handleRefreshAll('manual')}
          onMessage={showMessage}
        />
      )}

      {/* DIRECT POST CREATION & PREVIEW MODAL */}
      {createPostModal && (
        <DirectCreatePostModal
          notification={createPostModal.item}
          categories={publicCategories}
          uid={uid}
          adminEmail={adminEmail}
          initialPreview={createPostModal.initialPreview}
          onClose={() => setCreatePostModal(null)}
          onSuccess={(msg) => {
            setCreatePostModal(null);
            showMessage(msg);
          }}
        />
      )}

      {/* MANUAL OFFICIAL NOTICE MODAL */}
      {manualModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/65 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl overflow-hidden">
            <div className="px-5 py-4 bg-[#0b1f3b] text-white flex items-center justify-between">
              <h3 className="text-sm font-bold">
                आधिकारिक सरकारी सूचना दर्ज करें (Verified Official Notice)
              </h3>
              <button
                type="button"
                onClick={() => setManualModalOpen(false)}
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={handleSaveManualOrEdit}
              className="p-5 space-y-3.5 max-h-[82vh] overflow-y-auto"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Notification Title *
                </label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Department Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={formDept}
                    onChange={(e) => setFormDept(e.target.value)}
                    placeholder="e.g. MPESB / UPSC / SSC"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Category
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    {ALL_INDIA_NOTIFICATION_CATEGORIES.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Level
                  </label>
                  <select
                    value={formGovLevel}
                    onChange={(e) => setFormGovLevel(e.target.value as GovLevel)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    <option value="Central">Central Govt</option>
                    <option value="State">State Govt</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    State / UT
                  </label>
                  <select
                    value={formState}
                    onChange={(e) => setFormState(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    {INDIA_STATES_AND_UTS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Publish Date
                  </label>
                  <input
                    type="date"
                    value={formPublishDate}
                    onChange={(e) => setFormPublishDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Official Website URL *
                </label>
                <input
                  type="url"
                  required
                  value={formSourceUrl}
                  onChange={(e) => setFormSourceUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Official PDF URL
                  </label>
                  <input
                    type="url"
                    value={formPdfUrl}
                    onChange={(e) => setFormPdfUrl(e.target.value)}
                    placeholder="https://.../notice.pdf"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Application Link
                  </label>
                  <input
                    type="url"
                    value={formApplyUrl}
                    onChange={(e) => setFormApplyUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Important Dates
                </label>
                <input
                  type="text"
                  value={formImportantDates}
                  onChange={(e) => setFormImportantDates(e.target.value)}
                  placeholder="Only verified dates from official PDF"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Verified Official Description
                </label>
                <textarea
                  rows={3}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setManualModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold border border-slate-300 text-slate-700 cursor-pointer"
                >
                  रद्द करें
                </button>
                <button
                  type="submit"
                  disabled={formSaving}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#0b1f3b] text-white hover:bg-blue-900 cursor-pointer disabled:opacity-60"
                >
                  {formSaving ? 'Saving...' : 'लंबित सूची में जोड़ें'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
