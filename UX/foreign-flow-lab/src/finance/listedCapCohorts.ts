import type { DashboardData } from '../data-access/dashboardData.ts';
import type { TopNTier } from './marketTypes.ts';

export const TOP_N_TIERS = [10, 20, 50, 100] as const;

export function rankListedCapitalization(data: Pick<DashboardData, 'securities' | 'rows' | 'sessions'>) {
  const latestDay = data.sessions.length - 1;
  return data.rows.flatMap(([index, day, candle]) => {
    const security = data.securities[index];
    const close = candle?.[1];
    const shares = security.listedShares;
    return day === latestDay && close != null && Number.isFinite(close) && close > 0 && shares != null
      && Number.isSafeInteger(shares) && shares > 0
      ? [{ index, symbol: security.symbol, cap: close * shares }] : [];
  }).sort((a, b) => b.cap - a.cap || a.symbol.localeCompare(b.symbol));
}

export function summarizeListedCapCohorts(
  data: Pick<DashboardData, 'rows' | 'sessions'>,
  ranking: ReturnType<typeof rankListedCapitalization>,
  from: string,
  through: string,
) {
  const fromIndex = data.sessions.findIndex(date => date >= from);
  const afterIndex = data.sessions.findIndex(date => date > through);
  const start = fromIndex < 0 ? data.sessions.length : fromIndex;
  const end = afterIndex < 0 ? data.sessions.length : afterIndex;
  const dates = data.sessions.slice(start, end);
  const ranks = new Map(ranking.slice(0, 100).map(({ index }, rank) => [index, rank]));
  const totals = new Map(TOP_N_TIERS.map(tier => [tier, dates.map(() => ({ netVnd: 0, count: 0 }))]));
  for (const [security, day, , , , net] of data.rows) {
    if (day < start || day >= end || net == null || !Number.isFinite(net)) continue;
    const rank = ranks.get(security);
    if (rank === undefined) continue;
    for (const tier of TOP_N_TIERS) {
      if (rank >= tier) continue;
      const total = totals.get(tier)![day - start];
      total.netVnd += net;
      total.count += 1;
    }
  }

  const totalCap = ranking.reduce((sum, item) => sum + item.cap, 0);
  const cohort = (tier: TopNTier) => {
    const slice = ranking.slice(0, tier);
    const cohortCap = slice.reduce((sum, item) => sum + item.cap, 0);
    let cumulative = 0;
    let observed = 0;
    const sessions = totals.get(tier)!.map(({ netVnd, count }, index) => {
      if (count) {
        cumulative += netVnd;
        observed += 1;
      }
      return { date: dates[index], observedMembers: count, cumFlowB: count ? cumulative / 1e9 : NaN };
    });
    return {
      label: `Top ${tier}`, memberCount: slice.length, sessions, observed,
      cumFlowB: observed ? cumulative / 1e9 : NaN,
      avgDailyNetB: observed ? cumulative / (1e9 * observed) : NaN,
      capSharePct: totalCap > 0 ? (cohortCap / totalCap) * 100 : NaN,
    };
  };
  return { 10: cohort(10), 20: cohort(20), 50: cohort(50), 100: cohort(100) };
}
