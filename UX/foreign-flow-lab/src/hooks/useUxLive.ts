import { useEffect, useState } from 'react';
import type { ExchangeSummary, LiveTickerItem, OrderBookLevel, OrderBookQuote } from '../data/marketData';
import type { TapePrintItem } from '../components/LiveForeignTapeView';
import { observedSum, unavailable, type UxHistory } from '../services/uxHistory';

interface LiveResponse {
  state: string;
  typical_trading_hours: boolean | null;
  last_event_at: string | null;
  rows: { symbol: string; board: string; name?: string; price?: number | null; buy_value?: number | null; sell_value?: number | null; net_value?: number | null; total_volume?: number | null; room_received_at?: string; trade_received_at?: string }[];
  trades: { id: number; symbol: string; price: number; quantity: number; side: 'B' | 'S' | null; traded_at: string | null; received_at: string }[];
  book: { symbol: string; bids: [number, number][]; asks: [number, number][] } | null;
}

const clock = (date: string | null | undefined) => date
  ? new Date(date).toLocaleTimeString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh' }) : '—';
const emptyLive: LiveResponse = { state: 'waiting', typical_trading_hours: null, last_event_at: null, rows: [], trades: [], book: null };

export function useUxLive(enabled: boolean, symbol: string | null, history: UxHistory | null) {
  const [snapshot, setSnapshot] = useState<LiveResponse>(emptyLive);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let timer: number | undefined;
    async function poll() {
      try {
        const response = await fetch(symbol ? `/api/live?symbol=${encodeURIComponent(symbol)}` : '/api/live', { signal: controller.signal });
        if (!response.ok) throw new Error('Live unavailable');
        const payload = await response.json() as LiveResponse;
        if (!Array.isArray(payload.rows) || !Array.isArray(payload.trades)) throw new Error('Invalid Live payload');
        if (!controller.signal.aborted) setSnapshot(payload);
      } catch {
        if (!controller.signal.aborted) setSnapshot(previous => ({ ...previous, state: 'failed', typical_trading_hours: null }));
      } finally {
        if (!controller.signal.aborted) timer = window.setTimeout(poll, 3500);
      }
    }
    void poll();
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [enabled, symbol]);

  const tickers: LiveTickerItem[] = snapshot.rows.flatMap(row => {
    const board = row.board === 'UPCOM' ? 'UPCoM' : row.board;
    if (board !== 'HOSE' && board !== 'HNX' && board !== 'UPCoM') return [];
    const security = history?.security(row.symbol);
    return [{
      ticker: row.symbol, name: security?.nameEn ?? row.name ?? row.symbol, nameVi: security?.nameVi ?? row.name ?? row.symbol,
      exchange: board, sector: security?.icbName ?? '—', sectorVi: security?.icbName ?? '—',
      buyB: (row.buy_value ?? unavailable) / 1e9, sellB: (row.sell_value ?? unavailable) / 1e9,
      netB: (row.net_value ?? unavailable) / 1e9, volK: (row.total_volume ?? unavailable) / 1000,
      time: clock(row.room_received_at ?? row.trade_received_at),
    }];
  });
  const exchanges: ExchangeSummary[] = (['HOSE', 'HNX', 'UPCoM'] as const).map(exchange => {
    const rows = tickers.filter(row => row.exchange === exchange);
    return { exchange, buyB: observedSum(rows.map(row => row.buyB)), sellB: observedSum(rows.map(row => row.sellB)), netB: observedSum(rows.map(row => row.netB)) };
  });
  const byTicker = new Map(tickers.map(row => [row.ticker, row]));
  const prints: TapePrintItem[] = snapshot.trades.flatMap(trade => {
    const row = byTicker.get(trade.symbol);
    if (!row || trade.side == null) return [];
    return [{
      id: String(trade.id), time: clock(trade.traded_at ?? trade.received_at), ticker: row.ticker, exchange: row.exchange,
      side: trade.side === 'B' ? 'BUY' : 'SELL', valueB: trade.quantity * trade.price / 1e9,
      volK: trade.quantity / 1000, price: trade.price,
    }];
  });
  const book = snapshot.book && (!symbol || snapshot.book.symbol === symbol) ? snapshot.book : null;
  const depth: OrderBookLevel[] = book ? Array.from({ length: Math.max(book.asks.length, book.bids.length) }, (_, index) => ({
    level: index + 1, bidPrice: (book.bids[index]?.[0] ?? unavailable) / 1000, bidVolK: (book.bids[index]?.[1] ?? unavailable) / 1000,
    askPrice: (book.asks[index]?.[0] ?? unavailable) / 1000, askVolK: (book.asks[index]?.[1] ?? unavailable) / 1000,
  })) : [];
  const top = depth[0];
  const quotes: OrderBookQuote[] = book && top ? [{
    ticker: book.symbol, bidPrice: top.bidPrice, bidVolK: top.bidVolK, askPrice: top.askPrice, askVolK: top.askVolK,
    imbalancePct: top.bidVolK + top.askVolK > 0 ? (top.bidVolK - top.askVolK) / (top.bidVolK + top.askVolK) * 100 : unavailable,
  }] : [];
  return {
    tickers, exchanges, prints, depth, quotes, time: clock(snapshot.last_event_at), state: snapshot.state,
    outsideSession: snapshot.typical_trading_hours === false,
  };
}
