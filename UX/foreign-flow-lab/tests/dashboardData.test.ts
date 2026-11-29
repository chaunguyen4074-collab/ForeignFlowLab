import assert from 'node:assert/strict';
import { test } from 'node:test';
import { comparisonBase, summarizeFlows } from '../src/finance/flowSummary.ts';
import { type DashboardData, type DashboardRow } from '../src/data-access/dashboardData.ts';

const data: DashboardData = {
  identity: null, meta: { source: 'test', mode: 'ssi', generated_at: '', flow_scope_verified: false },
  securities: [
    { symbol: 'AAA', board: 'HOSE', nameVi: null, nameEn: null, icbCode: null, icbName: null },
    { symbol: 'BBB', board: 'HNX', nameVi: null, nameEn: null, icbCode: null, icbName: null },
  ],
  sessions: ['2026-11-23', '2026-11-24', '2026-11-25'],
  indices: [], events: [], issues: [],
  rows: [
    [0, 0, [10, 10, 10, 10], 90, null, null, 5, null],
    [0, 1, null, 0, 0, 0, 5, 0],
    [0, 2, [12, 13, 11, 13], 40, 50, -10, 5, 0],
    [1, 1, [20, 20, 20, 20], 100, 20, 80, 5, 0],
    [1, 2, [22, 23, 21, 23], 0, 0, 0, 5, 0],
  ],
};

test('dashboard preserves null and zero, and computes net only on paired observations', () => {
  const summary = summarizeFlows(data, new Set([0]), 0, 2);
  assert.deepEqual(summary.total, { buy: 130, sell: 50, net: -10, rows: 3, paired: 2 });
  assert.equal(summary.days[0].net, null);
  assert.equal(summary.days[1].net, 0);
  assert.equal(summary.exchanges.get('HNX')?.net, null);
  assert.equal(summarizeFlows(data, new Set([1]), 0, 1).total.net, 80);
});

test('multi-stock comparison starts on the first shared valid close inside the selected range', () => {
  const rows = [0, 1].map(security => new Map(data.rows.filter(row => row[0] === security)
    .map((row): [number, DashboardRow] => [row[1], row])));
  assert.equal(comparisonBase(rows, 0, 2), 2);
  assert.equal(comparisonBase(rows, 0, 1), null);
});
