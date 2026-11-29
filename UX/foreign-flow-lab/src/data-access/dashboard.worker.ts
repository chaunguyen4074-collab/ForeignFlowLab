import { adaptHistoricalSnapshot } from './historicalAdapter';
import { createResearchSnapshotIdentity } from './researchAdapter';
import { fetchHistoricalSnapshot, snapshotRevision, type DashboardData, type DashboardMessage, type DashboardRow } from './dashboardData';

async function load() {
  const response = await fetchHistoricalSnapshot({ cache: 'no-cache' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const download = await response.arrayBuffer();
  const signature = new Uint8Array(download, 0, Math.min(2, download.byteLength));
  const bytes = signature[0] === 0x1f && signature[1] === 0x8b
    ? await new Response(new Blob([download]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    : download;
  const result = adaptHistoricalSnapshot(JSON.parse(new TextDecoder().decode(bytes)));
  if (result.ok === false) throw new Error(result.message);
  const identity = globalThis.crypto?.subtle
    ? await createResearchSnapshotIdentity(bytes, result.meta.generated_at)
    : null;
  const securities = result.securities.map(({ raw, ...security }) => {
    const shares = raw.listed_shares;
    return typeof shares === 'number' && Number.isSafeInteger(shares) && shares > 0
      ? { ...security, listedShares: shares } : security;
  });
  const symbols = new Map(securities.map((security, index) => [security.symbol, index]));
  const sessions = new Map(result.sessions.map((date, index) => [date, index]));
  const rows = result.rows.map((row): DashboardRow => [
    symbols.get(row.security.symbol)!, sessions.get(row.tradingDate)!,
    row.candlestick, row.foreignBuyValue, row.foreignSellValue, row.netForeignValue,
    row.matchedVolume, row.netForeignVolume, row.matchedValue, row.actionsChecked, row.corporateEvent,
  ]);
  const data: DashboardData = {
    identity, securities, rows, meta: result.meta, sessions: result.sessions, issues: result.issues,
    indices: result.indices.map(({ raw: _raw, ...index }) => index),
    events: result.events.map(event => {
      const raw = event.raw as { event_title?: unknown; ratio?: unknown } | null;
      return {
        symbol: event.symbol, date: event.exRightDate,
        title: typeof raw?.event_title === 'string' ? raw.event_title : '',
        ratio: typeof raw?.ratio === 'string' ? raw.ratio : '',
      };
    }),
  };
  postMessage({ data, revision: snapshotRevision(response.headers) } satisfies DashboardMessage);
}

void load().catch(error => postMessage({
  error: error instanceof Error ? error.message : 'Không đọc được snapshot SSI.',
} satisfies DashboardMessage));
