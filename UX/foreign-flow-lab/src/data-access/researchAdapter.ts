import type {
  LagResult, ResearchAdapterResult, ResearchArtifactRequest, ResearchArtifacts, ResearchFailureStatus,
  ResearchManifest, ResearchSnapshotIdentity,
} from './contracts/research.ts';

type Rule = (value: unknown, path: string) => string | null;
type JsonObject = Readonly<Record<string, unknown>>;
type ManifestResult = ResearchAdapterResult<ResearchManifest, 'compatible'>;
type ArtifactStatus = 'loaded' | 'empty_artifact' | 'insufficient_sample';
type ArtifactResult<K extends keyof ResearchArtifacts> = ResearchAdapterResult<ResearchArtifacts[K], ArtifactStatus>;

const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const rule = (predicate: (value: unknown) => boolean, expected: string): Rule =>
  (value, path) => predicate(value) ? null : `${path}: expected ${expected}`;
const literal = (...values: readonly unknown[]) => rule((value) => values.includes(value), values.join(' or '));
const nullable = (check: Rule): Rule => (value, path) => value === null ? null : check(value, path);
const optional = (check: Rule): Rule => (value, path) => value === undefined ? null : check(value, path);

function object(fields: Record<string, Rule>): Rule {
  return (value, path) => {
    if (!isObject(value)) return `${path}: expected object`;
    for (const [key, check] of Object.entries(fields)) {
      const error = check(Object.hasOwn(value, key) ? value[key] : undefined, `${path}.${key}`);
      if (error) return error;
    }
    return null;
  };
}

function list(check: Rule): Rule {
  return (value, path) => {
    if (!Array.isArray(value)) return `${path}: expected array`;
    for (const [index, item] of value.entries()) {
      const error = check(item, `${path}[${index}]`);
      if (error) return error;
    }
    return null;
  };
}

function map(keyRule: Rule, valueRule: Rule): Rule {
  return (value, path) => {
    if (!isObject(value)) return `${path}: expected map`;
    for (const [key, item] of Object.entries(value)) {
      const entry = `${path}[${JSON.stringify(key)}]`;
      const error = keyRule(key, entry) ?? valueRule(item, entry);
      if (error) return error;
    }
    return null;
  };
}

const text = rule((value) => typeof value === 'string', 'string');
const bool = literal(true, false);
const number = rule((value) => typeof value === 'number' && Number.isFinite(value), 'finite number');
const count = rule((value) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0, 'nonnegative integer');
const nonnegative = rule((value) => typeof value === 'number' && Number.isFinite(value) && value >= 0, 'nonnegative number');
const range = (min: number, max: number) =>
  rule((value) => typeof value === 'number' && value >= min && value <= max, `number in [${min}, ${max}]`);
const probability = range(0, 1);
const amounts = nullable(number);
const counts = map(text, count);
const board = literal('HOSE', 'HNX', 'UPCOM');
const symbol = rule((value) => typeof value === 'string' && /^[A-Z0-9]+$/.test(value), 'SSI symbol');
const digest = rule((value) => typeof value === 'string' && /^[a-f0-9]{64}$/i.test(value), 'SHA-256 digest');
const generation = rule((value) => typeof value === 'string' && /^[a-zA-Z0-9_-]+$/.test(value), 'generation segment');

function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

const date = rule(isDate, 'ISO date');
const dates = list(date);
const calendar = rule((value) => Array.isArray(value) && value.every((day, index) =>
  isDate(day) && (index === 0 || value[index - 1] < day)), 'increasing unique ISO dates');
const timestamp = rule((value) => typeof value === 'string'
  && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)
  && isDate(value.slice(0, 10)) && Number.isFinite(Date.parse(value)), 'ISO datetime with timezone');

export function validateResearchArtifactPath(value: unknown): value is string {
  return typeof value === 'string' && value.endsWith('.json')
    && value.split('/').every((segment) => /^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(segment));
}

const pathRule = rule(validateResearchArtifactPath, 'relative JSON path inside the generation');
const pathIn = (directory: string) => rule(
  (value) => validateResearchArtifactPath(value) && value.startsWith(`${directory}/`),
  `relative JSON path in ${directory}/`,
);
const groupKey = rule((value) => typeof value === 'string' && (value === 'market:ALL'
  || /^exchange:(HOSE|HNX|UPCOM)$/.test(value)
  || (value.startsWith('sector:') && value.slice(7).trim().length > 0)), 'publisher group key');
const calendarSource = (benchmark: string) => object({
  benchmark: literal(benchmark), stock_only_dates: calendar,
  basis: literal('ssi_observed_index_and_stock_dates'),
});
const manifestRule = object({
  schema_version: literal(1), method_version: literal('2026-11-research-v1'), generation,
  group_forecast_version: optional(literal(1)),
  snapshot_sha256: digest, snapshot_generated_at: timestamp, flow_scope_verified: bool,
  stocks: map(symbol, pathIn('stocks')), groups: map(groupKey, pathIn('groups')), benchmarks: pathRule,
  calendars: object({ HOSE: calendar, HNX: calendar, UPCOM: calendar }),
  calendar_sources: object({
    HOSE: calendarSource('VNINDEX'), HNX: calendarSource('HNXINDEX'), UPCOM: calendarSource('UPCOMINDEX'),
  }),
  quality: object({
    observations: count, symbols: count, symbols_with_bars: count, sessions: count,
    first_date: nullable(date), last_date: nullable(date), events: count, index_rows: count,
    issue_counts: counts, field_valid_counts: counts, foreign_zero_counts: counts,
    collection: object({
      collection_status: optional(text), requested: optional(count), successful: optional(count),
      errors: optional(rule(Array.isArray, 'array')), actions_failed_windows: optional(rule(Array.isArray, 'array')),
      index_errors: optional(rule(Array.isArray, 'array')),
    }),
  }),
  units: object({
    return: literal('decimal'), volatility20: literal('decimal'), momentum20: literal('decimal'),
    net: literal('VND'), net_ols_predictor: literal('billion VND'), intensity: literal('decimal'),
    value: literal('VND'), volume: literal('shares'), net_volume: literal('shares'), close: literal('VND'),
    forecast_errors: literal('decimal'),
  }),
  build: object({ reused_stocks: count, recomputed_stocks: count }),
});

function failure(status: ResearchFailureStatus, message: string) {
  return { ok: false, status, message } as const;
}

export function validateResearchManifest(input: unknown): ResearchAdapterResult<ResearchManifest, 'manifest_valid'> {
  if (isObject(input)) {
    if (count(input.schema_version, '') === null && input.schema_version !== 1) {
      return failure('unsupported_schema_version', 'Unsupported research schema version');
    }
    if (input.schema_version === 1 && typeof input.method_version === 'string'
        && input.method_version !== '2026-11-research-v1') {
      return failure('unsupported_method_version', 'Unsupported research method version');
    }
  }
  const error = manifestRule(input, 'manifest');
  if (error) return failure('invalid_manifest', error);
  return { ok: true, status: 'manifest_valid', data: input as ResearchManifest };
}

export async function createResearchSnapshotIdentity(
  bytes: ArrayBuffer, generatedAt: string,
): Promise<ResearchSnapshotIdentity> {
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return { sha256: Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join(''), generatedAt };
}

export function validateSnapshotCompatibility(input: unknown, snapshot: ResearchSnapshotIdentity): ManifestResult {
  const parsed = validateResearchManifest(input);
  if (!parsed.ok) return parsed;
  if (digest(snapshot.sha256, 'snapshot.sha256') || timestamp(snapshot.generatedAt, 'snapshot.generatedAt')
      || parsed.data.snapshot_sha256.toLowerCase() !== snapshot.sha256.toLowerCase()
      || parsed.data.snapshot_generated_at !== snapshot.generatedAt) {
    return failure('snapshot_mismatch', 'Research requires the same snapshot SHA-256 and exact generated_at');
  }
  return { ok: true, status: 'compatible', data: parsed.data };
}

const correlationFields = {
  n: count, r: nullable(range(-1, 1)), p: nullable(probability),
  reason: literal(null, 'insufficient_pairs', 'constant_input'), p_holm: optional(probability),
};
const correlation = object(correlationFields);
const regression = object({
  n: count, bandwidth: count, method: literal('ols_newey_west_bartlett_session_distance'),
  reason: literal(null, 'insufficient_rows', 'constant_outcome', 'singular_design'), r2: amounts,
  coefficients: list(object({
    name: text, b: number, se: nonnegative, p: nullable(probability), low: amounts, high: amounts,
    p_holm: optional(probability),
  })),
});
const variable = literal('return', 'net', 'net_volume', 'intensity', 'volume', 'value', 'volatility20', 'momentum20');
const lagFields = { predictor: variable, outcome: variable, horizon: literal(0, 1, 3), pearson: correlation, spearman: correlation };
const baseAssociation = object({
  ...lagFields, ols: optional(regression), controlled: optional(regression),
  on_controlled_sample: optional(regression),
  evidence: optional(literal('insufficient_data', 'not_estimable', 'no_statistical_evidence',
    'positive_association', 'negative_association')),
});
const association: Rule = (value, path) => {
  const error = baseAssociation(value, path);
  if (error || !isObject(value)) return error;
  const isNetReturn = value.predictor === 'net' && value.outcome === 'return';
  const requiresOls = isNetReturn || (value.predictor === 'net' && value.outcome === 'volatility20');
  if (requiresOls && value.ols === undefined) return `${path}.ols: required for this model`;
  if (value.ols !== undefined && value.evidence === undefined) return `${path}.evidence: required with OLS`;
  if (isNetReturn && value.horizon !== 0 && (value.controlled === undefined || value.on_controlled_sample === undefined)) {
    return `${path}: lagged net-return model requires controlled and same-sample regressions`;
  }
  return null;
};
const subperiods = list(object({ first: date, last: date, ...correlationFields }));
const flowFields = {
  date, volume: amounts, value: amounts, buy: amounts, sell: amounts, net: amounts, net_volume: amounts,
  intensity: amounts, return: amounts, momentum20: amounts, volatility20: amounts,
};
const ohlc = nullable(rule((value) => Array.isArray(value) && value.length === 4
  && value.every((price) => number(price, '') === null), 'four finite OHLC prices'));
const stockDay = object({
  ...flowFields, close: amounts, ohlc, volume_change: amounts, value_change: amounts,
  volume_growth: amounts, value_growth: amounts, buy_volume: amounts, sell_volume: amounts,
  intensity_reason: nullable(text), ambiguous_value_zero: bool, ambiguous_volume_zero: bool,
  observed_cumulative_net: amounts, cumulative_net_n: count, return_reason: nullable(text),
  cumulative_return20: amounts, event: bool, quality_flags: list(text),
});
const metrics = nullable(object({ mae: nonnegative, rmse: nonnegative }));
const metricFields = {
  first: nullable(date), last: nullable(date), n: count, zero: metrics, baseline: metrics, extended: metrics,
  delta_mae: amounts, delta_rmse: amounts,
};
const interval = object({ mean: number, se: nonnegative, low: number, high: number });
const evaluation = object({
  ...metricFields, status: literal('exploratory', 'insufficient_evaluation'), issued: count, unscored: count,
  periods: list(object(metricFields)), paired_loss_intervals: nullable(object({
    method: literal('paired_mean_loss_bartlett_hac_session_distance'), bandwidth: count,
    absolute_loss_delta: interval, squared_loss_delta: interval,
  })),
  evidence_status: literal('retrospective_exploratory'), minimum_training: count, minimum_scored: count, rank_failures: count,
});
const predictionFields = object({
  origin: date, target: date, train_first_target: date, train_last_target: date, train_n: count, target_ordinal: count,
  baseline: number, extended: number, actual: amounts, unscored_reason: nullable(text),
});
const prediction: Rule = (value, path) => {
  const error = predictionFields(value, path);
  if (error) return error;
  const item = value as ResearchArtifacts['stock']['predictions'][number];
  return item.target_ordinal > 0 && item.train_first_target <= item.train_last_target
    && item.train_last_target <= item.origin && item.origin < item.target
    ? null : `${path}: invalid forecast or training chronology`;
};
const stockRule = object({
  symbol, board, security: object({
    symbol, board, symbol_name_vi: optional(nullable(text)), symbol_name_en: optional(nullable(text)),
    icb_code: optional(nullable(text)), icb_name: optional(nullable(text)),
  }),
  daily: list(stockDay),
  events: list(object({ symbol, event_title: text, exchange: text, exright_date: text, record_date: text, issue_date: text, ratio: text })),
  quality: object({ observed: count, calendar_sessions: count, missing_dates: dates, valid_counts: counts, return_exclusions: counts }),
  flow_scope_verified: bool, evaluation, predictions: list(prediction), associations: list(association),
  same_session_subperiods: subperiods, zero_flow_sensitivity: list(object({ ...lagFields, ols: regression })),
  input_bar_digests: map(date, digest),
});
const coverage = (minimum: number) => object({
  member_count: count, minimum_coverage: literal(minimum), symbols_with_data: count, observations: count,
  daily: list(object({ ...flowFields, n: count, coverage: nullable(probability), included: bool, observed: count })),
  associations: list(association), same_session_subperiods: subperiods, matrix: list(object(lagFields)),
  ...(minimum === 0.5 ? { forecast: optional(object({ evaluation, predictions: list(prediction) })) } : {}),
});
const groupRule = object({
  kind: literal('market', 'exchange', 'sector'), name: text, scope: literal('current_ssi_universe'),
  basket_weighting: literal('equal_weight_when_eligible'),
  quality: object({
    symbols: count, symbols_with_bars: count, observations: count, missing_symbol_sessions: count,
    valid_counts: counts, return_exclusions: counts,
  }),
  coverage_variants: object({ '1.0': coverage(1), '0.8': coverage(0.8), '0.5': coverage(0.5) }),
  comparison: optional(object({
    member_count: count, individual_n: count, individual_pearson_median: nullable(range(-1, 1)),
    net_and_index: object({ pearson: correlation, spearman: correlation }),
  })),
});
const benchmarkRows = list(object({ date, close: amounts, return: amounts, volatility20: amounts }));
const benchmarkRule = object({ VNINDEX: benchmarkRows, HNXINDEX: benchmarkRows, UPCOMINDEX: benchmarkRows });

function hasEstimate(result: LagResult): boolean {
  return result.pearson.r !== null || result.spearman.r !== null || typeof result.ols?.r2 === 'number';
}

function artifactStatus<T extends keyof ResearchArtifacts>(kind: T, data: ResearchArtifacts[T]): ArtifactStatus {
  if (kind === 'stock') {
    const stock = data as ResearchArtifacts['stock'];
    if (stock.daily.length === 0) return 'empty_artifact';
    if (stock.evaluation.status === 'insufficient_evaluation' && !stock.associations.some(hasEstimate)) {
      return 'insufficient_sample';
    }
  } else if (kind === 'group') {
    const group = data as ResearchArtifacts['group'];
    const variants = Object.values(group.coverage_variants);
    if (variants.every((variant) => variant.daily.length === 0)) return 'empty_artifact';
    if (variants.every((variant) => !variant.associations.some(hasEstimate) && !variant.matrix.some(hasEstimate))
        && group.comparison?.individual_pearson_median == null
        && group.comparison?.net_and_index.pearson.r == null
        && group.comparison?.net_and_index.spearman.r == null) return 'insufficient_sample';
  } else if (Object.values(data as ResearchArtifacts['benchmark']).every((rows) => rows.length === 0)) {
    return 'empty_artifact';
  }
  return 'loaded';
}

export function validateResearchArtifact<R extends ResearchArtifactRequest>(
  input: unknown, request: R,
): ArtifactResult<R['kind']> {
  const checks = { stock: stockRule, group: groupRule, benchmark: benchmarkRule };
  const error = checks[request.kind](input, request.kind);
  if (error) return failure('artifact_schema_mismatch', error);
  if (request.kind === 'stock') {
    const stock = input as ResearchArtifacts['stock'];
    if (stock.symbol !== request.symbol || stock.security.symbol !== stock.symbol || stock.security.board !== stock.board) {
      return failure('artifact_schema_mismatch', 'Stock identity does not match the manifest key');
    }
  } else if (request.kind === 'group') {
    const group = input as ResearchArtifacts['group'];
    if (`${group.kind}:${group.name}` !== request.groupId || (group.kind === 'exchange' && group.comparison === undefined)) {
      return failure('artifact_schema_mismatch', 'Group identity or exchange comparison does not match the manifest key');
    }
    const { daily, forecast } = group.coverage_variants['0.5'];
    if (forecast && (
      forecast.evaluation.issued !== forecast.predictions.length
      || forecast.evaluation.n !== forecast.predictions.filter(row => row.actual !== null).length
      || forecast.evaluation.unscored !== forecast.evaluation.issued - forecast.evaluation.n
      || forecast.predictions.some(({ origin, target, target_ordinal, actual }, index) =>
        daily[target_ordinal - 1]?.date !== origin || daily[target_ordinal]?.date !== target
        || !daily[target_ordinal - 1]?.included || daily[target_ordinal]?.return !== actual
        || (index > 0 && forecast.predictions[index - 1].target_ordinal >= target_ordinal))
    )) return failure('artifact_schema_mismatch', 'Group forecast is inconsistent with its coverage calendar');
  }
  const data = input as ResearchArtifacts[R['kind']];
  return { ok: true, status: artifactStatus(request.kind, data), data };
}

async function readJson(
  url: string, fetcher: typeof fetch, signal: AbortSignal | undefined, manifest: boolean,
): Promise<{ ok: true; data: unknown } | ReturnType<typeof failure>> {
  if (signal?.aborted) return failure('aborted', 'Research request cancelled');
  try {
    const response = await fetcher(url, { signal, redirect: 'error', cache: manifest ? 'no-cache' : 'default' });
    if (signal?.aborted) return failure('aborted', 'Research request cancelled');
    if (response.status === 404) return failure(
      manifest ? 'research_not_published' : 'artifact_not_found', `HTTP 404 for ${url}`,
    );
    if (!response.ok) return failure('network_error', `HTTP ${response.status} for ${url}`);
    let data: unknown;
    try {
      data = await response.json();
    } catch (error) {
      if (error instanceof SyntaxError) return failure(
        manifest ? 'invalid_manifest' : 'artifact_schema_mismatch', `Invalid JSON from ${url}`,
      );
      throw error;
    }
    return signal?.aborted ? failure('aborted', 'Research request cancelled') : { ok: true, data };
  } catch (error) {
    if (signal?.aborted) return failure('aborted', 'Research request cancelled');
    return failure('network_error', error instanceof Error ? error.message : `Could not read ${url}`);
  }
}

export async function loadResearchManifest(
  baseUrl: string, snapshot: ResearchSnapshotIdentity, fetcher: typeof fetch = fetch, signal?: AbortSignal,
): Promise<ManifestResult> {
  const base = baseUrl.replace(/\/+$/, '');
  const result = await readJson(`${base}/manifest.json`, fetcher, signal, true);
  const latest = result.ok ? validateSnapshotCompatibility(result.data, snapshot) : result;
  if (latest.ok || !['snapshot_mismatch', 'research_not_published'].includes(latest.status)
      || !/^[a-f0-9]{64}$/.test(snapshot.sha256)) return latest;
  const version = await readJson(`${base}/manifest-${snapshot.sha256}.json`, fetcher, signal, true);
  if (version.ok) return validateSnapshotCompatibility(version.data, snapshot);
  return version.status === 'research_not_published' ? latest : version;
}

export function createResearchLoader(baseUrl: string, fetcher: typeof fetch = fetch) {
  const base = baseUrl.replace(/\/+$/, '');
  const cache = new Map<string, ResearchArtifacts[keyof ResearchArtifacts]>();
  let manifest: ManifestResult | undefined;
  let cacheContext: string | undefined;
  let manifestRevision = 0;
  let selectionRevision = 0;

  async function loadManifest(snapshot: ResearchSnapshotIdentity, signal?: AbortSignal): Promise<ManifestResult> {
    const revision = ++manifestRevision;
    manifest = undefined;
    const next = await loadResearchManifest(base, snapshot, fetcher, signal);
    if (revision !== manifestRevision || signal?.aborted) return failure('aborted', 'Manifest request superseded');
    const context = next.ok ? `${next.data.generation}:${next.data.snapshot_sha256}:${next.data.snapshot_generated_at}` : undefined;
    if (context !== cacheContext) cache.clear();
    cacheContext = context;
    // Keep the paths used by this loader separate from mutable data consumers receive.
    manifest = next.ok ? { ...next, data: {
      ...next.data, stocks: { ...next.data.stocks }, groups: { ...next.data.groups },
      calendars: {
        HOSE: [...next.data.calendars.HOSE], HNX: [...next.data.calendars.HNX], UPCOM: [...next.data.calendars.UPCOM],
      },
    } } : next;
    return next;
  }

  // Each loader represents one selection stream. A newer selection supersedes an earlier response.
  async function loadArtifact<R extends ResearchArtifactRequest>(
    request: R, signal?: AbortSignal,
  ): Promise<ArtifactResult<R['kind']>> {
    const revision = manifestRevision;
    const selection = ++selectionRevision;
    if (signal?.aborted) return failure('aborted', 'Artifact request cancelled');
    if (!manifest) return failure('research_not_published', 'No compatible manifest has been loaded');
    if (!manifest.ok) return manifest;
    const current = manifest.data;
    const paths = request.kind === 'stock' ? current.stocks : current.groups;
    const id = request.kind === 'stock' ? request.symbol : request.kind === 'group' ? request.groupId : null;
    const relative = id === null ? current.benchmarks : Object.hasOwn(paths, id) ? paths[id] : undefined;
    if (!relative) return failure('artifact_not_listed', 'Artifact is not listed in the manifest');
    const key = `${current.generation}/${relative}`;
    let data: unknown = cache.get(key);
    if (data === undefined) {
      const result = await readJson(`${base}/${key}`, fetcher, signal, false);
      if (revision !== manifestRevision || selection !== selectionRevision || signal?.aborted) {
        return failure('aborted', 'Artifact request superseded');
      }
      if (!result.ok) return result;
      data = result.data;
    }

    // Recheck the requested identity even if a manifest maps two entries to the same path.
    const parsed = validateResearchArtifact(data, request);
    if (parsed.ok && request.kind === 'stock') {
      const stock = parsed.data as ResearchArtifacts['stock'];
      if (stock.flow_scope_verified !== current.flow_scope_verified) {
        return failure('artifact_schema_mismatch', 'Stock flow scope does not match the manifest');
      }
      const calendar = current.calendars[stock.board];
      if (stock.predictions.some(({ origin, target, target_ordinal }) =>
        calendar[target_ordinal - 1] !== origin || calendar[target_ordinal] !== target)) {
        return failure('artifact_schema_mismatch', 'Stock forecast is not aligned to the next session in the manifest calendar');
      }
    }
    if (parsed.ok) cache.set(key, parsed.data);
    return parsed;
  }

  return {
    loadManifest,
    loadStockResearch: (symbol: string, signal?: AbortSignal) => loadArtifact({ kind: 'stock', symbol }, signal),
    loadGroupResearch: (groupId: string, signal?: AbortSignal) => loadArtifact({ kind: 'group', groupId }, signal),
    loadBenchmarkResearch: (signal?: AbortSignal) => loadArtifact({ kind: 'benchmark' }, signal),
  };
}

export async function fetchResearchGroup(manifest: ResearchManifest, id: string, signal: AbortSignal) {
  const resource = manifest.groups[id].split('/').map(encodeURIComponent).join('/');
  try {
    const response = await fetch(`/research/${encodeURIComponent(manifest.generation)}/${resource}`, { signal, redirect: 'error' });
    if (!response.ok) return null;
    const validated = validateResearchArtifact(await response.json(), { kind: 'group', groupId: id });
    return validated.ok ? validated.data : null;
  } catch {
    return null;
  }
}
