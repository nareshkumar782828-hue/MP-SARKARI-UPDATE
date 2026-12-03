import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  BarChart3,
  Calendar,
  ExternalLink,
  Eye,
  Search,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  subscribeAllCategoriesAdmin,
  subscribeAllPostsAdmin,
  subscribeDailyTrafficAdmin,
} from '../../services/firestoreService';
import type { Category, DailyTraffic, Post } from '../../types/portal';
import { buildRealAnalyticsSummary, computeGrowthPercentage } from '../../utils/analytics';

export function AdminAnalyticsPage() {
  const [traffic, setTraffic] = useState<DailyTraffic[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [range, setRange] = useState<'7d' | '30d'>('7d');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [postSearch, setPostSearch] = useState('');

  useEffect(() => {
    const u1 = subscribeDailyTrafficAdmin(setTraffic);
    const u2 = subscribeAllPostsAdmin(setPosts);
    const u3 = subscribeAllCategoriesAdmin(setCategories);
    return () => {
      u1();
      u2();
      u3();
    };
  }, []);

  const analytics = useMemo(
    () => buildRealAnalyticsSummary(traffic, posts, categories),
    [traffic, posts, categories]
  );

  const activeSeries = range === '7d' ? analytics.dailySeries7 : analytics.dailySeries30;
  const maxDailyViews = Math.max(4, ...activeSeries.map((d) => d.views));

  const chartW = 760;
  const chartH = 240;
  const padL = 42;
  const padR = 20;
  const padT = 20;
  const padB = 36;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const getX = (idx: number) =>
    activeSeries.length <= 1 ? padL : padL + (idx / (activeSeries.length - 1)) * plotW;
  const getY = (val: number) => padT + plotH - (val / maxDailyViews) * plotH;

  const viewsPath = activeSeries
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(d.views).toFixed(1)}`)
    .join(' ');
  const visitorsPath = activeSeries
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(d.visitors).toFixed(1)}`)
    .join(' ');

  const mostViewedPost = analytics.topPosts[0] || null;
  const maxMonthViews = Math.max(4, ...analytics.monthlySeries.map((m) => m.views));

  const filteredPosts = useMemo(() => {
    const q = postSearch.trim().toLowerCase();
    if (!q) return analytics.topPosts;
    return analytics.topPosts.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        (p.categoryNameHi || '').toLowerCase().includes(q) ||
        (p.categoryNameEn || '').toLowerCase().includes(q)
    );
  }, [analytics.topPosts, postSearch]);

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
      prevLabel: `कुल Unique Visitors: ${analytics.totalUniqueVisitors.toLocaleString('en-IN')}`,
      icon: Users,
      accent: 'text-[#0b1f3b] bg-slate-100 border-slate-300',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            वेबसाइट व्यू एनालिटिक्स (Website View Analytics)
          </h1>
          <p className="text-sm text-slate-500">
            Firestore से रीयल-टाइम दैनिक, मासिक, श्रेणी-वार और पोस्ट-वार विज़िटर व व्यू विश्लेषण।
          </p>
        </div>
        <div className="text-xs font-semibold text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2 font-tabular">
          आज के Unique Visitors: {analytics.todayVisitors.toLocaleString('en-IN')}
        </div>
      </div>

      {/* 4 Real Analytics Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          const growth =
            card.prev !== null ? computeGrowthPercentage(card.value, card.prev) : null;
          return (
            <div
              key={card.title}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3"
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

      {/* Most Viewed Post Spotlight */}
      {mostViewedPost && (
        <section className="bg-[#0b1f3b] text-white rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-lg bg-amber-400 text-[#0b1f3b] flex items-center justify-center shrink-0">
              <Award className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-amber-300 uppercase tracking-wider">
                Most Viewed Post (#1 Top Post)
              </p>
              <h2 className="text-base sm:text-lg font-bold text-white line-clamp-1 mt-0.5">
                {mostViewedPost.title}
              </h2>
              <p className="text-xs text-blue-200 mt-0.5 font-tabular">
                {mostViewedPost.categoryNameHi || mostViewedPost.categorySlug} ·{' '}
                {(mostViewedPost.viewCount || 0).toLocaleString('en-IN')} Total Views
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              to={`/post/${mostViewedPost.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#0b1f3b] text-xs font-extrabold whitespace-nowrap"
            >
              <span>View Live</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
            <Link
              to={`/admin/edit-posts?edit=${mostViewedPost.id}`}
              className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold whitespace-nowrap"
            >
              Edit Post
            </Link>
          </div>
        </section>
      )}

      {/* Daily Traffic Graph + Monthly Traffic Graph */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Daily Traffic Graph */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Daily Traffic Chart</h2>
              <p className="text-xs text-slate-500">दैनिक वेबसाइट Views और Unique Visitors</p>
            </div>
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setRange('7d');
                  setHoveredIdx(null);
                }}
                className={`px-3 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                  range === '7d' ? 'bg-[#0b1f3b] text-white' : 'text-slate-700'
                }`}
              >
                7 Days
              </button>
              <button
                type="button"
                onClick={() => {
                  setRange('30d');
                  setHoveredIdx(null);
                }}
                className={`px-3 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                  range === '30d' ? 'bg-[#0b1f3b] text-white' : 'text-slate-700'
                }`}
              >
                30 Days
              </button>
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${chartW} ${chartH}`}
              className="w-full h-60 min-w-[520px]"
              role="img"
              aria-label="Daily website views and visitors chart"
            >
              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                const y = padT + plotH - ratio * plotH;
                const val = Math.round(ratio * maxDailyViews);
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
                const yViews = getY(d.views);
                const yVis = getY(d.visitors);
                const showLabel =
                  range === '7d' || idx % 5 === 0 || idx === activeSeries.length - 1;
                return (
                  <g
                    key={d.dateKey}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={x}
                      cy={yViews}
                      r={hoveredIdx === idx ? 5 : range === '7d' ? 3.5 : 2.5}
                      fill="#1d4ed8"
                    />
                    <circle
                      cx={x}
                      cy={yVis}
                      r={hoveredIdx === idx ? 4.5 : range === '7d' ? 3 : 2}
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

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
            <div className="flex items-center gap-4 font-semibold">
              <span className="inline-flex items-center gap-1.5 text-blue-700">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-700" />
                <span>Daily Views</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-emerald-700">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
                <span>Unique Visitors</span>
              </span>
            </div>
            {hoveredIdx !== null && activeSeries[hoveredIdx] ? (
              <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 font-tabular text-slate-800">
                <strong>{activeSeries[hoveredIdx].label}</strong>: Views{' '}
                <strong>{activeSeries[hoveredIdx].views.toLocaleString('en-IN')}</strong> ·
                Visitors <strong>{activeSeries[hoveredIdx].visitors.toLocaleString('en-IN')}</strong>
              </div>
            ) : (
              <span className="text-slate-500">किसी भी तारीख के बिंदु पर माउस ले जाएं</span>
            )}
          </div>
        </div>

        {/* Monthly Traffic Bar Chart */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Monthly Traffic Chart</h2>
              <p className="text-xs text-slate-500">पिछले 6 महीनों का कुल मासिक ट्रैफ़िक</p>
            </div>
            <BarChart3 className="w-5 h-5 text-[#0b1f3b]" />
          </div>

          <div className="space-y-3 pt-2">
            {analytics.monthlySeries.map((m) => {
              const pct = maxMonthViews > 0 ? Math.round((m.views / maxMonthViews) * 100) : 0;
              return (
                <div key={m.monthKey} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800">{m.label}</span>
                    <span className="font-tabular text-slate-600">
                      {m.views.toLocaleString('en-IN')} views ·{' '}
                      {m.visitors.toLocaleString('en-IN')} visitors
                    </span>
                  </div>
                  <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full bg-[#1d4ed8] rounded-full transition-all"
                      style={{ width: `${Math.max(m.views > 0 ? 4 : 0, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Category-Wise Views */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-bold text-slate-900">Category-Wise Views</h2>
          <p className="text-xs text-slate-500">प्रत्येक श्रेणी में पोस्ट की संख्या और कुल पाठक व्यू</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <th className="py-3 px-4 font-semibold">Sr. No.</th>
                <th className="py-3 px-4 font-semibold">Category Name</th>
                <th className="py-3 px-4 font-semibold">Total Posts</th>
                <th className="py-3 px-4 font-semibold">Total Views</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {analytics.categoryBreakdown.map((cat, idx) => (
                <tr key={cat.slug} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-tabular text-slate-500">{idx + 1}</td>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-slate-900">{cat.nameHi}</p>
                    <p className="text-[11px] text-slate-500">{cat.nameEn}</p>
                  </td>
                  <td className="py-3 px-4 font-tabular font-semibold text-slate-800">
                    {cat.postCount}
                  </td>
                  <td className="py-3 px-4 font-tabular font-bold text-blue-800">
                    {cat.views.toLocaleString('en-IN')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Individual Post Views */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Individual Post Views</h2>
            <p className="text-xs text-slate-500">सभी पोस्ट के वास्तविक व्यू का क्रमबद्ध विवरण</p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={postSearch}
              onChange={(e) => setPostSearch(e.target.value)}
              placeholder="पोस्ट या श्रेणी खोजें..."
              className="w-full pl-9 pr-3 py-1.5 text-xs sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0b1f3b]"
            />
          </div>
        </div>
        {filteredPosts.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">कोई पोस्ट उपलब्ध नहीं है।</div>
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
                  <th className="py-3 px-4 font-semibold text-right">Views</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPosts.map((p, idx) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-tabular text-slate-500">{idx + 1}</td>
                    <td className="py-3 px-4 font-semibold text-slate-900 max-w-md">
                      <Link to={`/admin/edit-posts?edit=${p.id}`} className="hover:text-blue-800 line-clamp-1">
                        {p.title}
                      </Link>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {p.categoryNameHi || p.categorySlug}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 font-tabular whitespace-nowrap">
                      {p.publishedDateLabel || '—'}
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      <span
                        className={`font-bold ${
                          p.status === 'published' ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {p.status === 'published' ? 'Published' : 'Draft'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-tabular font-bold text-[#0b1f3b] whitespace-nowrap">
                      {(p.viewCount || 0).toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
