import { useEffect, useRef, useState } from 'react';
import { fetchHistoricalSnapshot, snapshotRevision, type DashboardMessage } from '../../data-access/dashboardData';

const CHECK_INTERVAL_MS = 60_000;
const CHECK_WITHOUT_VALIDATORS_MS = 30 * CHECK_INTERVAL_MS;
const DOWNLOAD_TIMEOUT_MS = 5 * CHECK_INTERVAL_MS;

export function useDashboardData(enabled: boolean) {
  const [result, setResult] = useState<DashboardMessage | null>(null);
  const [retry, setRetry] = useState(0);
  const latest = useRef<DashboardMessage | null>(null);
  const lastDownload = useRef(0);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let checking = false;
    let worker: Worker | undefined;
    let workerTimeout: number | undefined;

    function finish(next: DashboardMessage) {
      window.clearTimeout(workerTimeout);
      worker?.terminate();
      worker = undefined;
      checking = false;
      if (controller.signal.aborted) return;
      const previous = latest.current;
      if (previous && 'data' in previous) {
        if ('error' in next) return;
        if (previous.data.identity && previous.data.identity.sha256 === next.data.identity?.sha256) {
          latest.current = { ...previous, revision: next.revision };
          return;
        }
      }
      latest.current = next;
      setResult(next);
    }

    async function check() {
      if (checking || controller.signal.aborted) return;
      checking = true;
      try {
        const previous = latest.current;
        if (previous && 'data' in previous) {
          const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]);
          const response = await fetchHistoricalSnapshot({ method: 'HEAD', cache: 'no-store', signal });
          const revision = response.ok ? snapshotRevision(response.headers) : undefined;
          const supportsHead = response.ok || response.status === 405 || response.status === 501;
          if (controller.signal.aborted || !supportsHead || (revision && revision === previous.revision)
              || (!revision && Date.now() - lastDownload.current < CHECK_WITHOUT_VALIDATORS_MS)) {
            checking = false;
            return;
          }
        }
        lastDownload.current = Date.now();
        worker = new Worker(new URL('../../data-access/dashboard.worker.ts', import.meta.url), { type: 'module' });
        worker.onmessage = ({ data }: MessageEvent<DashboardMessage>) => finish(data);
        worker.onerror = () => finish({ error: 'Không khởi chạy được bộ đọc snapshot.' });
        workerTimeout = window.setTimeout(() => finish({ error: 'Quá thời gian tải snapshot SSI.' }), DOWNLOAD_TIMEOUT_MS);
      } catch {
        finish({ error: 'Không đọc được snapshot SSI.' });
      }
    }

    const onVisible = () => { if (document.visibilityState === 'visible') void check(); };
    void check();
    const timer = window.setInterval(onVisible, CHECK_INTERVAL_MS);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      controller.abort();
      worker?.terminate();
      window.clearTimeout(workerTimeout);
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled, retry]);

  return {
    result,
    reload: () => setRetry(previous => previous + 1),
  };
}
