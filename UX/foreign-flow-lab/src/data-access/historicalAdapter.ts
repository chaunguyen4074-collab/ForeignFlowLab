import type {
  HistoricalAdapterResult,
  HistoricalBoard,
  HistoricalDataQualityIssue,
  NormalizedDailyRow,
  NormalizedEvent,
  NormalizedIndex,
  NormalizedOHLC,
  NormalizedSecurity,
  RawSnapshot,
  SourceNumber,
} from './contracts/historical.ts';

type RecordValue = Readonly<Record<string, unknown>>;
type ReportIssue = (code: string, field?: string) => void;

const collections = ['securities', 'rows', 'indices', 'events'] as const;
const priceFields = ['open_price', 'high_price', 'low_price', 'close_price'] as const;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeSymbol(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const symbol = value.trim().toUpperCase();
  return /^[A-Z0-9]+$/.test(symbol) ? symbol : null;
}

function isBoard(value: unknown): value is HistoricalBoard {
  return value === 'HOSE' || value === 'HNX' || value === 'UPCOM';
}

function isTradingDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function readMeta(value: unknown): RawSnapshot['meta'] | null {
  if (!isRecord(value)) return null;
  const { source, mode, generated_at, flow_scope_verified, universe, run } = value;
  if (source !== 'SSI FastConnect API V3' || mode !== 'ssi'
      || typeof flow_scope_verified !== 'boolean' || typeof generated_at !== 'string'
      || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(generated_at)
      || !isTradingDate(generated_at.slice(0, 10)) || !Number.isFinite(Date.parse(generated_at))
      || (universe !== undefined && typeof universe !== 'string')
      || (run !== undefined && !isRecord(run))) return null;
  return { ...value, source, mode, generated_at, flow_scope_verified, universe, run };
}

function issueReporter(
  issues: HistoricalDataQualityIssue[],
  collection: HistoricalDataQualityIssue['collection'],
  index: number,
  symbol: string | null = null,
  tradingDate?: string,
): ReportIssue {
  return (code, field) => {
    issues.push({ collection, index, code, field, symbol: symbol ?? undefined, tradingDate });
  };
}

function sourceText(value: unknown, field: string, report: ReportIssue): string | null | undefined {
  if (value === undefined || value === null || typeof value === 'string') return value;
  report('invalid_text', field);
  return null;
}

function sourceNumber(value: unknown, field: string, report: ReportIssue, nonnegative = true): SourceNumber {
  if (value === undefined || value === null) return value;
  if (typeof value === 'number' && Number.isFinite(value) && (!nonnegative || value >= 0)) return value;
  report('invalid_number', field);
  return null;
}

function sourceBoolean(value: unknown, field: string, report: ReportIssue): boolean | null {
  if (typeof value === 'boolean') return value;
  report('invalid_flag', field);
  return null;
}

function net(buy: SourceNumber, sell: SourceNumber): number | null {
  return typeof buy === 'number' && typeof sell === 'number' ? buy - sell : null;
}

function readOHLC(raw: RecordValue, report: ReportIssue): NormalizedOHLC | null {
  const [open, high, low, close] = priceFields.map((field) => raw[field]);
  if (open == null || high == null || low == null || close == null) {
    report('missing_ohlc');
    return null;
  }
  if (typeof open !== 'number' || typeof high !== 'number'
      || typeof low !== 'number' || typeof close !== 'number'
      || ![open, high, low, close].every((value) => Number.isFinite(value) && value > 0)) {
    report('invalid_ohlc');
    return null;
  }
  if (high < Math.max(open, close, low) || low > Math.min(open, close)) {
    report('inconsistent_ohlc');
    return null;
  }
  return { open, high, low, close };
}

function normalizeDailyRow(
  raw: RecordValue,
  security: NormalizedSecurity,
  tradingDate: string,
  report: ReportIssue,
): NormalizedDailyRow {
  const reportedCodes = new Set<string>();
  const ohlc = readOHLC(raw, (code) => {
    reportedCodes.add(code);
    report(code);
  });
  if (Array.isArray(raw.data_quality_issues) && raw.data_quality_issues.every((code) => typeof code === 'string')) {
    for (const code of raw.data_quality_issues as readonly string[]) {
      if (reportedCodes.has(code)) continue;
      reportedCodes.add(code);
      report(code, 'data_quality_issues');
    }
  } else if (raw.data_quality_issues !== undefined) {
    report('invalid_quality_flags', 'data_quality_issues');
  }

  const foreignBuyVolume = sourceNumber(raw.total_foreign_buy, 'total_foreign_buy', report);
  const foreignSellVolume = sourceNumber(raw.total_foreign_sell, 'total_foreign_sell', report);
  const foreignBuyValue = sourceNumber(raw.total_foreign_buy_value, 'total_foreign_buy_value', report);
  const foreignSellValue = sourceNumber(raw.total_foreign_sell_value, 'total_foreign_sell_value', report);
  return {
    security, tradingDate, ohlc,
    candlestick: ohlc ? [ohlc.open, ohlc.close, ohlc.low, ohlc.high] : null,
    matchedVolume: sourceNumber(raw.total_match, 'total_match', report),
    matchedValue: sourceNumber(raw.total_match_value, 'total_match_value', report),
    foreignBuyVolume, foreignSellVolume, foreignBuyValue, foreignSellValue,
    netForeignVolume: net(foreignBuyVolume, foreignSellVolume),
    netForeignValue: net(foreignBuyValue, foreignSellValue),
    actionsChecked: sourceBoolean(raw.actions_checked, 'actions_checked', report),
    corporateEvent: sourceBoolean(raw.corporate_event, 'corporate_event', report),
    raw,
  };
}

function eventDate(value: unknown, field: string, report: ReportIssue): string | null {
  if (field === 'issue_date' && value === '') return null;
  const date = typeof value === 'string' && /^\d{4}\/\d{2}\/\d{2}$/.test(value)
    ? value.replaceAll('/', '-') : value;
  if (isTradingDate(date)) return date;
  report('invalid_event_date', field);
  return null;
}

export function adaptHistoricalSnapshot(input: unknown): HistoricalAdapterResult {
  if (!isRecord(input)) return { ok: false, kind: 'schema', message: 'Expected a snapshot object' };
  const meta = readMeta(input.meta);
  if (!meta) return { ok: false, kind: 'schema', message: 'Invalid SSI snapshot meta' };
  for (const collection of collections) {
    if (!Array.isArray(input[collection])) {
      return { ok: false, kind: 'schema', message: `Expected a ${collection} array` };
    }
  }

  const issues: HistoricalDataQualityIssue[] = [];
  const securities = new Map<string, NormalizedSecurity>();
  const rows: NormalizedDailyRow[] = [];
  const rowsBySymbol = new Map<string, Map<string, NormalizedDailyRow>>();
  const sessions = new Set<string>();
  const indices: NormalizedIndex[] = [];
  const events: NormalizedEvent[] = [];

  (input.securities as unknown[]).forEach((raw, index) => {
    const symbol = isRecord(raw) ? normalizeSymbol(raw.symbol) : null;
    const report = issueReporter(issues, 'securities', index, symbol);
    if (!isRecord(raw)) return report('invalid_record');
    if (!symbol) return report('invalid_symbol', 'symbol');
    if (!isBoard(raw.board)) return report('invalid_board', 'board');
    if (securities.has(symbol)) return report('duplicate_security', 'symbol');
    securities.set(symbol, {
      symbol, board: raw.board, raw,
      nameVi: sourceText(raw.symbol_name_vi, 'symbol_name_vi', report),
      nameEn: sourceText(raw.symbol_name_en, 'symbol_name_en', report),
      icbCode: sourceText(raw.icb_code, 'icb_code', report),
      icbName: sourceText(raw.icb_name, 'icb_name', report),
    });
  });

  (input.rows as unknown[]).forEach((raw, index) => {
    const symbol = isRecord(raw) ? normalizeSymbol(raw.symbol) : null;
    const date = isRecord(raw) ? raw.trading_date : undefined;
    const report = issueReporter(issues, 'rows', index, symbol, typeof date === 'string' ? date : undefined);
    if (!isRecord(raw)) return report('invalid_record');
    if (!symbol) return report('invalid_symbol', 'symbol');
    if (!isTradingDate(date)) return report('invalid_trading_date', 'trading_date');
    const security = securities.get(symbol);
    if (!security) return report('unknown_security', 'symbol');
    let byDate = rowsBySymbol.get(symbol);
    if (!byDate) {
      byDate = new Map();
      rowsBySymbol.set(symbol, byDate);
    }
    // Preserve the first source row and report each duplicate instead of replacing it.
    if (byDate.has(date)) return report('duplicate_row');
    const row = normalizeDailyRow(raw, security, date, report);
    byDate.set(date, row);
    rows.push(row);
    sessions.add(date);
  });

  const indexKeys = new Set<string>();
  (input.indices as unknown[]).forEach((raw, index) => {
    const symbol = isRecord(raw) ? normalizeSymbol(raw.symbol) : null;
    const date = isRecord(raw) ? raw.trading_date : undefined;
    const report = issueReporter(issues, 'indices', index, symbol, typeof date === 'string' ? date : undefined);
    if (!isRecord(raw)) return report('invalid_record');
    if (!symbol) return report('invalid_symbol', 'symbol');
    if (!isTradingDate(date)) return report('invalid_trading_date', 'trading_date');
    const key = `${symbol}:${date}`;
    if (indexKeys.has(key)) return report('duplicate_row');
    indexKeys.add(key);
    indices.push({
      symbol, tradingDate: date, raw,
      close: sourceNumber(raw.close_price, 'close_price', report),
      dailyReturn: sourceNumber(raw.return, 'return', report, false),
    });
  });

  (input.events as unknown[]).forEach((raw, index) => {
    const symbol = isRecord(raw) ? normalizeSymbol(raw.symbol) : null;
    const security = symbol ? securities.get(symbol) ?? null : null;
    const report = issueReporter(issues, 'events', index, symbol);
    if (!isRecord(raw)) {
      report('invalid_record');
      events.push({ symbol, security, exRightDate: null, recordDate: null, issueDate: null, raw });
      return;
    }
    if (!symbol) report('invalid_symbol', 'symbol');
    else if (!security) report('unknown_security', 'symbol');
    events.push({
      symbol, security, raw,
      exRightDate: eventDate(raw.exright_date, 'exright_date', report),
      recordDate: eventDate(raw.record_date, 'record_date', report),
      issueDate: eventDate(raw.issue_date, 'issue_date', report),
    });
  });

  return {
    ok: true, meta, securities: [...securities.values()], rows, rowsBySymbol, indices, events, issues,
    sessions: [...sessions].sort(),
  };
}

export async function loadHistoricalSnapshot(
  url: string,
  fetcher: typeof fetch = fetch,
): Promise<HistoricalAdapterResult> {
  let response: Response;
  try {
    response = await fetcher(url);
  } catch (error) {
    return { ok: false, kind: 'load', message: error instanceof Error ? error.message : 'Snapshot load failed' };
  }
  if (!response.ok) return { ok: false, kind: 'load', message: `HTTP ${response.status}` };
  let input: unknown;
  try {
    input = await response.json();
  } catch (error) {
    if (error instanceof SyntaxError) return { ok: false, kind: 'schema', message: 'Invalid snapshot JSON' };
    return { ok: false, kind: 'load', message: error instanceof Error ? error.message : 'Snapshot load failed' };
  }
  return adaptHistoricalSnapshot(input);
}
