import type { DailyMarketSession, ExchangeFilter, LiveTickerItem, StockProfile } from '../data/marketData';
import type { StockSessionData } from '../data/stockRegimeData';
import { summarizeFlows, type DashboardData, type DashboardRow } from './dashboardData';
import { rankListedCapitalization, summarizeListedCapCohorts } from './listedCapCohorts';

export const unavailable = NaN;
export const fixed = (value: number, digits = 1) => Number.isFinite(value)
  ? (value !== 0 && Math.abs(value) < 10 ** -digits ? value.toExponential(2) : value.toFixed(digits))
  : '—';
export const formatSigned = (value: number, digits = 2) =>
  Number.isFinite(value) ? `${value > 0 ? '+' : ''}${fixed(value, digits)}` : '—';
export const observedSum = (values: readonly number[]) => {
  const valid = values.filter(Number.isFinite);
  return valid.length ? valid.reduce((sum, value) => sum + value, 0) : unavailable;
};
export const toBoard = (value: 'HOSE' | 'HNX' | 'UPCOM') => value === 'UPCOM' ? 'UPCoM' : value;

export interface ObservedGroupFlow {
  netVnd: number;
  sessions: number;
}

export function summarizeObservedGroupFlows(data: Pick<DashboardData, 'securities' | 'rows'>, firstDay = 0, lastDay = Infinity) {
  const membership = data.securities.map(security => [
    `exchange:${security.board}`, ...(security.icbName ? [`sector:${security.icbName}`] : []),
  ]);
  const observed = new Map<string, { netVnd: number; dates: Set<number> }>();
  for (const [security, day, , , , net] of data.rows) {
    if (day < firstDay || day > lastDay || net == null || !Number.isFinite(net)) continue;
    for (const group of membership[security]) {
      const amount = observed.get(group) ?? { netVnd: 0, dates: new Set<number>() };
      amount.netVnd += net;
      amount.dates.add(day);
      observed.set(group, amount);
    }
  }
  return new Map<string, ObservedGroupFlow>([...observed].map(([id, { netVnd, dates }]) =>
    [id, { netVnd, sessions: dates.size }]));
}

const bn = (value: number | null | undefined) => value == null ? unavailable : value / 1e9;
export function createUxHistory(data: DashboardData) {
  const dates = data.sessions;
  const last = dates.at(-1) ?? '';
  const symbols = new Map(data.securities.map((security, index) => [security.symbol, index]));
  const indexed = data.securities.map(() => new Map<number, DashboardRow>());
  for (const row of data.rows) indexed[row[0]].set(row[1], row);
  const benchmark = { HOSE: 'VNINDEX', HNX: 'HNXINDEX', UPCOM: 'UPCOMINDEX' } as const;
  const dateIndex = new Map(dates.map((date, index) => [date, index]));
  const previousByBoard = new Map((['HOSE', 'HNX', 'UPCOM'] as const).map(board => {
    const calendar = new Set(data.indices.flatMap(row => row.symbol === benchmark[board] ? [dateIndex.get(row.tradingDate)] : []));
    indexed.forEach((rows, index) => {
      if (data.securities[index].board === board) for (const day of rows.keys()) calendar.add(day);
    });
    const sorted = [...calendar].filter(day => day !== undefined).sort((a, b) => a - b);
    return [board, new Map(sorted.slice(1).map((day, index) => [day, sorted[index]]))] as const;
  }));
  const vnIndex = new Map(data.indices.filter(row => row.symbol === 'VNINDEX').map(row => [row.tradingDate, row.close]));
  const byBoard = ['HOSE', 'HNX', 'UPCoM'].map(board => summarizeFlows(data, new Set(data.securities.flatMap(
    (security, index) => toBoard(security.board) === board ? [index] : [],
  )), 0, dates.length - 1).days);
  const market: DailyMarketSession[] = dates.map((date, index) => ({
    date, vnIndex: vnIndex.get(date) ?? unavailable,
    hoseNetB: bn(byBoard[0][index]?.net), hnxNetB: bn(byBoard[1][index]?.net), upcomNetB: bn(byBoard[2][index]?.net),
    cumNetB: unavailable, fxRate: unavailable, vn10y: unavailable,
  }));

  function marketBreakdown(from: string, to: string, board: ExchangeFilter) {
    const start = dates.findIndex(date => date >= from);
    const end = dates.filter(date => date <= to).length - 1;
    const group = new Set(data.securities.flatMap((security, index) =>
      board === 'ALL' || toBoard(security.board) === board ? [index] : []));
    const summary = summarizeFlows(data, group, start < 0 ? dates.length : start, end);
    const sectors = new Map<string, { name: string; nameVi: string; buyB: number; sellB: number; netB: number; turnoverB: number; leadTicker: string; leadMagnitude: number }>();
    const tickers: LiveTickerItem[] = [];
    summary.securities.forEach((entry, index) => {
      if (!entry.rows) return;
      const security = data.securities[index];
      tickers.push({
        ticker: security.symbol, name: security.nameEn ?? security.nameVi ?? security.symbol, nameVi: security.nameVi ?? security.symbol,
        exchange: toBoard(security.board), sector: security.icbName ?? '—', sectorVi: security.icbName ?? '—',
        buyB: bn(entry.buy), sellB: bn(entry.sell), netB: bn(entry.net), time: '',
        volK: observedSum([...indexed[index].values()].filter(row => row[1] >= start && row[1] <= end).map(row => row[6] ?? unavailable)) / 1000,
      });
      if (!security.icbName || entry.net == null) return;
      const label = security.icbName;
      const sector = sectors.get(label) ?? { name: label, nameVi: label, buyB: 0, sellB: 0, netB: 0, turnoverB: 0, leadTicker: security.symbol, leadMagnitude: 0 };
      if (entry.buy != null) sector.buyB += bn(entry.buy);
      if (entry.sell != null) sector.sellB += bn(entry.sell);
      sector.netB += bn(entry.net);
      sector.turnoverB = sector.buyB + sector.sellB;
      if (Math.abs(entry.net) > sector.leadMagnitude) {
        sector.leadTicker = security.symbol;
        sector.leadMagnitude = Math.abs(entry.net);
      }
      sectors.set(label, sector);
    });
    return {
      sectors: [...sectors.values()],
      tickers: tickers.filter(item => Number.isFinite(item.netB)).sort((a, b) => Math.abs(b.netB) - Math.abs(a.netB)).slice(0, 10),
    };
  }

  function stockSessions(ticker: string): StockSessionData[] {
    const symbolIndex = symbols.get(ticker) ?? -1;
    const rows = indexed[symbolIndex];
    const previousDay = previousByBoard.get(data.securities[symbolIndex]?.board);
    const excluded = new Set(data.events.filter(event => event.symbol === ticker).map(event => event.date));
    return dates.map((date, index) => {
      const row = rows?.get(index);
      const candle = row?.[2];
      const previous = rows?.get(previousDay?.get(index) ?? -1);
      const previousClose = previous?.[2]?.[1];
      return {
        date, open: candle ? candle[0] / 1000 : null, close: candle ? candle[1] / 1000 : null,
        low: candle ? candle[2] / 1000 : null, high: candle ? candle[3] / 1000 : null,
        foreignBuyB: row?.[3] == null ? null : bn(row[3]), foreignSellB: row?.[4] == null ? null : bn(row[4]),
        netForeignB: row?.[5] == null ? null : bn(row[5]), totalVolume: row?.[6] ?? null,
        totalValueB: row?.[8] == null ? null : bn(row[8]),
        dailyReturnPct: previousClose && candle && row?.[9] && !row[10] && !excluded.has(date)
          && row[6] != null && previous?.[6] != null ? (candle[1] / previousClose - 1) * 100 : null,
        isMissingSession: !row,
      };
    });
  }

  function profile(ticker: string): StockProfile {
    const index = symbols.get(ticker) ?? -1;
    const security = data.securities[index];
    const all = stockSessions(ticker);
    const latest = [...all].reverse().find(row => row.close != null);
    let cumulative = 0;
    return {
      ticker, name: security?.nameEn ?? security?.nameVi ?? ticker, nameVi: security?.nameVi ?? ticker,
      exchange: security ? toBoard(security.board) : 'HOSE', sector: security?.icbName ?? '—', sectorVi: security?.icbName ?? '—',
      price: latest?.close ?? unavailable, changePct: latest?.dailyReturnPct ?? unavailable,
      folMaxPct: unavailable, folCurrentPct: unavailable, net20DB: observedSum(all.slice(-20).map(row => row.netForeignB ?? unavailable)),
      lag0Beta: unavailable, lag1Beta: unavailable, grangerFlowToRetP: unavailable, grangerRetToFlowP: unavailable, r2: unavailable,
      sessions: all.map(row => {
        if (row.netForeignB != null) cumulative += row.netForeignB;
        return {
          date: row.date, price: row.close ?? unavailable, buyB: row.foreignBuyB ?? unavailable,
          sellB: row.foreignSellB ?? unavailable, netB: row.netForeignB ?? unavailable,
          cumFlowB: row.netForeignB == null ? unavailable : cumulative, volK: (row.totalVolume ?? unavailable) / 1000,
        };
      }),
    };
  }

  const listedCapRanking = rankListedCapitalization(data);
  const first = dates[0] ?? '';
  const observedGroupFlows = summarizeObservedGroupFlows(data);
  return { market, marketBreakdown, stockSessions, profile, tickers: [...symbols.keys()].sort(),
    listedCapCount: listedCapRanking.length,
    listedCapCohorts: (from: string, through: string) => summarizeListedCapCohorts(data, listedCapRanking, from, through),
    groupFlowsForRange: (from: string, through: string) => {
      if (from === first && through === last) return observedGroupFlows;
      const start = dates.findIndex(date => date >= from);
      const end = dates.findIndex(date => date > through);
      return summarizeObservedGroupFlows(data, start === -1 ? dates.length : start, end === -1 ? dates.length - 1 : end - 1);
    },
    security: (symbol: string) => data.securities[symbols.get(symbol) ?? -1],
    bounds: { minDate: first, maxDate: last, defaultStartDate: dates[Math.max(0, dates.length - 45)] ?? '' } };
}
export type UxHistory = ReturnType<typeof createUxHistory>;
