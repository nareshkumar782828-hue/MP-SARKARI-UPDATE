import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Bell,
  Calendar,
  CheckCircle2,
  ExternalLink,
  Eye,
  FileEdit,
  FolderKanban,
  ListChecks,
  Mail,
  PlusCircle,
  RefreshCw,
  Search,
  Send,
  Settings,
  Smartphone,
  Trash2,
  TrendingUp,
  Users,
} from 'lucide-react';
import { ConfirmModal } from '../../components/admin/ConfirmModal';
import { useAuth } from '../../context/AuthContext';
import { INDIA_STATES_AND_UTS, ALL_INDIA_NOTIFICATION_CATEGORIES } from '../../data/indiaData';
import { PORTAL_THUMBNAILS } from '../../data/seedData';
import { registerAdminFcmDevice } from '../../services/fcmService';
import {
  deletePost,
  markContactMessageReviewed,
  subscribeAllCategoriesAdmin,
  subscribeAllPostsAdmin,
  subscribeContactMessagesAdmin,
  subscribeDailyTrafficAdmin,
  updatePost,
} from '../../services/firestoreService';
import {
  ensureNotificationCenterBootstrap,
  refreshAllGovernmentSources,
  saveNotificationSettings,
  sendTestGmailAlert,
  sendTestPushAlert,
  subscribeGovernmentNotifications,
  subscribeGovernmentSources,
  subscribeNotificationLogs,
  subscribeNotificationSettings,
  subscribePushSubscriptions,
  upsertPushSubscription,
} from '../../services/notificationCenterService';
import type {
  Category,
  ContactMessage,
  DailyTraffic,
  GovernmentNotification,
  GovernmentSource,
  NotificationLog,
  NotificationSetting,
  Post,
  PushSubscription,
} from '../../types/portal';
import { buildRealAnalyticsSummary, computeGrowthPercentage } from '../../utils/analytics';

const PAGE_SIZE = 6;

export function AdminDashboard() {
  const { user, adminProfile, role } = useAuth();

  // Real Firestore data
  const [posts, setPosts] = useState<Post[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [traffic, setTraffic] = useState<DailyTraffic[]>([]);
  const [inquiries, setInquiries] = useState<ContactMessage[]>([]);
  const [govSources, setGovSources] = useState<GovernmentSource[]>([]);
  const [govNotifications, setGovNotifications] = useState<GovernmentNotification[]>([]);
  const [sourceLogs, setSourceLogs] = useState<NotificationLog[]>([]);
  const [notifSettings, setNotifSettings] = useState<NotificationSetting | null>(null);
  const [pushSubs, setPushSubs] = useState<PushSubscription[]>([]);

  // Backend Connection Telemetry (Real status only)
  const [emailStatus, setEmailStatus] = useState<{
    configured: boolean;
    senderMasked: string | null;
  }>({ configured: false, senderMasked: null });
  const [fcmStatus, setFcmStatus] = useState<{
    serverAdminConfigured: boolean;
    vapidKeyConfigured: boolean;
  }>({ serverAdminConfigured: false, vapidKeyConfigured: false });

  // Traffic Graph & Table Controls
  const [trafficRange, setTrafficRange] = useState<'7d' | '30d'>('7d');
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);
  const [searchText, setSearchText] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [page, setPage] = useState(1);

  // Actions state
  const [checkingSources, setCheckingSources] = useState(false);
  const [savingToggle, setSavingToggle] = useState(false);
  const [sendingTestEmail, setSendingTestEmail] = useState(false);
  const [sendingTestPush, setSendingTestPush] = useState(false);
  const [registeringDevice, setRegisteringDevice] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Post | null>(null);
  const [deletingPost, setDeletingPost] = useState(false);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const showBanner = (type: 'ok' | 'err', text: string) => {
    setBanner({ type, text });
  };

  useEffect(() => {
    if (user?.uid && user?.email) {
      void ensureNotificationCenterBootstrap(user.uid, user.email, role || 'admin').catch(
        () => undefined
      );
    }
  }, [user?.uid, user?.email, role]);

  useEffect(() => {
    const unsubs = [
      subscribeDailyTrafficAdmin(setTraffic),
      subscribeAllPostsAdmin(setPosts),
      subscribeAllCategoriesAdmin(setCategories),
      subscribeContactMessagesAdmin(setInquiries),
      subscribeGovernmentSources(setGovSources),
      subscribeGovernmentNotifications(setGovNotifications),
      subscribeNotificationLogs(setSourceLogs),
      subscribeNotificationSettings(setNotifSettings),
      subscribePushSubscriptions(setPushSubs),
    ];

    fetch('/api/notifications/email-status')
      .then((r) => r.json())
      .then((d: { configured?: boolean; senderMasked?: string | null }) =>
        setEmailStatus({
          configured: Boolean(d.configured),
          senderMasked: d.senderMasked || null,
        })
      )
      .catch(() => undefined);

    fetch('/api/notifications/fcm-status')
      .then((r) => r.json())
      .then((d: { serverAdminConfigured?: boolean; vapidKeyConfigured?: boolean }) =>
        setFcmStatus({
          serverAdminConfigured: Boolean(d.serverAdminConfigured),
          vapidKeyConfigured: Boolean(d.vapidKeyConfigured),
        })
      )
      .catch(() => undefined);

    return () => {
      unsubs.forEach((u) => u());
    };
  }, []);

  const analytics = useMemo(
    () => buildRealAnalyticsSummary(traffic, posts, categories),
    [traffic, posts, categories]
  );

  // Filtered Posts for Recent Posts Table
  const filteredPosts = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return posts.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && p.categorySlug !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        (p.categoryNameHi || '').toLowerCase().includes(q) ||
        (p.categoryNameEn || '').toLowerCase().includes(q)
      );
    });
  }, [posts, searchText, categoryFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredPosts.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedPosts = filteredPosts.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [searchText, categoryFilter, statusFilter]);

  if (!adminProfile) return null;

  // 4 Analytics Cards
  const kpiCards = [
    {
      title: 'आज के Views (Last 24 Hours)',
      value: analytics.todayViews,
      prev: analytics.yesterdayViews,
      prevLabel: 'कल',
      icon: Eye,
      accent: 'text-blue-700 bg-blue-50 border-blue-200',
    },
    {
      title: 'पिछले 7 दिनों के Views',
      value: analytics.last7DaysViews,
      prev: analytics.prev7DaysViews,
      prevLabel: 'पिछले 7 दिन',
      icon: TrendingUp,
      accent: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    },
    {
      title: 'पिछले 30 दिनों के Views',
      value: analytics.last30DaysViews,
      prev: analytics.prev30DaysViews,
      prevLabel: 'पिछले 30 दिन',
      icon: Calendar,
      accent: 'text-amber-700 bg-amber-50 border-amber-200',
    },
    {
      title: 'Total Website Views',
      value: analytics.totalWebsiteViews,
      prev: null as number | null,
      prevLabel: `Unique Visitors: ${analytics.totalUniqueVisitors.toLocaleString('en-IN')}`,
      icon: Users,
      accent: 'text-[#0b1f3b] bg-slate-100 border-slate-300',
    },
  ];

  // Traffic Graph SVG calculations
  const activeSeries = trafficRange === '7d' ? analytics.dailySeries7 : analytics.dailySeries30;
  const maxViews = Math.max(4, ...activeSeries.map((d) => d.views));
  const chartW = 700;
  const chartH = 225;
  const padL = 40;
  const padR = 20;
  const padT = 18;
  const padB = 34;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const getX = (idx: number) =>
    activeSeries.length <= 1 ? padL : padL + (idx / (activeSeries.length - 1)) * plotW;
  const getY = (val: number) => padT + plotH - (val / maxViews) * plotH;

  const viewsPath = activeSeries
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(d.views).toFixed(1)}`)
    .join(' ');
  const visitorsPath = activeSeries
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(d.visitors).toFixed(1)}`)
    .join(' ');

  const topViewedPosts = analytics.topPosts.slice(0, 5);

  const quickActions = [
    {
      title: 'नई पोस्ट जोड़ें',
      subtitle: 'भर्ती, योजना या आदेश प्रकाशित करें',
      to: '/admin/add-post',
      icon: PlusCircle,
      tone: 'bg-blue-700 text-white',
    },
    {
      title: 'सभी पोस्ट प्रबंधक',
      subtitle: `${posts.length} कुल पोस्ट देखें`,
      to: '/admin/posts',
      icon: ListChecks,
      tone: 'bg-[#0b1f3b] text-white',
    },
    {
      title: 'Analytics देखें',
      subtitle: 'दैनिक, मासिक व श्रेणी-वार व्यू',
      to: '/admin/analytics',
      icon: BarChart3,
      tone: 'bg-emerald-700 text-white',
    },
    {
      title: 'वेबसाइट सेटिंग्स',
      subtitle: 'नाम, लोगो, संपर्क व SEO बदलें',
      to: '/admin/settings',
      icon: Settings,
      tone: 'bg-amber-500 text-[#0b1f3b]',
    },
    {
      title: 'कैटेगरी मैनेज करें',
      subtitle: `${categories.length} श्रेणियां प्रबंधित करें`,
      to: '/admin/categories',
      icon: FolderKanban,
      tone: 'bg-indigo-700 text-white',
    },
  ];

  // Handlers
  const handleConfirmDeletePost = async () => {
    if (!deleteTarget) return;
    setDeletingPost(true);
    try {
      await deletePost(deleteTarget.id, deleteTarget.thumbnail);
      showBanner('ok', `Post "${deleteTarget.title}" permanently deleted.`);
      setDeleteTarget(null);
    } catch (err) {
      showBanner('err', err instanceof Error ? err.message : 'Failed to delete post.');
    } finally {
      setDeletingPost(false);
    }
  };

  const handleRunCheckNow = async () => {
    const activeUid = user?.uid || adminProfile.uid;
    const activeEmail = user?.email || adminProfile.email;
    if (!activeEmail) return;
    setCheckingSources(true);
    setBanner(null);
    try {
      const res = await refreshAllGovernmentSources(
        activeUid,
        activeEmail,
        govSources,
        govNotifications,
        notifSettings,
        pushSubs,
        'dashboard_manual'
      );
      showBanner(
        'ok',
        `Source check complete: ${res.checkedCount} sources checked · ${res.newAddedCount} new notifications · ${res.duplicatesSkipped} duplicates skipped · ${res.errorCount} errors.`
      );
    } catch (err) {
      showBanner('err', err instanceof Error ? err.message : 'Failed to check official sources.');
    } finally {
      setCheckingSources(false);
    }
  };

  const handleToggleChannel = async (field: 'gmailAlertsEnabled' | 'browserPushEnabled') => {
    if (!user?.email) {
      showBanner('err', 'नोटिफिकेशन सेटिंग्स बदलने के लिए Firebase Auth सत्र सक्रिय होना आवश्यक है।');
      return;
    }
    setSavingToggle(true);
    try {
      const nextGmail =
        field === 'gmailAlertsEnabled'
          ? !(notifSettings?.gmailAlertsEnabled ?? false)
          : notifSettings?.gmailAlertsEnabled ?? false;
      const nextPush =
        field === 'browserPushEnabled'
          ? !(notifSettings?.browserPushEnabled ?? true)
          : notifSettings?.browserPushEnabled ?? true;

      await saveNotificationSettings(user.uid, user.email, {
        autoCheckEnabled: notifSettings?.autoCheckEnabled ?? true,
        checkIntervalMinutes: notifSettings?.checkIntervalMinutes || 30,
        gmailAlertsEnabled: nextGmail,
        gmailRecipient: notifSettings?.gmailRecipient || user.email,
        dailySummaryEnabled: notifSettings?.dailySummaryEnabled ?? false,
        errorAlertsEnabled: notifSettings?.errorAlertsEnabled ?? true,
        browserPushEnabled: nextPush,
        enabledCategories:
          notifSettings?.enabledCategories || ALL_INDIA_NOTIFICATION_CATEGORIES.map((c) => c.name),
        enabledStates: notifSettings?.enabledStates || INDIA_STATES_AND_UTS,
      });
      showBanner(
        'ok',
        `${field === 'gmailAlertsEnabled' ? 'Email Alerts' : 'Push Notification'} turned ${
          (field === 'gmailAlertsEnabled' ? nextGmail : nextPush) ? 'ON' : 'OFF'
        }.`
      );
    } catch (err) {
      showBanner('err', err instanceof Error ? err.message : 'Could not update setting.');
    } finally {
      setSavingToggle(false);
    }
  };

  const handleSendTestEmail = async () => {
    const activeUid = user?.uid || adminProfile.uid;
    const recipient = notifSettings?.gmailRecipient || user?.email || adminProfile.email;
    if (!recipient) {
      showBanner('err', 'No recipient Gmail address configured.');
      return;
    }
    setSendingTestEmail(true);
    try {
      const res = await sendTestGmailAlert(activeUid, recipient);
      showBanner(res.sent ? 'ok' : 'err', res.message);
    } catch (err) {
      showBanner('err', err instanceof Error ? err.message : 'Test email failed.');
    } finally {
      setSendingTestEmail(false);
    }
  };

  const handleRegisterAndTestPush = async () => {
    setSendingTestPush(true);
    try {
      const res = await sendTestPushAlert(pushSubs);
      showBanner(res.sent ? 'ok' : 'err', res.message);
    } catch (err) {
      showBanner('err', err instanceof Error ? err.message : 'Test push failed.');
    } finally {
      setSendingTestPush(false);
    }
  };

  const handleEnableBrowserDevice = async () => {
    if (!user) {
      showBanner('err', 'FCM डिवाइस रजिस्टर करने के लिए Firebase Auth सत्र सक्रिय होना आवश्यक है।');
      return;
    }
    setRegisteringDevice(true);
    try {
      const reg = await registerAdminFcmDevice();
      if (reg.ok && reg.token) {
        await upsertPushSubscription(user.uid, reg.token);
        showBanner('ok', 'Browser device registered for FCM Push Notifications.');
      } else {
        showBanner('err', reg.errorMessage || 'Could not enable browser push.');
      }
    } catch (err) {
      showBanner('err', err instanceof Error ? err.message : 'Push registration failed.');
    } finally {
      setRegisteringDevice(false);
    }
  };

  const emailActuallyWorking = emailStatus.configured;
  const activeDevicesCount = pushSubs.filter((s) => s.isActive).length;
  const pushActuallyWorking =
    fcmStatus.serverAdminConfigured && fcmStatus.vapidKeyConfigured && activeDevicesCount > 0;
  const recentNotifications = govNotifications.slice(0, 5);
  const failedSourcesCount =
    govSources.filter(
      (s) =>
        s.connectionStatus === 'error' ||
        s.connectionStatus === 'failed' ||
        s.connectionStatus === 'blocked'
    ).length + sourceLogs.filter((l) => l.status === 'error' || l.status === 'blocked').length;

  return (
    <div className="space-y-6">
      {/* Banner Feedback */}
      {banner && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs sm:text-sm font-medium flex items-center justify-between gap-3 ${
            banner.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs font-bold hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 1. DASHBOARD ANALYTICS CARDS (4 Real Cards) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          const growth =
            card.prev !== null ? computeGrowthPercentage(card.value, card.prev) : null;
          return (
            <div
              key={card.title}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3 shadow-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <p className="text-xs font-bold text-slate-600">{card.title}</p>
                <div
                  className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${card.accent}`}
                >
                  <Icon className="w-4 h-4" />
                </div>
              </div>

              <div>
                <p className="text-3xl font-extrabold text-slate-900 font-tabular">
                  {card.value.toLocaleString('en-IN')}
                </p>
                <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
                  {card.prev !== null ? (
                    <>
                      <span className="text-slate-500 font-tabular">
                        {card.prevLabel}: {card.prev.toLocaleString('en-IN')} views
                      </span>
                      {growth !== null ? (
                        <span
                          className={`font-bold font-tabular ${
                            growth >= 0 ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {growth >= 0 ? `+${growth}%` : `${growth}%`}
                        </span>
                      ) : (
                        <span className="text-slate-500 font-medium">पिछली अवधि: 0 views</span>
                      )}
                    </>
                  ) : (
                    <span className="text-slate-600 font-medium font-tabular">{card.prevLabel}</span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </section>

      {/* 2. QUICK ACTIONS (5 Cards) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {quickActions.map((action) => {
          const Icon = action.icon;
          return (
            <Link
              key={action.to}
              to={action.to}
              className="bg-white border border-slate-200 hover:border-[#0b1f3b] rounded-xl p-4 flex items-center gap-3 transition-colors group"
            >
              <div
                className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${action.tone}`}
              >
                <Icon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-blue-900 truncate">
                  {action.title}
                </p>
                <p className="text-[11px] text-slate-500 truncate">{action.subtitle}</p>
              </div>
            </Link>
          );
        })}
      </section>

      {/* 3. WEBSITE TRAFFIC GRAPH + TOP VIEWED POSTS */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Website Traffic Graph (7d / 30d toggle) */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Website Traffic Graph</h2>
              <p className="text-xs text-slate-500">
                Daily Website Views &amp; Unique Visitors (Real Firestore Analytics)
              </p>
            </div>
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setTrafficRange('7d');
                  setHoveredDayIdx(null);
                }}
                className={`px-3 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                  trafficRange === '7d' ? 'bg-[#0b1f3b] text-white' : 'text-slate-700'
                }`}
              >
                7 Days
              </button>
              <button
                type="button"
                onClick={() => {
                  setTrafficRange('30d');
                  setHoveredDayIdx(null);
                }}
                className={`px-3 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                  trafficRange === '30d' ? 'bg-[#0b1f3b] text-white' : 'text-slate-700'
                }`}
              >
                30 Days
              </button>
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${chartW} ${chartH}`}
              className="w-full h-56 min-w-[480px]"
              role="img"
              aria-label="Daily website traffic chart"
            >
              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                const y = padT + plotH - ratio * plotH;
                const val = Math.round(ratio * maxViews);
                return (
                  <g key={ratio}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={chartW - padR}
                      y2={y}
                      stroke="#e2e8f0"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={padL - 8}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-slate-500 text-[10px] font-mono"
                    >
                      {val}
                    </text>
                  </g>
                );
              })}

              <path
                d={viewsPath}
                fill="none"
                stroke="#1d4ed8"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d={visitorsPath}
                fill="none"
                stroke="#16a34a"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {activeSeries.map((d, idx) => {
                const x = getX(idx);
                const yV = getY(d.views);
                const yU = getY(d.visitors);
                const showLabel =
                  trafficRange === '7d' || idx % 5 === 0 || idx === activeSeries.length - 1;
                return (
                  <g
                    key={d.dateKey}
                    onMouseEnter={() => setHoveredDayIdx(idx)}
                    onMouseLeave={() => setHoveredDayIdx(null)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={x}
                      cy={yV}
                      r={hoveredDayIdx === idx ? 5 : trafficRange === '7d' ? 3.5 : 2.5}
                      fill="#1d4ed8"
                    />
                    <circle
                      cx={x}
                      cy={yU}
                      r={hoveredDayIdx === idx ? 4.5 : trafficRange === '7d' ? 3 : 2}
                      fill="#16a34a"
                    />
                    {showLabel && (
                      <text
                        x={x}
                        y={chartH - 10}
                        textAnchor="middle"
                        className="fill-slate-600 text-[10px]"
                      >
                        {d.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-4 font-semibold">
              <span className="inline-flex items-center gap-1.5 text-blue-700">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-700" />
                <span>Daily Website Views</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-emerald-700">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
                <span>Unique Visitors</span>
              </span>
            </div>
            {hoveredDayIdx !== null && activeSeries[hoveredDayIdx] ? (
              <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1 font-tabular text-slate-800">
                <strong>{activeSeries[hoveredDayIdx].label}</strong>: Views{' '}
                <strong>{activeSeries[hoveredDayIdx].views.toLocaleString('en-IN')}</strong> ·
                Visitors{' '}
                <strong>{activeSeries[hoveredDayIdx].visitors.toLocaleString('en-IN')}</strong>
              </div>
            ) : (
              <Link
                to="/admin/analytics"
                className="font-bold text-[#0b1f3b] hover:underline whitespace-nowrap"
              >
                Full Analytics →
              </Link>
            )}
          </div>
        </div>

        {/* Top Viewed Posts */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Top Viewed Posts</h2>
              <p className="text-xs text-slate-500">सर्वाधिक देखे जाने वाली पोस्ट रैंकिंग</p>
            </div>
            <Link
              to="/admin/analytics"
              className="text-xs font-bold text-[#0b1f3b] hover:underline whitespace-nowrap"
            >
              View All →
            </Link>
          </div>

          {topViewedPosts.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 flex-1 flex items-center justify-center">
              अभी कोई पोस्ट उपलब्ध नहीं है।
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 flex-1">
              {topViewedPosts.map((post, idx) => (
                <li
                  key={post.id}
                  className="p-3.5 hover:bg-slate-50 flex items-center gap-3 transition-colors"
                >
                  <img
                    src={post.thumbnail || PORTAL_THUMBNAILS.docs}
                    alt={post.title}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.src = PORTAL_THUMBNAILS.docs;
                    }}
                    className="w-14 h-11 rounded-lg object-cover border border-slate-200 bg-slate-100 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-[11px]">
                      <span
                        className={`font-extrabold font-tabular ${
                          idx === 0 ? 'text-amber-600' : 'text-[#0b1f3b]'
                        }`}
                      >
                        {idx === 0 ? '#1 Top Post' : `#${idx + 1}`}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-slate-600 truncate">
                        {post.categoryNameHi || post.categorySlug}
                      </span>
                    </div>
                    <Link
                      to={`/admin/edit-posts?edit=${post.id}`}
                      className="text-xs sm:text-sm font-semibold text-slate-900 hover:text-blue-900 line-clamp-1 block mt-0.5"
                    >
                      {post.title}
                    </Link>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs sm:text-sm font-extrabold text-[#0b1f3b] font-tabular">
                      {(post.viewCount || 0).toLocaleString('en-IN')}
                    </p>
                    <p className="text-[10px] text-slate-500">Views</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* 4. RECENT POSTS TABLE (Search, Filter, Pagination, Edit & Delete Confirmation Modal) */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Recent Posts Table</h2>
            <p className="text-xs text-slate-500">
              पोस्ट खोजें, फ़िल्टर करें, तुरंत संपादित करें या सुरक्षित पुष्टि के साथ डिलीट करें
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="पोस्ट शीर्षक खोजें..."
                className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0b1f3b]"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="all">सभी श्रेणियां</option>
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.nameHi}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'published' | 'draft')}
              aria-label="Filter by status"
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="all">All Status</option>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
            </select>
          </div>
        </div>

        {paginatedPosts.length === 0 ? (
          <div className="p-8 text-center text-xs sm:text-sm text-slate-500">
            कोई मिलान करने वाली पोस्ट नहीं मिली।{' '}
            <Link to="/admin/add-post" className="text-[#0b1f3b] font-bold hover:underline">
              नई पोस्ट जोड़ें
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <th className="py-3 px-4 font-semibold">Sr. No.</th>
                  <th className="py-3 px-4 font-semibold">Post Title</th>
                  <th className="py-3 px-4 font-semibold">Category</th>
                  <th className="py-3 px-4 font-semibold">Post Date</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold">Views</th>
                  <th className="py-3 px-4 font-semibold text-right">Edit / Delete</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedPosts.map((p, idx) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-tabular text-slate-500">
                      {(safePage - 1) * PAGE_SIZE + idx + 1}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-900 max-w-xs">
                      <span className="line-clamp-1">{p.title}</span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {p.categoryNameHi || p.categorySlug}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 font-tabular whitespace-nowrap">
                      {p.publishedDateLabel || '—'}
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const next = p.status === 'published' ? 'draft' : 'published';
                            await updatePost(p.id, p, { status: next });
                            showBanner('ok', `Post status updated to ${next}.`);
                          } catch (err) {
                            showBanner(
                              'err',
                              err instanceof Error ? err.message : 'Failed to update post status.'
                            );
                          }
                        }}
                        className={`font-bold cursor-pointer hover:underline ${
                          p.status === 'published' ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {p.status === 'published' ? 'Published' : 'Draft'}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-xs font-bold text-[#0b1f3b] font-tabular whitespace-nowrap">
                      {(p.viewCount || 0).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {p.status === 'published' && (
                          <Link
                            to={`/post/${p.slug}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1 text-slate-500 hover:text-blue-900"
                            title="View Live"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </Link>
                        )}
                        <Link
                          to={`/admin/edit-posts?edit=${p.id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#0b1f3b] bg-blue-50 hover:bg-blue-100 rounded-md"
                        >
                          <FileEdit className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(p)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded-md cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
            <span className="text-slate-600 font-tabular">
              Page {safePage} of {totalPages} ({filteredPosts.length} posts)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded border border-slate-300 bg-white text-slate-700 font-semibold disabled:opacity-50 cursor-pointer"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1 rounded border border-slate-300 bg-white text-slate-700 font-semibold disabled:opacity-50 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 5. PRESERVED GOVERNMENT LIVE ALERTS & NOTIFICATION CENTER SUMMARY */}
      <section className="space-y-4 pt-2">
        <div className="bg-emerald-600 text-white rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-bold">
              Government Live Alerts — आधिकारिक सरकारी पोर्टल की लाइव जांच
            </h2>
            <p className="text-xs sm:text-sm text-emerald-50">
              {govSources.length} आधिकारिक सरकारी पोर्टल ({govSources.filter((s) => s.connectionStatus === 'connected').length} Connected ·{' '}
              {failedSourcesCount} Failed/Errors) — नवीनतम सूचनाएं तुरंत जांचें।
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleRunCheckNow()}
              disabled={checkingSources}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-white text-emerald-800 hover:bg-emerald-50 text-xs sm:text-sm font-extrabold shadow-sm whitespace-nowrap cursor-pointer disabled:opacity-70"
            >
              <RefreshCw className={`w-4 h-4 ${checkingSources ? 'animate-spin' : ''}`} />
              <span>{checkingSources ? 'जांच चल रही है...' : 'अभी जांच चलाएं'}</span>
            </button>
            <Link
              to="/admin/notification-center"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0b1f3b] text-white hover:bg-blue-950 text-xs sm:text-sm font-bold whitespace-nowrap"
            >
              <span>Notification Center</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Recent Detected Gov Notifications */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                हाल की सरकारी सूचनाएं ({govNotifications.length})
              </h3>
              <Link
                to="/admin/notification-center"
                className="text-xs font-bold text-[#0b1f3b] hover:underline"
              >
                सभी देखें →
              </Link>
            </div>
            {recentNotifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                अभी कोई सरकारी सूचना कतार में नहीं है।
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {recentNotifications.map((item) => (
                  <li key={item.id} className="px-5 py-3 hover:bg-slate-50 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        to="/admin/notification-center"
                        className="text-xs sm:text-sm font-semibold text-slate-900 hover:text-blue-900 line-clamp-1 block"
                      >
                        {item.title}
                      </Link>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {item.department} · {item.category}
                      </p>
                    </div>
                    <span className="text-xs font-bold text-blue-800 whitespace-nowrap shrink-0">
                      {item.status === 'new' ? 'नई सूचना' : item.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Gmail & Push Alerts + Citizen Inquiries Summary */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Gmail &amp; Push Alerts</h3>
                <Link
                  to="/admin/notification-center?tab=settings"
                  className="text-xs font-semibold text-blue-800 hover:underline"
                >
                  Configure →
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800 inline-flex items-center gap-1">
                      <Mail className="w-3.5 h-3.5" /> Email
                    </span>
                    <button
                      type="button"
                      disabled={savingToggle}
                      onClick={() => void handleToggleChannel('gmailAlertsEnabled')}
                      className={`px-2 py-0.5 rounded text-[11px] font-bold cursor-pointer ${
                        notifSettings?.gmailAlertsEnabled
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-300 text-slate-800'
                      }`}
                    >
                      {notifSettings?.gmailAlertsEnabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                  <p className={emailActuallyWorking ? 'text-emerald-700 font-semibold' : 'text-red-700'}>
                    {emailActuallyWorking ? (
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Active
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" /> Not Configured
                      </span>
                    )}
                  </p>
                </div>

                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800 inline-flex items-center gap-1">
                      <Smartphone className="w-3.5 h-3.5" /> Push
                    </span>
                    <button
                      type="button"
                      disabled={savingToggle}
                      onClick={() => void handleToggleChannel('browserPushEnabled')}
                      className={`px-2 py-0.5 rounded text-[11px] font-bold cursor-pointer ${
                        notifSettings?.browserPushEnabled !== false
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-300 text-slate-800'
                      }`}
                    >
                      {notifSettings?.browserPushEnabled !== false ? 'ON' : 'OFF'}
                    </button>
                  </div>
                  <p className={pushActuallyWorking ? 'text-emerald-700 font-semibold' : 'text-red-700'}>
                    {pushActuallyWorking ? (
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> {activeDevicesCount} Device
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={registeringDevice}
                        onClick={() => void handleEnableBrowserDevice()}
                        className="inline-flex items-center gap-1 text-blue-800 hover:underline cursor-pointer"
                      >
                        <Bell className="w-3 h-3" />
                        <span>{registeringDevice ? 'Wait...' : 'Enable Device'}</span>
                      </button>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={sendingTestEmail}
                  onClick={() => void handleSendTestEmail()}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#0b1f3b] hover:bg-blue-900 cursor-pointer disabled:opacity-60"
                >
                  <Send className="w-3 h-3" />
                  <span>{sendingTestEmail ? 'Sending...' : 'Test Email'}</span>
                </button>
                <button
                  type="button"
                  disabled={sendingTestPush}
                  onClick={() => void handleRegisterAndTestPush()}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 cursor-pointer disabled:opacity-60"
                >
                  <Send className="w-3 h-3" />
                  <span>{sendingTestPush ? 'Sending...' : 'Test Push'}</span>
                </button>
              </div>
            </div>

            {inquiries.filter((i) => i.status === 'new').length > 0 && (
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                <h3 className="text-xs font-bold text-slate-900">
                  नए नागरिक संपर्क संदेश ({inquiries.filter((i) => i.status === 'new').length})
                </h3>
                {inquiries
                  .filter((i) => i.status === 'new')
                  .slice(0, 2)
                  .map((inq) => (
                    <div
                      key={inq.id}
                      className="flex items-center justify-between gap-2 text-xs py-1.5 border-t border-slate-100"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-800 truncate">{inq.subject}</p>
                        <p className="text-[11px] text-slate-500 truncate">{inq.name}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void markContactMessageReviewed(inq)}
                        className="px-2 py-1 rounded bg-amber-100 text-amber-800 font-semibold shrink-0 cursor-pointer"
                      >
                        Mark Read
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Delete Confirmation Modal Popup */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Post Permanently?"
        message={
          deleteTarget
            ? `क्या आप वाकई पोस्ट "${deleteTarget.title}" को स्थायी रूप से हटाना चाहते हैं? यह क्रिया वापस नहीं ली जा सकती।`
            : ''
        }
        loading={deletingPost}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDeletePost()}
      />
    </div>
  );
}
