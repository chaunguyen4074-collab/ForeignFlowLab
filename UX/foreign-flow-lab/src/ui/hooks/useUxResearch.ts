import { useEffect, useMemo, useState } from 'react';
import type { GroupResearchArtifact, ResearchManifest } from '../../data-access/contracts/research';
import { fetchResearchGroup } from '../../data-access/researchAdapter';

export function useUxGroups(manifest: ResearchManifest | null, ids: readonly string[]) {
  const [state, setState] = useState<{ generation: string; rows: Record<string, GroupResearchArtifact> } | null>(null);
  const requestKey = JSON.stringify(ids);
  useEffect(() => {
    if (!manifest) return;
    const controller = new AbortController();
    const current = state?.generation === manifest.generation ? state.rows : {};
    const keys: string[] = JSON.parse(requestKey);
    void Promise.all(keys.filter(id => manifest.groups[id] && !current[id]).map(async id => {
      const group = await fetchResearchGroup(manifest, id, controller.signal);
      return group ? [id, group] as const : null;
    })).then(entries => {
      if (controller.signal.aborted) return;
      const loaded = Object.fromEntries(entries.filter(entry => entry != null));
      setState(previous => ({ generation: manifest.generation, rows: {
        ...(previous?.generation === manifest.generation ? previous.rows : {}), ...loaded,
      } }));
    });
    return () => controller.abort();
  }, [manifest, requestKey]);
  return useMemo(() => state?.generation === manifest?.generation ? state?.rows ?? {} : {}, [manifest, state]);
}
