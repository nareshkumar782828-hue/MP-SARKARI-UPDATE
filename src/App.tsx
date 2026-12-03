import React, { Suspense, useEffect, useRef } from 'react';
import { BrowserRouter, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { PublicFooter } from './components/public/PublicFooter';
import { PublicHeader } from './components/public/PublicHeader';
import { AuthProvider } from './context/AuthContext';
import { PublicDataProvider } from './context/PublicDataContext';
import { recordDailyTrafficView } from './services/firestoreService';

const AdminLayout = React.lazy(() =>
  import('./components/admin/AdminLayout').then((m) => ({ default: m.AdminLayout }))
);
const AdminAccount = React.lazy(() =>
  import('./pages/admin/AdminAccount').then((m) => ({ default: m.AdminAccount }))
);
const AdminAddPost = React.lazy(() =>
  import('./pages/admin/AdminAddPost').then((m) => ({ default: m.AdminAddPost }))
);
const AdminAnalyticsPage = React.lazy(() =>
  import('./pages/admin/AdminAnalyticsPage').then((m) => ({ default: m.AdminAnalyticsPage }))
);
const AdminCategoriesPage = React.lazy(() =>
  import('./pages/admin/AdminCategoriesPage').then((m) => ({ default: m.AdminCategoriesPage }))
);
const AdminDashboard = React.lazy(() =>
  import('./pages/admin/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const AdminEditPosts = React.lazy(() =>
  import('./pages/admin/AdminEditPosts').then((m) => ({ default: m.AdminEditPosts }))
);
const AdminLoginPage = React.lazy(() =>
  import('./pages/admin/AdminLoginPage').then((m) => ({ default: m.AdminLoginPage }))
);
const AdminWebsiteSettingsPage = React.lazy(() =>
  import('./pages/admin/AdminWebsiteSettingsPage').then((m) => ({
    default: m.AdminWebsiteSettingsPage,
  }))
);
const NotificationCenterPage = React.lazy(() =>
  import('./pages/admin/notification-center/NotificationCenterPage').then((m) => ({
    default: m.NotificationCenterPage,
  }))
);
const CategoryPage = React.lazy(() =>
  import('./pages/public/CategoryPage').then((m) => ({ default: m.CategoryPage }))
);
const HomePage = React.lazy(() =>
  import('./pages/public/HomePage').then((m) => ({ default: m.HomePage }))
);
const InfoPage = React.lazy(() =>
  import('./pages/public/InfoPage').then((m) => ({ default: m.InfoPage }))
);
const PostDetailPage = React.lazy(() =>
  import('./pages/public/PostDetailPage').then((m) => ({ default: m.PostDetailPage }))
);
const SearchPage = React.lazy(() =>
  import('./pages/public/SearchPage').then((m) => ({ default: m.SearchPage }))
);
const ToolsPage = React.lazy(() =>
  import('./pages/public/ToolsPage').then((m) => ({ default: m.ToolsPage }))
);
const WebsitesPage = React.lazy(() =>
  import('./pages/public/WebsitesPage').then((m) => ({ default: m.WebsitesPage }))
);

function RouteLoadingFallback() {
  return (
    <div className="min-h-[55vh] flex items-center justify-center p-6 bg-slate-50">
      <div className="flex items-center gap-3 px-4 py-3 bg-white border border-slate-200 rounded-xl shadow-xs">
        <span className="w-4 h-4 rounded-full border-2 border-[#0b1f3b] border-t-transparent animate-spin" />
        <span className="text-xs sm:text-sm font-semibold text-slate-700">
          पृष्ठ लोड हो रहा है...
        </span>
      </div>
    </div>
  );
}

class PortalErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 space-y-3 text-center">
            <h1 className="text-lg font-bold text-slate-900">कुछ त्रुटि हुई (Application Error)</h1>
            <p className="text-xs text-slate-600 break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-900 rounded-lg cursor-pointer"
            >
              पृष्ठ पुनः लोड करें
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function PublicTrafficTracker() {
  const location = useLocation();
  const lastTrackedPathRef = useRef<string | null>(null);

  useEffect(() => {
    const fullPath = `${location.pathname}${location.search}`;
    if (lastTrackedPathRef.current === fullPath) return;
    lastTrackedPathRef.current = fullPath;
    void recordDailyTrafficView(location.pathname.startsWith('/post/'));
  }, [location.pathname, location.search]);

  return null;
}

function PublicLayout() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <PublicTrafficTracker />
      <PublicHeader />
      <div className="flex-1">
        <Outlet />
      </div>
      <PublicFooter />
    </div>
  );
}

export default function App() {
  return (
    <PortalErrorBoundary>
      <AuthProvider>
        <PublicDataProvider>
          <BrowserRouter>
            <Suspense fallback={<RouteLoadingFallback />}>
              <Routes>
                {/* Public Hindi Website Routes */}
                <Route element={<PublicLayout />}>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/category/:slug" element={<CategoryPage />} />
                  <Route path="/post/:slug" element={<PostDetailPage />} />
                  <Route path="/search" element={<SearchPage />} />
                  <Route path="/tools" element={<ToolsPage />} />
                  <Route path="/tools/:toolSlug" element={<ToolsPage />} />
                  <Route path="/websites" element={<WebsitesPage />} />
                  <Route path="/about" element={<InfoPage type="about" />} />
                  <Route path="/contact" element={<InfoPage type="contact" />} />
                  <Route path="/privacy-policy" element={<InfoPage type="privacy" />} />
                  <Route path="/disclaimer" element={<InfoPage type="disclaimer" />} />
                  <Route path="/terms" element={<InfoPage type="terms" />} />
                  <Route path="/editorial-policy" element={<InfoPage type="editorial" />} />
                </Route>

                {/* Admin Panel Routes */}
                <Route path="/admin/login" element={<AdminLoginPage />} />
                <Route path="/admin" element={<AdminLayout />}>
                  <Route index element={<AdminDashboard />} />
                  <Route
                    path="posts"
                    element={<AdminEditPosts heading="सभी पोस्ट प्रबंधक (All Posts Manager)" />}
                  />
                  <Route path="add-post" element={<AdminAddPost />} />
                  <Route path="categories" element={<AdminCategoriesPage />} />
                  <Route path="analytics" element={<AdminAnalyticsPage />} />
                  <Route
                    path="edit-posts"
                    element={<AdminEditPosts heading="पोस्ट एडिट / डिलीट (Edit & Delete Posts)" />}
                  />
                  <Route path="settings" element={<AdminWebsiteSettingsPage />} />
                  <Route path="notification-center" element={<NotificationCenterPage />} />
                  <Route path="account" element={<AdminAccount />} />
                </Route>

                {/* Fallback */}
                <Route path="*" element={<PublicLayout />}>
                  <Route path="*" element={<HomePage />} />
                </Route>
              </Routes>
            </Suspense>
          </BrowserRouter>
        </PublicDataProvider>
      </AuthProvider>
    </PortalErrorBoundary>
  );
}
