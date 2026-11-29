import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import {
  createResearchLoader, createResearchSnapshotIdentity, validateResearchArtifact,
  validateResearchArtifactPath, validateResearchManifest, validateSnapshotCompatibility,
} from '../src/data-access/researchAdapter.ts';
import type { ForecastMetrics, ResearchManifest, StockResearchArtifact } from '../src/data-access/contracts/research.ts';

const day = '2026-11-26';
const following = '2026-11-27';
const identity = { sha256: 'a'.repeat(64), generatedAt: '2026-11-26T20:48:49.688387+07:00' };
const request = { kind: 'stock', symbol: 'FPT' } as const;
const groupRequest = { kind: 'group', groupId: 'exchange:HOSE' } as const;
const benchmarkRequest = { kind: 'benchmark' } as const;

function manifest(): ResearchManifest {
  const calendar = (benchmark: 'VNINDEX' | 'HNXINDEX' | 'UPCOMINDEX') => ({
    benchmark, stock_only_dates: [], basis: 'ssi_observed_index_and_stock_dates' as const,
  });
  return {
    schema_version: 1, method_version: '2026-11-research-v1', generation: 'research-a-published',
    snapshot_sha256: identity.sha256, snapshot_generated_at: identity.generatedAt,
    flow_scope_verified: false, stocks: { FPT: 'stocks/fpt.json', SSI: 'stocks/ssi.json' },
    groups: { 'exchange:HOSE': 'groups/hose.json' }, benchmarks: 'benchmarks.json',
    calendars: { HOSE: [day, following], HNX: [day], UPCOM: [day] },
    calendar_sources: { HOSE: calendar('VNINDEX'), HNX: calendar('HNXINDEX'), UPCOM: calendar('UPCOMINDEX') },
    quality: {
      observations: 1, symbols: 2, symbols_with_bars: 1, sessions: 1, first_date: day, last_date: day,
      events: 0, index_rows: 0, issue_counts: {}, field_valid_counts: {}, foreign_zero_counts: {}, collection: {},
    },
    units: {
      return: 'decimal', volatility20: 'decimal', momentum20: 'decimal', net: 'VND',
      net_ols_predictor: 'billion VND', intensity: 'decimal', value: 'VND', volume: 'shares',
      net_volume: 'shares', close: 'VND', forecast_errors: 'decimal',
    },
    build: { reused_stocks: 0, recomputed_stocks: 2 },
  };
}

const noCorrelation = { n: 0, r: null, p: null, reason: 'insufficient_pairs' as const };
const noOls = {
  n: 0, r2: null, bandwidth: 3, method: 'ols_newey_west_bartlett_session_distance' as const,
  coefficients: [], reason: 'insufficient_rows' as const,
};
const lag = { predictor: 'net', outcome: 'return', horizon: 0, pearson: noCorrelation, spearman: noCorrelation, ols: noOls } as const;
const noMetrics: ForecastMetrics = {
  n: 0, first: null, last: null, zero: null, baseline: null, extended: null, delta_mae: null, delta_rmse: null,
};
const flow = {
  date: day, volume: 0, value: 0, buy: 0, sell: 0, net: 0, net_volume: 0,
  intensity: null, return: null, momentum20: null, volatility20: null,
};

function stock(symbol = 'FPT'): StockResearchArtifact {
  return {
    symbol, board: 'HOSE', security: { symbol, board: 'HOSE' },
    daily: [{
      ...flow, close: 44_600, ohlc: null, volume_change: null, value_change: null, volume_growth: null,
      value_growth: null, buy_volume: 0, sell_volume: 0, intensity_reason: 'flow_scope_unverified',
      ambiguous_value_zero: true, ambiguous_volume_zero: true, observed_cumulative_net: 0,
      cumulative_net_n: 1, return_reason: null, cumulative_return20: null, event: false, quality_flags: [],
    }],
    events: [], quality: { observed: 1, calendar_sessions: 2, missing_dates: [following], valid_counts: {}, return_exclusions: {} },
    flow_scope_verified: false,
    evaluation: {
      ...noMetrics, issued: 0, unscored: 0, status: 'insufficient_evaluation', periods: [noMetrics, noMetrics],
      paired_loss_intervals: null, evidence_status: 'retrospective_exploratory', minimum_training: 80,
      minimum_scored: 40, rank_failures: 0,
    },
    predictions: [], associations: [{ ...lag, evidence: 'insufficient_data' }],
    same_session_subperiods: [], zero_flow_sensitivity: [lag], input_bar_digests: { [day]: identity.sha256 },
  };
}

function group() {
  const variant = (minimum_coverage: number) => ({
    member_count: 1, minimum_coverage, symbols_with_data: 1, observations: 1,
    daily: [{ ...flow, n: 0, coverage: 0, included: false, observed: 1, net: null }],
    associations: [], same_session_subperiods: [], matrix: [],
  });
  return {
    kind: 'exchange', name: 'HOSE', scope: 'current_ssi_universe', basket_weighting: 'equal_weight_when_eligible',
    quality: {
      symbols: 1, symbols_with_bars: 1, observations: 1, missing_symbol_sessions: 0, valid_counts: {}, return_exclusions: {},
    },
    coverage_variants: { '1.0': variant(1), '0.8': variant(0.8), '0.5': variant(0.5) },
    comparison: { member_count: 1, individual_n: 0, individual_pearson_median: null,
      net_and_index: { pearson: noCorrelation, spearman: noCorrelation } },
  };
}

const json = (value: unknown) => new Response(JSON.stringify(value));

test('valid manifest and source identity are accepted', () => {
  const input = manifest();
  assert.deepEqual(validateResearchManifest(input), { ok: true, status: 'manifest_valid', data: input });
  assert.deepEqual(validateSnapshotCompatibility(input, identity), { ok: true, status: 'compatible', data: input });
});

const { schema_version: omittedSchema, ...noSchema } = manifest();
void omittedSchema;
for (const [name, input, status] of [
  ['missing schema version', noSchema, 'invalid_manifest'],
  ['unsupported schema version', { ...manifest(), schema_version: 2 }, 'unsupported_schema_version'],
  ['unsupported method version', { ...manifest(), method_version: 'other' }, 'unsupported_method_version'],
  ['invalid generation', { ...manifest(), generation: '../published' }, 'invalid_manifest'],
  ['malformed SHA-256', { ...manifest(), snapshot_sha256: 'x'.repeat(64) }, 'invalid_manifest'],
  ['timestamp without a timezone', { ...manifest(), snapshot_generated_at: '2026-11-26T20:48:49' }, 'invalid_manifest'],
  ['negative coverage count', { ...manifest(), quality: { ...manifest().quality, observations: -1 } }, 'invalid_manifest'],
  ['invalid board calendar', { ...manifest(), calendars: { ...manifest().calendars, HOSE: [day, day] } }, 'invalid_manifest'],
  ['tampered benchmark path', { ...manifest(), benchmarks: 'https://elsewhere.test/benchmarks.json' }, 'invalid_manifest'],
  ['invalid map key', { ...manifest(), groups: { 'exchange:OTHER': 'groups/other.json' } }, 'invalid_manifest'],
] as const) {
  test(name, () => assert.equal(validateResearchManifest(input).status, status));
}

test('hash mismatch blocks compatible timestamps', () => {
  assert.equal(validateSnapshotCompatibility(manifest(), { ...identity, sha256: 'b'.repeat(64) }).status, 'snapshot_mismatch');
});

test('timestamp mismatch retains microseconds even if hashes match', () => {
  assert.equal(validateSnapshotCompatibility(manifest(), {
    ...identity, generatedAt: '2026-11-26T20:48:49.688388+07:00',
  }).status, 'snapshot_mismatch');
});

test('snapshot identity hashes original bytes, including whitespace', async () => {
  const source = new TextEncoder().encode('{ "rows": [] }\n');
  const id = await createResearchSnapshotIdentity(source.buffer, identity.generatedAt);
  assert.equal(id.sha256, createHash('sha256').update(source).digest('hex'));
  const changed = await createResearchSnapshotIdentity(new TextEncoder().encode('{"rows":[]}').buffer, identity.generatedAt);
  assert.notEqual(id.sha256, changed.sha256);
});

test('relative publisher paths are accepted and traversal is rejected', () => {
  assert.equal(validateResearchArtifactPath('stocks/71697400a9a8870b1a1d9928.json'), true);
  for (const path of ['../b.json', 'stocks/../b.json', '%2e%2e/b.json', 'stocks/%2foutside.json',
    '/b.json', 'https://elsewhere.test/b.json', '//elsewhere.test/b.json', 'stocks\\b.json',
    'stocks//b.json', 'stocks/b.json?q=1', 'stocks/b.json#x']) {
    assert.equal(validateResearchArtifactPath(path), false, path);
  }
  assert.equal(validateResearchManifest({ ...manifest(), stocks: { FPT: 'stocks/../b.json' } }).status, 'invalid_manifest');
});

test('stock and group artifacts preserve valid nulls and insufficient samples', () => {
  const input = stock();
  assert.deepEqual(validateResearchArtifact(input, request), { ok: true, status: 'insufficient_sample', data: input });
  const g = group();
  assert.deepEqual(validateResearchArtifact(g, groupRequest), { ok: true, status: 'insufficient_sample', data: g });
});

test('benchmark artifact contains the three index series', () => {
  const input = { VNINDEX: [{ date: day, close: 1620.3, return: null, volatility20: null }], HNXINDEX: [], UPCOMINDEX: [] };
  assert.deepEqual(validateResearchArtifact(input, benchmarkRequest), { ok: true, status: 'loaded', data: input });
  assert.equal(validateResearchArtifact({ ...input, UPCOMINDEX: undefined }, benchmarkRequest).status, 'artifact_schema_mismatch');
});

test('empty daily data is distinct from insufficient sample', () => {
  const input = { ...stock(), daily: [] };
  assert.deepEqual(validateResearchArtifact(input, request), { ok: true, status: 'empty_artifact', data: input });
});

const prediction = {
  origin: day, target: following, train_first_target: day, train_last_target: day,
  train_n: 80, target_ordinal: 1, baseline: 0.01, extended: -0.03, actual: null, unscored_reason: 'missing_target_session',
};

for (const [name, input, field] of [
  ['missing zero_flow_sensitivity', { ...stock(), zero_flow_sensitivity: undefined }, 'zero_flow_sensitivity'],
  ['OLS association missing evidence', { ...stock(), associations: [lag] }, 'evidence'],
  ['missing target_ordinal', { ...stock(), predictions: [{ ...prediction, target_ordinal: undefined }] }, 'target_ordinal'],
  ['missing paired_loss_intervals', { ...stock(), evaluation: { ...stock().evaluation, paired_loss_intervals: undefined } }, 'paired_loss_intervals'],
  ['missing nullable field', { ...stock(), daily: [{ ...stock().daily[0], ohlc: undefined }] }, 'ohlc'],
  ['out-of-range correlation', { ...stock(), associations: [{ ...stock().associations[0], pearson: { ...noCorrelation, r: 1.01 } }] }, 'pearson.r'],
] as const) {
  test(name, () => {
    const result = validateResearchArtifact(input, request);
    assert.equal(result.status, 'artifact_schema_mismatch');
    assert.ok(!result.ok && result.message.includes(field));
  });
}

test('forecast signs, bandwidth, and units are preserved without recalculation', () => {
  const input = stock();
  input.predictions = [prediction];
  input.evaluation.delta_mae = -0.002;
  input.evaluation.delta_rmse = 0.004;
  input.daily = [{ ...input.daily[0], net: 181_892_097_950 }];
  input.associations = [{ ...input.associations[0], ols: { ...noOls, bandwidth: 6 } }];
  const result = validateResearchArtifact(input, request);
  assert.ok(result.ok);
  assert.equal(result.data.evaluation.delta_mae, -0.002);
  assert.equal(result.data.evaluation.delta_rmse, 0.004);
  assert.equal(result.data.predictions[0].actual, null);
  assert.equal(result.data.daily[0].net, 181_892_097_950);
  assert.equal(result.data.associations[0].ols?.bandwidth, 6);
});

test('exchange artifact requires comparison and matching group identity', () => {
  assert.equal(validateResearchArtifact({ ...group(), comparison: undefined }, groupRequest).status, 'artifact_schema_mismatch');
  assert.equal(validateResearchArtifact(group(), { kind: 'group', groupId: 'exchange:HNX' }).status, 'artifact_schema_mismatch');
});

test('unlisted stock and group never issue artifact requests', async () => {
  let calls = 0;
  const loader = createResearchLoader('/research', async () => { calls++; return json(manifest()); });
  assert.equal((await loader.loadManifest(identity)).status, 'compatible');
  assert.equal((await loader.loadStockResearch('XXX')).status, 'artifact_not_listed');
  assert.equal((await loader.loadGroupResearch('sector:Unknown')).status, 'artifact_not_listed');
  assert.equal(calls, 1);
});

test('snapshot mismatch gates all artifact loaders', async () => {
  let calls = 0;
  const loader = createResearchLoader('/research', async () => { calls++; return json(manifest()); });
  assert.equal((await loader.loadManifest({ ...identity, sha256: 'b'.repeat(64) })).status, 'snapshot_mismatch');
  assert.equal((await loader.loadStockResearch('FPT')).status, 'snapshot_mismatch');
  assert.equal((await loader.loadGroupResearch('exchange:HOSE')).status, 'snapshot_mismatch');
  assert.equal((await loader.loadBenchmarkResearch()).status, 'snapshot_mismatch');
  assert.equal(calls, 2);
});

test('loads the exact snapshot manifest when the latest pointer has changed', async () => {
  const calls: string[] = [];
  const loader = createResearchLoader('/research', async url => {
    const path = String(url);
    calls.push(path);
    if (path.endsWith('/manifest.json')) return json({ ...manifest(), snapshot_sha256: 'b'.repeat(64) });
    if (path.endsWith(`/manifest-${identity.sha256}.json`)) return json(manifest());
    return json(stock());
  });
  assert.equal((await loader.loadManifest(identity)).status, 'compatible');
  assert.equal((await loader.loadStockResearch('FPT')).status, 'insufficient_sample');
  assert.equal(calls[1], `/research/manifest-${identity.sha256}.json`);
});

test('stock scope must agree with the compatible manifest', async () => {
  const loader = createResearchLoader('/research', async (url) => json(
    String(url).endsWith('manifest.json') ? manifest() : { ...stock(), flow_scope_verified: true },
  ));
  await loader.loadManifest(identity);
  assert.equal((await loader.loadStockResearch('FPT')).status, 'artifact_schema_mismatch');
});

test('a forecast must target the next session at its published calendar ordinal', async () => {
  const valid = { ...stock(), predictions: [prediction] };
  assert.ok(validateResearchArtifact(valid, request).ok);
  assert.equal(validateResearchArtifact({ ...stock(), predictions: [{ ...prediction, origin: following }] }, request).status,
    'artifact_schema_mismatch');
  const loader = createResearchLoader('/research', async (url) => json(String(url).endsWith('manifest.json')
    ? manifest() : { ...valid, predictions: [{ ...prediction, target_ordinal: 2 }] }));
  await loader.loadManifest(identity);
  assert.equal((await loader.loadStockResearch('FPT')).status, 'artifact_schema_mismatch');
});

test('mutating an exposed manifest cannot change the loading path', async () => {
  const calls: string[] = [];
  const loader = createResearchLoader('/research', async (url) => {
    const path = String(url);
    calls.push(path);
    return json(path.endsWith('manifest.json') ? manifest() : stock());
  });
  const m = await loader.loadManifest(identity);
  assert.ok(m.ok);
  m.data.generation = '../changed';
  m.data.stocks = { FPT: '../outside.json' };
  assert.ok((await loader.loadStockResearch('FPT')).ok);
  assert.equal(calls[1], '/research/research-a-published/stocks/fpt.json');
});

test('AbortSignal stops an artifact even when the fetcher still returns a response', async () => {
  const controller = new AbortController();
  const loader = createResearchLoader('/research', async (url, init) => {
    if (String(url).endsWith('manifest.json')) return json(manifest());
    assert.equal(init?.signal, controller.signal);
    controller.abort();
    return json(stock());
  });
  await loader.loadManifest(identity);
  assert.equal((await loader.loadStockResearch('FPT', controller.signal)).status, 'aborted');
});

test('compatible loader fetches only selected files and separates generations in its cache', async () => {
  let generation = 'research-a-published';
  const calls: string[] = [];
  const loader = createResearchLoader('/research', async (url) => {
    const path = String(url);
    calls.push(path);
    return json(path.endsWith('/manifest.json') ? { ...manifest(), generation } : stock());
  });
  await loader.loadManifest(identity);
  await loader.loadStockResearch('FPT');
  await loader.loadStockResearch('FPT');
  generation = 'research-b-published';
  await loader.loadManifest(identity);
  await loader.loadStockResearch('FPT');
  assert.deepEqual(calls, ['/research/manifest.json', '/research/research-a-published/stocks/fpt.json',
    '/research/manifest.json', '/research/research-b-published/stocks/fpt.json']);
});

test('superseded artifact responses cannot win or enter the cache', async () => {
  let respond: (response: Response) => void = () => assert.fail('older request did not start');
  let oldCalls = 0;
  const loader = createResearchLoader('/research', async (url) => {
    if (String(url).endsWith('manifest.json')) return json(manifest());
    if (String(url).endsWith('ssi.json')) return json(stock('SSI'));
    if (++oldCalls > 1) return json(stock());
    return new Promise<Response>((resolve) => { respond = resolve; });
  });
  await loader.loadManifest(identity);
  const older = loader.loadStockResearch('FPT');
  const newer = await loader.loadStockResearch('SSI');
  assert.ok(newer.ok && newer.data.symbol === 'SSI');
  respond(json(stock()));
  assert.equal((await older).status, 'aborted');
  await loader.loadStockResearch('FPT');
  assert.equal(oldCalls, 2);
});

test('a late manifest response does not reopen artifact access after a snapshot change', async () => {
  let respond: (response: Response) => void = () => assert.fail('older manifest did not start');
  let calls = 0;
  const loader = createResearchLoader('/research', async () => {
    if (++calls > 1) return json(manifest());
    return new Promise<Response>((resolve) => { respond = resolve; });
  });
  const older = loader.loadManifest(identity);
  assert.equal((await loader.loadManifest({ ...identity, sha256: 'b'.repeat(64) })).status, 'snapshot_mismatch');
  respond(json(manifest()));
  assert.equal((await older).status, 'aborted');
  assert.equal((await loader.loadStockResearch('FPT')).status, 'snapshot_mismatch');
  assert.equal(calls, 3);
});

test('HTTP 404 and failures are distinct from schema failures', async () => {
  const missing = createResearchLoader('/research', async () => new Response(null, { status: 404 }));
  assert.equal((await missing.loadManifest(identity)).status, 'research_not_published');
  const offline = createResearchLoader('/research', async () => { throw new Error('offline'); });
  assert.equal((await offline.loadManifest(identity)).status, 'network_error');
  const wrong = createResearchLoader('/research', async () => new Response('{invalid'));
  assert.equal((await wrong.loadManifest(identity)).status, 'invalid_manifest');
  const loader = createResearchLoader('/research', async (url) =>
    String(url).endsWith('manifest.json') ? json(manifest()) : new Response(null, { status: 404 }));
  assert.equal((await loader.loadManifest(identity)).status, 'compatible');
  assert.equal((await loader.loadStockResearch('FPT')).status, 'artifact_not_found');
});
