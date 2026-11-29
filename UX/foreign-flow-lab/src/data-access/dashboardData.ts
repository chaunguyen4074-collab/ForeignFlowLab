import type { HistoricalAdapterResult, HistoricalBoard, NormalizedDailyRow } from './contracts/historical';
import type { ResearchSnapshotIdentity } from './contracts/research';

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

export function fetchHistoricalSnapshot(options: RequestInit) {
  return fetch('/data.json', options);
}
