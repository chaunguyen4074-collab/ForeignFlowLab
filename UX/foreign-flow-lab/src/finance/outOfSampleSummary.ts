import type { ForecastEvaluation, ForecastPrediction, PublishedForecast } from '../data-access/contracts/research.ts';
import { bartlettMeat, mean, studentCritical95 } from './researchInference.ts';
import { inResearchPeriod, type ResearchPeriod } from './researchPeriod.ts';

export function scoreForecastPeriod(forecast: PublishedForecast, period: ResearchPeriod) {
  const predictions = forecast.predictions.filter(row => inResearchPeriod(row.target, period));
  const { evaluation } = forecast;
  if (predictions.length === forecast.predictions.length) return forecast;

  const scored = predictions.flatMap(row => row.actual == null ? [] : [{ ...row, actual: row.actual }]);
  const n = scored.length;
  const complete = n >= evaluation.minimum_scored;
  const errors = (model: 'zero' | 'baseline' | 'extended') => scored.map(row => row.actual - (model === 'zero' ? 0 : row[model]));
  const baselineErrors = errors('baseline'), extendedErrors = errors('extended');
  const metrics = (values: readonly number[]) => n ? {
    mae: mean(values.map(Math.abs)), rmse: Math.sqrt(mean(values.map(value => value ** 2))),
  } : null;
  const baseline = metrics(baselineErrors), extended = metrics(extendedErrors);
  const bandwidth = evaluation.paired_loss_intervals?.bandwidth;
  const interval = (power: 1 | 2, bw: number) => {
    const losses = extendedErrors.map((error, index) => Math.abs(error) ** power - Math.abs(baselineErrors[index]) ** power);
    const average = mean(losses);
    const centered = new Map(scored.map(({ target_ordinal }, index) => [target_ordinal, losses[index] - average]));
    const se = Math.sqrt(bartlettMeat(centered, bw) / (n * (n - 1)));
    const margin = studentCritical95(n - 1) * se;
    return { mean: average, se, low: average - margin, high: average + margin };
  };
  const result: Omit<ForecastEvaluation, 'periods' | 'rank_failures'> = {
    first: scored[0]?.target ?? null, last: scored.at(-1)?.target ?? null,
    n, issued: predictions.length, unscored: predictions.length - n,
    zero: metrics(errors('zero')), baseline, extended,
    delta_mae: baseline && extended ? extended.mae - baseline.mae : null,
    delta_rmse: baseline && extended ? extended.rmse - baseline.rmse : null,
    status: complete ? 'exploratory' : 'insufficient_evaluation',
    evidence_status: evaluation.evidence_status, minimum_scored: evaluation.minimum_scored,
    minimum_training: evaluation.minimum_training,
    paired_loss_intervals: complete && bandwidth != null ? {
      method: 'paired_mean_loss_bartlett_hac_session_distance', bandwidth,
      absolute_loss_delta: interval(1, bandwidth), squared_loss_delta: interval(2, bandwidth),
    } : null,
  };
  return { predictions, evaluation: result };
}

export function summarizeForecastPath(predictions: readonly ForecastPrediction[]) {
  let baselineAbsolute = 0;
  let baselineSquared = 0;
  let extendedAbsolute = 0;
  let extendedSquared = 0;
  let correct = 0;
  const points = predictions.flatMap(({ target, baseline, extended, actual }) => {
    if (actual == null) return [];
    const baselineError = actual - baseline;
    const extendedError = actual - extended;
    baselineAbsolute += Math.abs(baselineError);
    extendedAbsolute += Math.abs(extendedError);
    baselineSquared += baselineError ** 2;
    extendedSquared += extendedError ** 2;
    if (Math.sign(actual) === Math.sign(extended)) correct += 1;
    return [{ target, baseline: baselineAbsolute, extended: extendedAbsolute }];
  });
  return {
    points,
    correct,
    directionalAccuracy: points.length ? correct / points.length : null,
    r2: baselineSquared > 0 ? 1 - extendedSquared / baselineSquared : null,
  };
}
