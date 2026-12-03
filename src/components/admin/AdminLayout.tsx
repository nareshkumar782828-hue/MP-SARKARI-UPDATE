import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  BellRing,
  ChevronDown,
  ExternalLink,
  FileEdit,
  FolderKanban,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  PlusCircle,
  Settings,
  ShieldCheck,
  UserCircle2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { usePublicData } from '../../context/PublicDataContext';
import { auth } from '../../firebase';
import { subscribeGovernmentNotifications } from '../../services/notificationCenterService';
import type { GovernmentNotification } from '../../types/portal';
import { setRobotsMeta } from '../../utils/seo';

export function AdminLayout() {
  const {
    user,
    emailVerified,
    adminProfile,
    isOwner,
    isAdmin,
    permissions,
    loading,
    signInWithGoogle,
    sendVerification,
    refreshAuth,
    logout,
  } = useAuth();
  const { websiteSettings } = usePublicData();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [logoErr, setLogoErr] = useState(false);
  const [govNotifications, setGovNotifications] = useState<GovernmentNotification[]>([]);
  const [verifyingAuth, setVerifyingAuth] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const navigate = useNavigate();
  const location = useLocation();
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.title = `Admin Dashboard - ${websiteSettings?.siteName || 'MP SARKARI UPDATE'}`;
    setRobotsMeta('noindex, nofollow, noarchive');
    return () => {
      setRobotsMeta('index, follow');
    };
  }, [location.pathname, websiteSettings?.siteName]);

  useEffect(() => {
    setLogoErr(false);
  }, [websiteSettings?.logoUrl]);

  useEffect(() => {
    if (!isAdmin) return;
    const unsub = subscribeGovernmentNotifications(setGovNotifications);
    return () => unsub();
  }, [isAdmin]);

  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, []);

  const currentDateLabel = useMemo(() => {
    return new Date().toLocaleDateString('hi-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }, []);

  const unreadAlerts = useMemo(
    () => govNotifications.filter((n) => n.status === 'new'),
    [govNotifications]
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
        <div className="text-sm font-medium text-slate-700">
          Verifying authorized administrator session...
        </div>
      </div>
    );
  }

  if (!isAdmin || !adminProfile) {
    return <Navigate to="/admin/login" replace />;
  }

  const handleLogout = async () => {
    setProfileOpen(false);
    await logout();
    navigate('/admin/login', { replace: true });
  };

  const isNavItemActive = (key: string): boolean => {
    switch (key) {
      case 'dashboard':
        return location.pathname === '/admin' || location.pathname === '/admin/';
      case 'all-posts':
        return location.pathname === '/admin/posts';
      case 'add-post':
        return location.pathname === '/admin/add-post';
      case 'categories':
        return location.pathname === '/admin/categories';
      case 'analytics':
        return location.pathname === '/admin/analytics';
      case 'edit-posts':
        return location.pathname === '/admin/edit-posts';
      case 'settings':
        return location.pathname === '/admin/settings';
      case 'center':
        return location.pathname === '/admin/notification-center';
      case 'account':
        return location.pathname === '/admin/account';
      default:
        return false;
    }
  };

  const sidebarItems = [
    { key: 'dashboard', label: 'Dashboard', to: '/admin', icon: LayoutDashboard },
    { key: 'all-posts', label: 'सभी पोस्ट प्रबंधक', to: '/admin/posts', icon: ListChecks },
    { key: 'add-post', label: 'नई पोस्ट जोड़ें', to: '/admin/add-post', icon: PlusCircle },
    { key: 'categories', label: 'कैटेगरी प्रबंधक', to: '/admin/categories', icon: FolderKanban },
    { key: 'analytics', label: 'वेबसाइट व्यू एनालिटिक्स', to: '/admin/analytics', icon: BarChart3 },
    { key: 'edit-posts', label: 'पोस्ट एडिट / डिलीट', to: '/admin/edit-posts', icon: FileEdit },
    ...(permissions.canManageWebsiteSettings
      ? [{ key: 'settings', label: 'वेबसाइट सेटिंग्स', to: '/admin/settings', icon: Settings }]
      : []),
    {
      key: 'center',
      label: 'सरकारी सूचना केंद्र',
      to: '/admin/notification-center',
      icon: BellRing,
    },
    { key: 'account', label: 'एडमिन सुरक्षा', to: '/admin/account', icon: ShieldCheck },
  ];

  const siteName = websiteSettings?.siteName || 'MP SARKARI UPDATE';

  return (
    <div className="min-h-screen bg-slate-50 flex overflow-x-hidden">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar (Fixed on Desktop, Drawer on Mobile) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-[#0b1f3b] text-white border-r border-blue-950 flex flex-col transition-transform duration-200 lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Sidebar Brand */}
        <div className="h-16 px-4 border-b border-blue-900/80 flex items-center justify-between shrink-0">
          <Link
            to="/admin"
            onClick={() => setSidebarOpen(false)}
            className="flex items-center gap-2.5 min-w-0"
          >
            {websiteSettings?.logoUrl && !logoErr ? (
              <img
                src={websiteSettings.logoUrl}
                alt={siteName}
                referrerPolicy="no-referrer"
                onError={() => setLogoErr(true)}
                className="w-8 h-8 rounded-lg object-cover bg-white border border-amber-400 shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-lg bg-amber-400 text-[#0b1f3b] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-extrabold tracking-wide text-white truncate">
                {siteName}
              </p>
              <p className="text-[10px] text-blue-200 truncate">Admin Control Portal</p>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
            className="lg:hidden p-1.5 text-blue-200 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sidebar Navigation Items */}
        <nav
          aria-label="Admin Sidebar Navigation"
          className="flex-1 overflow-y-auto px-3 py-4 space-y-1"
        >
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            const active = isNavItemActive(item.key);
            return (
              <Link
                key={item.key}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs sm:text-sm font-medium transition-colors ${
                  active
                    ? 'bg-blue-700 text-white shadow-sm font-semibold'
                    : 'text-blue-100 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs sm:text-sm font-medium text-red-200 hover:bg-red-600/20 hover:text-white transition-colors cursor-pointer mt-3"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Logout</span>
          </button>
        </nav>

        {/* Bottom Public Website Link */}
        <div className="p-3 border-t border-blue-900/80 shrink-0">
          <Link
            to="/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-xs font-extrabold text-[#0b1f3b] transition-colors"
          >
            <span>Website View</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {/* Top Admin Header */}
        <header className="sticky top-0 z-30 h-16 bg-[#0b1f3b] text-white border-b border-blue-950 px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open admin menu"
              className="lg:hidden p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2.5 min-w-0">
              {websiteSettings?.logoUrl && !logoErr ? (
                <img
                  src={websiteSettings.logoUrl}
                  alt={siteName}
                  referrerPolicy="no-referrer"
                  onError={() => setLogoErr(true)}
                  className="lg:hidden w-7 h-7 rounded bg-white object-cover shrink-0"
                />
              ) : null}
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-white truncate">
                  {siteName}
                </h1>
                <p className="hidden sm:block text-[11px] text-blue-200 truncate">
                  Admin Dashboard · अधिकृत पोर्टल प्रबंधन
                </p>
              </div>
            </div>
          </div>

          {/* Header Controls: Website View, Current Date, Notifications, Profile Dropdown */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Website View Button */}
            <Link
              to="/"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#0b1f3b] text-xs font-extrabold whitespace-nowrap transition-colors"
            >
              <span>Website View</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>

            {/* Current Date */}
            <time className="hidden xl:inline-flex items-center px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/10 text-xs font-semibold text-blue-100 whitespace-nowrap font-tabular">
              {currentDateLabel}
            </time>

            {/* Online/Offline Status */}
            <span
              className={`hidden md:inline-flex items-center gap-1 text-xs font-semibold ${
                isOnline ? 'text-emerald-300' : 'text-red-300'
              }`}
            >
              {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              <span>{isOnline ? 'Online' : 'Offline'}</span>
            </span>

            {/* Notifications Dropdown */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setProfileOpen(false);
                }}
                aria-label="Admin notifications"
                className="relative p-2 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-white cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadAlerts.length > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center font-tabular">
                    {unreadAlerts.length > 99 ? '99+' : unreadAlerts.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white text-slate-900 border border-slate-200 rounded-xl shadow-2xl z-50 overflow-hidden">
                  <div className="px-4 py-3 bg-[#0b1f3b] text-white flex items-center justify-between">
                    <span className="text-xs font-bold">ताजा सरकारी अलर्ट</span>
                    <span className="text-[11px] text-amber-300 font-tabular">
                      {unreadAlerts.length} नई सूचना
                    </span>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {unreadAlerts.length === 0 ? (
                      <p className="p-4 text-xs text-slate-500 text-center">
                        कोई नई लंबित सरकारी सूचना नहीं है।
                      </p>
                    ) : (
                      unreadAlerts.slice(0, 5).map((alert) => (
                        <Link
                          key={alert.id}
                          to="/admin/notification-center"
                          onClick={() => setNotifOpen(false)}
                          className="block px-4 py-2.5 hover:bg-slate-50"
                        >
                          <p className="text-xs font-semibold text-slate-900 line-clamp-2">
                            {alert.title}
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {alert.department} · {alert.category}
                          </p>
                        </Link>
                      ))
                    )}
                  </div>
                  <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 text-center">
                    <Link
                      to="/admin/notification-center"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs font-bold text-[#0b1f3b] hover:underline"
                    >
                      Government Notification Center खोलें →
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* Admin Profile Dropdown */}
            <div ref={profileRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setNotifOpen(false);
                }}
                className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 cursor-pointer"
              >
                <UserCircle2 className="w-5 h-5 text-amber-300 shrink-0" />
                <div className="hidden md:block text-left leading-tight">
                  <p className="text-[11px] font-bold text-amber-300">
                    {isOwner ? 'Owner Admin' : 'Normal Admin'}
                  </p>
                  <p className="text-[11px] text-blue-100 max-w-[140px] truncate">
                    {user?.email || adminProfile.email}
                  </p>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-blue-200" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-60 bg-white text-slate-900 border border-slate-200 rounded-xl shadow-2xl z-50 overflow-hidden">
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200">
                    <p className="text-xs font-bold text-[#0b1f3b]">
                      {isOwner ? 'Authorized Owner Admin' : 'Authorized Normal Admin'}
                    </p>
                    <p className="text-[11px] text-slate-600 truncate mt-0.5">
                      {user?.email || adminProfile.email}
                    </p>
                  </div>
                  <div className="py-1">
                    <Link
                      to="/admin/account"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <ShieldCheck className="w-4 h-4 text-[#0b1f3b]" />
                      <span>Admin Profile &amp; Security</span>
                    </Link>
                    {permissions.canManageWebsiteSettings && (
                      <Link
                        to="/admin/settings"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Settings className="w-4 h-4 text-[#0b1f3b]" />
                        <span>वेबसाइट सेटिंग्स</span>
                      </Link>
                    )}
                    <Link
                      to="/"
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <ExternalLink className="w-4 h-4 text-[#0b1f3b]" />
                      <span>Website View</span>
                    </Link>
                  </div>
                  <div className="border-t border-slate-200 py-1">
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      className="w-full flex items-center gap-2.5 px-4 py-2 text-xs font-bold text-red-700 hover:bg-red-50 cursor-pointer text-left"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Logout</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* White/Light Content Area */}
        <main className="flex-1 bg-slate-50 p-4 sm:p-6 lg:p-8 min-w-0">
          <div className="max-w-7xl mx-auto">
            {(!user || !emailVerified) && (
              <div className="mb-5 p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs sm:text-sm text-amber-950 flex flex-col gap-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    {!user ? (
                      <>
                        <strong>ID &amp; Password सेशन सक्रिय (Admin ID: {adminProfile.username}):</strong>{' '}
                        Firestore पोस्ट व लॉग सेव करने के लिए{' '}
                        {isOwner
                          ? 'नीचे "Verify with Google" पर क्लिक करें या Firebase Console (Authentication → Sign-in method) में Email/Password सक्षम करें'
                          : 'सुनिश्चित करें कि Firebase Console में Email/Password सक्षम है और आपकी ईमेल सत्यापित है'}
                        ।
                      </>
                    ) : (
                      <>
                        <strong>Firebase ईमेल सत्यापन बाकी है (emailVerified: false):</strong>{' '}
                        Firestore में पोस्ट या ईमेल लॉग सेव करने के लिए आपका Google/Email सत्यापन ताज़ा होना ज़रूरी है।
                      </>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isOwner && (
                      <button
                        type="button"
                        disabled={verifyingAuth}
                        onClick={async () => {
                          setVerifyingAuth(true);
                          setVerifyNotice(null);
                          try {
                            await signInWithGoogle(true);
                            if (auth.currentUser?.emailVerified) {
                              setVerifyNotice('Google से ईमेल सफलतापूर्वक सत्यापित हो गया!');
                            } else {
                              setVerifyNotice(
                                'Google लॉगिन सत्यापित है, लेकिन Firebase डेटाबेस लेखन के लिए कृपया "Send Verification Email" दबाकर Gmail में आए लिंक पर क्लिक करें और फिर "Refresh Status" दबाएं।'
                              );
                            }
                          } catch (err) {
                            setVerifyNotice(
                              err instanceof Error ? err.message : 'Google verification failed.'
                            );
                          } finally {
                            setVerifyingAuth(false);
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#0b1f3b] hover:bg-blue-900 text-white text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-60"
                      >
                        {verifyingAuth ? 'सत्यापित हो रहा है...' : 'Verify Now with Google'}
                      </button>
                    )}
                    {user && !emailVerified && (
                      <>
                        <button
                          type="button"
                          disabled={verifyingAuth}
                          onClick={async () => {
                            setVerifyingAuth(true);
                            setVerifyNotice(null);
                            try {
                              await sendVerification();
                              setVerifyNotice(
                                'Verification email भेज दिया गया है! Inbox में लिंक क्लिक करके "Refresh Status" दबाएं।'
                              );
                            } catch (err) {
                              setVerifyNotice(
                                err instanceof Error
                                  ? err.message
                                  : 'Could not send verification email.'
                              );
                            } finally {
                              setVerifyingAuth(false);
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-60"
                        >
                          Send Verification Email
                        </button>
                        <button
                          type="button"
                          disabled={verifyingAuth}
                          onClick={async () => {
                            setVerifyingAuth(true);
                            setVerifyNotice(null);
                            try {
                              await refreshAuth();
                            } finally {
                              setVerifyingAuth(false);
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-white border border-amber-400 hover:bg-amber-100 text-amber-950 text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-60"
                        >
                          Refresh Status
                        </button>
                      </>
                    )}
                    <Link
                      to="/admin/account"
                      className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-bold whitespace-nowrap"
                    >
                      Admin Security
                    </Link>
                  </div>
                </div>
                {verifyNotice && (
                  <p className="text-xs font-semibold text-amber-900 bg-white/70 border border-amber-200 rounded-lg px-3 py-1.5">
                    {verifyNotice}
                  </p>
                )}
              </div>
            )}
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
