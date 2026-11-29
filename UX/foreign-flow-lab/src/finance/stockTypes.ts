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
