import type { GroupResearchDay } from '../data-access/contracts/research.ts';
import { bartlettMeat, mean, studentCritical95, studentTail } from './researchInference.ts';

export interface ResearchPeriod {
  from: string;
  through: string;
}

export function inResearchPeriod(date: string, { from, through }: ResearchPeriod) {
  return from <= date && date <= through;
}

function ranks(values: readonly number[]) {
  const order = values.map((_, index) => index).sort((a, b) => values[a] - values[b]);
  const result = new Array<number>(values.length);
  for (let first = 0; first < order.length;) {
    let end = first + 1;
    while (end < order.length && values[order[end]] === values[order[first]]) end += 1;
    for (let i = first; i < end; i += 1) result[order[i]] = (first + end + 1) / 2;
    first = end;
  }
  return result;
}

export function periodCorrelation(x: readonly number[], y: readonly number[], metric: 'pearson' | 'spearman') {
  if (x.length < 3) return null;
  const left = metric === 'spearman' ? ranks(x) : x;
  const right = metric === 'spearman' ? ranks(y) : y;
  const leftMean = mean(left), rightMean = mean(right);
  let xx = 0, yy = 0, xy = 0;
  left.forEach((value, index) => {
    const a = value - leftMean, b = right[index] - rightMean;
    xx += a * a;
    yy += b * b;
    xy += a * b;
  });
  const scale = Math.sqrt(xx * yy);
  return scale > 0 ? Math.min(1, Math.max(-1, xy / scale)) : null;
}

// The group artifact retains one row per trading session, including excluded sessions.
export function periodLagRegression(days: readonly GroupResearchDay[], lag: number, bandwidth: number) {
  const pairs = days.flatMap((day, index) => {
    const target = days[index + lag];
    return day.included && day.net != null && target?.included && target.return != null
      ? [{ ordinal: index + lag, x: day.net / 1e9, y: target.return }] : [];
  });
  const n = pairs.length;
  if (n < 30) return null;
  const xMean = mean(pairs.map(pair => pair.x)), yMean = mean(pairs.map(pair => pair.y));
  const centered = pairs.map(({ ordinal, x, y }) => ({ ordinal, x: x - xMean, y: y - yMean }));
  const xx = centered.reduce((sum, pair) => sum + pair.x ** 2, 0);
  const yy = centered.reduce((sum, pair) => sum + pair.y ** 2, 0);
  if (xx === 0 || yy === 0) return null;
  const b = centered.reduce((sum, pair) => sum + pair.x * pair.y, 0) / xx;
  const residuals = centered.map(({ ordinal, x, y }) => ({ ordinal, x, error: y - b * x }));
  const meat = bartlettMeat(new Map(residuals.map(({ ordinal, x, error }) => [ordinal, x * error])), bandwidth);
  const se = Math.sqrt(meat * n / (n - 2)) / xx;
  const r2 = 1 - residuals.reduce((sum, row) => sum + row.error ** 2, 0) / yy;
  const margin = se > 0 ? studentCritical95(n - 2) * se : null;
  return { n, r2, b, se, p: se > 0 ? studentTail(b / se, n - 2) : null,
    low: margin == null ? null : b - margin, high: margin == null ? null : b + margin };
}
