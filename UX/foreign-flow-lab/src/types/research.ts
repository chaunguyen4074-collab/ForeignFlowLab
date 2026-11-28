import type { HistoricalBoard, RawEvent, RawSecurity } from './historical.ts';

type Counts = Readonly<Record<string, number>>;
type NullableNumber = number | null;
export type ResearchArtifactPath = string;
export type BenchmarkSymbol = 'VNINDEX' | 'HNXINDEX' | 'UPCOMINDEX';
export type ResearchCalendar = Readonly<Record<HistoricalBoard, readonly string[]>>;

export interface ResearchManifestQuality {
  observations: number;
  symbols: number;
  symbols_with_bars: number;
  sessions: number;
  first_date: string | null;
  last_date: string | null;
  events: number;
  index_rows: number;
  issue_counts: Counts;
  field_valid_counts: Counts;
  foreign_zero_counts: Counts;
  collection: {
    collection_status?: string;
    requested?: number;
    successful?: number;
    errors?: readonly unknown[];
    actions_failed_windows?: readonly unknown[];
    index_errors?: readonly unknown[];
  };
}

export interface ResearchManifest {
  schema_version: 1;
  method_version: '2026-11-research-v1';
  group_forecast_version?: 1;
  generation: string;
  snapshot_sha256: string;
  snapshot_generated_at: string;
  flow_scope_verified: boolean;
  stocks: Readonly<Record<string, ResearchArtifactPath>>;
  groups: Readonly<Record<string, ResearchArtifactPath>>;
  benchmarks: ResearchArtifactPath;
  quality: ResearchManifestQuality;
  calendars: ResearchCalendar;
  calendar_sources: Readonly<Record<HistoricalBoard, {
    benchmark: BenchmarkSymbol;
    stock_only_dates: readonly string[];
    basis: 'ssi_observed_index_and_stock_dates';
  }>>;
  units: {
    return: 'decimal';
    volatility20: 'decimal';
    momentum20: 'decimal';
    net: 'VND';
    net_ols_predictor: 'billion VND';
    intensity: 'decimal';
    value: 'VND';
    volume: 'shares';
    net_volume: 'shares';
    close: 'VND';
    forecast_errors: 'decimal';
  };
  build: { reused_stocks: number; recomputed_stocks: number };
}

export interface ResearchSnapshotIdentity {
  sha256: string;
  generatedAt: string;
}

export interface CorrelationResult {
  n: number;
  r: NullableNumber;
  p: NullableNumber;
  reason: 'insufficient_pairs' | 'constant_input' | null;
  p_holm?: number;
}

export interface RegressionCoefficient {
  name: string;
  b: number;
  se: number;
  p: NullableNumber;
  low: NullableNumber;
  high: NullableNumber;
  p_holm?: number;
}

export interface RegressionResult {
  n: number;
  bandwidth: number;
  method: 'ols_newey_west_bartlett_session_distance';
  reason: 'insufficient_rows' | 'constant_outcome' | 'singular_design' | null;
  r2: NullableNumber;
  coefficients: readonly RegressionCoefficient[];
}

type ResearchVariable = 'return' | 'net' | 'net_volume' | 'intensity' | 'volume' | 'value' | 'volatility20' | 'momentum20';

export interface LagResult {
  predictor: ResearchVariable;
  outcome: ResearchVariable;
  horizon: 0 | 1 | 3;
  pearson: CorrelationResult;
  spearman: CorrelationResult;
  ols?: RegressionResult;
  controlled?: RegressionResult;
  on_controlled_sample?: RegressionResult;
  evidence?: 'insufficient_data' | 'not_estimable' | 'no_statistical_evidence' | 'positive_association' | 'negative_association';
}

interface ResearchSubperiod extends CorrelationResult {
  first: string;
  last: string;
}

export interface ForecastPrediction {
  origin: string;
  target: string;
  train_first_target: string;
  train_last_target: string;
  train_n: number;
  target_ordinal: number;
  baseline: number;
  extended: number;
  actual: NullableNumber;
  unscored_reason: string | null;
}

export interface ForecastMetrics {
  first: string | null;
  last: string | null;
  n: number;
  zero: { mae: number; rmse: number } | null;
  baseline: { mae: number; rmse: number } | null;
  extended: { mae: number; rmse: number } | null;
  delta_mae: NullableNumber;
  delta_rmse: NullableNumber;
}

interface LossInterval {
  mean: number;
  se: number;
  low: number;
  high: number;
}

export interface ForecastEvaluation extends ForecastMetrics {
  status: 'exploratory' | 'insufficient_evaluation';
  issued: number;
  unscored: number;
  periods: readonly ForecastMetrics[];
  paired_loss_intervals: {
    method: 'paired_mean_loss_bartlett_hac_session_distance';
    bandwidth: number;
    absolute_loss_delta: LossInterval;
    squared_loss_delta: LossInterval;
  } | null;
  evidence_status: 'retrospective_exploratory';
  minimum_training: number;
  minimum_scored: number;
  rank_failures: number;
}

export interface PublishedForecast {
  evaluation: ForecastEvaluation;
  predictions: readonly ForecastPrediction[];
}

interface StockResearchQuality {
  observed: number;
  calendar_sessions: number;
  missing_dates: readonly string[];
  valid_counts: Counts;
  return_exclusions: Counts;
}

interface GroupResearchQuality {
  symbols: number;
  symbols_with_bars: number;
  observations: number;
  missing_symbol_sessions: number;
  valid_counts: Counts;
  return_exclusions: Counts;
}

interface ResearchFlowRow {
  date: string;
  volume: NullableNumber;
  value: NullableNumber;
  buy: NullableNumber;
  sell: NullableNumber;
  net: NullableNumber;
  net_volume: NullableNumber;
  intensity: NullableNumber;
  return: NullableNumber;
  momentum20: NullableNumber;
  volatility20: NullableNumber;
}

export interface StockResearchDay extends ResearchFlowRow {
  close: NullableNumber;
  ohlc: readonly [number, number, number, number] | null;
  volume_change: NullableNumber;
  value_change: NullableNumber;
  volume_growth: NullableNumber;
  value_growth: NullableNumber;
  buy_volume: NullableNumber;
  sell_volume: NullableNumber;
  intensity_reason: string | null;
  ambiguous_value_zero: boolean;
  ambiguous_volume_zero: boolean;
  observed_cumulative_net: NullableNumber;
  cumulative_net_n: number;
  return_reason: string | null;
  cumulative_return20: NullableNumber;
  event: boolean;
  quality_flags: readonly string[];
}

export interface StockResearchArtifact {
  symbol: string;
  security: RawSecurity;
  board: HistoricalBoard;
  daily: readonly StockResearchDay[];
  events: readonly RawEvent[];
  quality: StockResearchQuality;
  flow_scope_verified: boolean;
  evaluation: ForecastEvaluation;
  predictions: readonly ForecastPrediction[];
  associations: readonly LagResult[];
  same_session_subperiods: readonly ResearchSubperiod[];
  zero_flow_sensitivity: readonly LagResult[];
  input_bar_digests: Readonly<Record<string, string>>;
}

export interface GroupResearchDay extends ResearchFlowRow {
  n: number;
  coverage: NullableNumber;
  included: boolean;
  observed: number;
}

export interface ResearchCoverage {
  member_count: number;
  minimum_coverage: number;
  symbols_with_data: number;
  observations: number;
  daily: readonly GroupResearchDay[];
  associations: readonly LagResult[];
  same_session_subperiods: readonly ResearchSubperiod[];
  matrix: readonly LagResult[];
  forecast?: PublishedForecast;
}

export interface ExchangeResearchComparison {
  member_count: number;
  individual_n: number;
  individual_pearson_median: NullableNumber;
  net_and_index: { pearson: CorrelationResult; spearman: CorrelationResult };
}

export interface GroupResearchArtifact {
  kind: 'market' | 'exchange' | 'sector';
  name: string;
  scope: 'current_ssi_universe';
  basket_weighting: 'equal_weight_when_eligible';
  quality: GroupResearchQuality;
  coverage_variants: Readonly<Record<'1.0' | '0.8' | '0.5', ResearchCoverage>>;
  comparison?: ExchangeResearchComparison;
}

export type BenchmarkArtifact = Readonly<Record<BenchmarkSymbol, readonly {
  date: string;
  close: NullableNumber;
  return: NullableNumber;
  volatility20: NullableNumber;
}[]>>;

export interface ResearchArtifacts {
  stock: StockResearchArtifact;
  group: GroupResearchArtifact;
  benchmark: BenchmarkArtifact;
}

export type ResearchArtifactRequest =
  | { kind: 'stock'; symbol: string }
  | { kind: 'group'; groupId: string }
  | { kind: 'benchmark' };

export type ResearchSuccessStatus = 'manifest_valid' | 'compatible' | 'loaded' | 'empty_artifact' | 'insufficient_sample';
export type ResearchFailureStatus =
  | 'research_not_published' | 'snapshot_mismatch' | 'unsupported_schema_version'
  | 'unsupported_method_version' | 'invalid_manifest' | 'network_error'
  | 'artifact_not_listed' | 'artifact_not_found' | 'artifact_schema_mismatch' | 'aborted';
export type ResearchAdapterStatus = ResearchSuccessStatus | ResearchFailureStatus;

export type ResearchAdapterResult<T, S extends ResearchSuccessStatus = ResearchSuccessStatus> =
  | { ok: true; status: S; data: T }
  | { ok: false; status: ResearchFailureStatus; message: string };
