export type HistoricalBoard = 'HOSE' | 'HNX' | 'UPCOM';

// JSON readers must preserve an absent property separately from an explicit null.
export type SourceNumber = number | null | undefined;

export interface RawSnapshot {
  meta: {
    source: string;
    mode: 'ssi';
    generated_at: string;
    flow_scope_verified: boolean;
    universe?: string;
    run?: Readonly<Record<string, unknown>>;
  };
  securities: readonly RawSecurity[];
  rows: readonly RawDailyRow[];
  indices: readonly RawIndex[];
  events: readonly RawEvent[];
}

export interface RawSecurity {
  symbol: string;
  board: string;
  symbol_name_vi?: string | null;
  symbol_name_en?: string | null;
  icb_code?: string | null;
  icb_name?: string | null;
}

export interface RawDailyRow {
  symbol: string;
  trading_date: string;
  open_price?: number | null;
  high_price?: number | null;
  low_price?: number | null;
  close_price?: number | null;
  total_match?: number | null;
  total_match_value?: number | null;
  total_foreign_buy?: number | null;
  total_foreign_sell?: number | null;
  total_foreign_buy_value?: number | null;
  total_foreign_sell_value?: number | null;
  actions_checked: boolean;
  corporate_event: boolean;
  data_quality_issues?: readonly string[];
}

export interface RawIndex {
  symbol: string;
  trading_date: string;
  close_price?: number | null;
  return?: number | null;
}

export interface RawEvent {
  symbol: string;
  event_title: string;
  exchange: string;
  exright_date: string;
  record_date: string;
  issue_date: string;
  ratio: string;
}

export interface NormalizedSecurity {
  symbol: string;
  board: HistoricalBoard;
  nameVi: string | null | undefined;
  nameEn: string | null | undefined;
  icbCode: string | null | undefined;
  icbName: string | null | undefined;
  raw: Readonly<Record<string, unknown>>;
}

export interface NormalizedOHLC {
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface NormalizedDailyRow {
  security: NormalizedSecurity;
  tradingDate: string;
  ohlc: NormalizedOHLC | null;
  candlestick: readonly [open: number, close: number, low: number, high: number] | null;
  matchedVolume: SourceNumber;
  matchedValue: SourceNumber;
  foreignBuyVolume: SourceNumber;
  foreignSellVolume: SourceNumber;
  foreignBuyValue: SourceNumber;
  foreignSellValue: SourceNumber;
  netForeignVolume: number | null;
  netForeignValue: number | null;
  actionsChecked: boolean | null;
  corporateEvent: boolean | null;
  raw: Readonly<Record<string, unknown>>;
}

export interface NormalizedIndex {
  symbol: string;
  tradingDate: string;
  close: SourceNumber;
  dailyReturn: SourceNumber;
  raw: Readonly<Record<string, unknown>>;
}

export interface NormalizedEvent {
  symbol: string | null;
  security: NormalizedSecurity | null;
  exRightDate: string | null;
  recordDate: string | null;
  issueDate: string | null;
  raw: unknown;
}

export interface HistoricalDataQualityIssue {
  collection: 'securities' | 'rows' | 'indices' | 'events';
  index: number;
  code: string;
  field?: string;
  symbol?: string;
  tradingDate?: string;
}

export type HistoricalAdapterResult =
  | {
      ok: true;
      meta: RawSnapshot['meta'];
      securities: readonly NormalizedSecurity[];
      rows: readonly NormalizedDailyRow[];
      indices: readonly NormalizedIndex[];
      events: readonly NormalizedEvent[];
      sessions: readonly string[];
      rowsBySymbol: ReadonlyMap<string, ReadonlyMap<string, NormalizedDailyRow>>;
      issues: readonly HistoricalDataQualityIssue[];
    }
  | { ok: false; kind: 'load' | 'schema'; message: string };
