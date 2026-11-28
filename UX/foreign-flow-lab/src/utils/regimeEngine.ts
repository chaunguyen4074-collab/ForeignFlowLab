import type { UILang } from '../data/i18n';
import type {
  EconometricStats,
  StockRegimeDataset,
  StockSessionData,
} from '../data/stockRegimeData';

export type RegimeId =
  | 'up_buy'
  | 'down_sell'
  | 'up_sell'
  | 'down_buy'
  | 'sideways_buy'
  | 'sideways_sell';

const followUps = {
  up_buy: {
    vi: ['Theo dõi đà tăng', 'Quan sát các phiên tiếp theo xem mua ròng còn đi cùng giá tăng và thanh khoản có duy trì.'],
    en: ['Track the advance', 'Watch whether net buying continues alongside higher prices and sustained liquidity.'],
  },
  down_sell: {
    vi: ['Theo dõi áp lực bán', 'Đối chiếu xem giá còn giảm khi khối ngoại bán ròng. Nếu bán ròng thu hẹp, theo dõi giá và thanh khoản phản ứng ra sao.'],
    en: ['Track selling pressure', 'Check whether prices keep falling during net selling and how price and liquidity respond if selling eases.'],
  },
  up_sell: {
    vi: ['Kiểm tra lực cầu hấp thụ', 'Theo dõi giá có giữ được đà tăng khi khối ngoại tiếp tục bán ròng và đối chiếu với thanh khoản.'],
    en: ['Check demand absorption', 'Watch whether the price continues rising during net foreign selling and compare it with trading liquidity.'],
  },
  down_buy: {
    vi: ['Kiểm tra phản ứng giá', 'Theo dõi xem giá có ổn định ở các phiên mua ròng tiếp theo. Mua ròng trong kỳ vẫn đi cùng giá giảm ở trạng thái này.'],
    en: ['Check the price response', 'Watch whether prices stabilize in subsequent net-buying sessions. Buying accompanied declining prices in this state.'],
  },
  sideways_buy: {
    vi: ['Theo dõi phản ứng với lực mua', 'Quan sát xem mua ròng có tiếp diễn và giá có rời vùng đi ngang cùng thanh khoản cao hơn.'],
    en: ['Track the response to buying', 'Watch whether net buying persists and the price leaves its sideways range with higher liquidity.'],
  },
  sideways_sell: {
    vi: ['Theo dõi khả năng giữ giá', 'Quan sát xem giá có tiếp tục đi ngang nếu bán ròng kéo dài hoặc tăng lên.'],
    en: ['Track price stability', 'Watch whether the price remains sideways if net selling persists or intensifies.'],
  },
} satisfies Record<RegimeId, Record<UILang, readonly [string, string]>>;

export function getRegimeFollowUp(ids: readonly RegimeId[], lang: UILang) {
  if (ids.length !== 1) {
    const [actionLabel, rationale] = !ids.length
      ? lang === 'vi'
        ? ['Chưa đủ dữ liệu', 'Cần thêm các phiên có cả lợi suất hợp lệ và ngoại ròng để đánh giá xu hướng.']
        : ['Insufficient data', 'More sessions with valid returns and net flow are needed to assess the trend.']
      : lang === 'vi'
        ? ['Theo dõi các trạng thái đồng hạng', 'Đối chiếu giá và ngoại ròng ở các phiên tới để xem trạng thái nào xuất hiện thường xuyên hơn.']
        : ['Track the tied states', 'Compare price and net flow in upcoming sessions to see which state becomes more frequent.'];
    return { actionLabel, rationale, tone: 'neutral' };
  }
  const [actionLabel, rationale] = followUps[ids[0]][lang];
  return { actionLabel, rationale, tone: ids[0].endsWith('_buy') ? 'inflow' : 'outflow' };
}

export type ThresholdRuleId = '0.25pct' | '0.50pct' | '1.00pct' | '0.25sigma';
export type ReturnFormulaId = 'simple' | 'log';
export type RegimeAssessment = 'Positive' | 'Negative' | 'Inconclusive';

export interface RegimeDefinition {
  id: RegimeId;
  nameVi: string;
  nameEn: string;
  conditionLabel: string;
  expectedDirection: 'aligned' | 'divergent' | 'neutral';
}

export const REGIME_DEFINITIONS: RegimeDefinition[] = [
  {
    id: 'up_buy',
    nameVi: 'Giá tăng & Mua ròng',
    nameEn: 'Price Up & Net Foreign Buying',
    conditionLabel: 'R_t > +θ ∧ NFF_t > 0',
    expectedDirection: 'aligned',
  },
  {
    id: 'down_sell',
    nameVi: 'Giá giảm & Bán ròng',
    nameEn: 'Price Down & Net Foreign Selling',
    conditionLabel: 'R_t < −θ ∧ NFF_t < 0',
    expectedDirection: 'aligned',
  },
  {
    id: 'up_sell',
    nameVi: 'Giá tăng & Bán ròng',
    nameEn: 'Price Up & Net Foreign Selling',
    conditionLabel: 'R_t > +θ ∧ NFF_t < 0',
    expectedDirection: 'divergent',
  },
  {
    id: 'down_buy',
    nameVi: 'Giá giảm & Mua ròng',
    nameEn: 'Price Down & Net Foreign Buying',
    conditionLabel: 'R_t < −θ ∧ NFF_t > 0',
    expectedDirection: 'divergent',
  },
  {
    id: 'sideways_buy',
    nameVi: 'Giá đi ngang & Mua ròng',
    nameEn: 'Price Sideways & Net Foreign Buying',
    conditionLabel: '|R_t| ≤ θ ∧ NFF_t > 0',
    expectedDirection: 'neutral',
  },
  {
    id: 'sideways_sell',
    nameVi: 'Giá đi ngang & Bán ròng',
    nameEn: 'Price Sideways & Net Foreign Selling',
    conditionLabel: '|R_t| ≤ θ ∧ NFF_t < 0',
    expectedDirection: 'neutral',
  },
];

export interface ThresholdOption {
  id: ThresholdRuleId;
  labelVi: string;
  labelEn: string;
  shortLabel: string;
}

export const THRESHOLD_OPTIONS: ThresholdOption[] = [
  { id: '0.25pct', labelVi: '±0.25% cố định', labelEn: '±0.25% fixed', shortLabel: '±0.25%' },
  { id: '0.50pct', labelVi: '±0.50% cố định', labelEn: '±0.50% fixed', shortLabel: '±0.50%' },
  { id: '1.00pct', labelVi: '±1.00% cố định', labelEn: '±1.00% fixed', shortLabel: '±1.00%' },
  { id: '0.25sigma', labelVi: '±0.25·σ_R (động)', labelEn: '±0.25·σ_R (vol-adj)', shortLabel: '±0.25σ' },
];

export interface ValidObservation {
  date: string;
  returnPct: number;
  netForeignB: number;
  regime: RegimeId;
}

export interface RegimeMetrics {
  id: RegimeId;
  count: number;
  pctOfValid: number;
  meanReturnPct: number;
  medianReturnPct: number;
  meanNetForeignB: number;
  medianNetForeignB: number;
  withinPearsonR: number;
  withinSpearmanRho: number;
  withinBeta: number;
  withinPValue: number;
  withinCiLow: number;
  withinCiHigh: number;
  assessment: RegimeAssessment;
  observationText: string;
  interpretationText: string;
  statisticalEvidenceText: string;
  forwardEvidenceText: string;
  limitationsText: string;
}

export interface SensitivityCheckPoint {
  thresholdId: ThresholdRuleId;
  thresholdPct: number;
  alignedSharePct: number;
  divergentSharePct: number;
  samplePearsonR: number;
  samplePValue: number;
}

export interface RegimeAnalysisOutput {
  ticker: string;
  totalSessions: number;
  validCount: number;
  missingCount: number;
  missingPct: number;
  missingDates: string[];
  thetaPct: number;
  sigmaReturnPct: number;
  sampleStats: EconometricStats;
  sampleAssessment: RegimeAssessment;
  isSignStableAcrossThresholds: boolean;
  sensitivityGrid: SensitivityCheckPoint[];
  regimes: Record<RegimeId, RegimeMetrics>;
}

function mean(arr: number[]): number {
  if (arr.length === 0) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function median(arr: number[]): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function stdDev(arr: number[]): number {
  if (arr.length < 2) return 0;
  const m = mean(arr);
  const variance = arr.reduce((acc, v) => acc + (v - m) ** 2, 0) / (arr.length - 1);
  return Math.sqrt(variance);
}

// Normal CDF approximation (Abramowitz & Stegun 7.1.26)
function normalCdf(z: number): number {
  const absZ = Math.abs(z);
  const t = 1 / (1 + 0.2316419 * absZ);
  const d = 0.3989423 * Math.exp((-absZ * absZ) / 2);
  const p =
    d *
    t *
    (0.3193815 +
      t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
}

function twoSidedPFromT(tStat: number): number {
  if (!Number.isFinite(tStat)) return 1;
  const p = 2 * (1 - normalCdf(Math.abs(tStat)));
  return Math.max(0.0001, Math.min(1, p));
}

function computePearson(x: number[], y: number[]): number {
  const n = x.length;
  if (n < 3) return 0;
  const mx = mean(x);
  const my = mean(y);
  let num = 0;
  let dx2 = 0;
  let dy2 = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - mx;
    const dy = y[i] - my;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  const denom = Math.sqrt(dx2 * dy2);
  return denom > 1e-12 ? num / denom : 0;
}

function rankArray(arr: number[]): number[] {
  const indexed = arr.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const ranks = new Array<number>(arr.length);
  let i = 0;
  while (i < indexed.length) {
    let j = i;
    while (j + 1 < indexed.length && indexed[j + 1].v === indexed[i].v) {
      j++;
    }
    const avgRank = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) {
      ranks[indexed[k].i] = avgRank;
    }
    i = j + 1;
  }
  return ranks;
}

function computeSpearman(x: number[], y: number[]): number {
  if (x.length < 3) return 0;
  return computePearson(rankArray(x), rankArray(y));
}

// OLS y = alpha + beta * x (where x is netForeignB / 100 so beta = % return per +100B net flow)
// Uses Newey-West HAC variance estimator with Bartlett kernel bandwidth q = 3
function computeOlsHac(
  netForeignB: number[],
  returnsPct: number[]
): { beta: number; pValue: number; ci95Low: number; ci95High: number } {
  const n = netForeignB.length;
  if (n < 5) {
    return { beta: 0, pValue: 1, ci95Low: 0, ci95High: 0 };
  }

  const x = netForeignB.map((v) => v / 100);
  const y = returnsPct;
  const mx = mean(x);
  const my = mean(y);

  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - mx;
    sxx += dx * dx;
    sxy += dx * (y[i] - my);
  }

  if (sxx < 1e-10) {
    return { beta: 0, pValue: 1, ci95Low: 0, ci95High: 0 };
  }

  const beta = sxy / sxx;
  const alpha = my - beta * mx;
  const residuals = y.map((yi, i) => yi - (alpha + beta * x[i]));

  // Newey-West HAC score variance for slope
  const q = Math.min(3, Math.floor(n / 4));
  const scores = x.map((xi, i) => (xi - mx) * residuals[i]);

  let gamma0 = 0;
  for (let i = 0; i < n; i++) {
    gamma0 += scores[i] * scores[i];
  }

  let omega = gamma0;
  for (let lag = 1; lag <= q; lag++) {
    const weight = 1 - lag / (q + 1);
    let cov = 0;
    for (let i = lag; i < n; i++) {
      cov += scores[i] * scores[i - lag];
    }
    omega += 2 * weight * cov;
  }

  const varBeta = Math.max(1e-10, omega / (sxx * sxx));
  const se = Math.sqrt(varBeta);
  const tStat = beta / se;
  const pValue = twoSidedPFromT(tStat);
  const ci95Low = beta - 1.96 * se;
  const ci95High = beta + 1.96 * se;

  return {
    beta: Number(beta.toFixed(3)),
    pValue: Number(pValue.toFixed(4)),
    ci95Low: Number(ci95Low.toFixed(3)),
    ci95High: Number(ci95High.toFixed(3)),
  };
}

function resolveThresholdPct(rule: ThresholdRuleId, sigmaR: number): number {
  switch (rule) {
    case '0.25pct':
      return 0.25;
    case '0.50pct':
      return 0.5;
    case '1.00pct':
      return 1.0;
    case '0.25sigma':
      return Number(Math.max(0.15, 0.25 * sigmaR).toFixed(3));
  }
}

function classifySession(retPct: number, netB: number, thetaPct: number): RegimeId | null {
  if (netB === 0) return null;
  const isBuy = netB > 0;
  if (retPct > thetaPct) return isBuy ? 'up_buy' : 'up_sell';
  if (retPct < -thetaPct) return isBuy ? 'down_buy' : 'down_sell';
  return isBuy ? 'sideways_buy' : 'sideways_sell';
}

export const SIDEWAYS_PRICE_RETURN_PCT = 0.5;

interface SessionTotals {
  count: number;
  netB: number;
  returnPct: number;
}

const emptyTotals = (): SessionTotals => ({ count: 0, netB: 0, returnPct: 0 });

/** Describes observed sessions in the selected range using the validated daily return. */
export function summarizePriceFlow(sessions: readonly StockSessionData[]) {
  const regimes = {
    up_buy: emptyTotals(), down_sell: emptyTotals(), up_sell: emptyTotals(),
    down_buy: emptyTotals(), sideways_buy: emptyTotals(), sideways_sell: emptyTotals(),
  };
  const buying = emptyTotals();
  const selling = emptyTotals();
  let validCount = 0;
  let zeroNetCount = 0;
  let incompleteCount = 0;
  let firstClose: number | null = null;
  let lastClose: number | null = null;
  let closeCount = 0;
  let periodNetB: number | null = null;

  for (const session of sessions) {
    const { close, dailyReturnPct, netForeignB, isMissingSession } = session;
    if (!isMissingSession && close != null && Number.isFinite(close) && close > 0) {
      firstClose ??= close;
      lastClose = close;
      closeCount += 1;
    }
    if (!isMissingSession && netForeignB != null && Number.isFinite(netForeignB)) {
      periodNetB = (periodNetB ?? 0) + netForeignB;
    }
    if (isMissingSession || dailyReturnPct == null || !Number.isFinite(dailyReturnPct)
      || netForeignB == null || !Number.isFinite(netForeignB)) {
      incompleteCount += 1;
      continue;
    }
    const id = classifySession(dailyReturnPct, netForeignB, SIDEWAYS_PRICE_RETURN_PCT);
    if (!id) {
      zeroNetCount += 1;
      continue;
    }
    validCount += 1;
    const totals = netForeignB > 0 ? buying : selling;
    for (const bucket of [regimes[id], totals]) {
      bucket.count += 1;
      bucket.netB += netForeignB;
      bucket.returnPct += dailyReturnPct;
    }
  }

  const maxCount = Math.max(...Object.values(regimes).map(item => item.count));
  const dominantIds = maxCount ? REGIME_DEFINITIONS.filter(({ id }) => regimes[id].count === maxCount).map(({ id }) => id) : [];
  return {
    regimes, buying, selling, validCount, zeroNetCount, incompleteCount, dominantIds, periodNetB,
    periodPriceReturnPct: closeCount >= 2 && firstClose !== null && lastClose !== null
      ? (lastClose / firstClose - 1) * 100 : null,
  };
}

function extractValidSeries(
  sessions: StockSessionData[],
  formula: ReturnFormulaId
): {
  validPairs: { date: string; returnPct: number; netForeignB: number }[];
  missingDates: string[];
} {
  const validPairs: { date: string; returnPct: number; netForeignB: number }[] = [];
  const missingDates: string[] = [];
  let prevClose: number | null = null;

  for (const s of sessions) {
    if (s.isMissingSession || s.close === null || s.netForeignB === null) {
      missingDates.push(s.date);
      prevClose = null; // do not bridge return across missing session
      continue;
    }

    let retPct: number | null = null;
    if (prevClose !== null && prevClose > 0) {
      retPct =
        formula === 'simple'
          ? ((s.close - prevClose) / prevClose) * 100
          : Math.log(s.close / prevClose) * 100;
    } else if (s.dailyReturnPct !== null) {
      retPct =
        formula === 'simple'
          ? s.dailyReturnPct
          : Math.log(1 + s.dailyReturnPct / 100) * 100;
    }

    prevClose = s.close;
    if (retPct === null || !Number.isFinite(retPct)) {
      missingDates.push(s.date);
      continue;
    }

    validPairs.push({
      date: s.date,
      returnPct: Number(retPct.toFixed(3)),
      netForeignB: s.netForeignB,
    });
  }

  return { validPairs, missingDates };
}

export function analyzeStockRegimes(
  dataset: StockRegimeDataset,
  sessionsSlice: StockSessionData[],
  thresholdRule: ThresholdRuleId,
  formula: ReturnFormulaId,
  lang: UILang
): RegimeAnalysisOutput {
  const { validPairs, missingDates } = extractValidSeries(sessionsSlice, formula);
  const totalSessions = sessionsSlice.length;
  const validCount = validPairs.length;
  const missingCount = missingDates.length;
  const missingPct = totalSessions > 0 ? Number(((missingCount / totalSessions) * 100).toFixed(1)) : 0;

  const returnsArr = validPairs.map((p) => p.returnPct);
  const netArr = validPairs.map((p) => p.netForeignB);
  const sigmaReturnPct = Number(stdDev(returnsArr).toFixed(3));
  const thetaPct = resolveThresholdPct(thresholdRule, sigmaReturnPct);

  const samplePearsonR = Number(computePearson(netArr, returnsArr).toFixed(3));
  const sampleSpearmanRho = Number(computeSpearman(netArr, returnsArr).toFixed(3));
  const sampleHac = computeOlsHac(netArr, returnsArr);

  const sampleStats: EconometricStats = {
    pearsonR: samplePearsonR,
    spearmanRho: sampleSpearmanRho,
    olsBeta: sampleHac.beta,
    pValue: sampleHac.pValue,
    ci95Low: sampleHac.ci95Low,
    ci95High: sampleHac.ci95High,
    sampleSizeN: validCount,
    forwardEvidence: dataset.forwardEvidence,
  };

  // Sensitivity Grid across all 4 thresholds
  const sensitivityGrid: SensitivityCheckPoint[] = THRESHOLD_OPTIONS.map((opt) => {
    const th = resolveThresholdPct(opt.id, sigmaReturnPct);
    let aligned = 0;
    let divergent = 0;
    let classified = 0;
    for (const pair of validPairs) {
      const reg = classifySession(pair.returnPct, pair.netForeignB, th);
      if (!reg) continue;
      classified++;
      if (reg === 'up_buy' || reg === 'down_sell') aligned++;
      if (reg === 'up_sell' || reg === 'down_buy') divergent++;
    }
    return {
      thresholdId: opt.id,
      thresholdPct: th,
      alignedSharePct: classified > 0 ? Number(((aligned / classified) * 100).toFixed(1)) : 0,
      divergentSharePct: classified > 0 ? Number(((divergent / classified) * 100).toFixed(1)) : 0,
      samplePearsonR,
      samplePValue: sampleHac.pValue,
    };
  });

  // Check whether aligned vs divergent dominance flips across thresholds
  const alignedGaps = sensitivityGrid.map((g) => g.alignedSharePct - g.divergentSharePct);
  const hasPosGap = alignedGaps.some((g) => g > 1.5);
  const hasNegGap = alignedGaps.some((g) => g < -1.5);
  const isSignStableAcrossThresholds = !(hasPosGap && hasNegGap);

  // Sample-wide strict 3-state assessment
  let sampleAssessment: RegimeAssessment = 'Inconclusive';
  if (
    validCount >= 30 &&
    missingPct <= 15 &&
    sampleHac.pValue < 0.05 &&
    isSignStableAcrossThresholds
  ) {
    if (sampleHac.beta > 0 && samplePearsonR > 0) sampleAssessment = 'Positive';
    else if (sampleHac.beta < 0 && samplePearsonR < 0) sampleAssessment = 'Negative';
  }

  // Group valid observations into the 6 mutually exclusive regimes
  const grouped: Record<RegimeId, ValidObservation[]> = {
    up_buy: [],
    down_sell: [],
    up_sell: [],
    down_buy: [],
    sideways_buy: [],
    sideways_sell: [],
  };

  for (const pair of validPairs) {
    const reg = classifySession(pair.returnPct, pair.netForeignB, thetaPct);
    if (reg) {
      grouped[reg].push({
        date: pair.date,
        returnPct: pair.returnPct,
        netForeignB: pair.netForeignB,
        regime: reg,
      });
    }
  }

  const regimes = {} as Record<RegimeId, RegimeMetrics>;

  for (const def of REGIME_DEFINITIONS) {
    const obs = grouped[def.id];
    const count = obs.length;
    const pctOfValid = validCount > 0 ? Number(((count / validCount) * 100).toFixed(1)) : 0;
    const rArr = obs.map((o) => o.returnPct);
    const fArr = obs.map((o) => o.netForeignB);

    const meanRet = Number(mean(rArr).toFixed(2));
    const medRet = Number(median(rArr).toFixed(2));
    const meanFlow = Number(mean(fArr).toFixed(1));
    const medFlow = Number(median(fArr).toFixed(1));

    const withinPearsonR = Number(computePearson(fArr, rArr).toFixed(3));
    const withinSpearmanRho = Number(computeSpearman(fArr, rArr).toFixed(3));
    const withinHac = computeOlsHac(fArr, rArr);

    // Strictly enforce rules for Assessment: Positive | Negative | Inconclusive
    let assessment: RegimeAssessment = 'Inconclusive';
    const hasSufficientRegimeN = count >= 12 && validCount >= 30;
    if (
      hasSufficientRegimeN &&
      missingPct <= 15 &&
      sampleHac.pValue < 0.05 &&
      isSignStableAcrossThresholds
    ) {
      if (def.expectedDirection === 'aligned' && sampleAssessment === 'Positive') {
        assessment = 'Positive';
      } else if (def.expectedDirection === 'divergent' && sampleAssessment === 'Negative') {
        assessment = 'Negative';
      } else if (withinHac.pValue < 0.05 && count >= 15) {
        if (withinHac.beta > 0 && withinPearsonR > 0) assessment = 'Positive';
        else if (withinHac.beta < 0 && withinPearsonR < 0) assessment = 'Negative';
      }
    }

    const obsTextVi =
      count > 0
        ? `Ghi nhận ${count}/${validCount} phiên hợp lệ (${pctOfValid}%) thuộc trạng thái "${def.nameVi}". Lợi suất trung bình ${meanRet >= 0 ? '+' : ''}${meanRet.toFixed(2)}% (trung vị ${medRet >= 0 ? '+' : ''}${medRet.toFixed(2)}%); giá trị ngoại ròng trung bình ${meanFlow >= 0 ? '+' : ''}${meanFlow.toFixed(1)} tỷ VND (trung vị ${medFlow >= 0 ? '+' : ''}${medFlow.toFixed(1)} tỷ).`
        : `Không có phiên nào trong cửa sổ ${validCount} phiên hợp lệ thỏa mãn điều kiện "${def.nameVi}" tại ngưỡng θ = ±${thetaPct.toFixed(2)}%.`;

    const obsTextEn =
      count > 0
        ? `Observed ${count}/${validCount} valid sessions (${pctOfValid}%) in "${def.nameEn}". Mean return ${meanRet >= 0 ? '+' : ''}${meanRet.toFixed(2)}% (median ${medRet >= 0 ? '+' : ''}${medRet.toFixed(2)}%); mean net foreign flow ${meanFlow >= 0 ? '+' : ''}${meanFlow.toFixed(1)}B VND (median ${medFlow >= 0 ? '+' : ''}${medFlow.toFixed(1)}B).`
        : `Zero sessions in the ${validCount}-session valid sample satisfied "${def.nameEn}" under θ = ±${thetaPct.toFixed(2)}%.`;

    const interpMapVi: Record<RegimeId, string> = {
      up_buy:
        'Biến động giá tăng đồng pha với dòng tiền ngoại mua ròng phản ánh áp lực cầu đồng hướng hoặc hấp thụ thanh khoản chủ động từ khối ngoại. Đây là quan sát đồng biến trong phiên, không khẳng định quan hệ nhân quả hay tín hiệu mua.',
      down_sell:
        'Giá giảm đồng pha với bán ròng khối ngoại cho thấy lực cung ngoại hiện diện cùng nhịp điều chỉnh giá; có thể xuất phát từ tái cơ cấu danh mục hoặc áp lực thanh khoản chung chứ không hàm ý xu hướng tiếp diễn.',
      up_sell:
        'Giá tăng trong khi khối ngoại bán ròng thể hiện cầu nội địa hấp thụ hoàn toàn lượng cung ngoại (hấp thụ thanh khoản ngược chiều). Chênh lệch cung–cầu này không tự động tạo tín hiệu đảo chiều hay mua vào.',
      down_buy:
        'Khối ngoại mua ròng trong phiên giá giảm phản ánh lực đỡ thanh khoản thụ động/tích lũy giá xuống trong ngày trước áp lực bán nội địa. Hiện tượng đồng thời này chỉ mang tính mô tả vi cấu trúc.',
      sideways_buy:
        'Giá dao động hẹp trong biên độ ±θ dù khối ngoại mua ròng cho thấy thanh khoản đối ứng cân bằng tốt (hấp thụ lệnh mua không gây trượt giá mạnh).',
      sideways_sell:
        'Giá đi ngang trong biên độ ±θ khi khối ngoại bán ròng cho thấy áp lực bán ngoại được hấp thụ êm ở vùng giá cân bằng mà chưa gây biến động giá vượt ngưỡng.',
    };

    const interpMapEn: Record<RegimeId, string> = {
      up_buy:
        'Upward price movement coinciding with net foreign buying reflects co-directional demand or active liquidity absorption during the session. This is an observational contemporaneous association, not causal proof or an entry signal.',
      down_sell:
        'Price decline alongside net foreign selling indicates foreign supply coinciding with downward repricing; it may reflect portfolio rebalancing or shared macro shocks rather than persistent directional causality.',
      up_sell:
        'Price appreciation amid net foreign selling reflects domestic demand absorbing foreign supply (contrarian liquidity absorption). Such divergence does not constitute a directional trading signal.',
      down_buy:
        'Net foreign buying during negative-return sessions indicates passive liquidity provision or dip absorption against domestic selling pressure. Co-movement remains purely descriptive.',
      sideways_buy:
        'Price remains within ±θ despite net foreign buying, indicating balanced counterparty depth absorbing inflow without significant price impact.',
      sideways_sell:
        'Price holds within ±θ despite net foreign selling, suggesting domestic bids absorbed foreign supply smoothly without breaching the sideways band.',
    };

    const statTextVi = `Toàn mẫu (N=${validCount}): Pearson r = ${samplePearsonR.toFixed(3)}, Spearman ρ = ${sampleSpearmanRho.toFixed(3)}, OLS/HAC β = ${sampleHac.beta >= 0 ? '+' : ''}${sampleHac.beta.toFixed(3)}% mỗi +100 tỷ (p = ${sampleHac.pValue.toFixed(4)}, CI 95%: [${sampleHac.ci95Low.toFixed(3)}, ${sampleHac.ci95High.toFixed(3)}]). Nội nhóm chế độ (n=${count}): r = ${withinPearsonR.toFixed(3)}, ρ = ${withinSpearmanRho.toFixed(3)}.`;

    const statTextEn = `Full Sample (N=${validCount}): Pearson r = ${samplePearsonR.toFixed(3)}, Spearman ρ = ${sampleSpearmanRho.toFixed(3)}, OLS/HAC β = ${sampleHac.beta >= 0 ? '+' : ''}${sampleHac.beta.toFixed(3)}% per +100B (p = ${sampleHac.pValue.toFixed(4)}, 95% CI: [${sampleHac.ci95Low.toFixed(3)}, ${sampleHac.ci95High.toFixed(3)}]). Within-regime (n=${count}): r = ${withinPearsonR.toFixed(3)}, ρ = ${withinSpearmanRho.toFixed(3)}.`;

    let forwardTextVi =
      'Chưa thực hiện kiểm định ngoài mẫu (out-of-sample forward testing) cho lựa chọn này.';
    let forwardTextEn =
      'Out-of-sample forward testing not yet executed for this selection.';

    if (dataset.forwardEvidence) {
      const hStrVi = dataset.forwardEvidence.horizons
        .map(
          (h) =>
            `t+${h.horizonDays}: ${h.meanReturnPct >= 0 ? '+' : ''}${h.meanReturnPct.toFixed(2)}% (p=${h.pValue.toFixed(3)}, n=${h.nObs})`
        )
        .join(' · ');
      forwardTextVi = `${dataset.forwardEvidence.testWindow}: ${hStrVi}. Lưu ý: kiểm định ngoài mẫu phản ánh tương quan điều kiện quá khứ, không bảo đảm hiệu quả tương lai.`;
      forwardTextEn = `${dataset.forwardEvidence.testWindow}: ${hStrVi}. Note: out-of-sample tests reflect historical conditional association, not future returns.`;
    }

    const limTextVi = `${dataset.corporateActionNoteVi} Dữ liệu tổng hợp cuối ngày (EOD) che khuất trình tự khớp lệnh trong phiên; phân loại phụ thuộc trực tiếp vào ngưỡng đi ngang θ = ±${thetaPct.toFixed(2)}%${!isSignStableAcrossThresholds ? ' (dấu tương quan/tỷ trọng có đảo chiều khi đổi θ)' : ''}. Có ${missingCount} phiên khuyết dữ liệu (${missingPct}%) được giữ nguyên dạng null.`;

    const limTextEn = `${dataset.corporateActionNoteEn} End-of-day (EOD) aggregation masks intraday lead–lag ordering; regime counts depend on sideways threshold θ = ±${thetaPct.toFixed(2)}%${!isSignStableAcrossThresholds ? ' (sensitivity check shows sign instability across θ)' : ''}. ${missingCount} missing sessions (${missingPct}%) remain explicit nulls.`;

    regimes[def.id] = {
      id: def.id,
      count,
      pctOfValid,
      meanReturnPct: meanRet,
      medianReturnPct: medRet,
      meanNetForeignB: meanFlow,
      medianNetForeignB: medFlow,
      withinPearsonR,
      withinSpearmanRho,
      withinBeta: withinHac.beta,
      withinPValue: withinHac.pValue,
      withinCiLow: withinHac.ci95Low,
      withinCiHigh: withinHac.ci95High,
      assessment,
      observationText: lang === 'vi' ? obsTextVi : obsTextEn,
      interpretationText: lang === 'vi' ? interpMapVi[def.id] : interpMapEn[def.id],
      statisticalEvidenceText: lang === 'vi' ? statTextVi : statTextEn,
      forwardEvidenceText: lang === 'vi' ? forwardTextVi : forwardTextEn,
      limitationsText: lang === 'vi' ? limTextVi : limTextEn,
    };
  }

  return {
    ticker: dataset.ticker,
    totalSessions,
    validCount,
    missingCount,
    missingPct,
    missingDates,
    thetaPct,
    sigmaReturnPct,
    sampleStats,
    sampleAssessment,
    isSignStableAcrossThresholds,
    sensitivityGrid,
    regimes,
  };
}
