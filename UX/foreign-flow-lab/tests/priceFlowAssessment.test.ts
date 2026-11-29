import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { StockSessionData } from '../src/finance/stockTypes.ts';
import { summarizePriceFlow } from '../src/finance/regimeEngine.ts';

function session(dailyReturnPct: number | null, netForeignB: number | null, close: number | null = null): StockSessionData {
  return {
    date: '2026-11-27', open: null, high: null, low: null, close, dailyReturnPct,
    totalVolume: null, totalValueB: null, foreignBuyB: null, foreignSellB: null, netForeignB,
  };
}

test('six price/flow states use the validated return and place exactly ±0.5% in sideways', () => {
  const report = summarizePriceFlow([
    session(1, 6, 100), session(-1, -12), session(1, -10), session(-1, 5),
    session(0.5, 2), session(-0.5, -9, 105),
  ]);
  assert.equal(report.validCount, 6);
  assert.equal(report.dominantIds.length, 6);
  assert.equal(report.regimes.sideways_buy.count, 1);
  assert.equal(report.regimes.sideways_sell.count, 1);
  assert.equal(report.buying.count, 3);
  assert.equal(report.selling.count, 3);
  assert.equal(report.periodNetB, -18);
  assert.ok(Math.abs(report.periodPriceReturnPct! - 5) < 1e-10);
});

test('frequency and value can point in different directions and a tied regime remains tied', () => {
  const report = summarizePriceFlow([
    session(2, 3), session(2, 3), session(-2, -30), session(-2, -30), session(0, 2),
  ]);
  assert.deepEqual(report.dominantIds, ['up_buy', 'down_sell']);
  assert.equal(report.buying.count, 3);
  assert.equal(report.selling.count, 2);
  assert.equal(report.periodNetB, -52);
});

test('zero and missing sessions are excluded from shares without replacing an unknown period total', () => {
  const report = summarizePriceFlow([
    session(1, 0), session(null, 7), session(1, null),
    { ...session(2, 100, 12), isMissingSession: true },
  ]);
  assert.equal(report.validCount, 0);
  assert.equal(report.zeroNetCount, 1);
  assert.equal(report.incompleteCount, 3);
  assert.deepEqual(report.dominantIds, []);
  assert.equal(report.periodNetB, 7);
  assert.equal(report.periodPriceReturnPct, null);
  assert.equal(summarizePriceFlow([session(null, null)]).periodNetB, null);
});
