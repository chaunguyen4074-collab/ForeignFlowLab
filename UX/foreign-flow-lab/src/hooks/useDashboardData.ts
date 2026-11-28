import { useEffect, useState } from 'react';
import type { DashboardMessage } from '../services/dashboardData';

export function useDashboardData(enabled: boolean) {
  const [result, setResult] = useState<DashboardMessage | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!enabled || result) return;
    const worker = new Worker(new URL('../services/dashboard.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<DashboardMessage>) => {
      setResult(data);
      worker.terminate();
    };
    worker.onerror = () => {
      setResult({ error: 'Không khởi chạy được bộ đọc snapshot.' });
      worker.terminate();
    };
    return () => worker.terminate();
  }, [enabled, retry, result]);

  return {
    result,
    reload: () => {
      setResult(null);
      setRetry(previous => previous + 1);
    },
  };
}
