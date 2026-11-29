import type { RegressionRow, SampleDataset } from './marketTypes';
import type { GroupResearchArtifact, ResearchManifest } from '../data-access/contracts/research';
import { unavailable } from './uxHistory';
import { inResearchPeriod, periodCorrelation, periodLagRegression, type ResearchPeriod } from './researchPeriod';

export const exchangeIds = ['exchange:HOSE', 'exchange:HNX', 'exchange:UPCOM'];
export const normalizeSectorText = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/đ/g, 'd').trim();

const variables = ['net', 'return', 'volume', 'value'] as const;
const labels = ['Flow', 'Return', 'Volume', 'Value'];
const percentagePoints = (value: number | null | undefined) => value == null ? unavailable : value * 100;
export function uxRegression(id: string, group?: GroupResearchArtifact, period?: ResearchPeriod): RegressionRow {
  const exchange = id.startsWith('exchange:');
  const name = id.slice(id.indexOf(':') + 1).replace(/^UPCOM$/, 'UPCoM');
  const variant = group?.coverage_variants['0.5'];
  const associations = variant?.associations ?? [];
  const days = period && variant?.daily.filter(row => inResearchPeriod(row.date, period));
  const results = ([0, 1, 3] as const).map(horizon => {
    const result = associations.find(row => row.horizon === horizon && row.predictor === 'net' && row.outcome === 'return');
    const published = result?.ols;
    if (period) {
      const bandwidth = published?.bandwidth;
      const coefficient = days && bandwidth != null ? periodLagRegression(days, horizon, bandwidth) : null;
      return { horizon, r2: coefficient?.r2, bandwidth, n: coefficient?.n, coefficient };
    }
    return { horizon, r2: published?.r2, bandwidth: published?.bandwidth, n: published?.n,
      coefficient: published?.coefficients.find(item => item.name === 'net') };
  });
  const [lag0, lag1, lag3] = results;
  return {
    id, scope: exchange ? name : `ICB · ${name}`, category: exchange ? 'exchange' : 'sector',
    lag0Beta: percentagePoints(lag0.coefficient?.b), lag1Beta: percentagePoints(lag1.coefficient?.b),
    lag3Beta: percentagePoints(lag3.coefficient?.b), hacP: lag0.coefficient?.p ?? unavailable,
    adjR2: lag0.r2 ?? unavailable, cum3DayElasticity: unavailable,
    seLag0: percentagePoints(lag0.coefficient?.se), seLag1: percentagePoints(lag1.coefficient?.se),
    lagCurve: results.flatMap(({ horizon, coefficient, n }) => coefficient?.low != null && coefficient.high != null ? [{
      lag: horizon, beta: percentagePoints(coefficient.b), ciLow: percentagePoints(coefficient.low),
      ciHigh: percentagePoints(coefficient.high), n, p: coefficient.p,
    }] : []),
    bandwidth: results.find(row => row.coefficient)?.bandwidth,
  };
}

export function uxResearchDataset(
  manifest: ResearchManifest | null, groups: Record<string, GroupResearchArtifact>, selected: string, period?: ResearchPeriod,
): Omit<SampleDataset, 'id' | 'outOfSample'> {
  const variant = groups[selected]?.coverage_variants['0.5'];
  const days = variant?.daily.filter(row => row.included && (!period || inResearchPeriod(row.date, period))) ?? [];
  const matrix = (metric: 'pearson' | 'spearman') => ({
    labels,
    values: variables.map((a, ai) => variables.map((b, bi) => {
      if (ai === bi) return days.some(row => row[a] != null) ? 1 : unavailable;
      if (!period) return variant?.matrix.find(row => row.predictor === a && row.outcome === b || row.predictor === b && row.outcome === a)?.[metric].r ?? unavailable;
      const paired = days.filter(row => row[a] != null && row[b] != null);
      return periodCorrelation(paired.map(row => row[a]!), paired.map(row => row[b]!), metric) ?? unavailable;
    })),
  });
  return {
    label: period ? `${period.from} → ${period.through}` : manifest ? `${manifest.quality.first_date} → ${manifest.quality.last_date}` : '—',
    nObs: days.length,
    pearson: matrix('pearson'), spearman: matrix('spearman'), regressions: exchangeIds.map(key => uxRegression(key, groups[key])),
    scatterPoints: days.flatMap(row => row.net != null && row.return != null
      ? [{ date: row.date, flow: row.net / 1e9, ret: row.return * 100 }] : []),
  };
}
