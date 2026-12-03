import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  Bell,
  Briefcase,
  Building2,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Eye,
  FileCheck2,
  FileText,
  Landmark,
  MapPin,
  Megaphone,
  TrendingUp,
  Wrench,
} from 'lucide-react';
import { PostCard } from '../../components/public/PostCard';
import { VideoSection } from '../../components/public/VideoSection';
import { usePublicData } from '../../context/PublicDataContext';
import { PORTAL_THUMBNAILS } from '../../data/seedData';
import { TOOLS_CATALOG } from '../../data/toolsCatalog';
import { registerPushSubscriber } from '../../services/firestoreService';
import { applyPageSeo } from '../../utils/seo';

function EmptySectionNotice({
  title,
  officialUrl,
  officialLabel,
}: {
  title: string;
  officialUrl: string;
  officialLabel: string;
}) {
  return (
    <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <p className="text-sm font-medium text-slate-900">{title}</p>
        <p className="text-xs text-slate-500 mt-1">
          जैसे ही एडमिन द्वारा नया प्रमाणित अपडेट प्रकाशित किया जाएगा, वह यहाँ तुरंत दिखाई देगा।
        </p>
      </div>
      <a
        href={officialUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0b1f3b] bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
      >
        <span>{officialLabel}</span>
        <ExternalLink className="w-3.5 h-3.5" />
      </a>
    </div>
  );
}

const FEATURED_IMPORTANT_LINKS = [
  { label: 'India.gov.in', subtitle: 'राष्ट्रीय पोर्टल (भारत सरकार)', url: 'https://www.india.gov.in/' },
  { label: 'Employment News', subtitle: 'साप्ताहिक आधिकारिक रोजगार समाचार', url: 'https://www.employmentnews.gov.in/' },
  { label: 'UPSC', subtitle: 'संघ लोक सेवा आयोग', url: 'https://upsc.gov.in/' },
  { label: 'SSC', subtitle: 'कर्मचारी चयन आयोग', url: 'https://ssc.gov.in/' },
  { label: 'Railway', subtitle: 'रेलवे भर्ती बोर्ड (RRB)', url: 'https://www.rrbapply.gov.in/' },
  { label: 'National Career Service', subtitle: 'राष्ट्रीय करियर सेवा (NCS)', url: 'https://www.ncs.gov.in/' },
];

export function HomePage() {
  const { posts, categories, importantLinks, websiteSettings, loading } = usePublicData();
  const [selectedTab, setSelectedTab] = useState<string>('all');
  const [leftHeroErr, setLeftHeroErr] = useState(false);
  const [rightHeroErr, setRightHeroErr] = useState(false);
  const [pushStatus, setPushStatus] = useState<
    'idle' | 'saving' | 'enabled' | 'denied' | 'unsupported'
  >('idle');
  const [pushCategories, setPushCategories] = useState<string[]>([
    'mp-government-jobs',
    'mp-government-schemes',
    'important-government-orders',
  ]);

  useEffect(() => {
    applyPageSeo({
      title:
        websiteSettings?.seoTitle ||
        `${websiteSettings?.siteName || 'MP SARKARI UPDATE'} – मध्य प्रदेश सरकारी योजना, भर्ती व अपडेट पोर्टल`,
      description:
        websiteSettings?.seoDescription ||
        websiteSettings?.taglineHi ||
        'मध्य प्रदेश की सरकारी योजना, भर्ती, प्रवेश पत्र, परीक्षा परिणाम और सभी महत्वपूर्ण सरकारी अपडेट एक ही जगह।',
      keywords:
        websiteSettings?.seoKeywords ||
        'MP Sarkari Update, MP Yojana, MP Government Jobs, MPESB, MPPSC, Samagra ID, Admit Card, Result',
      type: 'website',
      image: PORTAL_THUMBNAILS.heroMpMap,
    });
  }, [websiteSettings]);

  const handleEnableBrowserAlerts = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPushStatus('unsupported');
      return;
    }
    setPushStatus('saving');
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setPushStatus('denied');
        return;
      }
      const existingToken = localStorage.getItem('mp_sarkari_push_id');
      const browserToken =
        existingToken ||
        `web_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem('mp_sarkari_push_id', browserToken);
      await registerPushSubscriber(browserToken, pushCategories);
      setPushStatus('enabled');
      new Notification('MP SARKARI UPDATE', {
        body: 'सरकारी योजना, भर्ती व महत्वपूर्ण नोटिस के ब्राउज़र अलर्ट सक्रिय हो गए हैं।',
      });
    } catch {
      setPushStatus('denied');
    }
  };

  const togglePushCategory = (slug: string) => {
    setPushCategories((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]
    );
  };

  const breakingPosts = posts.filter((p) => p.isBreaking);
  const filteredLatest =
    selectedTab === 'all'
      ? posts.slice(0, 6)
      : posts.filter((p) => p.categorySlug === selectedTab).slice(0, 6);

  const rightPanelUpdates = posts.slice(0, 7);

  const trendingPosts = [...posts]
    .sort((a, b) => (b.viewCount || 0) - (a.viewCount || 0))
    .slice(0, 5);

  const jobPosts = posts
    .filter(
      (p) =>
        p.categorySlug === 'mp-government-jobs' ||
        p.categorySlug === 'central-government-jobs' ||
        p.categorySlug === 'rojgar-updates'
    )
    .slice(0, 6);

  const schemePosts = posts
    .filter(
      (p) =>
        p.categorySlug === 'mp-government-schemes' ||
        p.categorySlug === 'scholarships' ||
        p.categorySlug === 'samagra-id'
    )
    .slice(0, 6);

  const admitCardPosts = posts.filter((p) => p.categorySlug === 'admit-card').slice(0, 4);
  const resultPosts = posts.filter((p) => p.categorySlug === 'results').slice(0, 4);

  const quickCategoryCards = [
    {
      title: 'सरकारी नौकरी',
      to: '/category/mp-government-jobs',
      icon: Briefcase,
      cardClass: 'bg-blue-700 hover:bg-blue-800 text-white',
    },
    {
      title: 'सरकारी योजना',
      to: '/category/mp-government-schemes',
      icon: Landmark,
      cardClass: 'bg-emerald-700 hover:bg-emerald-800 text-white',
    },
    {
      title: 'सरकारी आदेश',
      to: '/category/important-government-orders',
      icon: FileText,
      cardClass: 'bg-indigo-700 hover:bg-indigo-800 text-white',
    },
    {
      title: 'विभागीय नोटिस',
      to: '/category/mp-government-news',
      icon: Megaphone,
      cardClass: 'bg-amber-600 hover:bg-amber-700 text-white',
    },
    {
      title: 'रिजल्ट',
      to: '/category/results',
      icon: Award,
      cardClass: 'bg-rose-600 hover:bg-rose-700 text-white',
    },
    {
      title: 'एडमिट कार्ड',
      to: '/category/admit-card',
      icon: CreditCard,
      cardClass: 'bg-purple-700 hover:bg-purple-800 text-white',
    },
    {
      title: 'सभी राज्य',
      to: '/category/other-government-updates',
      icon: MapPin,
      cardClass: 'bg-teal-700 hover:bg-teal-800 text-white',
    },
    {
      title: 'केंद्रीय विभाग',
      to: '/category/central-government-jobs',
      icon: Building2,
      cardClass: 'bg-slate-800 hover:bg-slate-900 text-white',
    },
  ];

  // Merge custom important links cleanly while keeping requested 6 core central links visible
  const displayedImportantLinks = FEATURED_IMPORTANT_LINKS.map((item) => {
    const matched = importantLinks.find(
      (dbLink) =>
        dbLink.titleEn.toLowerCase() === item.label.toLowerCase() ||
        dbLink.url.replace(/\/+$/, '') === item.url.replace(/\/+$/, '')
    );
    return {
      label: item.label,
      subtitle: matched?.descriptionHi || item.subtitle,
      url: matched?.url || item.url,
    };
  });

  return (
    <main className="bg-slate-50 min-h-screen">
      {/* Breaking / Latest News Ticker */}
      <div className="bg-[#09172e] text-slate-100 border-b border-blue-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex items-center gap-3 overflow-x-auto">
          <span className="px-2 py-0.5 rounded bg-red-600 text-[11px] font-bold text-white whitespace-nowrap shrink-0">
            ताजा सूचना
          </span>
          {breakingPosts.length > 0 ? (
            <div className="flex items-center gap-6 text-xs sm:text-sm whitespace-nowrap">
              {breakingPosts.slice(0, 4).map((bp) => (
                <Link
                  key={bp.id}
                  to={`/post/${bp.slug}`}
                  className="hover:text-amber-300 transition-colors"
                >
                  {bp.title}
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-xs sm:text-sm text-slate-300 whitespace-nowrap">
              मध्य प्रदेश और केंद्र सरकार की योजनाओं, भर्तियों, प्रवेश पत्र, परीक्षा परिणाम एवं सरकारी आदेशों का सत्यापित सूचना पोर्टल।
            </p>
          )}
        </div>
      </div>

      {/* HERO BANNER */}
      <section className="bg-gradient-to-br from-[#0b1f3b] via-[#102d59] to-[#0b1f3b] text-white border-b border-blue-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-9">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* Left Side: Government-themed illustration */}
            <div className="lg:col-span-3 order-2 lg:order-1">
              <div className="aspect-[4/3] rounded-xl overflow-hidden border border-white/15 bg-blue-950/60 shadow-lg">
                {!leftHeroErr ? (
                  <img
                    src={PORTAL_THUMBNAILS.heroCitizen}
                    alt="नागरिक सेवाएं एवं सरकारी दस्तावेज़ पोर्टल चित्रण"
                    decoding="async"
                    fetchPriority="high"
                    referrerPolicy="no-referrer"
                    onError={() => setLeftHeroErr(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-gradient-to-br from-blue-900 to-slate-900">
                    <Landmark className="w-10 h-10 text-amber-300 mb-2" />
                    <span className="text-xs font-semibold text-blue-100">
                      भारत एवं मध्य प्रदेश नागरिक सेवाएं
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Center: Main Hindi Headline + Subtitle + CTA */}
            <div className="lg:col-span-6 order-1 lg:order-2 text-center space-y-4 px-2">
              <p className="text-xs font-bold tracking-wider text-amber-300">
                मध्य प्रदेश एवं अखिल भारतीय सरकारी सूचना केंद्र
              </p>
              <h1
                className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-white leading-snug"
                style={{ textWrap: 'balance' }}
              >
                सरकारी योजनाओं की पूरी जानकारी अब एक ही जगह
              </h1>
              <p className="text-sm sm:text-base text-blue-100 max-w-xl mx-auto leading-relaxed">
                सभी सरकारी भर्तियां, योजनाएं और सरकारी आदेश
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                <a
                  href="#latest-updates"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#0b1f3b] text-sm font-extrabold shadow-md transition-colors whitespace-nowrap"
                >
                  <span>यहां देखें पूरी अपडेट</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
                <Link
                  to="/websites"
                  className="inline-flex items-center gap-1.5 px-4 py-3 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-semibold border border-white/20 transition-colors whitespace-nowrap"
                >
                  <span>आधिकारिक पोर्टल</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            {/* Right Side: Madhya Pradesh Map & Government Building Imagery */}
            <div className="lg:col-span-3 order-3">
              <div className="aspect-[4/3] rounded-xl overflow-hidden border border-white/15 bg-blue-950/60 shadow-lg">
                {!rightHeroErr ? (
                  <img
                    src={PORTAL_THUMBNAILS.heroMpMap}
                    alt="मध्य प्रदेश मानचित्र और राज्य शासन भवन"
                    decoding="async"
                    fetchPriority="high"
                    referrerPolicy="no-referrer"
                    onError={() => setRightHeroErr(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-gradient-to-br from-blue-900 to-slate-900">
                    <Building2 className="w-10 h-10 text-amber-300 mb-2" />
                    <span className="text-xs font-semibold text-blue-100">
                      मध्य प्रदेश शासन एवं प्रशासन
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 8 QUICK CATEGORY CARDS */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3">
            {quickCategoryCards.map((card) => {
              const Icon = card.icon;
              return (
                <Link
                  key={card.title}
                  to={card.to}
                  className={`rounded-xl p-4 flex flex-col items-center justify-center text-center gap-2.5 shadow-sm transition-transform duration-150 hover:-translate-y-0.5 ${card.cardClass}`}
                >
                  <div className="w-10 h-10 rounded-lg bg-white/20 flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-xs sm:text-sm font-bold leading-snug">
                    {card.title}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* FREE DOCUMENT & EXAM PHOTO TOOLS STRIP */}
      <section className="bg-slate-100/80 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-[#0b1f3b] text-amber-300 flex items-center justify-center shrink-0">
                <Wrench className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                  मुफ्त PDF, फोटो साइज (KB) व फॉर्म टूल्स
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-600">
                  ऑनलाइन फॉर्म भरने के लिए फोटो, साइन, नाम-तारीख पट्टी और PDF तुरंत तैयार करें
                </p>
              </div>
            </div>
            <Link
              to="/tools"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0b1f3b] hover:bg-blue-900 text-white text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
            >
              <span>सभी 9 टूल्स खोलें</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9 gap-2.5">
            {TOOLS_CATALOG.map((tool) => (
              <Link
                key={tool.id}
                to={`/tools/${tool.id}`}
                className="bg-white border border-slate-200 hover:border-[#0b1f3b] rounded-lg p-2.5 transition-colors flex flex-col justify-between gap-1"
              >
                <span className="text-xs font-bold text-[#0b1f3b] leading-tight line-clamp-1">
                  {tool.titleEn}
                </span>
                <span className="text-[11px] font-medium text-slate-600 leading-tight line-clamp-2">
                  {tool.titleHi}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-12">
        {/* LATEST UPDATES + RIGHT-SIDE "ताजा सरकारी अपडेट" PANEL */}
        <section id="latest-updates" className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Main Left Column: Filtered Published Updates */}
          <div className="lg:col-span-8 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  नवीनतम सरकारी अपडेट
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-1">
                  श्रेणी के अनुसार हाल ही में प्रकाशित सरकारी जानकारी देखें।
                </p>
              </div>
              <Link
                to="/search"
                className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[#0b1f3b] hover:underline whitespace-nowrap shrink-0"
              >
                <span>सभी अपडेट खोजें</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            {/* Interactive Category Filter Tabs */}
            <div className="flex items-center gap-1.5 p-1 bg-slate-200/75 rounded-lg overflow-x-auto">
              <button
                type="button"
                onClick={() => setSelectedTab('all')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedTab === 'all'
                    ? 'bg-white text-[#0b1f3b] shadow-sm'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                सभी अपडेट
              </button>
              {categories.slice(0, 6).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedTab(cat.slug)}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedTab === cat.slug
                      ? 'bg-white text-[#0b1f3b] shadow-sm'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  {cat.nameHi}
                </button>
              ))}
            </div>

            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="bg-white border border-slate-200 rounded-xl h-72 animate-pulse"
                  />
                ))}
              </div>
            ) : filteredLatest.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {filteredLatest.map((post) => (
                  <PostCard key={post.id} post={post} />
                ))}
              </div>
            ) : (
              <EmptySectionNotice
                title="इस श्रेणी में अभी कोई प्रकाशित अपडेट उपलब्ध नहीं है।"
                officialUrl="https://mp.gov.in/"
                officialLabel="MP शासन पोर्टल देखें"
              />
            )}
          </div>

          {/* Right-Side Sidebar: ताजा सरकारी अपडेट + Trending Now */}
          <aside className="lg:col-span-4 space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
              <div className="px-5 py-3.5 bg-[#0b1f3b] text-white flex items-center justify-between">
                <h2 className="text-base font-bold">ताजा सरकारी अपडेट</h2>
                <Link
                  to="/search"
                  className="text-xs font-semibold text-amber-300 hover:underline whitespace-nowrap"
                >
                  View All →
                </Link>
              </div>

              {loading ? (
                <div className="p-5 space-y-3">
                  {[1, 2, 3, 4].map((n) => (
                    <div key={n} className="h-14 bg-slate-100 rounded-lg animate-pulse" />
                  ))}
                </div>
              ) : rightPanelUpdates.length === 0 ? (
                <div className="p-6 text-center space-y-2">
                  <p className="text-sm font-semibold text-slate-800">
                    अभी कोई सत्यापित अपडेट प्रकाशित नहीं है
                  </p>
                  <p className="text-xs text-slate-500">
                    जैसे ही एडमिन नई भर्ती, योजना या सरकारी आदेश प्रकाशित करेंगे, वे यहाँ दिखाई देंगे।
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {rightPanelUpdates.map((item, idx) => (
                    <li key={item.id} className="p-4 hover:bg-slate-50 transition-colors">
                      <div className="flex items-center gap-2 text-[11px] mb-1">
                        {idx < 3 && (
                          <span className="px-1.5 py-0.5 rounded bg-red-600 text-white font-bold uppercase tracking-wide text-[10px]">
                            New
                          </span>
                        )}
                        <span className="font-semibold text-[#0b1f3b]">
                          {item.categoryNameHi || item.categorySlug}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <time className="text-slate-500 font-tabular">
                          {item.publishedDateLabel || 'नवीनतम'}
                        </time>
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900 leading-snug line-clamp-2">
                        <Link to={`/post/${item.slug}`} className="hover:text-[#0b1f3b]">
                          {item.title}
                        </Link>
                      </h3>
                      <div className="mt-2">
                        <Link
                          to={`/post/${item.slug}`}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-800 hover:underline"
                        >
                          <span>View Details</span>
                          <ArrowRight className="w-3 h-3" />
                        </Link>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 text-center">
                <Link
                  to="/search"
                  className="inline-flex items-center justify-center gap-1.5 w-full py-2 rounded-lg bg-[#0b1f3b] hover:bg-blue-900 text-white text-xs font-semibold transition-colors"
                >
                  <span>View All Updates</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            {/* Trending Now Sidebar Widget */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
              <div className="px-5 py-3.5 bg-gradient-to-r from-[#0b1f3b] to-[#1e3a8a] text-white flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-amber-300 shrink-0" />
                  <h2 className="text-base font-bold">Trending Now</h2>
                </div>
                <span className="text-[11px] font-semibold text-amber-300">सर्वाधिक पढ़े गए</span>
              </div>

              {loading ? (
                <div className="p-5 space-y-3">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
                  ))}
                </div>
              ) : trendingPosts.length === 0 ? (
                <div className="p-6 text-center space-y-1">
                  <p className="text-sm font-semibold text-slate-800">
                    अभी ट्रेंडिंग अपडेट उपलब्ध नहीं हैं
                  </p>
                  <p className="text-xs text-slate-500">
                    पाठकों द्वारा सर्वाधिक देखे जाने वाले लेख यहाँ स्वतः क्रमबद्ध होंगे।
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {trendingPosts.map((item, idx) => (
                    <li key={item.id} className="p-4 hover:bg-slate-50 transition-colors">
                      <Link to={`/post/${item.slug}`} className="flex items-start gap-3 group">
                        <span className="w-7 h-7 rounded-lg bg-slate-100 group-hover:bg-[#0b1f3b] group-hover:text-amber-300 text-[#0b1f3b] text-xs font-extrabold flex items-center justify-center shrink-0 font-tabular transition-colors">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <div className="min-w-0 flex-1">
                          <h3 className="text-sm font-semibold text-slate-900 group-hover:text-[#0b1f3b] leading-snug line-clamp-2 transition-colors">
                            {item.title}
                          </h3>
                          <div className="mt-1.5 flex items-center gap-2 text-[11px] text-slate-500">
                            <span className="font-medium text-blue-900 truncate">
                              {item.categoryNameHi || item.categorySlug}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 font-tabular whitespace-nowrap shrink-0">
                              <Eye className="w-3 h-3 text-slate-400" />
                              <span>{(item.viewCount || 0).toLocaleString('en-IN')} views</span>
                            </span>
                          </div>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>
        </section>

        {/* THREE MAIN CONTENT CARDS */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Card 1: Latest Sarkari Bharti (Blue Heading) */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
            <div className="px-5 py-3.5 bg-blue-800 text-white flex items-center justify-between">
              <h2 className="text-base font-bold">Latest Sarkari Bharti</h2>
              <Link
                to="/category/mp-government-jobs"
                className="text-xs font-semibold text-blue-100 hover:text-white hover:underline whitespace-nowrap"
              >
                सभी देखें →
              </Link>
            </div>
            <div className="p-4 flex-1">
              {jobPosts.length > 0 ? (
                <ul className="divide-y divide-slate-100">
                  {jobPosts.map((post) => (
                    <li key={post.id} className="py-2.5">
                      <Link
                        to={`/post/${post.slug}`}
                        className="text-sm font-semibold text-slate-900 hover:text-blue-800 line-clamp-2 block"
                      >
                        {post.title}
                      </Link>
                      <p className="text-xs text-slate-500 mt-1 font-tabular">
                        {post.publishedDateLabel || 'भर्ती अपडेट'}
                        {post.lastDate ? ` · अंतिम तिथि: ${post.lastDate}` : ''}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptySectionNotice
                  title="MPESB, MPPSC और केंद्रीय भर्तियों की नई सूचनाएं प्रकाशित होने पर यहाँ दिखेंगी।"
                  officialUrl="https://esb.mp.gov.in/"
                  officialLabel="MPESB पोर्टल"
                />
              )}
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200">
              <Link
                to="/category/mp-government-jobs"
                className="text-xs font-bold text-blue-800 hover:underline inline-flex items-center gap-1"
              >
                <span>सभी सरकारी भर्तियां देखें</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Card 2: Government Schemes (Green Heading) */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
            <div className="px-5 py-3.5 bg-emerald-700 text-white flex items-center justify-between">
              <h2 className="text-base font-bold">Government Schemes</h2>
              <Link
                to="/category/mp-government-schemes"
                className="text-xs font-semibold text-emerald-100 hover:text-white hover:underline whitespace-nowrap"
              >
                सभी देखें →
              </Link>
            </div>
            <div className="p-4 flex-1">
              {schemePosts.length > 0 ? (
                <ul className="divide-y divide-slate-100">
                  {schemePosts.map((post) => (
                    <li key={post.id} className="py-2.5">
                      <Link
                        to={`/post/${post.slug}`}
                        className="text-sm font-semibold text-slate-900 hover:text-emerald-700 line-clamp-2 block"
                      >
                        {post.title}
                      </Link>
                      <p className="text-xs text-slate-500 mt-1 font-tabular">
                        {post.categoryNameHi || 'सरकारी योजना'} ·{' '}
                        {post.publishedDateLabel || 'ताजा अपडेट'}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptySectionNotice
                  title="मध्य प्रदेश और केंद्र की जनकल्याणकारी योजनाओं के नए अपडेट यहाँ दिखेंगे।"
                  officialUrl="https://mp.gov.in/"
                  officialLabel="mp.gov.in"
                />
              )}
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200">
              <Link
                to="/category/mp-government-schemes"
                className="text-xs font-bold text-emerald-700 hover:underline inline-flex items-center gap-1"
              >
                <span>सभी सरकारी योजनाएं देखें</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Card 3: Important Links (Purple Heading) */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
            <div className="px-5 py-3.5 bg-purple-700 text-white flex items-center justify-between">
              <h2 className="text-base font-bold">Important Links</h2>
              <Link
                to="/websites"
                className="text-xs font-semibold text-purple-100 hover:text-white hover:underline whitespace-nowrap"
              >
                सभी पोर्टल →
              </Link>
            </div>
            <div className="p-4 flex-1">
              <ul className="divide-y divide-slate-100">
                {displayedImportantLinks.map((item) => (
                  <li key={item.label} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{item.label}</p>
                      <p className="text-xs text-slate-500 truncate">{item.subtitle}</p>
                    </div>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-purple-800 bg-purple-50 hover:bg-purple-100 border border-purple-200 whitespace-nowrap shrink-0"
                    >
                      <span>खोलें</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200">
              <Link
                to="/websites"
                className="text-xs font-bold text-purple-800 hover:underline inline-flex items-center gap-1"
              >
                <span>सभी MP व केंद्रीय पोर्टल देखें</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </section>

        {/* Admit Card & Results Section */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-8 pt-6 border-t border-slate-200">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-slate-900">प्रवेश पत्र (Admit Card)</h2>
              <Link
                to="/category/admit-card"
                className="text-xs font-semibold text-[#0b1f3b] hover:underline"
              >
                सभी देखें
              </Link>
            </div>
            {admitCardPosts.length > 0 ? (
              <div className="space-y-3">
                {admitCardPosts.map((post) => (
                  <PostCard key={post.id} post={post} compact />
                ))}
              </div>
            ) : (
              <EmptySectionNotice
                title="परीक्षा प्रवेश पत्र के सक्रिय लिंक उपलब्ध होते ही यहाँ प्रकाशित किए जाएंगे।"
                officialUrl="https://esb.mp.gov.in/"
                officialLabel="MPESB एडमिट कार्ड"
              />
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-slate-900">परीक्षा परिणाम (Results)</h2>
              <Link
                to="/category/results"
                className="text-xs font-semibold text-[#0b1f3b] hover:underline"
              >
                सभी देखें
              </Link>
            </div>
            {resultPosts.length > 0 ? (
              <div className="space-y-3">
                {resultPosts.map((post) => (
                  <PostCard key={post.id} post={post} compact />
                ))}
              </div>
            ) : (
              <EmptySectionNotice
                title="घोषित परीक्षा परिणाम और मेरिट सूची यहाँ प्रकाशित की जाएंगी।"
                officialUrl="https://mppsc.mp.gov.in/"
                officialLabel="MPPSC परिणाम देखें"
              />
            )}
          </div>
        </section>

        {/* Video Section */}
        <VideoSection posts={posts} />

        {/* All 14 Categories Directory */}
        <section className="pt-6 border-t border-slate-200">
          <div className="mb-5">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">सभी सरकारी श्रेणियाँ</h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              अपनी आवश्यकता के अनुसार विषय चुनें।
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {categories.map((cat) => (
              <Link
                key={cat.id}
                to={`/category/${cat.slug}`}
                className="bg-white border border-slate-200 rounded-xl p-4 hover:border-[#0b1f3b] transition-colors flex flex-col justify-between gap-2"
              >
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{cat.nameHi}</h3>
                  {cat.descriptionHi && (
                    <p className="text-xs text-slate-600 mt-1 line-clamp-2 leading-relaxed">
                      {cat.descriptionHi}
                    </p>
                  )}
                </div>
                <span className="text-xs font-semibold text-[#0b1f3b] inline-flex items-center gap-1 pt-1">
                  <span>अपडेट देखें</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </Link>
            ))}
          </div>
        </section>

        {/* Mobile Browser Push Notification Subscription */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-7 space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#0b1f3b]">
                <Bell className="w-4 h-4" />
                <span>मोबाइल व ब्राउज़र नोटिफिकेशन अलर्ट</span>
              </div>
              <h2 className="text-xl font-bold text-slate-900">
                नई भर्ती, सरकारी योजना और आवश्यक आदेश की तुरंत सूचना पाएं
              </h2>
              <p className="text-sm text-slate-600">
                अपनी पसंद की श्रेणियाँ चुनें और मोबाइल ब्राउज़र पर निःशुल्क अलर्ट सक्रिय करें।
              </p>

              <div className="flex flex-wrap gap-2 pt-2">
                {[
                  { slug: 'mp-government-jobs', label: 'नई भर्ती अलर्ट' },
                  { slug: 'mp-government-schemes', label: 'सरकारी योजना अलर्ट' },
                  { slug: 'important-government-orders', label: 'महत्वपूर्ण नोटिस अलर्ट' },
                  { slug: 'admit-card', label: 'प्रवेश पत्र व परिणाम' },
                ].map((opt) => {
                  const active = pushCategories.includes(opt.slug);
                  return (
                    <button
                      key={opt.slug}
                      type="button"
                      onClick={() => togglePushCategory(opt.slug)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0b1f3b] text-white border-[#0b1f3b]'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-5 flex flex-col sm:items-end justify-center gap-3">
              <button
                type="button"
                onClick={handleEnableBrowserAlerts}
                disabled={pushStatus === 'saving'}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#0b1f3b] hover:bg-blue-900 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
              >
                <FileCheck2 className="w-4 h-4" />
                <span>
                  {pushStatus === 'saving'
                    ? 'सक्रिय किया जा रहा है...'
                    : pushStatus === 'enabled'
                    ? 'नोटिफिकेशन सक्रिय हैं'
                    : 'ब्राउज़र अलर्ट चालू करें'}
                </span>
              </button>
              {pushStatus === 'enabled' && (
                <p className="text-xs text-emerald-700 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>अलर्ट सफलतापूर्वक सक्रिय हो गए हैं।</span>
                </p>
              )}
              {pushStatus === 'denied' && (
                <p className="text-xs text-red-700">
                  ब्राउज़र ने अनुमति अस्वीकार की है। कृपया ब्राउज़र सेटिंग्स से अनुमति दें।
                </p>
              )}
              {pushStatus === 'unsupported' && (
                <p className="text-xs text-amber-700">
                  आपका ब्राउज़र पुश नोटिफिकेशन का समर्थन नहीं करता।
                </p>
              )}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
