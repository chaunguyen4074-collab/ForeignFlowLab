import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createResearchLoader } from '../../data-access/researchAdapter.ts';
import type {
  ResearchAdapterStatus, ResearchArtifacts, ResearchArtifactRequest, ResearchFailureStatus,
  ResearchManifest, ResearchSnapshotIdentity,
} from '../../data-access/contracts/research.ts';

type ResearchData = ResearchArtifacts[keyof ResearchArtifacts];
type Status = ResearchAdapterStatus | 'idle' | 'loading';

interface ResearchView {
  manifest: ResearchManifest | null;
  manifestStatus: Status;
  compatibilityStatus: Status;
  artifactStatus: Status;
  data: ResearchData | null;
  loading: boolean;
  error: { status: ResearchFailureStatus; message: string } | null;
}

const idle: ResearchView = {
  manifest: null, manifestStatus: 'idle', compatibilityStatus: 'idle', artifactStatus: 'idle',
  data: null, loading: false, error: null,
};
const loadingManifest: ResearchView = { ...idle, manifestStatus: 'loading', loading: true };

export function useResearchData(
  snapshot: ResearchSnapshotIdentity | null,
  baseUrl = '/research',
  fetcher: typeof fetch = fetch,
) {
  const loader = useMemo(() => createResearchLoader(baseUrl, fetcher), [baseUrl, fetcher]);
  const [reload, setReload] = useState(0);
  const sha256 = snapshot?.sha256;
  const generatedAt = snapshot?.generatedAt;
  const context = useMemo(() => ({
    snapshot: sha256 !== undefined && generatedAt !== undefined ? { sha256, generatedAt } : null,
    loader, reload,
  }), [sha256, generatedAt, loader, reload]);
  const [state, setState] = useState<{ context: typeof context; view: ResearchView }>(() => ({ context, view: idle }));
  const active = useRef<typeof context | null>(null);
  const selection = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const identity = context.snapshot;
    active.current = null;
    setState({ context, view: identity ? loadingManifest : idle });
    if (identity) {
      void (async () => {
        const result = await context.loader.loadManifest(identity, controller.signal);
        if (controller.signal.aborted || result.status === 'aborted') return;
        if (result.ok) {
          active.current = context;
          setState({ context, view: {
            ...idle, manifest: result.data, manifestStatus: 'manifest_valid', compatibilityStatus: 'compatible',
          } });
        } else {
          const mismatch = result.status === 'snapshot_mismatch';
          setState({ context, view: {
            ...idle, manifestStatus: mismatch ? 'manifest_valid' : result.status,
            compatibilityStatus: result.status, error: { status: result.status, message: result.message },
          } });
        }
      })();
    }
    return () => {
      controller.abort();
      selection.current?.abort();
      selection.current = null;
      if (active.current === context) active.current = null;
    };
  }, [context]);

  const pick = useCallback(async (request: ResearchArtifactRequest) => {
    if (active.current !== context) return;
    selection.current?.abort();
    const controller = new AbortController();
    selection.current = controller;
    setState((current) => current.context === context ? {
      context, view: { ...current.view, artifactStatus: 'loading', data: null, loading: true, error: null },
    } : current);
    const result = await (request.kind === 'stock'
      ? context.loader.loadStockResearch(request.symbol, controller.signal)
      : request.kind === 'group'
        ? context.loader.loadGroupResearch(request.groupId, controller.signal)
        : context.loader.loadBenchmarkResearch(controller.signal));
    if (controller.signal.aborted || selection.current !== controller || active.current !== context) return;
    setState((current) => {
      if (current.context !== context) return current;
      return {
        context, view: {
          ...current.view, artifactStatus: result.status, loading: false,
          data: result.ok ? result.data : null,
          error: result.ok ? null : { status: result.status, message: result.message },
        },
      };
    });
  }, [context]);

  const view = state.context === context ? state.view : context.snapshot ? loadingManifest : idle;
  const actions = useMemo(() => ({
    loadStock: (symbol: string) => pick({ kind: 'stock', symbol }),
    loadGroup: (groupId: string) => pick({ kind: 'group', groupId }),
    loadBenchmarks: () => pick({ kind: 'benchmark' }),
    reloadManifest: () => setReload((version) => version + 1),
  }), [pick]);
  return { ...view, ...actions };
}
