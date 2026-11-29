import { boards, type DashboardData, type DashboardRow } from '../data-access/dashboardData.ts';

export interface FlowTotals {
  buy: number | null;
  sell: number | null;
  net: number | null;
  rows: number;
  paired: number;
}

const emptyTotals = (): FlowTotals => ({ buy: null, sell: null, net: null, rows: 0, paired: 0 });
export function addFlow(totals: FlowTotals, [, , , buy, sell, net]: DashboardRow) {
  if (buy != null) totals.buy = (totals.buy ?? 0) + buy;
  if (sell != null) totals.sell = (totals.sell ?? 0) + sell;
  if (net != null) {
    totals.net = (totals.net ?? 0) + net;
    totals.paired += 1;
  }
  totals.rows += 1;
}

export function summarizeFlows(
  data: DashboardData, universe: ReadonlySet<number>, start: number, end: number,
) {
  const total = emptyTotals();
  const days = data.sessions.map(emptyTotals);
  const securities = data.securities.map(emptyTotals);
  const exchanges = new Map(boards.map(board => [board, emptyTotals()]));
  for (const row of data.rows) {
    const [security, day] = row;
    if (day < start || day > end || !universe.has(security)) continue;
    addFlow(total, row);
    addFlow(days[day], row);
    addFlow(securities[security], row);
    addFlow(exchanges.get(data.securities[security].board)!, row);
  }
  return { total, days: days.slice(start, end + 1), securities, exchanges };
}

// Similar price paths use the same starting session for every security.
export function comparisonBase(rows: readonly ReadonlyMap<number, DashboardRow>[], start: number, end: number) {
  for (let day = start; day <= end; day++) {
    if (rows.every(series => (series.get(day)?.[2]?.[1] ?? 0) > 0)) return day;
  }
  return null;
}
