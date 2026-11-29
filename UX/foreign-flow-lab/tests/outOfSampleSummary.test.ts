import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ForecastPrediction, PublishedForecast } from '../src/data-access/contracts/research.ts';
import { scoreForecastPeriod, summarizeForecastPath } from '../src/finance/outOfSampleSummary.ts';

function prediction(target: string, baseline: number, extended: number, actual: number | null): ForecastPrediction {
  return {
    origin: '2026-11-20', target, baseline, extended, actual,
    train_first_target: '2025-11-03', train_last_target: '2026-11-20', train_n: 80,
    target_ordinal: 81, unscored_reason: actual == null ? 'missing_target_session' : null,
  };
}

test('compares the same scored targets and accumulates absolute errors separately', () => {
  const summary = summarizeForecastPath([
    prediction('2026-11-23', 0, 0.5, 1),
    prediction('2026-11-24', 5, -3, null),
    prediction('2026-11-25', -2, 1, -1),
  ]);
  assert.deepEqual(summary.points, [
    { target: '2026-11-23', baseline: 1, extended: 0.5 },
    { target: '2026-11-25', baseline: 2, extended: 2.5 },
  ]);
  assert.equal(summary.r2, -1.125);
  assert.equal(summary.directionalAccuracy, 0.5);
});

test('shows no R² when the baseline has zero error', () => {
  const summary = summarizeForecastPath([prediction('2026-11-23', 0, 0, 0)]);
  assert.equal(summary.r2, null);
  assert.equal(summary.directionalAccuracy, 1);
  assert.equal(summarizeForecastPath([]).directionalAccuracy, null);
});

test('uses inclusive target dates and preserves training and unscored forecasts', () => {
  const predictions = [
    prediction('2026-11-23', 0, 0.5, 1),
    { ...prediction('2026-11-24', 5, -3, null), target_ordinal: 82 },
    { ...prediction('2026-11-25', -2, 1, -1), target_ordinal: 83 },
  ];
  const forecast: PublishedForecast = { predictions, evaluation: {
    first: '2026-11-23', last: '2026-11-25', n: 2, issued: 3, unscored: 1,
    zero: { mae: 1, rmse: 1 }, baseline: { mae: 1, rmse: 1 }, extended: { mae: 1.25, rmse: Math.sqrt(2.125) },
    delta_mae: 0.25, delta_rmse: Math.sqrt(2.125) - 1,
    status: 'insufficient_evaluation', evidence_status: 'retrospective_exploratory',
    minimum_training: 80, minimum_scored: 40, rank_failures: 0, paired_loss_intervals: null, periods: [],
  } };
  const sliced = scoreForecastPeriod(forecast, { from: '2026-11-24', through: '2026-11-25' });
  assert.deepEqual(sliced.predictions, predictions.slice(1));
  assert.equal(sliced.evaluation.first, '2026-11-25');
  assert.equal(sliced.evaluation.last, '2026-11-25');
  assert.equal(sliced.evaluation.issued, 2);
  assert.equal(sliced.evaluation.unscored, 1);
  assert.equal(sliced.evaluation.n, 1);
  assert.equal(sliced.evaluation.delta_mae, 1);
  assert.equal(sliced.evaluation.paired_loss_intervals, null);
});
