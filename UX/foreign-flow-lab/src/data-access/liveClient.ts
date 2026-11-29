export interface LiveResponse {
  state: string;
  typical_trading_hours: boolean | null;
  last_event_at: string | null;
  rows: { symbol: string; board: string; name?: string; price?: number | null; buy_value?: number | null; sell_value?: number | null; net_value?: number | null; total_volume?: number | null; room_received_at?: string; trade_received_at?: string }[];
  trades: { id: number; symbol: string; price: number; quantity: number; side: 'B' | 'S' | null; traded_at: string | null; received_at: string }[];
  book: { symbol: string; bids: [number, number][]; asks: [number, number][] } | null;
}

export async function fetchLiveSnapshot(symbol: string | null, signal: AbortSignal) {
  const response = await fetch(symbol ? `/api/live?symbol=${encodeURIComponent(symbol)}` : '/api/live', { signal });
  if (!response.ok) throw new Error('Live unavailable');
  const payload = await response.json() as LiveResponse;
  if (!Array.isArray(payload.rows) || !Array.isArray(payload.trades)) throw new Error('Invalid Live payload');
  return payload;
}
