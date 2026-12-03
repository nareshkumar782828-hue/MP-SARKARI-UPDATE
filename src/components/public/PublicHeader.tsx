import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  ChevronDown,
  Menu,
  MessageCircle,
  MoreVertical,
  Search,
  Send,
  ShieldCheck,
  Wrench,
  X,
  Youtube,
  Facebook,
} from 'lucide-react';
import { usePublicData } from '../../context/PublicDataContext';

const SEEN_NOTIF_STORAGE_KEY = 'mp_sarkari_seen_post_ids';

function IndianFlagIcon() {
  return (
    <svg
      viewBox="0 0 24 16"
      className="w-5 h-3.5 rounded-[2px] border border-slate-300 shrink-0"
      aria-label="भारतीय राष्ट्रीय ध्वज"
    >
      <rect width="24" height="5.33" y="0" fill="#FF9933" />
      <rect width="24" height="5.34" y="5.33" fill="#FFFFFF" />
      <rect width="24" height="5.33" y="10.67" fill="#138808" />
      <circle cx="12" cy="8" r="2.1" fill="none" stroke="#000080" strokeWidth="0.6" />
      <circle cx="12" cy="8" r="0.45" fill="#000080" />
    </svg>
  );
}

function GovernmentEmblemLogo() {
  return (
    <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-[#0b1f3b] text-amber-300 flex items-center justify-center border-2 border-amber-400/70 shadow-sm shrink-0">
      <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none" aria-hidden="true">
        {/* Stylized Civic Crest / Pillar Emblem */}
        <path
          d="M18 4C15.8 4 14 5.8 14 8C14 9.5 14.8 10.8 16 11.5V14H12.5C11.4 14 10.5 14.9 10.5 16V18H25.5V16C25.5 14.9 24.6 14 23.5 14H20V11.5C21.2 10.8 22 9.5 22 8C22 5.8 20.2 4 18 4Z"
          fill="currentColor"
        />
        <rect x="9" y="19.5" width="18" height="2.5" rx="1" fill="#FBBF24" />
        <circle cx="18" cy="26.5" r="4" stroke="#FFFFFF" strokeWidth="1.4" />
        <circle cx="18" cy="26.5" r="1.2" fill="#FFFFFF" />
        <path d="M8 32H28" stroke="#FBBF24" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    </div>
  );
}

export function PublicHeader() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [dotsOpen, setDotsOpen] = useState(false);
  const [logoImgErr, setLogoImgErr] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [seenIds, setSeenIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(SEEN_NOTIF_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const navigate = useNavigate();
  const { posts, categories, websiteSettings } = usePublicData();
  const moreRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLDivElement>(null);
  const dotsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLogoImgErr(false);
  }, [websiteSettings?.logoUrl]);

  const currentHindiDate = useMemo(() => {
    return new Date().toLocaleDateString('hi-IN', {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
  }, []);

  const latestBellPosts = useMemo(() => posts.slice(0, 6), [posts]);

  const unreadCount = useMemo(() => {
    const seenSet = new Set(seenIds);
    return latestBellPosts.filter((p) => !seenSet.has(p.id)).length;
  }, [latestBellPosts, seenIds]);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) {
        setBellOpen(false);
      }
      if (dotsRef.current && !dotsRef.current.contains(e.target as Node)) {
        setDotsOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreOpen(false);
        setBellOpen(false);
        setDotsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const handleMarkAllRead = () => {
    const ids = latestBellPosts.map((p) => p.id);
    setSeenIds(ids);
    try {
      localStorage.setItem(SEEN_NOTIF_STORAGE_KEY, JSON.stringify(ids));
    } catch {
      // ignore storage quota errors
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchInput.trim();
    navigate(q ? `/search?q=${encodeURIComponent(q)}` : '/search');
    setMobileMenuOpen(false);
  };

  const navItems = [
    { label: 'Home', to: '/', end: true },
    { label: 'Sarkari Yojana', to: '/category/mp-government-schemes', end: false },
    { label: 'Sarkari Bharti', to: '/category/mp-government-jobs', end: false },
    { label: 'Result', to: '/category/results', end: false },
    { label: 'Admit Card', to: '/category/admit-card', end: false },
    { label: 'News', to: '/category/mp-government-news', end: false },
    { label: 'Government Order', to: '/category/important-government-orders', end: false },
    { label: 'PDF & Photo Tools', to: '/tools', end: false },
  ];

  const primarySlugs = new Set([
    'mp-government-schemes',
    'mp-government-jobs',
    'results',
    'admit-card',
    'mp-government-news',
    'important-government-orders',
  ]);
  const moreCategories = categories.filter((c) => !primarySlugs.has(c.slug));

  const youtubeUrl = websiteSettings?.youtubeChannelUrl || 'https://www.youtube.com/';
  const facebookUrl = websiteSettings?.facebookUrl || 'https://www.facebook.com/';
  const telegramUrl = websiteSettings?.telegramUrl || 'https://t.me/';
  const whatsappUrl = websiteSettings?.whatsappChannelUrl || 'https://whatsapp.com/';

  return (
    <header className="w-full bg-white border-b border-slate-200 z-40">
      {/* 1. Top Information Bar */}
      <div className="bg-slate-100 border-b border-slate-200 text-slate-700 text-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-1.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <IndianFlagIcon />
              <span>भारत सरकार | मध्य प्रदेश सरकार</span>
            </div>
            <span className="hidden md:inline text-slate-300" aria-hidden="true">
              |
            </span>
            <span className="hidden md:inline text-slate-600 font-medium">
              सही जानकारी | सही समय पर | सबके लिए
            </span>
          </div>

          <div className="flex items-center gap-3 sm:gap-4 ml-auto">
            {/* Social Icons */}
            <div className="flex items-center gap-2">
              <a
                href={youtubeUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="YouTube"
                title="YouTube"
                className="w-6 h-6 rounded bg-red-600 text-white flex items-center justify-center hover:bg-red-700 transition-colors"
              >
                <Youtube className="w-3.5 h-3.5" />
              </a>
              <a
                href={facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Facebook"
                title="Facebook"
                className="w-6 h-6 rounded bg-blue-600 text-white flex items-center justify-center hover:bg-blue-700 transition-colors"
              >
                <Facebook className="w-3.5 h-3.5" />
              </a>
              <a
                href={telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Telegram"
                title="Telegram"
                className="w-6 h-6 rounded bg-sky-500 text-white flex items-center justify-center hover:bg-sky-600 transition-colors"
              >
                <Send className="w-3 h-3" />
              </a>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="WhatsApp"
                title="WhatsApp"
                className="w-6 h-6 rounded bg-emerald-600 text-white flex items-center justify-center hover:bg-emerald-700 transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
              </a>
            </div>

            <span className="hidden sm:inline text-slate-300" aria-hidden="true">
              |
            </span>

            <time className="text-[11px] sm:text-xs font-semibold text-slate-800 whitespace-nowrap font-tabular">
              {currentHindiDate}
            </time>
          </div>
        </div>
      </div>

      {/* 2. Main Header */}
      <div className="bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Emblem + Brand Name + Subtitle + Mobile Menu Button */}
          <div className="flex items-center justify-between gap-3">
            <Link to="/" className="flex items-center gap-3 min-w-0 group">
              {websiteSettings?.logoUrl && !logoImgErr ? (
                <img
                  src={websiteSettings.logoUrl}
                  alt={websiteSettings.siteName || 'MP SARKARI UPDATE'}
                  referrerPolicy="no-referrer"
                  onError={() => setLogoImgErr(true)}
                  className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl object-contain bg-white border border-slate-200 p-1 shadow-sm shrink-0"
                />
              ) : (
                <GovernmentEmblemLogo />
              )}
              <div className="min-w-0">
                <span className="block text-lg sm:text-2xl font-extrabold tracking-tight text-[#0b1f3b] group-hover:text-blue-900 transition-colors leading-tight">
                  {websiteSettings?.siteName || 'MP SARKARI UPDATE'}
                </span>
                <span className="block text-[11px] sm:text-xs font-medium text-slate-600 truncate">
                  {websiteSettings?.taglineHi || 'सभी सरकारी योजनाएं, भर्ती और आदेश एक ही जगह'}
                </span>
              </div>
            </Link>

            <div className="flex items-center gap-2 lg:hidden shrink-0">
              {/* Mobile Bell */}
              <button
                type="button"
                onClick={() => setBellOpen((v) => !v)}
                aria-label="ताजा नोटिफिकेशन देखें"
                className="relative p-2.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:text-[#0b1f3b] cursor-pointer"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center font-tabular">
                    {unreadCount}
                  </span>
                )}
              </button>

              {/* Mobile Hamburger */}
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-label={mobileMenuOpen ? 'मेनू बंद करें' : 'मेनू खोलें'}
                className="p-2.5 rounded-lg border border-slate-200 bg-[#0b1f3b] text-white cursor-pointer"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {/* Search Bar + Notification Bell + Admin Login */}
          <div className="flex items-center gap-2.5 sm:gap-3 flex-1 lg:max-w-2xl lg:justify-end">
            <form onSubmit={handleSearchSubmit} className="flex-1 flex items-center">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="योजना, भर्ती, रिजल्ट, एडमिट कार्ड या आदेश खोजें..."
                  aria-label="योजना, भर्ती या आदेश खोजें"
                  className="w-full pl-10 pr-3 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-l-lg text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0b1f3b] focus:bg-white"
                />
              </div>
              <button
                type="submit"
                className="px-4 sm:px-5 py-2.5 text-sm font-semibold text-white bg-[#0b1f3b] hover:bg-blue-900 border border-[#0b1f3b] rounded-r-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                खोजें
              </button>
            </form>

            {/* Desktop Notification Bell */}
            <div ref={bellRef} className="relative hidden lg:block shrink-0">
              <button
                type="button"
                onClick={() => setBellOpen((v) => !v)}
                aria-label="ताजा अपडेट अलर्ट"
                className="relative p-2.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 hover:text-[#0b1f3b] transition-colors cursor-pointer"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-red-600 text-white text-[11px] font-bold flex items-center justify-center font-tabular">
                    {unreadCount}
                  </span>
                )}
              </button>

              {bellOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden">
                  <div className="px-4 py-3 bg-[#0b1f3b] text-white flex items-center justify-between">
                    <span className="text-xs font-bold">ताजा प्रकाशित सूचनाएं</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-[11px] text-amber-300 hover:underline cursor-pointer"
                      >
                        सभी पढ़ा हुआ मानें
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {latestBellPosts.length === 0 ? (
                      <p className="p-4 text-xs text-slate-500 text-center">
                        अभी कोई नया प्रकाशित अपडेट नहीं है।
                      </p>
                    ) : (
                      latestBellPosts.map((p) => (
                        <Link
                          key={p.id}
                          to={`/post/${p.slug}`}
                          onClick={() => {
                            setBellOpen(false);
                            if (!seenIds.includes(p.id)) {
                              const next = [...seenIds, p.id];
                              setSeenIds(next);
                              try {
                                localStorage.setItem(SEEN_NOTIF_STORAGE_KEY, JSON.stringify(next));
                              } catch {
                                // ignore
                              }
                            }
                          }}
                          className="block px-4 py-2.5 hover:bg-slate-50 transition-colors"
                        >
                          <p className="text-xs font-semibold text-slate-900 line-clamp-2">
                            {p.title}
                          </p>
                          <p className="text-[11px] text-slate-500 mt-1">
                            {p.categoryNameHi || p.categorySlug} · {p.publishedDateLabel || 'नया अपडेट'}
                          </p>
                        </Link>
                      ))
                    )}
                  </div>
                  <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 text-center">
                    <Link
                      to="/search"
                      onClick={() => setBellOpen(false)}
                      className="text-xs font-semibold text-[#0b1f3b] hover:underline"
                    >
                      सभी अपडेट देखें →
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* Three-Dots Utility Menu (Admin Login & Portal Options) */}
            <div ref={dotsRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setDotsOpen((v) => !v)}
                aria-label="अधिक विकल्प"
                aria-expanded={dotsOpen}
                aria-haspopup="menu"
                className="p-2.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 hover:text-[#0b1f3b] transition-colors cursor-pointer"
              >
                <MoreVertical className="w-5 h-5" />
              </button>

              {dotsOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-52 bg-white border border-slate-200 rounded-xl shadow-xl z-50 py-1.5 overflow-hidden"
                >
                  <Link
                    to="/search"
                    role="menuitem"
                    onClick={() => setDotsOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#0b1f3b]"
                  >
                    <Search className="w-3.5 h-3.5 text-slate-500" />
                    <span>सभी अपडेट खोजें</span>
                  </Link>
                  <Link
                    to="/tools"
                    role="menuitem"
                    onClick={() => setDotsOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#0b1f3b]"
                  >
                    <Wrench className="w-3.5 h-3.5 text-slate-500" />
                    <span>PDF व फोटो टूल्स</span>
                  </Link>
                  <Link
                    to="/websites"
                    role="menuitem"
                    onClick={() => setDotsOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#0b1f3b]"
                  >
                    <Bell className="w-3.5 h-3.5 text-slate-500" />
                    <span>सरकारी वेबसाइट पोर्टल</span>
                  </Link>
                  <div className="my-1 border-t border-slate-100" />
                  <Link
                    to="/admin/login"
                    role="menuitem"
                    onClick={() => setDotsOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-blue-50 hover:text-[#0b1f3b]"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-blue-800" />
                    <span>Admin Login</span>
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Bell Dropdown if clicked on mobile */}
      {bellOpen && (
        <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#0b1f3b]">ताजा प्रकाशित सूचनाएं</span>
            <div className="flex items-center gap-3">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="text-[11px] font-semibold text-blue-800 cursor-pointer"
                >
                  Mark Read
                </button>
              )}
              <button
                type="button"
                onClick={() => setBellOpen(false)}
                className="text-xs text-slate-500 cursor-pointer"
              >
                बंद करें
              </button>
            </div>
          </div>
          {latestBellPosts.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">अभी कोई नया प्रकाशित अपडेट नहीं है।</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {latestBellPosts.slice(0, 4).map((p) => (
                <Link
                  key={p.id}
                  to={`/post/${p.slug}`}
                  onClick={() => setBellOpen(false)}
                  className="block py-2 text-xs font-semibold text-slate-900"
                >
                  {p.title}
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3. Dark Navy Blue Navigation Menu (Desktop) */}
      <nav
        aria-label="मुख्य सरकारी नेविगेशन"
        className="hidden lg:block bg-[#0b1f3b] text-white border-t border-blue-950"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-1">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `px-2.5 xl:px-3.5 py-3 text-xs xl:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                    isActive
                      ? 'border-amber-400 text-amber-300 bg-white/10'
                      : 'border-transparent text-white hover:bg-white/10 hover:text-amber-200'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}

            {/* More Dropdown */}
            <div ref={moreRef} className="relative">
              <button
                type="button"
                onClick={() => setMoreOpen((v) => !v)}
                className="inline-flex items-center gap-1 px-3.5 py-3 text-sm font-semibold text-white hover:bg-white/10 hover:text-amber-200 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <span>More</span>
                <ChevronDown className={`w-4 h-4 transition-transform ${moreOpen ? 'rotate-180' : ''}`} />
              </button>

              {moreOpen && (
                <div className="absolute left-0 top-full mt-0 w-64 bg-white text-slate-900 border border-slate-200 rounded-b-xl shadow-xl z-50 py-2">
                  <Link
                    to="/tools"
                    onClick={() => setMoreOpen(false)}
                    className="block px-4 py-2 text-xs font-bold text-[#0b1f3b] hover:bg-slate-100 border-b border-slate-100"
                  >
                    PDF व फोटो टूल्स (JPG to PDF, Compress)
                  </Link>
                  <Link
                    to="/websites"
                    onClick={() => setMoreOpen(false)}
                    className="block px-4 py-2 text-xs font-bold text-[#0b1f3b] hover:bg-slate-100 border-b border-slate-100"
                  >
                    सभी आधिकारिक पोर्टल (Official Links)
                  </Link>
                  <div className="max-h-72 overflow-y-auto py-1">
                    {moreCategories.map((c) => (
                      <Link
                        key={c.id}
                        to={`/category/${c.slug}`}
                        onClick={() => setMoreOpen(false)}
                        className="block px-4 py-2 text-xs font-medium text-slate-700 hover:bg-blue-50 hover:text-[#0b1f3b]"
                      >
                        {c.nameHi}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <Link
            to="/websites"
            className="text-xs font-semibold text-amber-300 hover:text-amber-200 whitespace-nowrap shrink-0"
          >
            आधिकारिक पोर्टल निर्देशिका →
          </Link>
        </div>
      </nav>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-[#0b1f3b] text-white border-t border-blue-900 px-4 py-4 space-y-3 max-h-[75vh] overflow-y-auto">
          <div className="grid grid-cols-2 gap-2">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white"
              >
                {item.label}
              </Link>
            ))}
            <Link
              to="/websites"
              onClick={() => setMobileMenuOpen(false)}
              className="px-3 py-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-amber-300"
            >
              More / सरकारी पोर्टल
            </Link>
          </div>

          <div className="pt-2 border-t border-blue-900">
            <p className="text-[11px] font-semibold text-blue-200 mb-2">अन्य सभी श्रेणियाँ</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {moreCategories.map((cat) => (
                <Link
                  key={cat.id}
                  to={`/category/${cat.slug}`}
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-2.5 py-2 rounded-md text-xs text-slate-200 hover:bg-white/10"
                >
                  {cat.nameHi}
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
