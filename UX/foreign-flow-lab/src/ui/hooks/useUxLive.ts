import { useEffect, useState } from 'react';
import { fetchLiveSnapshot, type LiveResponse } from '../../data-access/liveClient';
import { summarizeLive } from '../../finance/liveSummary';
import type { UxHistory } from '../../finance/uxHistory';

const emptyLive: LiveResponse = { state: 'waiting', typical_trading_hours: null, last_event_at: null, rows: [], trades: [], book: null };

export function useUxLive(enabled: boolean, symbol: string | null, history: UxHistory | null) {
  const [snapshot, setSnapshot] = useState<LiveResponse>(emptyLive);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let timer: number | undefined;
    let disabled = false;
    async function poll() {
      try {
        const payload = await fetchLiveSnapshot(symbol, controller.signal);
        disabled = payload.state === 'disabled';
        if (!controller.signal.aborted) setSnapshot(payload);
      } catch {
        if (!controller.signal.aborted) setSnapshot(previous => ({ ...previous, state: 'failed', typical_trading_hours: null }));
      } finally {
        if (!controller.signal.aborted && !disabled) timer = window.setTimeout(poll, 3500);
      }
    }
    void poll();
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [enabled, symbol]);

  return summarizeLive(snapshot, symbol, history);
}
