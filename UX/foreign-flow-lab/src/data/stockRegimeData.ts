import { getOrCreateStockProfile } from './marketData';

export interface StockSessionData {
  date: string; // YYYY-MM-DD
  open: number | null; // kVND
  high: number | null; // kVND
  low: number | null; // kVND
  close: number | null; // kVND
  dailyReturnPct: number | null; // %
  totalVolume: number | null; // shares
  totalValueB: number | null; // B VND
  foreignBuyB: number | null; // B VND
  foreignSellB: number | null; // B VND
  netForeignB: number | null; // B VND
  isMissingSession?: boolean;
  missingReasonVi?: string;
  missingReasonEn?: string;
}

export interface ForwardHorizonStats {
  horizonDays: 1 | 3 | 5;
  meanReturnPct: number;
  pValue: number;
  nObs: number;
}

export interface EconometricStats {
  pearsonR: number;
  spearmanRho: number;
  olsBeta: number; // % return per +100B net foreign inflow (Newey-West HAC)
  pValue: number;
  ci95Low: number;
  ci95High: number;
  sampleSizeN: number;
  forwardEvidence: {
    testWindow: string;
    horizons: ForwardHorizonStats[];
  } | null;
}

export interface StockRegimeDataset {
  ticker: string;
  sessions: StockSessionData[];
  forwardEvidence: EconometricStats['forwardEvidence'];
  corporateActionNoteVi: string;
  corporateActionNoteEn: string;
}

function buildTradingDates(count: number): string[] {
  const dates: string[] = [];
  const d = new Date(2026, 10, 27); // 2026-11-27
  while (dates.length < count) {
    const day = d.getDay();
    if (day !== 0 && day !== 6) {
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      dates.push(`${yyyy}-${mm}-${dd}`);
    }
    d.setDate(d.getDate() - 1);
  }
  return dates.reverse();
}

const TRADING_DATES_90 = buildTradingDates(90);

export const TRADING_DATE_BOUNDS = {
  minDate: TRADING_DATES_90[0],
  maxDate: TRADING_DATES_90[TRADING_DATES_90.length - 1],
  defaultStartDate: TRADING_DATES_90[Math.max(0, TRADING_DATES_90.length - 45)],
};

interface StockSynthConfig {
  baseClose: number;
  dailyVolPct: number;
  avgVolumeShares: number;
  avgForeignTurnoverB: number;
  flowSlope: number; // positive -> strong positive association, negative -> contrarian/negative, near 0 -> weak/inconclusive
  noiseScale: number;
  missingIndices: { idx: number; reasonVi: string; reasonEn: string }[];
  seed: number;
  forwardEvidence: EconometricStats['forwardEvidence'];
  corporateActionNoteVi: string;
  corporateActionNoteEn: string;
}

function seededRand(seed: number, step: number): number {
  const x = Math.sin(seed * 12.9898 + step * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function generateSessionsForConfig(cfg: StockSynthConfig): StockSessionData[] {
  const sessions: StockSessionData[] = [];
  let prevClose = cfg.baseClose;

  for (let i = 0; i < TRADING_DATES_90.length; i++) {
    const date = TRADING_DATES_90[i];
    const missing = cfg.missingIndices.find((m) => m.idx === i);

    if (missing) {
      sessions.push({
        date,
        open: null,
        high: null,
        low: null,
        close: null,
        dailyReturnPct: null,
        totalVolume: null,
        totalValueB: null,
        foreignBuyB: null,
        foreignSellB: null,
        netForeignB: null,
        isMissingSession: true,
        missingReasonVi: missing.reasonVi,
        missingReasonEn: missing.reasonEn,
      });
      continue;
    }

    const r1 = seededRand(cfg.seed, i * 3 + 1) - 0.5;
    const r2 = seededRand(cfg.seed, i * 3 + 2) - 0.5;
    const r3 = seededRand(cfg.seed, i * 3 + 3) - 0.5;

    // Latent net foreign flow shock (in B VND)
    const wave = Math.sin(i * 0.34 + cfg.seed) * 0.55 + Math.cos(i * 0.19) * 0.35;
    const netForeignB = Number(
      ((wave + r1 * 1.45) * (cfg.avgForeignTurnoverB * 0.38)).toFixed(1)
    );

    // Return driven by flowSlope * normalized net flow + idiosyncratic noise
    const normFlow = netForeignB / Math.max(10, cfg.avgForeignTurnoverB * 0.35);
    const idio = (r2 * 1.9 + r3 * 0.8) * cfg.noiseScale;
    const rawRetPct = normFlow * cfg.flowSlope + idio;
    const dailyReturnPct = Number(Math.max(-6.9, Math.min(6.9, rawRetPct)).toFixed(2));

    const close = Number((prevClose * (1 + dailyReturnPct / 100)).toFixed(2));
    const openGap = (r3 * 0.55) / 100;
    const open = Number((prevClose * (1 + openGap)).toFixed(2));

    const rangeExpand = (0.35 + Math.abs(r1) * 1.4) * (cfg.dailyVolPct / 100);
    const high = Number((Math.max(open, close) * (1 + rangeExpand)).toFixed(2));
    const low = Number((Math.min(open, close) * (1 - rangeExpand * 0.85)).toFixed(2));

    const volFactor = 0.72 + Math.abs(normFlow) * 0.36 + Math.abs(r2) * 0.45;
    const totalVolume = Math.round(cfg.avgVolumeShares * volFactor);
    const totalValueB = Number(((totalVolume * ((open + close) / 2) * 1000) / 1e9).toFixed(1));

    const halfTurnover = cfg.avgForeignTurnoverB * (0.68 + Math.abs(r1) * 0.65);
    const foreignBuyB = Number(Math.max(8, halfTurnover + netForeignB / 2).toFixed(1));
    const foreignSellB = Number(Math.max(8, foreignBuyB - netForeignB).toFixed(1));

    sessions.push({
      date,
      open,
      high,
      low,
      close,
      dailyReturnPct,
      totalVolume,
      totalValueB,
      foreignBuyB,
      foreignSellB,
      netForeignB: Number((foreignBuyB - foreignSellB).toFixed(1)),
    });

    prevClose = close;
  }

  return sessions;
}

const CORE_CONFIGS: Record<string, StockSynthConfig> = {
  FPT: {
    baseClose: 124.6,
    dailyVolPct: 1.45,
    avgVolumeShares: 4250000,
    avgForeignTurnoverB: 290,
    flowSlope: 1.05, // strong positive association -> Positive
    noiseScale: 0.78,
    missingIndices: [
      {
        idx: 26,
        reasonVi: 'Thiếu dữ liệu khớp ngoại cuối ngày (gián đoạn đồng bộ sàn)',
        reasonEn: 'Missing EOD foreign flow feed (exchange sync gap)',
      },
      {
        idx: 64,
        reasonVi: 'Ngày giao dịch không hưởng quyền / tạm ngưng cập nhật room',
        reasonEn: 'Ex-dividend corporate action / FOL snapshot gap',
      },
    ],
    seed: 11,
    forwardEvidence: {
      testWindow: 'Walk-Forward 2025–2026 (OOS)',
      horizons: [
        { horizonDays: 1, meanReturnPct: 0.28, pValue: 0.014, nObs: 86 },
        { horizonDays: 3, meanReturnPct: 0.64, pValue: 0.021, nObs: 84 },
        { horizonDays: 5, meanReturnPct: 0.92, pValue: 0.038, nObs: 82 },
      ],
    },
    corporateActionNoteVi: 'Giá OHLC đã điều chỉnh cổ tức tiền mặt/cổ phiếu; 2 phiên thiếu dữ liệu giữ nguyên khoảng trống (null).',
    corporateActionNoteEn: 'OHLC prices adjusted for cash/stock dividends; 2 missing sessions preserved as explicit null gaps.',
  },
  VCB: {
    baseClose: 88.4,
    dailyVolPct: 1.05,
    avgVolumeShares: 2150000,
    avgForeignTurnoverB: 210,
    flowSlope: 0.88, // consistent positive co-movement -> Positive
    noiseScale: 0.62,
    missingIndices: [
      {
        idx: 41,
        reasonVi: 'Thiếu dữ liệu giao dịch thỏa thuận khối ngoại cuối phiên',
        reasonEn: 'Missing EOD foreign put-through settlement feed',
      },
    ],
    seed: 23,
    forwardEvidence: {
      testWindow: 'Walk-Forward 2025–2026 (OOS)',
      horizons: [
        { horizonDays: 1, meanReturnPct: 0.19, pValue: 0.029, nObs: 87 },
        { horizonDays: 3, meanReturnPct: 0.45, pValue: 0.041, nObs: 85 },
        { horizonDays: 5, meanReturnPct: 0.61, pValue: 0.068, nObs: 83 },
      ],
    },
    corporateActionNoteVi: 'Chuỗi giá điều chỉnh theo quyền cổ phiếu thưởng; phiên 2026-09-23 thiếu dữ liệu được đánh dấu tách biệt.',
    corporateActionNoteEn: 'Series adjusted for bonus-share ex-dates; missing session preserved without zero-imputation.',
  },
  SSI: {
    baseClose: 28.9,
    dailyVolPct: 1.85,
    avgVolumeShares: 16400000,
    avgForeignTurnoverB: 165,
    flowSlope: -0.92, // statistically significant negative divergence (retail momentum vs foreign selling) -> Negative
    noiseScale: 0.72,
    missingIndices: [
      {
        idx: 33,
        reasonVi: 'Tạm dừng đồng bộ dữ liệu phái sinh / chứng quyền liên quan',
        reasonEn: 'Temporary feed gap during index rebalancing session',
      },
      {
        idx: 71,
        reasonVi: 'Thiếu trường giá trị bán ròng khớp lệnh',
        reasonEn: 'Incomplete foreign sell-value field in EOD tape',
      },
    ],
    seed: 37,
    forwardEvidence: {
      testWindow: 'Walk-Forward 2025–2026 (OOS)',
      horizons: [
        { horizonDays: 1, meanReturnPct: -0.24, pValue: 0.019, nObs: 86 },
        { horizonDays: 3, meanReturnPct: -0.52, pValue: 0.032, nObs: 84 },
        { horizonDays: 5, meanReturnPct: -0.71, pValue: 0.047, nObs: 82 },
      ],
    },
    corporateActionNoteVi: 'Có hiện tượng hấp thụ thanh khoản ngược chiều (khối ngoại bán ròng khi cầu nội đẩy giá); dữ liệu ngày.',
    corporateActionNoteEn: 'Exhibits contrarian liquidity absorption (foreign outflow into domestic rally); EOD aggregated series.',
  },
  HPG: {
    baseClose: 27.1,
    dailyVolPct: 1.55,
    avgVolumeShares: 24800000,
    avgForeignTurnoverB: 245,
    flowSlope: 0.14, // weak/unstable slope + no OOS test -> Inconclusive
    noiseScale: 1.28,
    missingIndices: [
      {
        idx: 18,
        reasonVi: 'Thiếu dữ liệu khớp lệnh khối ngoại phiên sáng',
        reasonEn: 'Morning foreign tape gap — excluded from return calculation',
      },
      {
        idx: 52,
        reasonVi: 'Ngày chốt danh sách cổ đông (thiếu snapshot)',
        reasonEn: 'Record date snapshot unavailable',
      },
      {
        idx: 77,
        reasonVi: 'Chưa đồng bộ giá trị thỏa thuận',
        reasonEn: 'Put-through reconciliation pending',
      },
    ],
    seed: 53,
    forwardEvidence: null, // Explicitly missing OOS forward test to test guardrail!
    corporateActionNoteVi: 'Chuỗi mang tính chu kỳ cao; chưa thực hiện kiểm định ngoài mẫu (OOS) và có 3 phiên khuyết dữ liệu.',
    corporateActionNoteEn: 'High cyclical noise; OOS forward testing not yet executed and 3 sessions contain null gaps.',
  },
  MWG: {
    baseClose: 63.8,
    dailyVolPct: 1.62,
    avgVolumeShares: 5800000,
    avgForeignTurnoverB: 155,
    flowSlope: 0.18, // borderline/insignificant -> Inconclusive
    noiseScale: 1.24,
    missingIndices: [
      {
        idx: 29,
        reasonVi: 'Phiên điều chỉnh rổ ETF (thiếu phân bổ khớp/thỏa thuận)',
        reasonEn: 'ETF rebalance session — missing matching split',
      },
      {
        idx: 68,
        reasonVi: 'Thiếu dữ liệu giá mở cửa / khối ngoại',
        reasonEn: 'Missing open price & foreign flow snapshot',
      },
    ],
    seed: 71,
    forwardEvidence: null,
    corporateActionNoteVi: 'Biến động quanh ngưỡng đi ngang nhạy cảm với băng thông θ; chưa có kiểm định ngoài mẫu.',
    corporateActionNoteEn: 'Sideways classification sensitive to θ bandwidth; out-of-sample forward test pending.',
  },
};

const DATASET_CACHE: Record<string, StockRegimeDataset> = {};

export function getStockRegimeDataset(rawTicker: string): StockRegimeDataset {
  const ticker = rawTicker.trim().toUpperCase();
  if (DATASET_CACHE[ticker]) return DATASET_CACHE[ticker];

  const preset = CORE_CONFIGS[ticker];
  if (preset) {
    const dataset: StockRegimeDataset = {
      ticker,
      sessions: generateSessionsForConfig(preset),
      forwardEvidence: preset.forwardEvidence,
      corporateActionNoteVi: preset.corporateActionNoteVi,
      corporateActionNoteEn: preset.corporateActionNoteEn,
    };
    DATASET_CACHE[ticker] = dataset;
    return dataset;
  }

  // Deterministic fallback for any other Vietnamese ticker
  const profile = getOrCreateStockProfile(ticker);
  let hash = 0;
  for (let i = 0; i < ticker.length; i++) {
    hash = (hash * 31 + ticker.charCodeAt(i)) % 10000;
  }
  const fallbackCfg: StockSynthConfig = {
    baseClose: Number((profile.price * 0.94).toFixed(2)),
    dailyVolPct: 1.35 + (hash % 5) * 0.15,
    avgVolumeShares: 1800000 + (hash % 9) * 950000,
    avgForeignTurnoverB: 90 + (hash % 120),
    flowSlope: profile.net20DB >= 300 ? 0.65 : profile.net20DB <= -200 ? -0.58 : 0.16,
    noiseScale: 1.05,
    missingIndices: [
      {
        idx: 35 + (hash % 15),
        reasonVi: 'Thiếu dữ liệu khối ngoại cuối ngày (null)',
        reasonEn: 'Missing EOD foreign activity feed (null)',
      },
    ],
    seed: 100 + (hash % 89),
    forwardEvidence: null,
    corporateActionNoteVi: 'Dữ liệu ngày tổng hợp theo phiên; chưa thực hiện kiểm định ngoài mẫu riêng cho mã này.',
    corporateActionNoteEn: 'End-of-day aggregated series; out-of-sample forward test not yet executed for this ticker.',
  };

  const dataset: StockRegimeDataset = {
    ticker,
    sessions: generateSessionsForConfig(fallbackCfg),
    forwardEvidence: null,
    corporateActionNoteVi: fallbackCfg.corporateActionNoteVi,
    corporateActionNoteEn: fallbackCfg.corporateActionNoteEn,
  };
  DATASET_CACHE[ticker] = dataset;
  return dataset;
}
