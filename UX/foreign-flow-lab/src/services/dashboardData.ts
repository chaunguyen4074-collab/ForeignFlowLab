import type { HistoricalAdapterResult, HistoricalBoard, NormalizedDailyRow } from '../types/historical';
import type { ResearchSnapshotIdentity } from '../types/research';

type HistoricalData = Extract<HistoricalAdapterResult, { ok: true }>;
export interface DashboardData {
  identity: ResearchSnapshotIdentity | null;
  meta: HistoricalData['meta'];
  securities: readonly (Omit<HistoricalData['securities'][number], 'raw'> & { listedShares?: number })[];
  rows: readonly DashboardRow[];
  sessions: HistoricalData['sessions'];
  indices: readonly Omit<HistoricalData['indices'][number], 'raw'>[];
  events: readonly { symbol: string | null; date: string | null; title: string; ratio: string }[];
  issues: HistoricalData['issues'];
}

export type DashboardRow = readonly [
  securityIndex: number, sessionIndex: number, candle: NormalizedDailyRow['candlestick'],
  buy: NormalizedDailyRow['foreignBuyValue'], sell: NormalizedDailyRow['foreignSellValue'],
  net: NormalizedDailyRow['netForeignValue'], volume: NormalizedDailyRow['matchedVolume'],
  netVolume: NormalizedDailyRow['netForeignVolume'],
  matchedValue?: NormalizedDailyRow['matchedValue'],
  actionsChecked?: NormalizedDailyRow['actionsChecked'],
  corporateEvent?: NormalizedDailyRow['corporateEvent'],
];

export type DashboardMessage = { data: DashboardData; revision?: string } | { error: string };

export function snapshotRevision(headers: Headers) {
  const etag = headers.get('ETag');
  if (etag) return `etag:${etag}`;
  const modified = headers.get('Last-Modified');
  return modified ? `modified:${modified}` : undefined;
}
export const boards: readonly HistoricalBoard[] = ['HOSE', 'HNX', 'UPCOM'];
export const boardLabel = (board: string) => board === 'UPCOM' ? 'UPCoM' : board;
export const periodLabel = (date: string | null | undefined) => date ? date.split('-').reverse().join('/') : '—';
const formats = new Map<number, Intl.NumberFormat>();
export function number(value: number | null | undefined, digits = 0) {
  if (value == null || !Number.isFinite(value)) return '—';
  let format = formats.get(digits);
  if (!format) {
    format = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: digits });
    formats.set(digits, format);
  }
  return format.format(value);
}
export const billions = (value: number | null | undefined) => value == null ? null : value / 1e9;
export const sign = (value: number | null | undefined) =>
  value == null || value === 0 ? '' : value > 0 ? 'ff-inflow' : 'ff-outflow';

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
