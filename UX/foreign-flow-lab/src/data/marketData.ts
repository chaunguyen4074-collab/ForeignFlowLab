export type PrimaryTab = 'market-pulse' | 'stock-lab' | 'macro' | 'live-tape' | 'research';
export type MacroSubTab = 'comparison' | 'statistics' | 'out-of-sample';
export type SamplePeriodId = '2024-2026' | '2022-2024' | '2020-2026';
export type LanguageMode = 'both' | 'en' | 'vi';
export type ExchangeFilter = 'ALL' | 'HOSE' | 'HNX' | 'UPCoM';

export interface CorrelationMatrix {
  labels: string[];
  values: number[][];
}

export interface RegressionRow {
  id: string;
  scope: string;
  scopeVi?: string;
  category: 'exchange' | 'sector';
  lag0Beta: number;
  lag1Beta: number;
  lag3Beta: number;
  hacP: number;
  adjR2: number;
  cum3DayElasticity: number;
  seLag0: number;
  seLag1: number;
  bandwidth?: number;
  lagCurve: { lag: number; beta: number; ciLow: number; ciHigh: number; n?: number; p?: number | null }[];
}

export interface SampleDataset {
  id: SamplePeriodId;
  label: string;
  nObs: number;
  pearson: CorrelationMatrix;
  spearman: CorrelationMatrix;
  regressions: RegressionRow[];
  scatterPoints: { flow: number; ret: number; date: string }[];
  outOfSample: {
    trainWindow: string;
    testWindow: string;
    oosR2: number;
    hitRatio: number;
    dmStat: number;
    dmPValue: number;
    annualizedAlpha: number;
    maxDrawdown: number;
    equityCurve: { date: string; strategy: number; benchmark: number; rollingHit: number }[];
  };
}

export interface LiveTickerItem {
  ticker: string;
  name: string;
  nameVi: string;
  exchange: 'HOSE' | 'HNX' | 'UPCoM';
  sector: string;
  sectorVi: string;
  netB: number;
  volK: number;
  time: string;
  buyB: number;
  sellB: number;
}

export interface ExchangeSummary {
  exchange: 'HOSE' | 'HNX' | 'UPCoM';
  buyB: number;
  sellB: number;
  netB: number;
}

export interface DailyMarketSession {
  date: string;
  vnIndex: number;
  hoseNetB: number;
  hnxNetB: number;
  upcomNetB: number;
  cumNetB: number;
  fxRate: number;
  vn10y: number;
}

export interface StockProfile {
  ticker: string;
  name: string;
  nameVi: string;
  exchange: 'HOSE' | 'HNX' | 'UPCoM';
  sector: string;
  sectorVi: string;
  price: number;
  changePct: number;
  folMaxPct: number;
  folCurrentPct: number;
  net20DB: number;
  lag0Beta: number;
  lag1Beta: number;
  grangerFlowToRetP: number;
  grangerRetToFlowP: number;
  r2: number;
  sessions: {
    date: string;
    price: number;
    buyB: number;
    sellB: number;
    netB: number;
    cumFlowB: number;
    volK: number;
  }[];
}

const VARIABLES = ['Flow', 'VNI', 'FX', 'VN10Y'];

export const SAMPLE_DATASETS: Record<SamplePeriodId, SampleDataset> = {
  '2024-2026': {
    id: '2024-2026',
    label: 'SAMPLE: 2024–2026 (N=500)',
    nObs: 500,
    pearson: {
      labels: VARIABLES,
      values: [
        [1.00, 0.42, -0.38, -0.21],
        [0.42, 1.00, -0.29, -0.14],
        [-0.38, -0.29, 1.00, 0.51],
        [-0.21, -0.14, 0.51, 1.00],
      ],
    },
    spearman: {
      labels: VARIABLES,
      values: [
        [1.00, 0.39, -0.34, -0.18],
        [0.39, 1.00, -0.25, -0.11],
        [-0.34, -0.25, 1.00, 0.48],
        [-0.18, -0.11, 0.48, 1.00],
      ],
    },
    regressions: [
      {
        id: 'HOSE',
        scope: 'HOSE',
        category: 'exchange',
        lag0Beta: 0.418,
        lag1Beta: 0.192,
        lag3Beta: 0.041,
        hacP: 0.0021,
        adjR2: 0.176,
        cum3DayElasticity: 0.651,
        seLag0: 0.084,
        seLag1: 0.061,
        lagCurve: [
          { lag: 0, beta: 0.418, ciLow: 0.253, ciHigh: 0.583 },
          { lag: 1, beta: 0.192, ciLow: 0.072, ciHigh: 0.312 },
          { lag: 2, beta: 0.088, ciLow: -0.021, ciHigh: 0.197 },
          { lag: 3, beta: 0.041, ciLow: -0.068, ciHigh: 0.150 },
          { lag: 4, beta: -0.015, ciLow: -0.118, ciHigh: 0.088 },
          { lag: 5, beta: -0.029, ciLow: -0.132, ciHigh: 0.074 },
        ],
      },
      {
        id: 'HNX',
        scope: 'HNX',
        category: 'exchange',
        lag0Beta: 0.184,
        lag1Beta: 0.074,
        lag3Beta: -0.018,
        hacP: 0.0940,
        adjR2: 0.042,
        cum3DayElasticity: 0.240,
        seLag0: 0.092,
        seLag1: 0.078,
        lagCurve: [
          { lag: 0, beta: 0.184, ciLow: 0.004, ciHigh: 0.364 },
          { lag: 1, beta: 0.074, ciLow: -0.079, ciHigh: 0.227 },
          { lag: 2, beta: 0.012, ciLow: -0.132, ciHigh: 0.156 },
          { lag: 3, beta: -0.018, ciLow: -0.158, ciHigh: 0.122 },
          { lag: 4, beta: -0.031, ciLow: -0.165, ciHigh: 0.103 },
          { lag: 5, beta: -0.008, ciLow: -0.141, ciHigh: 0.125 },
        ],
      },
      {
        id: 'UPCoM',
        scope: 'UPCoM',
        category: 'exchange',
        lag0Beta: 0.096,
        lag1Beta: 0.022,
        lag3Beta: -0.012,
        hacP: 0.3410,
        adjR2: 0.014,
        cum3DayElasticity: 0.106,
        seLag0: 0.101,
        seLag1: 0.088,
        lagCurve: [
          { lag: 0, beta: 0.096, ciLow: -0.102, ciHigh: 0.294 },
          { lag: 1, beta: 0.022, ciLow: -0.150, ciHigh: 0.194 },
          { lag: 2, beta: 0.004, ciLow: -0.162, ciHigh: 0.170 },
          { lag: 3, beta: -0.012, ciLow: -0.176, ciHigh: 0.152 },
          { lag: 4, beta: -0.024, ciLow: -0.188, ciHigh: 0.140 },
          { lag: 5, beta: 0.009, ciLow: -0.155, ciHigh: 0.173 },
        ],
      },
      {
        id: 'ICB · Banking',
        scope: 'ICB · Banking',
        scopeVi: 'ICB · Ngân hàng',
        category: 'sector',
        lag0Beta: 0.386,
        lag1Beta: 0.165,
        lag3Beta: 0.029,
        hacP: 0.0048,
        adjR2: 0.152,
        cum3DayElasticity: 0.580,
        seLag0: 0.088,
        seLag1: 0.058,
        lagCurve: [
          { lag: 0, beta: 0.386, ciLow: 0.214, ciHigh: 0.558 },
          { lag: 1, beta: 0.165, ciLow: 0.051, ciHigh: 0.279 },
          { lag: 2, beta: 0.072, ciLow: -0.036, ciHigh: 0.180 },
          { lag: 3, beta: 0.029, ciLow: -0.078, ciHigh: 0.136 },
          { lag: 4, beta: -0.011, ciLow: -0.114, ciHigh: 0.092 },
          { lag: 5, beta: -0.018, ciLow: -0.120, ciHigh: 0.084 },
        ],
      },
      {
        id: 'ICB · Technology',
        scope: 'ICB · Technology',
        scopeVi: 'ICB · Công nghệ',
        category: 'sector',
        lag0Beta: 0.452,
        lag1Beta: 0.214,
        lag3Beta: 0.058,
        hacP: 0.0012,
        adjR2: 0.208,
        cum3DayElasticity: 0.724,
        seLag0: 0.079,
        seLag1: 0.064,
        lagCurve: [
          { lag: 0, beta: 0.452, ciLow: 0.297, ciHigh: 0.607 },
          { lag: 1, beta: 0.214, ciLow: 0.089, ciHigh: 0.339 },
          { lag: 2, beta: 0.112, ciLow: -0.004, ciHigh: 0.228 },
          { lag: 3, beta: 0.058, ciLow: -0.052, ciHigh: 0.168 },
          { lag: 4, beta: 0.019, ciLow: -0.085, ciHigh: 0.123 },
          { lag: 5, beta: -0.014, ciLow: -0.118, ciHigh: 0.090 },
        ],
      },
      {
        id: 'ICB · Real Estate',
        scope: 'ICB · Real Estate',
        scopeVi: 'ICB · Bất động sản',
        category: 'sector',
        lag0Beta: 0.244,
        lag1Beta: -0.048,
        lag3Beta: -0.082,
        hacP: 0.1820,
        adjR2: 0.061,
        cum3DayElasticity: 0.114,
        seLag0: 0.106,
        seLag1: 0.082,
        lagCurve: [
          { lag: 0, beta: 0.244, ciLow: 0.036, ciHigh: 0.452 },
          { lag: 1, beta: -0.048, ciLow: -0.209, ciHigh: 0.113 },
          { lag: 2, beta: -0.064, ciLow: -0.220, ciHigh: 0.092 },
          { lag: 3, beta: -0.082, ciLow: -0.236, ciHigh: 0.072 },
          { lag: 4, beta: -0.041, ciLow: -0.194, ciHigh: 0.112 },
          { lag: 5, beta: -0.022, ciLow: -0.172, ciHigh: 0.128 },
        ],
      },
      {
        id: 'ICB · Materials',
        scope: 'ICB · Materials',
        scopeVi: 'ICB · Thép & Vật liệu',
        category: 'sector',
        lag0Beta: 0.312,
        lag1Beta: 0.118,
        lag3Beta: 0.014,
        hacP: 0.0214,
        adjR2: 0.118,
        cum3DayElasticity: 0.444,
        seLag0: 0.091,
        seLag1: 0.069,
        lagCurve: [
          { lag: 0, beta: 0.312, ciLow: 0.134, ciHigh: 0.490 },
          { lag: 1, beta: 0.118, ciLow: -0.017, ciHigh: 0.253 },
          { lag: 2, beta: 0.048, ciLow: -0.082, ciHigh: 0.178 },
          { lag: 3, beta: 0.014, ciLow: -0.110, ciHigh: 0.138 },
          { lag: 4, beta: -0.019, ciLow: -0.141, ciHigh: 0.103 },
          { lag: 5, beta: -0.025, ciLow: -0.145, ciHigh: 0.095 },
        ],
      },
      {
        id: 'ICB · Retail',
        scope: 'ICB · Retail',
        scopeVi: 'ICB · Bán lẻ',
        category: 'sector',
        lag0Beta: 0.364,
        lag1Beta: 0.152,
        lag3Beta: 0.032,
        hacP: 0.0094,
        adjR2: 0.146,
        cum3DayElasticity: 0.548,
        seLag0: 0.085,
        seLag1: 0.063,
        lagCurve: [
          { lag: 0, beta: 0.364, ciLow: 0.197, ciHigh: 0.531 },
          { lag: 1, beta: 0.152, ciLow: 0.029, ciHigh: 0.275 },
          { lag: 2, beta: 0.068, ciLow: -0.049, ciHigh: 0.185 },
          { lag: 3, beta: 0.032, ciLow: -0.081, ciHigh: 0.145 },
          { lag: 4, beta: -0.008, ciLow: -0.119, ciHigh: 0.103 },
          { lag: 5, beta: -0.016, ciLow: -0.125, ciHigh: 0.093 },
        ],
      },
      {
        id: 'ICB · Financials',
        scope: 'ICB · Financials',
        scopeVi: 'ICB · Dịch vụ tài chính',
        category: 'sector',
        lag0Beta: 0.276,
        lag1Beta: 0.044,
        lag3Beta: -0.035,
        hacP: 0.0680,
        adjR2: 0.084,
        cum3DayElasticity: 0.285,
        seLag0: 0.098,
        seLag1: 0.076,
        lagCurve: [
          { lag: 0, beta: 0.276, ciLow: 0.084, ciHigh: 0.468 },
          { lag: 1, beta: 0.044, ciLow: -0.105, ciHigh: 0.193 },
          { lag: 2, beta: -0.012, ciLow: -0.158, ciHigh: 0.134 },
          { lag: 3, beta: -0.035, ciLow: -0.179, ciHigh: 0.109 },
          { lag: 4, beta: -0.028, ciLow: -0.171, ciHigh: 0.115 },
          { lag: 5, beta: -0.011, ciLow: -0.152, ciHigh: 0.130 },
        ],
      },
      {
        id: 'ICB · Oil & Gas',
        scope: 'ICB · Oil & Gas',
        scopeVi: 'ICB · Dầu khí',
        category: 'sector',
        lag0Beta: 0.142,
        lag1Beta: -0.024,
        lag3Beta: -0.046,
        hacP: 0.2840,
        adjR2: 0.029,
        cum3DayElasticity: 0.072,
        seLag0: 0.109,
        seLag1: 0.088,
        lagCurve: [
          { lag: 0, beta: 0.142, ciLow: -0.072, ciHigh: 0.356 },
          { lag: 1, beta: -0.024, ciLow: -0.196, ciHigh: 0.148 },
          { lag: 2, beta: -0.038, ciLow: -0.207, ciHigh: 0.131 },
          { lag: 3, beta: -0.046, ciLow: -0.214, ciHigh: 0.122 },
          { lag: 4, beta: -0.021, ciLow: -0.188, ciHigh: 0.146 },
          { lag: 5, beta: -0.009, ciLow: -0.174, ciHigh: 0.156 },
        ],
      },
    ],
    scatterPoints: Array.from({ length: 48 }, (_, i) => {
      const flow = Number((-820 + i * 35 + Math.sin(i * 1.7) * 140).toFixed(1));
      const ret = Number((0.0018 * flow + Math.cos(i * 2.1) * 0.62).toFixed(2));
      const month = 1 + (i % 11);
      const day = 2 + ((i * 3) % 26);
      return {
        flow,
        ret,
        date: `2026-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      };
    }),
    outOfSample: {
      trainWindow: '2024-01-02 → 2025-06-30 (N=350)',
      testWindow: '2025-07-01 → 2026-11-27 (N=150)',
      oosR2: 0.118,
      hitRatio: 58.7,
      dmStat: 2.41,
      dmPValue: 0.0162,
      annualizedAlpha: 4.82,
      maxDrawdown: -6.4,
      equityCurve: Array.from({ length: 24 }, (_, i) => {
        const base = 100;
        const strategy = Number((base + i * 0.95 + Math.sin(i * 0.7) * 2.1).toFixed(2));
        const benchmark = Number((base + i * 0.54 + Math.cos(i * 0.6) * 2.8).toFixed(2));
        const rollingHit = Number((55.2 + Math.sin(i * 0.5) * 4.8 + (i > 12 ? 2.1 : 0)).toFixed(1));
        const yr = i < 10 ? 2025 : 2026;
        const mo = i < 10 ? i + 3 : i - 9;
        return {
          date: `${yr}-${String(mo).padStart(2, '0')}`,
          strategy,
          benchmark,
          rollingHit,
        };
      }),
    },
  },
  '2022-2024': {
    id: '2022-2024',
    label: 'SAMPLE: 2022–2024 (N=500)',
    nObs: 500,
    pearson: {
      labels: VARIABLES,
      values: [
        [1.00, 0.37, -0.44, -0.26],
        [0.37, 1.00, -0.35, -0.19],
        [-0.44, -0.35, 1.00, 0.56],
        [-0.26, -0.19, 0.56, 1.00],
      ],
    },
    spearman: {
      labels: VARIABLES,
      values: [
        [1.00, 0.35, -0.41, -0.22],
        [0.35, 1.00, -0.31, -0.15],
        [-0.41, -0.31, 1.00, 0.52],
        [-0.22, -0.15, 0.52, 1.00],
      ],
    },
    regressions: [
      {
        id: 'HOSE',
        scope: 'HOSE',
        category: 'exchange',
        lag0Beta: 0.372,
        lag1Beta: 0.168,
        lag3Beta: 0.025,
        hacP: 0.0044,
        adjR2: 0.141,
        cum3DayElasticity: 0.565,
        seLag0: 0.091,
        seLag1: 0.064,
        lagCurve: [
          { lag: 0, beta: 0.372, ciLow: 0.194, ciHigh: 0.550 },
          { lag: 1, beta: 0.168, ciLow: 0.042, ciHigh: 0.294 },
          { lag: 2, beta: 0.069, ciLow: -0.044, ciHigh: 0.182 },
          { lag: 3, beta: 0.025, ciLow: -0.088, ciHigh: 0.138 },
          { lag: 4, beta: -0.022, ciLow: -0.130, ciHigh: 0.086 },
          { lag: 5, beta: -0.034, ciLow: -0.141, ciHigh: 0.073 },
        ],
      },
      {
        id: 'HNX',
        scope: 'HNX',
        category: 'exchange',
        lag0Beta: 0.148,
        lag1Beta: 0.052,
        lag3Beta: -0.029,
        hacP: 0.1420,
        adjR2: 0.031,
        cum3DayElasticity: 0.171,
        seLag0: 0.099,
        seLag1: 0.081,
        lagCurve: [
          { lag: 0, beta: 0.148, ciLow: -0.046, ciHigh: 0.342 },
          { lag: 1, beta: 0.052, ciLow: -0.107, ciHigh: 0.211 },
          { lag: 2, beta: 0.008, ciLow: -0.140, ciHigh: 0.156 },
          { lag: 3, beta: -0.029, ciLow: -0.175, ciHigh: 0.117 },
          { lag: 4, beta: -0.035, ciLow: -0.180, ciHigh: 0.110 },
          { lag: 5, beta: -0.015, ciLow: -0.158, ciHigh: 0.128 },
        ],
      },
      {
        id: 'UPCoM',
        scope: 'UPCoM',
        category: 'exchange',
        lag0Beta: 0.081,
        lag1Beta: 0.015,
        lag3Beta: -0.019,
        hacP: 0.4120,
        adjR2: 0.009,
        cum3DayElasticity: 0.077,
        seLag0: 0.108,
        seLag1: 0.092,
        lagCurve: [
          { lag: 0, beta: 0.081, ciLow: -0.131, ciHigh: 0.293 },
          { lag: 1, beta: 0.015, ciLow: -0.165, ciHigh: 0.195 },
          { lag: 2, beta: -0.004, ciLow: -0.180, ciHigh: 0.172 },
          { lag: 3, beta: -0.019, ciLow: -0.192, ciHigh: 0.154 },
          { lag: 4, beta: -0.028, ciLow: -0.199, ciHigh: 0.143 },
          { lag: 5, beta: 0.002, ciLow: -0.168, ciHigh: 0.172 },
        ],
      },
      {
        id: 'ICB · Banking',
        scope: 'ICB · Banking',
        scopeVi: 'ICB · Ngân hàng',
        category: 'sector',
        lag0Beta: 0.349,
        lag1Beta: 0.142,
        lag3Beta: 0.018,
        hacP: 0.0082,
        adjR2: 0.129,
        cum3DayElasticity: 0.509,
        seLag0: 0.094,
        seLag1: 0.062,
        lagCurve: [
          { lag: 0, beta: 0.349, ciLow: 0.165, ciHigh: 0.533 },
          { lag: 1, beta: 0.142, ciLow: 0.020, ciHigh: 0.264 },
          { lag: 2, beta: 0.055, ciLow: -0.062, ciHigh: 0.172 },
          { lag: 3, beta: 0.018, ciLow: -0.098, ciHigh: 0.134 },
          { lag: 4, beta: -0.019, ciLow: -0.131, ciHigh: 0.093 },
          { lag: 5, beta: -0.024, ciLow: -0.135, ciHigh: 0.087 },
        ],
      },
      {
        id: 'ICB · Technology',
        scope: 'ICB · Technology',
        scopeVi: 'ICB · Công nghệ',
        category: 'sector',
        lag0Beta: 0.405,
        lag1Beta: 0.189,
        lag3Beta: 0.044,
        hacP: 0.0029,
        adjR2: 0.174,
        cum3DayElasticity: 0.638,
        seLag0: 0.086,
        seLag1: 0.068,
        lagCurve: [
          { lag: 0, beta: 0.405, ciLow: 0.236, ciHigh: 0.574 },
          { lag: 1, beta: 0.189, ciLow: 0.056, ciHigh: 0.322 },
          { lag: 2, beta: 0.094, ciLow: -0.032, ciHigh: 0.220 },
          { lag: 3, beta: 0.044, ciLow: -0.078, ciHigh: 0.166 },
          { lag: 4, beta: 0.012, ciLow: -0.106, ciHigh: 0.130 },
          { lag: 5, beta: -0.019, ciLow: -0.136, ciHigh: 0.098 },
        ],
      },
      {
        id: 'ICB · Real Estate',
        scope: 'ICB · Real Estate',
        scopeVi: 'ICB · Bất động sản',
        category: 'sector',
        lag0Beta: 0.218,
        lag1Beta: -0.064,
        lag3Beta: -0.095,
        hacP: 0.2140,
        adjR2: 0.049,
        cum3DayElasticity: 0.059,
        seLag0: 0.112,
        seLag1: 0.089,
        lagCurve: [
          { lag: 0, beta: 0.218, ciLow: -0.002, ciHigh: 0.438 },
          { lag: 1, beta: -0.064, ciLow: -0.238, ciHigh: 0.110 },
          { lag: 2, beta: -0.079, ciLow: -0.248, ciHigh: 0.090 },
          { lag: 3, beta: -0.095, ciLow: -0.260, ciHigh: 0.070 },
          { lag: 4, beta: -0.052, ciLow: -0.215, ciHigh: 0.111 },
          { lag: 5, beta: -0.028, ciLow: -0.188, ciHigh: 0.132 },
        ],
      },
      {
        id: 'ICB · Materials',
        scope: 'ICB · Materials',
        scopeVi: 'ICB · Thép & Vật liệu',
        category: 'sector',
        lag0Beta: 0.284,
        lag1Beta: 0.096,
        lag3Beta: 0.008,
        hacP: 0.0342,
        adjR2: 0.102,
        cum3DayElasticity: 0.388,
        seLag0: 0.097,
        seLag1: 0.074,
        lagCurve: [
          { lag: 0, beta: 0.284, ciLow: 0.094, ciHigh: 0.474 },
          { lag: 1, beta: 0.096, ciLow: -0.049, ciHigh: 0.241 },
          { lag: 2, beta: 0.039, ciLow: -0.099, ciHigh: 0.177 },
          { lag: 3, beta: 0.008, ciLow: -0.125, ciHigh: 0.141 },
          { lag: 4, beta: -0.022, ciLow: -0.153, ciHigh: 0.109 },
          { lag: 5, beta: -0.028, ciLow: -0.157, ciHigh: 0.101 },
        ],
      },
      {
        id: 'ICB · Retail',
        scope: 'ICB · Retail',
        scopeVi: 'ICB · Bán lẻ',
        category: 'sector',
        lag0Beta: 0.318,
        lag1Beta: 0.112,
        lag3Beta: 0.015,
        hacP: 0.0185,
        adjR2: 0.116,
        cum3DayElasticity: 0.445,
        seLag0: 0.091,
        seLag1: 0.068,
        lagCurve: [
          { lag: 0, beta: 0.318, ciLow: 0.140, ciHigh: 0.496 },
          { lag: 1, beta: 0.112, ciLow: -0.021, ciHigh: 0.245 },
          { lag: 2, beta: 0.049, ciLow: -0.078, ciHigh: 0.176 },
          { lag: 3, beta: 0.015, ciLow: -0.109, ciHigh: 0.139 },
          { lag: 4, beta: -0.015, ciLow: -0.136, ciHigh: 0.106 },
          { lag: 5, beta: -0.021, ciLow: -0.140, ciHigh: 0.098 },
        ],
      },
      {
        id: 'ICB · Financials',
        scope: 'ICB · Financials',
        scopeVi: 'ICB · Dịch vụ tài chính',
        category: 'sector',
        lag0Beta: 0.241,
        lag1Beta: 0.032,
        lag3Beta: -0.044,
        hacP: 0.0920,
        adjR2: 0.071,
        cum3DayElasticity: 0.229,
        seLag0: 0.104,
        seLag1: 0.082,
        lagCurve: [
          { lag: 0, beta: 0.241, ciLow: 0.037, ciHigh: 0.445 },
          { lag: 1, beta: 0.032, ciLow: -0.129, ciHigh: 0.193 },
          { lag: 2, beta: -0.018, ciLow: -0.174, ciHigh: 0.138 },
          { lag: 3, beta: -0.044, ciLow: -0.197, ciHigh: 0.109 },
          { lag: 4, beta: -0.034, ciLow: -0.185, ciHigh: 0.117 },
          { lag: 5, beta: -0.016, ciLow: -0.165, ciHigh: 0.133 },
        ],
      },
      {
        id: 'ICB · Oil & Gas',
        scope: 'ICB · Oil & Gas',
        scopeVi: 'ICB · Dầu khí',
        category: 'sector',
        lag0Beta: 0.124,
        lag1Beta: -0.031,
        lag3Beta: -0.052,
        hacP: 0.3210,
        adjR2: 0.022,
        cum3DayElasticity: 0.041,
        seLag0: 0.115,
        seLag1: 0.093,
        lagCurve: [
          { lag: 0, beta: 0.124, ciLow: -0.101, ciHigh: 0.349 },
          { lag: 1, beta: -0.031, ciLow: -0.213, ciHigh: 0.151 },
          { lag: 2, beta: -0.044, ciLow: -0.222, ciHigh: 0.134 },
          { lag: 3, beta: -0.052, ciLow: -0.228, ciHigh: 0.124 },
          { lag: 4, beta: -0.029, ciLow: -0.204, ciHigh: 0.146 },
          { lag: 5, beta: -0.014, ciLow: -0.187, ciHigh: 0.159 },
        ],
      },
    ],
    scatterPoints: Array.from({ length: 48 }, (_, i) => {
      const flow = Number((-900 + i * 38 + Math.cos(i * 1.4) * 160).toFixed(1));
      const ret = Number((0.0015 * flow + Math.sin(i * 2.4) * 0.78).toFixed(2));
      const month = 1 + (i % 12);
      const day = 1 + ((i * 5) % 27);
      return {
        flow,
        ret,
        date: `2023-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      };
    }),
    outOfSample: {
      trainWindow: '2022-01-04 → 2023-06-30 (N=350)',
      testWindow: '2023-07-03 → 2024-12-31 (N=150)',
      oosR2: 0.094,
      hitRatio: 56.1,
      dmStat: 1.98,
      dmPValue: 0.0477,
      annualizedAlpha: 3.45,
      maxDrawdown: -8.9,
      equityCurve: Array.from({ length: 24 }, (_, i) => {
        const base = 100;
        const strategy = Number((base + i * 0.68 + Math.sin(i * 0.8) * 2.6).toFixed(2));
        const benchmark = Number((base + i * 0.41 + Math.cos(i * 0.7) * 3.1).toFixed(2));
        const rollingHit = Number((53.5 + Math.cos(i * 0.5) * 4.2).toFixed(1));
        const yr = i < 12 ? 2023 : 2024;
        const mo = (i % 12) + 1;
        return {
          date: `${yr}-${String(mo).padStart(2, '0')}`,
          strategy,
          benchmark,
          rollingHit,
        };
      }),
    },
  },
  '2020-2026': {
    id: '2020-2026',
    label: 'SAMPLE: 2020–2026 (N=1,500)',
    nObs: 1500,
    pearson: {
      labels: VARIABLES,
      values: [
        [1.00, 0.40, -0.36, -0.19],
        [0.40, 1.00, -0.28, -0.13],
        [-0.36, -0.28, 1.00, 0.49],
        [-0.19, -0.13, 0.49, 1.00],
      ],
    },
    spearman: {
      labels: VARIABLES,
      values: [
        [1.00, 0.37, -0.33, -0.16],
        [0.37, 1.00, -0.24, -0.10],
        [-0.33, -0.24, 1.00, 0.46],
        [-0.16, -0.10, 0.46, 1.00],
      ],
    },
    regressions: [
      {
        id: 'HOSE',
        scope: 'HOSE',
        category: 'exchange',
        lag0Beta: 0.402,
        lag1Beta: 0.181,
        lag3Beta: 0.036,
        hacP: 0.0008,
        adjR2: 0.164,
        cum3DayElasticity: 0.619,
        seLag0: 0.058,
        seLag1: 0.044,
        lagCurve: [
          { lag: 0, beta: 0.402, ciLow: 0.288, ciHigh: 0.516 },
          { lag: 1, beta: 0.181, ciLow: 0.095, ciHigh: 0.267 },
          { lag: 2, beta: 0.082, ciLow: 0.002, ciHigh: 0.162 },
          { lag: 3, beta: 0.036, ciLow: -0.041, ciHigh: 0.113 },
          { lag: 4, beta: -0.011, ciLow: -0.085, ciHigh: 0.063 },
          { lag: 5, beta: -0.021, ciLow: -0.095, ciHigh: 0.053 },
        ],
      },
      {
        id: 'HNX',
        scope: 'HNX',
        category: 'exchange',
        lag0Beta: 0.169,
        lag1Beta: 0.064,
        lag3Beta: -0.021,
        hacP: 0.0680,
        adjR2: 0.038,
        cum3DayElasticity: 0.212,
        seLag0: 0.068,
        seLag1: 0.056,
        lagCurve: [
          { lag: 0, beta: 0.169, ciLow: 0.036, ciHigh: 0.302 },
          { lag: 1, beta: 0.064, ciLow: -0.046, ciHigh: 0.174 },
          { lag: 2, beta: 0.014, ciLow: -0.092, ciHigh: 0.120 },
          { lag: 3, beta: -0.021, ciLow: -0.124, ciHigh: 0.082 },
          { lag: 4, beta: -0.027, ciLow: -0.128, ciHigh: 0.074 },
          { lag: 5, beta: -0.010, ciLow: -0.110, ciHigh: 0.090 },
        ],
      },
      {
        id: 'UPCoM',
        scope: 'UPCoM',
        category: 'exchange',
        lag0Beta: 0.091,
        lag1Beta: 0.019,
        lag3Beta: -0.014,
        hacP: 0.2890,
        adjR2: 0.012,
        cum3DayElasticity: 0.096,
        seLag0: 0.079,
        seLag1: 0.067,
        lagCurve: [
          { lag: 0, beta: 0.091, ciLow: -0.064, ciHigh: 0.246 },
          { lag: 1, beta: 0.019, ciLow: -0.112, ciHigh: 0.150 },
          { lag: 2, beta: 0.002, ciLow: -0.126, ciHigh: 0.130 },
          { lag: 3, beta: -0.014, ciLow: -0.140, ciHigh: 0.112 },
          { lag: 4, beta: -0.020, ciLow: -0.145, ciHigh: 0.105 },
          { lag: 5, beta: 0.006, ciLow: -0.118, ciHigh: 0.130 },
        ],
      },
      {
        id: 'ICB · Banking',
        scope: 'ICB · Banking',
        scopeVi: 'ICB · Ngân hàng',
        category: 'sector',
        lag0Beta: 0.371,
        lag1Beta: 0.156,
        lag3Beta: 0.024,
        hacP: 0.0019,
        adjR2: 0.144,
        cum3DayElasticity: 0.551,
        seLag0: 0.062,
        seLag1: 0.045,
        lagCurve: [
          { lag: 0, beta: 0.371, ciLow: 0.249, ciHigh: 0.493 },
          { lag: 1, beta: 0.156, ciLow: 0.068, ciHigh: 0.244 },
          { lag: 2, beta: 0.066, ciLow: -0.018, ciHigh: 0.150 },
          { lag: 3, beta: 0.024, ciLow: -0.058, ciHigh: 0.106 },
          { lag: 4, beta: -0.014, ciLow: -0.094, ciHigh: 0.066 },
          { lag: 5, beta: -0.019, ciLow: -0.098, ciHigh: 0.060 },
        ],
      },
      {
        id: 'ICB · Technology',
        scope: 'ICB · Technology',
        scopeVi: 'ICB · Công nghệ',
        category: 'sector',
        lag0Beta: 0.436,
        lag1Beta: 0.203,
        lag3Beta: 0.051,
        hacP: 0.0005,
        adjR2: 0.195,
        cum3DayElasticity: 0.690,
        seLag0: 0.056,
        seLag1: 0.047,
        lagCurve: [
          { lag: 0, beta: 0.436, ciLow: 0.326, ciHigh: 0.546 },
          { lag: 1, beta: 0.203, ciLow: 0.111, ciHigh: 0.295 },
          { lag: 2, beta: 0.104, ciLow: 0.018, ciHigh: 0.190 },
          { lag: 3, beta: 0.051, ciLow: -0.032, ciHigh: 0.134 },
          { lag: 4, beta: 0.016, ciLow: -0.064, ciHigh: 0.096 },
          { lag: 5, beta: -0.015, ciLow: -0.094, ciHigh: 0.064 },
        ],
      },
      {
        id: 'ICB · Real Estate',
        scope: 'ICB · Real Estate',
        scopeVi: 'ICB · Bất động sản',
        category: 'sector',
        lag0Beta: 0.232,
        lag1Beta: -0.055,
        lag3Beta: -0.088,
        hacP: 0.1360,
        adjR2: 0.056,
        cum3DayElasticity: 0.089,
        seLag0: 0.081,
        seLag1: 0.064,
        lagCurve: [
          { lag: 0, beta: 0.232, ciLow: 0.073, ciHigh: 0.391 },
          { lag: 1, beta: -0.055, ciLow: -0.180, ciHigh: 0.070 },
          { lag: 2, beta: -0.071, ciLow: -0.192, ciHigh: 0.050 },
          { lag: 3, beta: -0.088, ciLow: -0.206, ciHigh: 0.030 },
          { lag: 4, beta: -0.045, ciLow: -0.161, ciHigh: 0.071 },
          { lag: 5, beta: -0.024, ciLow: -0.139, ciHigh: 0.091 },
        ],
      },
      {
        id: 'ICB · Materials',
        scope: 'ICB · Materials',
        scopeVi: 'ICB · Thép & Vật liệu',
        category: 'sector',
        lag0Beta: 0.298,
        lag1Beta: 0.108,
        lag3Beta: 0.011,
        hacP: 0.0124,
        adjR2: 0.111,
        cum3DayElasticity: 0.417,
        seLag0: 0.065,
        seLag1: 0.051,
        lagCurve: [
          { lag: 0, beta: 0.298, ciLow: 0.171, ciHigh: 0.425 },
          { lag: 1, beta: 0.108, ciLow: 0.008, ciHigh: 0.208 },
          { lag: 2, beta: 0.042, ciLow: -0.056, ciHigh: 0.140 },
          { lag: 3, beta: 0.011, ciLow: -0.085, ciHigh: 0.107 },
          { lag: 4, beta: -0.020, ciLow: -0.114, ciHigh: 0.074 },
          { lag: 5, beta: -0.026, ciLow: -0.119, ciHigh: 0.067 },
        ],
      },
      {
        id: 'ICB · Retail',
        scope: 'ICB · Retail',
        scopeVi: 'ICB · Bán lẻ',
        category: 'sector',
        lag0Beta: 0.344,
        lag1Beta: 0.136,
        lag3Beta: 0.024,
        hacP: 0.0042,
        adjR2: 0.132,
        cum3DayElasticity: 0.504,
        seLag0: 0.059,
        seLag1: 0.046,
        lagCurve: [
          { lag: 0, beta: 0.344, ciLow: 0.228, ciHigh: 0.460 },
          { lag: 1, beta: 0.136, ciLow: 0.046, ciHigh: 0.226 },
          { lag: 2, beta: 0.059, ciLow: -0.029, ciHigh: 0.147 },
          { lag: 3, beta: 0.024, ciLow: -0.062, ciHigh: 0.110 },
          { lag: 4, beta: -0.011, ciLow: -0.096, ciHigh: 0.074 },
          { lag: 5, beta: -0.018, ciLow: -0.102, ciHigh: 0.066 },
        ],
      },
      {
        id: 'ICB · Financials',
        scope: 'ICB · Financials',
        scopeVi: 'ICB · Dịch vụ tài chính',
        category: 'sector',
        lag0Beta: 0.258,
        lag1Beta: 0.039,
        lag3Beta: -0.039,
        hacP: 0.0480,
        adjR2: 0.078,
        cum3DayElasticity: 0.258,
        seLag0: 0.074,
        seLag1: 0.058,
        lagCurve: [
          { lag: 0, beta: 0.258, ciLow: 0.113, ciHigh: 0.403 },
          { lag: 1, beta: 0.039, ciLow: -0.075, ciHigh: 0.153 },
          { lag: 2, beta: -0.015, ciLow: -0.127, ciHigh: 0.097 },
          { lag: 3, beta: -0.039, ciLow: -0.149, ciHigh: 0.071 },
          { lag: 4, beta: -0.031, ciLow: -0.140, ciHigh: 0.078 },
          { lag: 5, beta: -0.013, ciLow: -0.121, ciHigh: 0.095 },
        ],
      },
      {
        id: 'ICB · Oil & Gas',
        scope: 'ICB · Oil & Gas',
        scopeVi: 'ICB · Dầu khí',
        category: 'sector',
        lag0Beta: 0.134,
        lag1Beta: -0.028,
        lag3Beta: -0.049,
        hacP: 0.2410,
        adjR2: 0.026,
        cum3DayElasticity: 0.057,
        seLag0: 0.086,
        seLag1: 0.069,
        lagCurve: [
          { lag: 0, beta: 0.134, ciLow: -0.035, ciHigh: 0.303 },
          { lag: 1, beta: -0.028, ciLow: -0.163, ciHigh: 0.107 },
          { lag: 2, beta: -0.041, ciLow: -0.174, ciHigh: 0.092 },
          { lag: 3, beta: -0.049, ciLow: -0.180, ciHigh: 0.082 },
          { lag: 4, beta: -0.025, ciLow: -0.155, ciHigh: 0.105 },
          { lag: 5, beta: -0.011, ciLow: -0.140, ciHigh: 0.118 },
        ],
      },
    ],
    scatterPoints: Array.from({ length: 48 }, (_, i) => {
      const flow = Number((-860 + i * 36 + Math.sin(i * 1.9) * 150).toFixed(1));
      const ret = Number((0.0017 * flow + Math.cos(i * 1.8) * 0.68).toFixed(2));
      const yr = 2021 + (i % 6);
      const month = 1 + (i % 12);
      return {
        flow,
        ret,
        date: `${yr}-${String(month).padStart(2, '0')}-15`,
      };
    }),
    outOfSample: {
      trainWindow: '2020-01-02 → 2023-12-29 (N=1,000)',
      testWindow: '2024-01-02 → 2026-11-27 (N=500)',
      oosR2: 0.112,
      hitRatio: 57.9,
      dmStat: 2.74,
      dmPValue: 0.0061,
      annualizedAlpha: 4.38,
      maxDrawdown: -7.2,
      equityCurve: Array.from({ length: 24 }, (_, i) => {
        const base = 100;
        const strategy = Number((base + i * 0.88 + Math.sin(i * 0.6) * 2.2).toFixed(2));
        const benchmark = Number((base + i * 0.49 + Math.cos(i * 0.5) * 2.7).toFixed(2));
        const rollingHit = Number((54.8 + Math.sin(i * 0.4) * 4.1 + (i > 10 ? 2.4 : 0)).toFixed(1));
        const yr = 2024 + Math.floor(i / 8);
        const mo = (i % 12) + 1;
        return {
          date: `${yr}-${String(mo).padStart(2, '0')}`,
          strategy,
          benchmark,
          rollingHit,
        };
      }),
    },
  },
};

export const INITIAL_EXCHANGES: ExchangeSummary[] = [
  { exchange: 'HOSE', buyB: 1942.0, sellB: 1529.2, netB: 412.8 },
  { exchange: 'HNX', buyB: 148.6, sellB: 172.7, netB: -24.1 },
  { exchange: 'UPCoM', buyB: 93.9, sellB: 79.3, netB: 14.6 },
];

export const INITIAL_LIVE_TICKERS: LiveTickerItem[] = [
  { ticker: 'FPT', name: 'FPT Corporation', nameVi: 'CTCP FPT', exchange: 'HOSE', sector: 'Technology', sectorVi: 'Công nghệ', netB: 142.6, volK: 1120, time: '14:45:10', buyB: 284.2, sellB: 141.6 },
  { ticker: 'VCB', name: 'Vietcombank', nameVi: 'Ngân hàng Ngoại thương (VCB)', exchange: 'HOSE', sector: 'Banking', sectorVi: 'Ngân hàng', netB: 98.4, volK: 1045, time: '14:45:08', buyB: 215.8, sellB: 117.4 },
  { ticker: 'VHM', name: 'Vinhomes JSC', nameVi: 'CTCP Vinhomes', exchange: 'HOSE', sector: 'Real Estate', sectorVi: 'Bất động sản', netB: -84.3, volK: 1950, time: '14:45:04', buyB: 96.4, sellB: 180.7 },
  { ticker: 'HPG', name: 'Hoa Phat Group', nameVi: 'Tập đoàn Hòa Phát', exchange: 'HOSE', sector: 'Materials', sectorVi: 'Thép & Vật liệu', netB: 76.2, volK: 2810, time: '14:44:59', buyB: 198.5, sellB: 122.3 },
  { ticker: 'MWG', name: 'Mobile World Inv.', nameVi: 'Đầu tư Thế Giới Di Động', exchange: 'HOSE', sector: 'Retail', sectorVi: 'Bán lẻ', netB: 61.5, volK: 940, time: '14:44:52', buyB: 154.0, sellB: 92.5 },
  { ticker: 'TCB', name: 'Techcombank', nameVi: 'Ngân hàng Kỹ Thương (TCB)', exchange: 'HOSE', sector: 'Banking', sectorVi: 'Ngân hàng', netB: 52.1, volK: 2190, time: '14:44:41', buyB: 146.7, sellB: 94.6 },
  { ticker: 'SSI', name: 'SSI Securities', nameVi: 'Chứng khoán SSI', exchange: 'HOSE', sector: 'Financials', sectorVi: 'Chứng khoán', netB: -48.9, volK: 1420, time: '14:44:45', buyB: 78.1, sellB: 127.0 },
  { ticker: 'VNM', name: 'Vinamilk', nameVi: 'Sữa Việt Nam (Vinamilk)', exchange: 'HOSE', sector: 'Consumer', sectorVi: 'Tiêu dùng', netB: 38.4, volK: 615, time: '14:44:39', buyB: 112.4, sellB: 74.0 },
  { ticker: 'ACB', name: 'Asia Commercial Bank', nameVi: 'Ngân hàng Á Châu (ACB)', exchange: 'HOSE', sector: 'Banking', sectorVi: 'Ngân hàng', netB: 29.8, volK: 1340, time: '14:44:37', buyB: 94.2, sellB: 64.4 },
  { ticker: 'PVS', name: 'PTSC Technical', nameVi: 'Dịch vụ Kỹ thuật Dầu khí (PTSC)', exchange: 'HNX', sector: 'Oil & Gas', sectorVi: 'Dầu khí', netB: -19.4, volK: 510, time: '14:44:36', buyB: 32.8, sellB: 52.2 },
];

export interface OrderBookQuote {
  ticker: string;
  bidVolK: number;
  bidPrice: number;
  askPrice: number;
  askVolK: number;
  imbalancePct: number;
}

export interface OrderBookLevel {
  level: number;
  bidVolK: number;
  bidPrice: number;
  askPrice: number;
  askVolK: number;
}

export const FOREIGN_ORDER_BOOK: OrderBookQuote[] = [
  { ticker: 'FPT', bidVolK: 185.4, bidPrice: 141.6, askPrice: 141.8, askVolK: 72.0, imbalancePct: 72.0 },
  { ticker: 'VCB', bidVolK: 142.0, bidPrice: 94.5, askPrice: 94.6, askVolK: 68.5, imbalancePct: 67.5 },
  { ticker: 'VHM', bidVolK: 112.0, bidPrice: 42.2, askPrice: 42.3, askVolK: 284.0, imbalancePct: 28.3 },
  { ticker: 'HPG', bidVolK: 420.0, bidPrice: 28.35, askPrice: 28.40, askVolK: 215.0, imbalancePct: 66.1 },
  { ticker: 'MWG', bidVolK: 96.5, bidPrice: 68.4, askPrice: 68.5, askVolK: 54.0, imbalancePct: 64.1 },
  { ticker: 'TCB', bidVolK: 318.2, bidPrice: 24.45, askPrice: 24.50, askVolK: 145.6, imbalancePct: 68.6 },
  { ticker: 'SSI', bidVolK: 88.0, bidPrice: 26.75, askPrice: 26.80, askVolK: 192.0, imbalancePct: 31.4 },
  { ticker: 'VNM', bidVolK: 84.5, bidPrice: 65.8, askPrice: 65.9, askVolK: 49.2, imbalancePct: 63.2 },
  { ticker: 'ACB', bidVolK: 215.0, bidPrice: 25.30, askPrice: 25.35, askVolK: 118.4, imbalancePct: 64.5 },
  { ticker: 'PVS', bidVolK: 64.0, bidPrice: 38.4, askPrice: 38.5, askVolK: 108.5, imbalancePct: 37.1 },
];

export function getTickerOrderBookDepth(ticker: string): OrderBookLevel[] {
  const quote = FOREIGN_ORDER_BOOK.find((q) => q.ticker === ticker);
  const profile = getOrCreateStockProfile(ticker);
  const baseBid = quote?.bidPrice ?? Number((profile.price - 0.1).toFixed(2));
  const baseAsk = quote?.askPrice ?? Number(profile.price.toFixed(2));
  const baseBidVol = quote?.bidVolK ?? 95.0;
  const baseAskVol = quote?.askVolK ?? 82.0;
  const tick = baseBid >= 50 ? 0.1 : 0.05;

  return [1, 2, 3].map((lvl) => {
    const step = (lvl - 1) * tick;
    const bidMultiplier = lvl === 1 ? 1 : lvl === 2 ? 1.38 : 1.72;
    const askMultiplier = lvl === 1 ? 1 : lvl === 2 ? 1.29 : 1.64;
    return {
      level: lvl,
      bidVolK: Number((baseBidVol * bidMultiplier).toFixed(1)),
      bidPrice: Number((baseBid - step).toFixed(2)),
      askPrice: Number((baseAsk + step).toFixed(2)),
      askVolK: Number((baseAskVol * askMultiplier).toFixed(1)),
    };
  });
}

export const MARKET_PULSE_SESSIONS: DailyMarketSession[] = (() => {
  const tradingDates: string[] = [];
  const start = new Date(2025, 0, 2);
  const end = new Date(2026, 10, 27);
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const day = d.getDay();
    if (day === 0 || day === 6) continue;
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    tradingDates.push(`${yyyy}-${mm}-${dd}`);
  }

  const rows: DailyMarketSession[] = [];
  const total = tradingDates.length;
  let cum = 0;
  let vni = 1236.5;
  let fx = 25180;

  for (let i = 0; i < total; i++) {
    const isLast = i === total - 1;
    const wave =
      Math.sin(i * 0.28) * 260 +
      Math.cos(i * 0.71) * 155 +
      Math.sin(i * 0.09) * 120;
    const regimeBias = i > total - 15 ? 95 : i > total - 60 ? -25 : 15;
    const hoseNetB = isLast ? 412.8 : Number((wave + regimeBias).toFixed(1));
    const hnxNetB = isLast ? -24.1 : Number((Math.sin(i * 0.63) * 34).toFixed(1));
    const upcomNetB = isLast ? 14.6 : Number((Math.cos(i * 0.52) * 19).toFixed(1));
    cum = Number((cum + hoseNetB + hnxNetB + upcomNetB).toFixed(1));
    vni = Number(
      Math.max(1150, Math.min(1390, vni + hoseNetB * 0.011 + Math.sin(i * 0.45) * 2.6)).toFixed(2)
    );
    fx = Math.round(Math.max(24850, Math.min(25620, fx - hoseNetB * 0.025 + Math.cos(i * 0.31) * 9)));
    const vn10y = Number(
      Math.max(2.55, Math.min(3.05, 2.78 - hoseNetB * 0.0001 + Math.sin(i * 0.22) * 0.04)).toFixed(2)
    );

    rows.push({
      date: tradingDates[i],
      vnIndex: vni,
      hoseNetB,
      hnxNetB,
      upcomNetB,
      cumNetB: cum,
      fxRate: fx,
      vn10y,
    });
  }
  return rows;
})();

export interface SectorFlowSummaryItem {
  sector: string;
  sectorVi: string;
  netB: number;
  buyB: number;
  sellB: number;
  sharePct: number;
  leadTicker: string;
  exchangeMix: { HOSE: number; HNX: number; UPCoM: number };
}

export const SECTOR_FLOW_SUMMARY: SectorFlowSummaryItem[] = [
  { sector: 'ICB · Banking', sectorVi: 'ICB · Ngân hàng', netB: 154.9, buyB: 618.4, sellB: 463.5, sharePct: 38.4, leadTicker: 'VCB', exchangeMix: { HOSE: 0.94, HNX: 0.04, UPCoM: 0.02 } },
  { sector: 'ICB · Real Estate', sectorVi: 'ICB · Bất động sản', netB: -98.2, buyB: 218.5, sellB: 316.7, sharePct: -24.4, leadTicker: 'VHM', exchangeMix: { HOSE: 0.88, HNX: 0.09, UPCoM: 0.03 } },
  { sector: 'ICB · Technology', sectorVi: 'ICB · Công nghệ', netB: 168.4, buyB: 342.1, sellB: 173.7, sharePct: 41.8, leadTicker: 'FPT', exchangeMix: { HOSE: 0.92, HNX: 0.03, UPCoM: 0.05 } },
  { sector: 'ICB · Materials', sectorVi: 'ICB · Thép & Vật liệu', netB: 92.6, buyB: 289.0, sellB: 196.4, sharePct: 23.0, leadTicker: 'HPG', exchangeMix: { HOSE: 0.86, HNX: 0.09, UPCoM: 0.05 } },
  { sector: 'ICB · Financials', sectorVi: 'ICB · Dịch vụ tài chính', netB: -31.5, buyB: 168.4, sellB: 199.9, sharePct: -7.8, leadTicker: 'SSI', exchangeMix: { HOSE: 0.78, HNX: 0.19, UPCoM: 0.03 } },
  { sector: 'ICB · Retail', sectorVi: 'ICB · Bán lẻ', netB: 74.2, buyB: 210.5, sellB: 136.3, sharePct: 18.4, leadTicker: 'MWG', exchangeMix: { HOSE: 0.91, HNX: 0.05, UPCoM: 0.04 } },
  { sector: 'ICB · Food & Beverage', sectorVi: 'ICB · Thực phẩm & Đồ uống', netB: 46.8, buyB: 164.2, sellB: 117.4, sharePct: 11.6, leadTicker: 'VNM', exchangeMix: { HOSE: 0.89, HNX: 0.04, UPCoM: 0.07 } },
  { sector: 'ICB · Oil & Gas', sectorVi: 'ICB · Dầu khí', netB: -16.8, buyB: 94.2, sellB: 111.0, sharePct: -4.2, leadTicker: 'PVS', exchangeMix: { HOSE: 0.34, HNX: 0.44, UPCoM: 0.22 } },
  { sector: 'ICB · Chemicals', sectorVi: 'ICB · Hóa chất & Phân bón', netB: 51.4, buyB: 124.6, sellB: 73.2, sharePct: 12.8, leadTicker: 'DGC', exchangeMix: { HOSE: 0.82, HNX: 0.08, UPCoM: 0.10 } },
  { sector: 'ICB · Utilities', sectorVi: 'ICB · Tiện ích & Điện', netB: 28.5, buyB: 98.4, sellB: 69.9, sharePct: 7.1, leadTicker: 'GAS', exchangeMix: { HOSE: 0.85, HNX: 0.07, UPCoM: 0.08 } },
  { sector: 'ICB · Industrial Parks', sectorVi: 'ICB · BĐS Khu công nghiệp', netB: 34.2, buyB: 88.6, sellB: 54.4, sharePct: 8.5, leadTicker: 'KBC', exchangeMix: { HOSE: 0.76, HNX: 0.14, UPCoM: 0.10 } },
  { sector: 'ICB · Seaports & Logistics', sectorVi: 'ICB · Cảng biển & Logistics', netB: 22.9, buyB: 76.5, sellB: 53.6, sharePct: 5.7, leadTicker: 'REE', exchangeMix: { HOSE: 0.79, HNX: 0.11, UPCoM: 0.10 } },
];

function buildSessions(basePrice: number, drift: number, flowBias: number) {
  const sessions = [];
  let price = basePrice;
  let cumFlow = 0;
  for (let i = 0; i < 15; i++) {
    const d = new Date(2026, 10, 27);
    d.setDate(d.getDate() - (14 - i));
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const netB = Number((flowBias + Math.sin(i * 0.9) * Math.abs(flowBias) * 0.8 + (i === 14 ? flowBias * 0.35 : 0)).toFixed(1));
    const buyB = Number((Math.max(25, Math.abs(netB) * 1.8 + 42)).toFixed(1));
    const sellB = Number((buyB - netB).toFixed(1));
    cumFlow = Number((cumFlow + netB).toFixed(1));
    price = Number((price * (1 + (drift + netB * 0.00018))).toFixed(2));
    const volK = Math.round(620 + Math.abs(netB) * 14 + Math.cos(i) * 180);
    sessions.push({ date, price, buyB, sellB, netB, cumFlowB: cumFlow, volK });
  }
  return sessions;
}

export const STOCK_PROFILES: Record<string, StockProfile> = {
  FPT: {
    ticker: 'FPT',
    name: 'FPT Corporation',
    nameVi: 'CTCP FPT',
    exchange: 'HOSE',
    sector: 'ICB · Technology',
    sectorVi: 'ICB · Công nghệ',
    price: 141.8,
    changePct: 2.31,
    folMaxPct: 49.0,
    folCurrentPct: 48.62,
    net20DB: 1284.5,
    lag0Beta: 0.452,
    lag1Beta: 0.214,
    grangerFlowToRetP: 0.0012,
    grangerRetToFlowP: 0.1480,
    r2: 0.208,
    sessions: buildSessions(132.4, 0.003, 96.4),
  },
  VCB: {
    ticker: 'VCB',
    name: 'Bank for Foreign Trade of Vietnam',
    nameVi: 'Ngân hàng TMCP Ngoại thương (Vietcombank)',
    exchange: 'HOSE',
    sector: 'ICB · Banking',
    sectorVi: 'ICB · Ngân hàng',
    price: 94.6,
    changePct: 1.18,
    folMaxPct: 30.0,
    folCurrentPct: 23.45,
    net20DB: 812.0,
    lag0Beta: 0.386,
    lag1Beta: 0.165,
    grangerFlowToRetP: 0.0048,
    grangerRetToFlowP: 0.2110,
    r2: 0.152,
    sessions: buildSessions(91.2, 0.0015, 68.2),
  },
  VHM: {
    ticker: 'VHM',
    name: 'Vinhomes JSC',
    nameVi: 'CTCP Vinhomes',
    exchange: 'HOSE',
    sector: 'ICB · Real Estate',
    sectorVi: 'ICB · Bất động sản',
    price: 42.3,
    changePct: -1.40,
    folMaxPct: 50.0,
    folCurrentPct: 14.18,
    net20DB: -942.6,
    lag0Beta: 0.244,
    lag1Beta: -0.048,
    grangerFlowToRetP: 0.1820,
    grangerRetToFlowP: 0.0412,
    r2: 0.061,
    sessions: buildSessions(44.8, -0.002, -62.5),
  },
  HPG: {
    ticker: 'HPG',
    name: 'Hoa Phat Group',
    nameVi: 'CTCP Tập đoàn Hòa Phát',
    exchange: 'HOSE',
    sector: 'ICB · Materials',
    sectorVi: 'ICB · Tài nguyên cơ bản',
    price: 28.4,
    changePct: 1.79,
    folMaxPct: 49.0,
    folCurrentPct: 24.80,
    net20DB: 624.8,
    lag0Beta: 0.362,
    lag1Beta: 0.148,
    grangerFlowToRetP: 0.0064,
    grangerRetToFlowP: 0.1940,
    r2: 0.138,
    sessions: buildSessions(26.9, 0.0022, 54.1),
  },
  MWG: {
    ticker: 'MWG',
    name: 'Mobile World Investment Corp.',
    nameVi: 'CTCP Đầu tư Thế Giới Di Động',
    exchange: 'HOSE',
    sector: 'ICB · Retail',
    sectorVi: 'ICB · Bán lẻ',
    price: 68.5,
    changePct: 1.48,
    folMaxPct: 49.0,
    folCurrentPct: 47.12,
    net20DB: 518.3,
    lag0Beta: 0.394,
    lag1Beta: 0.172,
    grangerFlowToRetP: 0.0039,
    grangerRetToFlowP: 0.2410,
    r2: 0.161,
    sessions: buildSessions(64.5, 0.0025, 43.2),
  },
  SSI: {
    ticker: 'SSI',
    name: 'SSI Securities Corporation',
    nameVi: 'CTCP Chứng khoán SSI',
    exchange: 'HOSE',
    sector: 'ICB · Financials',
    sectorVi: 'ICB · Dịch vụ tài chính',
    price: 26.8,
    changePct: -0.92,
    folMaxPct: 100.0,
    folCurrentPct: 41.35,
    net20DB: -384.2,
    lag0Beta: 0.312,
    lag1Beta: 0.088,
    grangerFlowToRetP: 0.0320,
    grangerRetToFlowP: 0.0880,
    r2: 0.098,
    sessions: buildSessions(28.1, -0.0014, -31.8),
  },
  TCB: {
    ticker: 'TCB',
    name: 'Techcombank',
    nameVi: 'Ngân hàng TMCP Kỹ thương (Techcombank)',
    exchange: 'HOSE',
    sector: 'ICB · Banking',
    sectorVi: 'ICB · Ngân hàng',
    price: 24.9,
    changePct: 1.22,
    folMaxPct: 22.5,
    folCurrentPct: 22.18,
    net20DB: 446.1,
    lag0Beta: 0.355,
    lag1Beta: 0.140,
    grangerFlowToRetP: 0.0091,
    grangerRetToFlowP: 0.2850,
    r2: 0.132,
    sessions: buildSessions(23.7, 0.0018, 38.4),
  },
  PVS: {
    ticker: 'PVS',
    name: 'PetroVietnam Technical Services',
    nameVi: 'Tổng CTCP Dịch vụ Kỹ thuật Dầu khí (PTSC)',
    exchange: 'HNX',
    sector: 'ICB · Oil & Gas',
    sectorVi: 'ICB · Dầu khí',
    price: 38.2,
    changePct: -0.78,
    folMaxPct: 49.0,
    folCurrentPct: 21.40,
    net20DB: -148.5,
    lag0Beta: 0.184,
    lag1Beta: 0.074,
    grangerFlowToRetP: 0.0940,
    grangerRetToFlowP: 0.3120,
    r2: 0.042,
    sessions: buildSessions(39.4, -0.001, -13.6),
  },
  VNM: {
    ticker: 'VNM',
    name: 'Vietnam Dairy Products JSC',
    nameVi: 'CTCP Sữa Việt Nam (Vinamilk)',
    exchange: 'HOSE',
    sector: 'ICB · Consumer',
    sectorVi: 'ICB · Hàng tiêu dùng',
    price: 67.4,
    changePct: 0.90,
    folMaxPct: 100.0,
    folCurrentPct: 51.84,
    net20DB: 342.8,
    lag0Beta: 0.318,
    lag1Beta: 0.124,
    grangerFlowToRetP: 0.0145,
    grangerRetToFlowP: 0.2760,
    r2: 0.114,
    sessions: buildSessions(65.2, 0.0012, 28.4),
  },
  ACB: {
    ticker: 'ACB',
    name: 'Asia Commercial Joint Stock Bank',
    nameVi: 'Ngân hàng TMCP Á Châu (ACB)',
    exchange: 'HOSE',
    sector: 'ICB · Banking',
    sectorVi: 'ICB · Ngân hàng',
    price: 25.6,
    changePct: 1.59,
    folMaxPct: 30.0,
    folCurrentPct: 29.94,
    net20DB: 286.4,
    lag0Beta: 0.342,
    lag1Beta: 0.138,
    grangerFlowToRetP: 0.0112,
    grangerRetToFlowP: 0.2980,
    r2: 0.126,
    sessions: buildSessions(24.5, 0.0016, 24.2),
  },
};

export function formatSigned(val: number, decimals = 2): string {
  const fixed = Math.abs(val).toFixed(decimals);
  if (val > 0) return `+${fixed}`;
  if (val < 0) return `-${fixed}`;
  return fixed;
}

export type TopNTier = 10 | 20 | 50 | 100;

export interface TopNCohortData {
  tier: TopNTier;
  label: string;
  avgDailyNetB: number;
  cum15DB: number;
  marketSharePct: number;
  avgFolUsedPct: number;
  sessions: {
    date: string;
    netB: number;
    cumFlowB: number;
    breadthPosPct: number;
  }[];
}

function buildCohortSessions(scale: number, phase: number, drift: number) {
  const sessions = [];
  let cum = 0;
  for (let i = 0; i < 15; i++) {
    const d = new Date(2026, 10, 27);
    d.setDate(d.getDate() - (14 - i));
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const netB = Number((drift + Math.sin(i * 0.7 + phase) * scale * 0.65 + (i === 14 ? drift * 0.4 : 0)).toFixed(1));
    cum = Number((cum + netB).toFixed(1));
    const breadthPosPct = Number(Math.min(92, Math.max(24, 54 + netB / Math.max(10, scale) * 18)).toFixed(1));
    sessions.push({ date, netB, cumFlowB: cum, breadthPosPct });
  }
  return sessions;
}

export const TOP_N_COHORTS: Record<TopNTier, TopNCohortData> = {
  10: {
    tier: 10,
    label: 'Top 10',
    avgDailyNetB: 268.4,
    cum15DB: 4026.0,
    marketSharePct: 66.5,
    avgFolUsedPct: 78.4,
    sessions: buildCohortSessions(140, 0.1, 245),
  },
  20: {
    tier: 20,
    label: 'Top 20',
    avgDailyNetB: 324.8,
    cum15DB: 4872.0,
    marketSharePct: 80.5,
    avgFolUsedPct: 68.2,
    sessions: buildCohortSessions(175, 0.25, 298),
  },
  50: {
    tier: 50,
    label: 'Top 50',
    avgDailyNetB: 378.2,
    cum15DB: 5673.0,
    marketSharePct: 93.8,
    avgFolUsedPct: 54.6,
    sessions: buildCohortSessions(210, 0.4, 344),
  },
  100: {
    tier: 100,
    label: 'Top 100',
    avgDailyNetB: 401.6,
    cum15DB: 6024.0,
    marketSharePct: 99.6,
    avgFolUsedPct: 43.1,
    sessions: buildCohortSessions(230, 0.55, 362),
  },
};

export const EXTRA_VN_TICKERS: {
  ticker: string;
  name: string;
  nameVi: string;
  exchange: 'HOSE' | 'HNX' | 'UPCoM';
  sector: string;
  sectorVi: string;
  basePrice: number;
}[] = [
  { ticker: 'VIC', name: 'Vingroup JSC', nameVi: 'Tập đoàn Vingroup', exchange: 'HOSE', sector: 'ICB · Real Estate', sectorVi: 'ICB · Bất động sản', basePrice: 41.2 },
  { ticker: 'MSN', name: 'Masan Group Corp.', nameVi: 'CTCP Tập đoàn Masan', exchange: 'HOSE', sector: 'ICB · Consumer', sectorVi: 'ICB · Hàng tiêu dùng', basePrice: 74.6 },
  { ticker: 'CTG', name: 'VietinBank', nameVi: 'Ngân hàng TMCP Công Thương (VietinBank)', exchange: 'HOSE', sector: 'ICB · Banking', sectorVi: 'ICB · Ngân hàng', basePrice: 36.8 },
  { ticker: 'BID', name: 'BIDV Bank', nameVi: 'Ngân hàng TMCP Đầu tư & Phát triển (BIDV)', exchange: 'HOSE', sector: 'ICB · Banking', sectorVi: 'ICB · Ngân hàng', basePrice: 47.5 },
  { ticker: 'MBB', name: 'MB Bank', nameVi: 'Ngân hàng TMCP Quân Đội (MB)', exchange: 'HOSE', sector: 'ICB · Banking', sectorVi: 'ICB · Ngân hàng', basePrice: 25.4 },
  { ticker: 'VPB', name: 'VPBank', nameVi: 'Ngân hàng TMCP Việt Nam Thịnh Vượng (VPBank)', exchange: 'HOSE', sector: 'ICB · Banking', sectorVi: 'ICB · Ngân hàng', basePrice: 19.6 },
  { ticker: 'STB', name: 'Sacombank', nameVi: 'Ngân hàng TMCP Sài Gòn Thương Tín (Sacombank)', exchange: 'HOSE', sector: 'ICB · Banking', sectorVi: 'ICB · Ngân hàng', basePrice: 33.4 },
  { ticker: 'GAS', name: 'PV Gas', nameVi: 'Tổng Công ty Khí Việt Nam (PV Gas)', exchange: 'HOSE', sector: 'ICB · Utilities', sectorVi: 'ICB · Tiện ích', basePrice: 71.8 },
  { ticker: 'SAB', name: 'Sabeco', nameVi: 'Tổng CTCP Bia - Rượu - NGK Sài Gòn (Sabeco)', exchange: 'HOSE', sector: 'ICB · Consumer', sectorVi: 'ICB · Hàng tiêu dùng', basePrice: 56.2 },
  { ticker: 'PNJ', name: 'Phu Nhuan Jewelry', nameVi: 'CTCP Vàng bạc Đá quý Phú Nhuận (PNJ)', exchange: 'HOSE', sector: 'ICB · Retail', sectorVi: 'ICB · Bán lẻ', basePrice: 96.4 },
  { ticker: 'DGC', name: 'Duc Giang Chemicals', nameVi: 'CTCP Tập đoàn Hóa chất Đức Giang', exchange: 'HOSE', sector: 'ICB · Materials', sectorVi: 'ICB · Hóa chất & Vật liệu', basePrice: 112.5 },
  { ticker: 'REE', name: 'REE Corporation', nameVi: 'CTCP Cơ Điện Lạnh (REE)', exchange: 'HOSE', sector: 'ICB · Utilities', sectorVi: 'ICB · Tiện ích', basePrice: 66.0 },
  { ticker: 'VCI', name: 'Vietcap Securities', nameVi: 'CTCP Chứng khoán Vietcap', exchange: 'HOSE', sector: 'ICB · Financials', sectorVi: 'ICB · Dịch vụ tài chính', basePrice: 35.2 },
  { ticker: 'HCM', name: 'HSC Securities', nameVi: 'CTCP Chứng khoán TP.HCM (HSC)', exchange: 'HOSE', sector: 'ICB · Financials', sectorVi: 'ICB · Dịch vụ tài chính', basePrice: 29.1 },
  { ticker: 'SHS', name: 'SHS Securities', nameVi: 'CTCP Chứng khoán Sài Gòn - Hà Nội (SHS)', exchange: 'HNX', sector: 'ICB · Financials', sectorVi: 'ICB · Dịch vụ tài chính', basePrice: 14.8 },
  { ticker: 'BSR', name: 'Binh Son Refining', nameVi: 'CTCP Lọc hóa dầu Bình Sơn', exchange: 'UPCoM', sector: 'ICB · Oil & Gas', sectorVi: 'ICB · Dầu khí', basePrice: 21.4 },
  { ticker: 'GVR', name: 'Vietnam Rubber Group', nameVi: 'Tập đoàn Công nghiệp Cao su Việt Nam', exchange: 'HOSE', sector: 'ICB · Materials', sectorVi: 'ICB · Tài nguyên cơ bản', basePrice: 32.6 },
  { ticker: 'KBC', name: 'Kinh Bac City Dev.', nameVi: 'Tổng Công ty Phát triển Đô thị Kinh Bắc', exchange: 'HOSE', sector: 'ICB · Real Estate', sectorVi: 'ICB · Bất động sản', basePrice: 28.9 },
];

export function getAllAvailableTickers(): string[] {
  const set = new Set<string>([
    ...Object.keys(STOCK_PROFILES),
    ...EXTRA_VN_TICKERS.map((e) => e.ticker),
  ]);
  return Array.from(set);
}

export function getOrCreateStockProfile(rawTicker: string): StockProfile {
  const ticker = rawTicker.trim().toUpperCase();
  if (STOCK_PROFILES[ticker]) return STOCK_PROFILES[ticker];

  const known = EXTRA_VN_TICKERS.find((e) => e.ticker === ticker);
  let hash = 0;
  for (let i = 0; i < ticker.length; i++) {
    hash = (hash * 31 + ticker.charCodeAt(i)) % 10000;
  }

  const basePrice = known?.basePrice ?? Number((18 + (hash % 95) * 0.85).toFixed(1));
  const flowBias = Number((((hash % 130) - 45) * 0.75).toFixed(1));
  const drift = flowBias >= 0 ? 0.0014 : -0.0011;
  const sessions = buildSessions(basePrice, drift, flowBias);
  const net20DB = Number((flowBias * 14.2).toFixed(1));
  const folMaxPct = 49.0;
  const folCurrentPct = Number((12 + (hash % 36)).toFixed(2));
  const lag0Beta = Number((0.18 + (hash % 24) * 0.01).toFixed(3));
  const lag1Beta = Number((lag0Beta * 0.42).toFixed(3));

  return {
    ticker,
    name: known?.name ?? `${ticker} Vietnam Corp.`,
    nameVi: known?.nameVi ?? `CTCP ${ticker} Việt Nam`,
    exchange: known?.exchange ?? 'HOSE',
    sector: known?.sector ?? 'ICB · Industrials',
    sectorVi: known?.sectorVi ?? 'ICB · Công nghiệp',
    price: sessions[sessions.length - 1].price,
    changePct: Number(((flowBias >= 0 ? 0.8 : -0.6) + (hash % 15) * 0.1).toFixed(2)),
    folMaxPct,
    folCurrentPct,
    net20DB,
    lag0Beta,
    lag1Beta,
    grangerFlowToRetP: Number((0.004 + (hash % 12) * 0.008).toFixed(4)),
    grangerRetToFlowP: Number((0.12 + (hash % 15) * 0.012).toFixed(4)),
    r2: Number((0.06 + (hash % 14) * 0.009).toFixed(3)),
    sessions,
  };
}

export interface StockRecommendation {
  actionLabel: string;
  rationale: string;
  tone: 'inflow' | 'neutral' | 'outflow';
}

export function getStockRecommendation(profile: StockProfile, lang: 'vi' | 'en'): StockRecommendation {
  const folRemaining = Math.max(0, profile.folMaxPct - profile.folCurrentPct);

  if (profile.net20DB >= 350 && profile.grangerFlowToRetP < 0.05) {
    if (folRemaining < 1.0) {
      return {
        tone: 'inflow',
        actionLabel: lang === 'vi' ? 'Nắm giữ / Tích lũy' : 'Hold / Accumulate',
        rationale:
          lang === 'vi'
            ? `Cầu ngoại 20P mạnh (+${profile.net20DB.toFixed(0)} tỷ), room còn ${folRemaining.toFixed(2)}%`
            : `Strong 20D inflow (+${profile.net20DB.toFixed(0)}B), FOL room ${folRemaining.toFixed(2)}%`,
      };
    }
    return {
      tone: 'inflow',
      actionLabel: lang === 'vi' ? 'Tích lũy theo dòng ngoại' : 'Accumulate',
      rationale:
        lang === 'vi'
          ? `Mua ròng 20P tích cực (β=${formatSigned(profile.lag0Beta, 2)}, p=${profile.grangerFlowToRetP.toFixed(3)})`
          : `Sustained 20D inflow (β=${formatSigned(profile.lag0Beta, 2)}, p=${profile.grangerFlowToRetP.toFixed(3)})`,
    };
  }

  if (profile.net20DB <= -200) {
    return {
      tone: 'outflow',
      actionLabel: lang === 'vi' ? 'Thận trọng / Giảm tỷ trọng' : 'Caution / Reduce',
      rationale:
        lang === 'vi'
          ? `Áp lực bán ròng 20P (${profile.net20DB.toFixed(0)} tỷ), động lượng suy yếu`
          : `Persistent 20D outflow (${profile.net20DB.toFixed(0)}B), soft momentum`,
    };
  }

  return {
    tone: 'neutral',
    actionLabel: lang === 'vi' ? 'Theo dõi / Trung lập' : 'Watch / Neutral',
    rationale:
      lang === 'vi'
        ? `Dòng tiền ngoại cân bằng 20P (${formatSigned(profile.net20DB, 0)} tỷ), chờ tín hiệu rõ hơn`
        : `Balanced 20D flow (${formatSigned(profile.net20DB, 0)}B), await clearer catalyst`,
  };
}

export interface SuggestedSector {
  id: string;
  labelEn: string;
  labelVi: string;
}

export const SUGGESTED_SECTORS: SuggestedSector[] = [
  { id: 'ICB · Banking', labelEn: 'Banking', labelVi: 'Ngân hàng' },
  { id: 'ICB · Technology', labelEn: 'Technology', labelVi: 'Công nghệ' },
  { id: 'ICB · Real Estate', labelEn: 'Real Estate', labelVi: 'Bất động sản' },
  { id: 'ICB · Materials', labelEn: 'Materials & Steel', labelVi: 'Thép & Vật liệu' },
  { id: 'ICB · Retail', labelEn: 'Retail', labelVi: 'Bán lẻ' },
  { id: 'ICB · Financials', labelEn: 'Financial Services', labelVi: 'Dịch vụ tài chính' },
  { id: 'ICB · Oil & Gas', labelEn: 'Oil & Gas', labelVi: 'Dầu khí' },
  { id: 'ICB · Seaports & Logistics', labelEn: 'Seaports & Logistics', labelVi: 'Cảng biển & Logistics' },
  { id: 'ICB · Utilities', labelEn: 'Utilities & Power', labelVi: 'Tiện ích & Điện' },
  { id: 'ICB · Food & Beverage', labelEn: 'Food & Beverage', labelVi: 'Thực phẩm & Đồ uống' },
  { id: 'ICB · Industrial Parks', labelEn: 'Industrial Parks', labelVi: 'BĐS Khu công nghiệp' },
  { id: 'ICB · Construction', labelEn: 'Construction & Infra', labelVi: 'Xây dựng & Hạ tầng' },
  { id: 'ICB · Chemicals', labelEn: 'Chemicals & Fertilizer', labelVi: 'Hóa chất & Phân bón' },
  { id: 'ICB · Insurance', labelEn: 'Insurance', labelVi: 'Bảo hiểm' },
  { id: 'ICB · Healthcare', labelEn: 'Healthcare & Pharma', labelVi: 'Dược phẩm & Y tế' },
  { id: 'ICB · Seafood', labelEn: 'Seafood', labelVi: 'Thủy sản' },
  { id: 'ICB · Aviation', labelEn: 'Aviation', labelVi: 'Hàng không' },
  { id: 'ICB · Textiles', labelEn: 'Textiles & Apparel', labelVi: 'Dệt may' },
];

export function normalizeSectorText(raw: string): string {
  return raw
    .trim()
    .replace(/^icb\s*[·:\-]\s*/i, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function getOrCreateSectorRegression(
  rawInput: string,
  periodId: SamplePeriodId
): RegressionRow {
  const cleanedRaw = rawInput.trim().replace(/\s+/g, ' ');
  const stripped = cleanedRaw.replace(/^icb\s*[·:\-]\s*/i, '').trim();
  const norm = normalizeSectorText(cleanedRaw);
  const datasetRows = SAMPLE_DATASETS[periodId].regressions.filter(
    (r) => r.category === 'sector'
  );

  // 1. Match preset rows in current dataset
  const presetMatch = datasetRows.find((r) => {
    const candidates = [
      r.id,
      r.scope,
      r.scopeVi ?? '',
      r.scope.replace(/^ICB\s*·\s*/i, ''),
      (r.scopeVi ?? '').replace(/^ICB\s*·\s*/i, ''),
    ];
    return candidates.some((c) => normalizeSectorText(c) === norm);
  });
  if (presetMatch) return presetMatch;

  // 2. Match suggested sector catalog
  const suggestedMatch = SUGGESTED_SECTORS.find(
    (s) =>
      normalizeSectorText(s.id) === norm ||
      normalizeSectorText(s.labelEn) === norm ||
      normalizeSectorText(s.labelVi) === norm
  );

  const displayName = stripped || 'Custom';
  const id = suggestedMatch ? suggestedMatch.id : `ICB · ${displayName}`;
  const scope = suggestedMatch ? `ICB · ${suggestedMatch.labelEn}` : id;
  const scopeVi = suggestedMatch ? `ICB · ${suggestedMatch.labelVi}` : id;

  // 3. Deterministic hash across sector + period for reproducible econometric metrics
  const seedKey = `${id}|${periodId}`;
  let hash = 2166136261;
  for (let i = 0; i < seedKey.length; i += 1) {
    hash ^= seedKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const u = (offset: number) => {
    const x = Math.sin((hash >>> 0) + offset * 97.13) * 10000;
    return x - Math.floor(x);
  };

  const periodBoost = periodId === '2024-2026' ? 0.045 : periodId === '2020-2026' ? 0.015 : -0.025;
  const lag0Beta = Number((0.15 + u(1) * 0.31 + periodBoost).toFixed(3));
  const lag1Beta = Number((-0.03 + u(2) * 0.22 + periodBoost * 0.5).toFixed(3));
  const lag2Beta = Number((-0.04 + u(3) * 0.12).toFixed(3));
  const lag3Beta = Number((-0.07 + u(4) * 0.11).toFixed(3));
  const lag4Beta = Number((-0.04 + u(5) * 0.07).toFixed(3));
  const lag5Beta = Number((-0.03 + u(6) * 0.05).toFixed(3));

  const seLag0 = Number((0.052 + u(7) * 0.034).toFixed(3));
  const seLag1 = Number((0.043 + u(8) * 0.026).toFixed(3));
  const seRest = Number((0.045 + u(9) * 0.024).toFixed(3));

  const tStat = Math.abs(lag0Beta) / Math.max(0.03, seLag0);
  const hacP =
    tStat > 4.2
      ? Number((0.0004 + u(10) * 0.003).toFixed(4))
      : tStat > 2.6
      ? Number((0.006 + u(10) * 0.032).toFixed(4))
      : Number((0.055 + u(10) * 0.22).toFixed(4));

  const adjR2 = Number(
    Math.max(0.021, Math.min(0.245, lag0Beta * 0.41 + u(11) * 0.04)).toFixed(3)
  );
  const cum3DayElasticity = Number((lag0Beta + lag1Beta + lag3Beta).toFixed(3));

  const makePoint = (lag: number, beta: number, se: number) => ({
    lag,
    beta,
    ciLow: Number((beta - 1.96 * se).toFixed(3)),
    ciHigh: Number((beta + 1.96 * se).toFixed(3)),
  });

  return {
    id,
    scope,
    scopeVi,
    category: 'sector',
    lag0Beta,
    lag1Beta,
    lag3Beta,
    hacP,
    adjR2,
    cum3DayElasticity,
    seLag0,
    seLag1,
    lagCurve: [
      makePoint(0, lag0Beta, seLag0),
      makePoint(1, lag1Beta, seLag1),
      makePoint(2, lag2Beta, seRest),
      makePoint(3, lag3Beta, seRest),
      makePoint(4, lag4Beta, seRest),
      makePoint(5, lag5Beta, seRest),
    ],
  };
}
