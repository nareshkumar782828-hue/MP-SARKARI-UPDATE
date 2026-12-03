import type { Category, DailyTraffic, Post } from '../types/portal';

export function formatIstDateKey(date: Date): string {
  try {
    return date.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function getRecentDateKeys(daysCount: number, offsetDays = 0): string[] {
  const keys: string[] = [];
  const base = new Date();
  base.setDate(base.getDate() - offsetDays);
  for (let i = daysCount - 1; i >= 0; i--) {
    const d = new Date(base);
    d.setDate(base.getDate() - i);
    keys.push(formatIstDateKey(d));
  }
  return keys;
}

export function computeGrowthPercentage(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

export interface AnalyticsSummary {
  todayViews: number;
  yesterdayViews: number;
  todayVisitors: number;
  last7DaysViews: number;
  prev7DaysViews: number;
  last30DaysViews: number;
  prev30DaysViews: number;
  totalWebsiteViews: number;
  totalUniqueVisitors: number;
  dailySeries7: Array<{ dateKey: string; label: string; views: number; visitors: number; postViews: number }>;
  dailySeries30: Array<{ dateKey: string; label: string; views: number; visitors: number; postViews: number }>;
  monthlySeries: Array<{ monthKey: string; label: string; views: number; visitors: number }>;
  categoryBreakdown: Array<{ slug: string; nameHi: string; nameEn: string; postCount: number; views: number }>;
  topPosts: Post[];
}

export function buildRealAnalyticsSummary(
  traffic: DailyTraffic[],
  posts: Post[],
  categories: Category[]
): AnalyticsSummary {
  const byDate = new Map<string, DailyTraffic>();
  for (const row of traffic) {
    if (row.dateKey) {
      byDate.set(row.dateKey, row);
    }
  }

  const todayKey = formatIstDateKey(new Date());
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterdayKey = formatIstDateKey(yesterdayDate);

  const todayRow = byDate.get(todayKey);
  const yesterdayRow = byDate.get(yesterdayKey);

  const last7Keys = getRecentDateKeys(7, 0);
  const prev7Keys = getRecentDateKeys(7, 7);
  const last30Keys = getRecentDateKeys(30, 0);
  const prev30Keys = getRecentDateKeys(30, 30);

  const sumViewsForKeys = (keys: string[]) =>
    keys.reduce((acc, k) => acc + (byDate.get(k)?.views || 0), 0);

  const todayViews = todayRow?.views || 0;
  const yesterdayViews = yesterdayRow?.views || 0;
  const todayVisitors = todayRow?.visitors || 0;
  const last7DaysViews = sumViewsForKeys(last7Keys);
  const prev7DaysViews = sumViewsForKeys(prev7Keys);
  const last30DaysViews = sumViewsForKeys(last30Keys);
  const prev30DaysViews = sumViewsForKeys(prev30Keys);

  const trafficTotalViews = traffic.reduce((acc, row) => acc + (row.views || 0), 0);
  const postViewSum = posts.reduce((acc, p) => acc + (p.viewCount || 0), 0);
  const totalWebsiteViews = Math.max(trafficTotalViews, postViewSum);
  const totalUniqueVisitors = traffic.reduce((acc, row) => acc + (row.visitors || 0), 0);

  const buildSeries = (keys: string[]) =>
    keys.map((k) => {
      const row = byDate.get(k);
      const parsed = new Date(`${k}T00:00:00`);
      const label = Number.isNaN(parsed.getTime())
        ? k
        : parsed.toLocaleDateString('hi-IN', { day: '2-digit', month: 'short' });
      return {
        dateKey: k,
        label,
        views: row?.views || 0,
        visitors: row?.visitors || 0,
        postViews: row?.postViews || 0,
      };
    });

  // Monthly aggregation from real daily_traffic docs (last 6 months)
  const monthMap = new Map<string, { views: number; visitors: number }>();
  for (const row of traffic) {
    if (!row.dateKey || row.dateKey.length < 7) continue;
    const mk = row.dateKey.slice(0, 7);
    const cur = monthMap.get(mk) || { views: 0, visitors: 0 };
    monthMap.set(mk, {
      views: cur.views + (row.views || 0),
      visitors: cur.visitors + (row.visitors || 0),
    });
  }
  const monthlyKeys: string[] = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const mk = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    monthlyKeys.push(mk);
  }
  const monthlySeries = monthlyKeys.map((mk) => {
    const [y, m] = mk.split('-').map(Number);
    const d = new Date(y, (m || 1) - 1, 1);
    const label = d.toLocaleDateString('hi-IN', { month: 'short', year: '2-digit' });
    const stats = monthMap.get(mk) || { views: 0, visitors: 0 };
    return {
      monthKey: mk,
      label,
      views: stats.views,
      visitors: stats.visitors,
    };
  });

  // Category-wise breakdown from real posts
  const catStatsMap = new Map<string, { postCount: number; views: number; nameHi: string; nameEn: string }>();
  for (const cat of categories) {
    catStatsMap.set(cat.slug, {
      postCount: 0,
      views: 0,
      nameHi: cat.nameHi,
      nameEn: cat.nameEn,
    });
  }
  for (const p of posts) {
    const existing = catStatsMap.get(p.categorySlug) || {
      postCount: 0,
      views: 0,
      nameHi: p.categoryNameHi || p.categorySlug,
      nameEn: p.categoryNameEn || p.categorySlug,
    };
    existing.postCount += 1;
    existing.views += p.viewCount || 0;
    catStatsMap.set(p.categorySlug, existing);
  }
  const categoryBreakdown = Array.from(catStatsMap.entries())
    .map(([slug, info]) => ({
      slug,
      nameHi: info.nameHi,
      nameEn: info.nameEn,
      postCount: info.postCount,
      views: info.views,
    }))
    .sort((a, b) => b.views - a.views || b.postCount - a.postCount);

  const topPosts = [...posts].sort((a, b) => (b.viewCount || 0) - (a.viewCount || 0));

  return {
    todayViews,
    yesterdayViews,
    todayVisitors,
    last7DaysViews,
    prev7DaysViews,
    last30DaysViews,
    prev30DaysViews,
    totalWebsiteViews,
    totalUniqueVisitors,
    dailySeries7: buildSeries(last7Keys),
    dailySeries30: buildSeries(last30Keys),
    monthlySeries,
    categoryBreakdown,
    topPosts,
  };
}
