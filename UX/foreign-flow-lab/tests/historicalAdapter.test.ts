import assert from 'node:assert/strict';
import test from 'node:test';
import { adaptHistoricalSnapshot, loadHistoricalSnapshot } from '../src/data-access/historicalAdapter.ts';
import type { RawDailyRow, RawEvent, RawSnapshot } from '../src/data-access/contracts/historical.ts';

const first = '2026-11-26';
const second = '2026-11-27';

function bar(overrides: Partial<RawDailyRow> = {}): RawDailyRow {
  return {
    symbol: 'FPT', trading_date: first, open_price: 43_800, high_price: 45_300,
    low_price: 43_750, close_price: 44_600, total_match: 12_431_700,
    total_match_value: 557_946_230_000, total_foreign_buy: 30, total_foreign_sell: 20,
    total_foreign_buy_value: 500, total_foreign_sell_value: 300,
    actions_checked: true, corporate_event: false, ...overrides,
  };
}

function event(overrides: Partial<RawEvent> = {}): RawEvent {
  return {
    symbol: 'FPT', event_title: 'Example event', exchange: '',
    exright_date: '2026/11/26', record_date: '2026/11/27', issue_date: '', ratio: '',
    ...overrides,
  };
}

function snapshot(overrides: Partial<RawSnapshot> = {}): RawSnapshot {
  return {
    meta: {
      source: 'SSI FastConnect API V3', mode: 'ssi',
      generated_at: '2026-11-27T22:26:47.825808+07:00', flow_scope_verified: false,
    },
    securities: [{ symbol: 'FPT', board: 'HOSE', icb_code: '0010', icb_name: 'Công nghệ' }],
    rows: [bar()], indices: [], events: [], ...overrides,
  };
}

function adapt(input: unknown) {
  const result = adaptHistoricalSnapshot(input);
  assert.ok(result.ok, result.ok ? undefined : result.message);
  return result;
}

test('valid SSI snapshot preserves data and joins normalized symbols and ICB', () => {
  const raw = Object.freeze(bar({ symbol: ' fpt ' }));
  const data = snapshot({
    rows: [raw],
    indices: [{ symbol: 'VNINDEX', trading_date: first, close_price: 1653, return: -.01 }],
  });
  const result = adapt(data);
  assert.equal(result.meta.generated_at, data.meta.generated_at);
  assert.equal(result.rows[0].security.symbol, 'FPT');
  assert.equal(result.rows[0].security.icbCode, '0010');
  assert.equal(result.rows[0].raw, raw);
  assert.equal(raw.symbol, ' fpt ');
  assert.equal(result.rows[0].matchedValue, 557_946_230_000);
  assert.equal(result.rows[0].netForeignValue, 200);
  assert.equal(result.rows[0].netForeignVolume, 10);
  assert.equal(result.indices[0].dailyReturn, -.01);
  assert.deepEqual(result.issues, []);
});

test('missing meta yields a schema error', () => {
  const { meta: _, ...input } = snapshot();
  assert.deepEqual(adaptHistoricalSnapshot(input), { ok: false, kind: 'schema', message: 'Invalid SSI snapshot meta' });
});

test('missing rows yields a schema error', () => {
  const { rows: _, ...input } = snapshot();
  assert.deepEqual(adaptHistoricalSnapshot(input), { ok: false, kind: 'schema', message: 'Expected a rows array' });
});

test('rejects malformed snapshot envelopes and non-SSI mode', () => {
  for (const input of [null, [], { ...snapshot(), indices: {} }, { ...snapshot(), events: null },
    { ...snapshot(), meta: { ...snapshot().meta, mode: 'demo' } }]) {
    const result = adaptHistoricalSnapshot(input);
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.kind, 'schema');
  }
});

test('invalid trading dates are reported and excluded', () => {
  const result = adapt(snapshot({ rows: [bar({ trading_date: '2026-02-30' }), bar({ trading_date: '2026/11/26' })] }));
  assert.deepEqual(result.rows, []);
  assert.deepEqual(result.sessions, []);
  assert.deepEqual(result.issues.map((issue) => issue.code), ['invalid_trading_date', 'invalid_trading_date']);
});

test('duplicate symbol-date keeps the first row and reports the duplicate', () => {
  const result = adapt(snapshot({ rows: [bar(), bar({ symbol: 'fpt', close_price: 44_000 })] }));
  assert.equal(result.rows.length, 1);
  assert.equal(result.rowsBySymbol.get('FPT')?.get(first)?.ohlc?.close, 44_600);
  assert.equal(result.issues[0].code, 'duplicate_row');
  assert.equal(result.issues[0].index, 1);
});

test('unknown row symbol is reported without creating a security', () => {
  const result = adapt(snapshot({ rows: [bar({ symbol: 'XYZ' })] }));
  assert.equal(result.rows.length, 0);
  assert.deepEqual(result.securities.map((security) => security.symbol), ['FPT']);
  assert.equal(result.issues[0].code, 'unknown_security');
  assert.equal(result.issues[0].symbol, 'XYZ');
});

test('absent foreign buy values and volumes stay undefined and produce null net', () => {
  const { total_foreign_buy_value: _, total_foreign_buy: __, ...missing } = bar();
  const [row] = adapt(snapshot({ rows: [missing] })).rows;
  assert.equal(row.foreignBuyValue, undefined);
  assert.equal(row.foreignBuyVolume, undefined);
  assert.equal(row.netForeignValue, null);
  assert.equal(row.netForeignVolume, null);
});

test('explicit null foreign buy value stays null and produces null net', () => {
  const [row] = adapt(snapshot({ rows: [bar({ total_foreign_buy_value: null })] })).rows;
  assert.equal(row.foreignBuyValue, null);
  assert.equal(row.netForeignValue, null);
});

test('zero foreign buy is a number and remains a valid side', () => {
  const [row] = adapt(snapshot({ rows: [bar({ total_foreign_buy_value: 0, total_foreign_sell_value: 0,
    total_foreign_buy: 0, total_foreign_sell: 0 })] })).rows;
  assert.equal(row.foreignBuyValue, 0);
  assert.equal(row.netForeignValue, 0);
  assert.equal(row.netForeignVolume, 0);
  assert.equal(Object.hasOwn(row, 'intensity'), false);
});

test('net values remain signed when the foreign sell side is larger', () => {
  const [row] = adapt(snapshot({ rows: [bar({ total_foreign_sell_value: 800, total_foreign_sell: 50 })] })).rows;
  assert.equal(row.netForeignValue, -300);
  assert.equal(row.netForeignVolume, -20);
});

test('valid OHLC produces an ECharts tuple in open, close, low, high order', () => {
  const [row] = adapt(snapshot()).rows;
  assert.deepEqual(row.ohlc, { open: 43_800, high: 45_300, low: 43_750, close: 44_600 });
  assert.deepEqual(row.candlestick, [43_800, 44_600, 43_750, 45_300]);
});

test('invalid OHLC remains in raw data and no candlestick is emitted', () => {
  const result = adapt(snapshot({ rows: [
    bar({ high_price: 44_000, data_quality_issues: ['inconsistent_ohlc'] }),
    bar({ trading_date: second, low_price: Infinity }),
  ] }));
  assert.deepEqual(result.rows.map((row) => row.candlestick), [null, null]);
  assert.equal(result.rows[0].ohlc, null);
  assert.equal(result.rows[0].raw.high_price, 44_000);
  assert.deepEqual(result.issues.map((issue) => issue.code), ['inconsistent_ohlc', 'invalid_ohlc']);
});

test('a missing session for one symbol never creates a row', () => {
  const result = adapt(snapshot({
    securities: [{ symbol: 'FPT', board: 'HOSE' }, { symbol: 'SHS', board: 'HNX' }],
    rows: [bar(), bar({ symbol: 'SHS', trading_date: second, total_foreign_buy_value: 0 })],
  }));
  assert.deepEqual(result.sessions, [first, second]);
  assert.equal(result.rows.length, 2);
  assert.equal(result.rowsBySymbol.get('FPT')?.get(second), undefined);
  assert.equal(result.rowsBySymbol.get('SHS')?.get(second)?.foreignBuyValue, 0);
});

test('valid corporate event normalizes dates and preserves raw dates and flags', () => {
  const raw = event();
  const result = adapt(snapshot({ events: [raw], rows: [bar({ corporate_event: true })] }));
  assert.equal(result.events[0].exRightDate, first);
  assert.equal(result.events[0].recordDate, second);
  assert.equal(result.events[0].issueDate, null);
  assert.equal(result.events[0].security?.symbol, 'FPT');
  assert.equal(result.events[0].raw, raw);
  assert.equal(result.rows[0].corporateEvent, true);
  assert.equal(result.rows[0].actionsChecked, true);
  assert.deepEqual(result.issues, []);
});

test('retains an event with an invalid date or an unlisted or malformed symbol', () => {
  const bad = event({ symbol: 'XYZ', exright_date: '2026/02/30' });
  const result = adapt(snapshot({ events: [bad, event({ symbol: '?' })] }));
  assert.equal(result.events.length, 2);
  assert.equal(result.events[0].exRightDate, null);
  assert.equal(result.events[0].security, null);
  assert.equal(result.events[0].raw, bad);
  assert.deepEqual(result.issues.map((issue) => issue.code), ['unknown_security', 'invalid_event_date', 'invalid_symbol']);
});

test('joins HOSE, HNX and UPCOM and reports an unsupported board', () => {
  const result = adapt(snapshot({
    securities: [{ symbol: 'FPT', board: 'HOSE' }, { symbol: 'SHS', board: 'HNX' },
      { symbol: 'VEA', board: 'UPCOM' }, { symbol: 'XYZ', board: 'OTC' }],
    rows: [bar(), bar({ symbol: 'SHS' }), bar({ symbol: 'VEA' })],
  }));
  assert.deepEqual(result.rows.map((row) => row.security.board), ['HOSE', 'HNX', 'UPCOM']);
  assert.deepEqual(result.issues.map((issue) => issue.code), ['invalid_board']);
});

test('load errors, invalid JSON and invalid snapshot schemas are distinguishable', async () => {
  const network = await loadHistoricalSnapshot('/data.json', async () => { throw new Error('offline'); });
  const http = await loadHistoricalSnapshot('/data.json', async () => new Response(null, { status: 503 }));
  const json = await loadHistoricalSnapshot('/data.json', async () => new Response('{bad'));
  const shape = await loadHistoricalSnapshot('/data.json', async () => new Response('{}'));
  assert.deepEqual(network, { ok: false, kind: 'load', message: 'offline' });
  assert.deepEqual(http, { ok: false, kind: 'load', message: 'HTTP 503' });
  assert.deepEqual(json, { ok: false, kind: 'schema', message: 'Invalid snapshot JSON' });
  assert.deepEqual(shape, { ok: false, kind: 'schema', message: 'Invalid SSI snapshot meta' });
});
