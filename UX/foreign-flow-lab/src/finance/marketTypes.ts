export type SamplePeriodId = '2024-2026' | '2022-2024' | '2020-2026';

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

export type TopNTier = 10 | 20 | 50 | 100;
