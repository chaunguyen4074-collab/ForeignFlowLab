import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DashboardData, DashboardRow } from '../src/data-access/dashboardData.ts';
import { rankListedCapitalization, summarizeListedCapCohorts } from '../src/finance/listedCapCohorts.ts';

function stock(symbol: string, listedShares?: number): DashboardData['securities'][number] {
  return { symbol, board: 'HOSE', nameVi: symbol, nameEn: symbol, icbCode: null, icbName: null, listedShares };
}

function row(index: number, day: number, close: number, net: number | null): DashboardRow {
  return [index, day, [close, close, close, close], null, null, net, null, null];
}

test('uses latest-session prices with listed shares and excludes stale or unrankable securities', () => {
  const data = {
    securities: [stock('AAA', 4), stock('BBB', 2), stock('OLD', 1_000), stock('NOQ')],
    sessions: ['2026-11-26', '2026-11-27'],
    rows: [row(0, 1, 10, 8), row(1, 1, 30, -18), row(2, 0, 500, 5), row(3, 1, 1_000, 900)],
  };
  const ranking = rankListedCapitalization(data);
  assert.deepEqual(ranking.map(({ symbol, cap }) => [symbol, cap]), [['BBB', 60], ['AAA', 40]]);
  const groups = summarizeListedCapCohorts(data, ranking, '2026-11-27', '2026-11-27');
  assert.equal(groups[10].memberCount, 2);
  assert.equal(groups[10].sessions[0].observedMembers, 2);
  assert.equal(groups[10].cumFlowB, -1e-8);
});

test('nested cohorts preserve zero observations and gaps inside the selected date range', () => {
  const securities = Array.from({ length: 21 }, (_, index) => stock(`S${index}`, 30 - index));
  const sessions = ['2026-11-25', '2026-11-26', '2026-11-27'];
  const rows = securities.map((_, index) => row(index, 2, 10, index === 20 ? 5e9 : null));
  rows.push(row(0, 0, 10, 0), row(10, 0, 10, 2e9));
  const data = { securities, sessions, rows };
  const groups = summarizeListedCapCohorts(data, rankListedCapitalization(data), sessions[0], sessions[2]);
  assert.equal(groups[10].cumFlowB, 0);
  assert.equal(groups[20].cumFlowB, 2);
  assert.equal(groups[50].cumFlowB, 7);
  assert.equal(groups[10].sessions[0].observedMembers, 1);
  assert.ok(Number.isNaN(groups[10].sessions[1].cumFlowB));
  assert.equal(groups[50].observed, 2);
});
