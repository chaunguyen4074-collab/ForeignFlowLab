import React, { useMemo, useState } from 'react';
import { Calendar, Download, Plus, Search, X } from 'lucide-react';
import { UILang, UI_COPY } from '../i18n';
import type { TopNTier } from '../../finance/marketTypes';
import type { ResearchSnapshotIdentity } from '../../data-access/contracts/research';
import { fixed, formatSigned } from '../display';
import { observedSum, type UxHistory } from '../../finance/uxHistory';
import { useResearchData } from '../hooks/useResearchData';
import { PriceForeignFlowChart } from './PriceForeignFlowChart';
import { RegimeAnalysisPanel } from './RegimeAnalysisPanel';
import { TOP_N_TIERS } from '../../finance/listedCapCohorts';
import { getRegimeFollowUp, summarizePriceFlow } from '../../finance/regimeEngine';

interface StockLabViewProps {
  lang: UILang;
  theme: 'light' | 'dark';
  selectedTicker: string;
  onSelectTicker: (ticker: string) => void;
  history: UxHistory;
  identity: ResearchSnapshotIdentity | null;
}

type AnalysisMode = 'tickers' | 'top-n';
type MultiMetricView = 'cumFlow' | 'pricePct';

function formatShortDate(iso: string, lang: UILang): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return lang === 'vi' ? `${parts[2]}/${parts[1]}/${parts[0]}` : iso;
}

const MAX_TICKERS = 5;
const LEDGER_ROW_LIMIT = 10;
const SERIES_COLORS = [
  'var(--color-inflow)',
  'var(--color-on-surface)',
  'var(--color-outflow)',
  '#0369A1',
  '#64748B',
];

const TOP_N_COLORS: Record<TopNTier, string> = {
  10: 'var(--color-inflow)',
  20: '#0369A1',
  50: 'var(--color-on-surface)',
  100: 'var(--color-outflow)',
};

export const StockLabView: React.FC<StockLabViewProps> = ({
  lang,
  theme,
  selectedTicker,
  onSelectTicker,
  history,
  identity,
}) => {
  const t = UI_COPY[lang].stockLab;
  const TRADING_DATE_BOUNDS = history.bounds;
  const getOrCreateStockProfile = history.profile;

  // Multi-ticker state (1 to 5 tickers), synced with incoming selectedTicker
  const [selectedTickers, setSelectedTickers] = useState<string[]>(() => {
    const defaults = [...new Set([selectedTicker, 'VCB', 'HPG'])].filter(ticker => history.security(ticker));
    return defaults.length ? defaults : history.tickers.slice(0, 1);
  });
  const [focusedTicker, setFocusedTicker] = useState<string>(selectedTicker || 'FPT');
  const previousTicker = React.useRef(selectedTicker);

  // Sync if user clicks a ticker from Market Pulse or Live Monitor
  React.useEffect(() => {
    if (previousTicker.current === selectedTicker) return;
    previousTicker.current = selectedTicker;
    if (!history.security(selectedTicker)) return;
    setFocusedTicker(selectedTicker);
    setSelectedTickers((prev) => {
      if (prev.includes(selectedTicker)) return prev;
      if (prev.length < MAX_TICKERS) return [...prev, selectedTicker];
      return [...prev.slice(0, MAX_TICKERS - 1), selectedTicker];
    });
    setAnalysisMode('tickers');
  }, [selectedTicker, history]);

  // Analysis Mode: custom 1-5 tickers vs Top-N Spread (10 / 20 / 50 / 100)
  const [analysisMode, setAnalysisMode] = useState<AnalysisMode>(() =>
    new URLSearchParams(window.location.search).get('mode') === 'top-n' ? 'top-n' : 'tickers');
  const [metricView, setMetricView] = useState<MultiMetricView>('cumFlow');
  const [customRange, setDateRange] = useState<{ startDate: string; endDate: string } | null>(null);
  const [fullRange, setFullRange] = useState(false);
  const dateRange = useMemo(() => customRange ?? {
    startDate: fullRange ? TRADING_DATE_BOUNDS.minDate : TRADING_DATE_BOUNDS.defaultStartDate,
    endDate: TRADING_DATE_BOUNDS.maxDate,
  }, [customRange, fullRange, TRADING_DATE_BOUNDS]);
  const topCohorts = useMemo(() => history.listedCapCohorts(dateRange.startDate, dateRange.endDate),
    [history, dateRange.startDate, dateRange.endDate]);
  const [ledgerScope, setLedgerScope] = useState<'all' | 'single'>('all');

  // Top-N Cohort state: active tiers shown on chart + primary highlighted tier
  const [activeTopTiers, setActiveTopTiers] = useState<TopNTier[]>([...TOP_N_TIERS]);
  const [primaryTopTier, setPrimaryTopTier] = useState<TopNTier>(10);
  const [compareTopTier, setCompareTopTier] = useState<TopNTier>(100);

  // Search / Add arbitrary ticker input
  const [query, setQuery] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const allUniverseTickers = history.tickers;

  const filteredSuggestions = useMemo(() => {
    const q = query.trim().toUpperCase();
    const matches = allUniverseTickers.filter((sym) => !q || sym.includes(q));
    return matches.slice(0, 12);
  }, [allUniverseTickers, query]);

  const addTicker = (raw: string) => {
    const sym = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!history.security(sym) || (selectedTickers.length >= MAX_TICKERS && !selectedTickers.includes(sym))) return;
    setAnalysisMode('tickers');
    setFocusedTicker(sym);
    onSelectTicker(sym);
    setSelectedTickers((prev) => {
      if (prev.includes(sym)) return prev;
      if (prev.length >= MAX_TICKERS) return prev;
      return [...prev, sym];
    });
    setQuery('');
    setShowSuggestions(false);
  };

  const removeTicker = (sym: string) => {
    setSelectedTickers((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((item) => item !== sym);
      if (focusedTicker === sym) {
        setFocusedTicker(next[0]);
        onSelectTicker(next[0]);
      }
      return next;
    });
  };

  const handleClickTopTier = (tier: TopNTier) => {
    if (analysisMode !== 'top-n') {
      setAnalysisMode('top-n');
      setPrimaryTopTier(tier);
      setCompareTopTier(tier === 100 ? 10 : 100);
      setActiveTopTiers([...TOP_N_TIERS]);
      return;
    }

    // Already in top-n mode: clicking selects primary tier and ensures it's visible
    if (primaryTopTier === tier) {
      // Toggle visibility of non-primary or keep at least 2 tiers for spread
      setActiveTopTiers((prev) => {
        if (prev.includes(tier) && prev.length > 1) {
          return prev.filter((x) => x !== tier);
        }
        return prev.includes(tier) ? prev : [...prev, tier].sort((a, b) => a - b);
      });
    } else {
      setCompareTopTier(primaryTopTier);
      setPrimaryTopTier(tier);
      setActiveTopTiers((prev) =>
        prev.includes(tier) ? prev : [...prev, tier].sort((a, b) => a - b)
      );
    }
  };

  const toggleTopTierVisibility = (tier: TopNTier) => {
    setActiveTopTiers((prev) => {
      if (prev.includes(tier)) {
        return prev.length > 1 ? prev.filter((x) => x !== tier) : prev;
      }
      return [...prev, tier].sort((a, b) => a - b);
    });
  };

  // Profiles for selected 1..5 tickers
  const activeProfiles = useMemo(
    () => selectedTickers.map((sym) => getOrCreateStockProfile(sym)),
    [selectedTickers, getOrCreateStockProfile]
  );

  const focusedProfile = useMemo(
    () => activeProfiles.find((p) => p.ticker === focusedTicker) ?? activeProfiles[0],
    [activeProfiles, focusedTicker]
  );

  // Synchronized Candlestick & Foreign Flow datasets filtered by shared calendar date range
  const activeRegimeDatasets = useMemo(
    () =>
      activeProfiles.map((prof) => {
        const sessions = history.stockSessions(prof.ticker)
          .filter(s => s.date >= dateRange.startDate && s.date <= dateRange.endDate);
        return {
          profile: prof,
          sessions,
          assessment: summarizePriceFlow(sessions),
        };
      }),
    [activeProfiles, dateRange, history]
  );

  // Derived 15 / 60 / 90-session comparison line chart series (handling null sessions cleanly)
  const lineChartData = useMemo(() => {
    const dates = activeRegimeDatasets[0]?.sessions.map((s) => s.date) ?? [];
    const commonStart = dates.findIndex((_, index) => activeRegimeDatasets.every(item => (item.sessions[index]?.close ?? 0) > 0));
    const series = activeRegimeDatasets.map(({ profile, sessions }) => {
      const base = commonStart >= 0 ? sessions[commonStart]?.close : null;
      let runningCumFlow = 0;
      const points = sessions.map((session, index) => {
        if (session.netForeignB != null) runningCumFlow += session.netForeignB;
        return {
          date: session.date,
          cumFlowB: session.netForeignB == null ? NaN : runningCumFlow,
          priceReturnPct: base && index >= commonStart && session.close != null ? (session.close / base - 1) * 100 : NaN,
          isMissing: session.isMissingSession,
        };
      });
      return { ticker: profile.ticker, points };
    });
    return { dates, series };
  }, [activeRegimeDatasets]);

  // Compute multi-ticker comparison line chart bounds across the selected 15 / 60 / 90 window
  const tickerChartBounds = useMemo(() => {
    const vals = lineChartData.series.flatMap((item) =>
      item.points.map((pt) => (metricView === 'cumFlow' ? pt.cumFlowB : pt.priceReturnPct)).filter(Number.isFinite)
    );
    const min = Math.min(0, ...vals);
    const max = Math.max(5, ...vals);
    return { min, max, span: Math.max(1, max - min) };
  }, [lineChartData, metricView]);

  // Compute Top-N cohort chart bounds
  const topNChartBounds = useMemo(() => {
    const vals = activeTopTiers.flatMap((tier) =>
      topCohorts[tier].sessions.map((s) => s.cumFlowB).filter(Number.isFinite)
    );
    const min = Math.min(0, ...vals);
    const max = Math.max(100, ...vals);
    return { min, max, span: Math.max(10, max - min) };
  }, [activeTopTiers, topCohorts]);

  const primaryCohort = topCohorts[primaryTopTier];
  const compareCohort = topCohorts[compareTopTier];
  const cohortSpread = primaryCohort.cumFlowB - compareCohort.cumFlowB;
  const cohortSpreadAvg = Number((primaryCohort.avgDailyNetB - compareCohort.avgDailyNetB).toFixed(1));
  const topChartX = (index: number) => 66 + (index / Math.max(1, primaryCohort.sessions.length - 1)) * 680;
  const topChartY = (value: number) => 210 - ((value - topNChartBounds.min) / topNChartBounds.span) * 175;

  const effectiveLedgerScope = activeProfiles.length > 1 ? ledgerScope : 'single';

  const multiLedger = useMemo(() => {
    const baseSessions = (activeProfiles[0]?.sessions ?? []).filter(row => row.date >= dateRange.startDate && row.date <= dateRange.endDate);
    let runningCum = 0;
    const profiles = activeProfiles.map(profile => ({
      ticker: profile.ticker, sessions: new Map(profile.sessions.map(row => [row.date, row])),
    }));
    const rows = baseSessions.map(s => {
      const entries = profiles.map(profile => ({ ticker: profile.ticker, row: profile.sessions.get(s.date)! }));
      const totalNetB = observedSum(entries.map(entry => entry.row.netB));
      if (Number.isFinite(totalNetB)) runningCum += totalNetB;
      return {
        date: s.date, totalNetB,
        totalBuyB: observedSum(entries.map(entry => entry.row.buyB)),
        totalSellB: observedSum(entries.map(entry => entry.row.sellB)),
        totalCumB: Number.isFinite(totalNetB) ? runningCum : NaN,
        totalVolK: observedSum(entries.map(entry => entry.row.volK)),
        perTicker: entries.map(entry => ({ ticker: entry.ticker, netB: entry.row.netB, cumFlowB: entry.row.cumFlowB })),
      };
    });
    const totals = {
      buyB: observedSum(rows.map(row => row.totalBuyB)), sellB: observedSum(rows.map(row => row.totalSellB)),
      netB: observedSum(rows.map(row => row.totalNetB)), volK: observedSum(rows.map(row => row.totalVolK)),
      perTickerNet: profiles.map(profile => observedSum(baseSessions.map(row => profile.sessions.get(row.date)!.netB))),
    };
    const focusedRows = focusedProfile.sessions.filter(row => row.date >= dateRange.startDate && row.date <= dateRange.endDate);
    const focusedTotals = {
      buyB: observedSum(focusedRows.map(row => row.buyB)), sellB: observedSum(focusedRows.map(row => row.sellB)),
      netB: observedSum(focusedRows.map(row => row.netB)), volK: observedSum(focusedRows.map(row => row.volK)),
    };

    return { rows, totals, focusedRows, focusedTotals };
  }, [activeProfiles, focusedProfile, dateRange]);

  const research = useResearchData(identity);
  const { compatibilityStatus, loadStock } = research;
  const researchTicker = focusedProfile.ticker;
  React.useEffect(() => {
    if (compatibilityStatus === 'compatible') void loadStock(researchTicker);
  }, [compatibilityStatus, loadStock, researchTicker]);
  const artifact = research.data && 'symbol' in research.data && research.data.symbol === researchTicker ? research.data : null;
  const returnAssociations = artifact?.associations
    .filter(row => row.predictor === 'net' && row.outcome === 'return')
    .sort((a, b) => a.horizon - b.horizon) ?? [];
  const latestAssociation = returnAssociations.find(row => row.horizon === 0);

  const exportCsv = () => {
    if (analysisMode === 'top-n') {
      if (!primaryCohort.sessions.length) return;
      const header = 'Date,Top10_Cum_B,Top20_Cum_B,Top50_Cum_B,Top100_Cum_B,Spread_Primary_vs_Compare_B\n';
      const csvNumber = (value: number) => Number.isFinite(value) ? value.toFixed(1) : '';
      const rows = primaryCohort.sessions
        .map((s, idx) => {
          const values = TOP_N_TIERS.map(tier => topCohorts[tier].sessions[idx].cumFlowB);
          const spread = s.cumFlowB - compareCohort.sessions[idx].cumFlowB;
          return [s.date, ...values.map(csvNumber), csvNumber(spread)].join(',');
        })
        .join('\n');
      const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `top_n_listed_cap_${primaryTopTier}_vs_${compareTopTier}_${dateRange.startDate}_${dateRange.endDate}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }

    if (effectiveLedgerScope === 'all') {
      const tickerCols = activeProfiles.map((p) => `${p.ticker}_Net_B`).join(',');
      const header = `Date,Group_Buy_B,Group_Sell_B,Group_Net_B,Group_Cum_B,${tickerCols}\n`;
      const rows = multiLedger.rows
        .map((r) => {
          const perCols = r.perTicker.map((pt) => pt.netB.toFixed(1)).join(',');
          return `${r.date},${r.totalBuyB.toFixed(1)},${r.totalSellB.toFixed(1)},${r.totalNetB.toFixed(1)},${r.totalCumB.toFixed(1)},${perCols}`;
        })
        .join('\n');
      const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `foreign_flow_ledger_${selectedTickers.join('_')}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }

    const header = `Date,${focusedProfile.ticker}_Price,${focusedProfile.ticker}_Buy_B,${focusedProfile.ticker}_Sell_B,${focusedProfile.ticker}_Net_B,${focusedProfile.ticker}_CumFlow_B,${focusedProfile.ticker}_Vol_K\n`;
    const rows = focusedProfile.sessions
      .map((s) => `${s.date},${s.price.toFixed(2)},${s.buyB.toFixed(1)},${s.sellB.toFixed(1)},${s.netB.toFixed(1)},${s.cumFlowB.toFixed(1)},${s.volK}`)
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `foreign_flow_ledger_${focusedProfile.ticker}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const lineChartDates = lineChartData.dates;
  const safeLineHoverIdx =
    hoveredIdx !== null && hoveredIdx < lineChartDates.length
      ? hoveredIdx
      : Math.max(0, lineChartDates.length - 1);
  const safeTopNHoverIdx =
    hoveredIdx !== null && hoveredIdx < primaryCohort.sessions.length
      ? hoveredIdx
      : Math.max(0, primaryCohort.sessions.length - 1);

  const handleDateRangeChange = (field: 'startDate' | 'endDate', rawVal: string) => {
    if (!rawVal) return;
    const clamped =
      rawVal < TRADING_DATE_BOUNDS.minDate
        ? TRADING_DATE_BOUNDS.minDate
        : rawVal > TRADING_DATE_BOUNDS.maxDate
        ? TRADING_DATE_BOUNDS.maxDate
        : rawVal;

    setDateRange((current) => {
      const prev = current ?? dateRange;
      if (field === 'startDate') {
        return {
          startDate: clamped,
          endDate: clamped > prev.endDate ? clamped : prev.endDate,
        };
      }
      return {
        startDate: clamped < prev.startDate ? clamped : prev.startDate,
        endDate: clamped,
      };
    });
    setHoveredIdx(null);
  };

  const resetFullDateRange = () => {
    setFullRange(true);
    setDateRange(null);
    setHoveredIdx(null);
  };

  const isFullRangeSelected =
    dateRange.startDate === TRADING_DATE_BOUNDS.minDate &&
    dateRange.endDate === TRADING_DATE_BOUNDS.maxDate;

  const renderDateRangeControl = (ariaLabel: string) => (
    <div
      role="group"
      aria-label={ariaLabel}
      className="inline-flex flex-wrap items-center gap-1.5 bg-surface-subtle px-2 py-1 rounded-sm border border-outline-variant"
    >
      <Calendar className="w-3.5 h-3.5 text-on-surface-variant shrink-0" aria-hidden="true" />
      <label className="inline-flex items-center gap-1 text-[11px] font-mono text-on-surface-variant">
        <span>{lang === 'vi' ? 'Từ' : 'From'}</span>
        <input
          type="date"
          value={dateRange.startDate}
          min={TRADING_DATE_BOUNDS.minDate}
          max={dateRange.endDate}
          onChange={(e) => handleDateRangeChange('startDate', e.target.value)}
          className={`bg-surface-card border border-outline-variant rounded-[4px] px-1.5 py-0.5 font-mono text-[11px] text-on-surface tabular-nums focus:outline-none focus:ring-1 focus:ring-inflow ${
            theme === 'dark' ? '[color-scheme:dark]' : '[color-scheme:light]'
          }`}
        />
      </label>
      <span className="text-[11px] font-mono text-on-surface-variant">→</span>
      <label className="inline-flex items-center gap-1 text-[11px] font-mono text-on-surface-variant">
        <span>{lang === 'vi' ? 'Đến' : 'To'}</span>
        <input
          type="date"
          value={dateRange.endDate}
          min={dateRange.startDate}
          max={TRADING_DATE_BOUNDS.maxDate}
          onChange={(e) => handleDateRangeChange('endDate', e.target.value)}
          className={`bg-surface-card border border-outline-variant rounded-[4px] px-1.5 py-0.5 font-mono text-[11px] text-on-surface tabular-nums focus:outline-none focus:ring-1 focus:ring-inflow ${
            theme === 'dark' ? '[color-scheme:dark]' : '[color-scheme:light]'
          }`}
        />
      </label>
      {!isFullRangeSelected && (
        <button
          type="button"
          onClick={resetFullDateRange}
          className="px-1.5 py-0.5 rounded-[4px] font-mono text-[10px] font-medium text-inflow-text hover:bg-surface-card border border-transparent hover:border-outline-variant whitespace-nowrap transition-colors"
        >
          {lang === 'vi' ? 'Toàn kỳ' : 'All'}
        </button>
      )}
    </div>
  );

  return (
    <div className="flex-1 p-4 md:p-6 flex flex-col gap-4 min-w-0">
      {/* Focused Control Bar: Multi-Ticker (Max 5) + Dynamic Add + Top 10/20/50/100 Spread */}
      <div className="flex flex-col gap-3 pb-3 border-b border-outline-variant">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Mode Toggle + Selected Ticker Chips (Max 5) + Add Ticker Search */}
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <div className="inline-flex items-center gap-1 bg-surface-subtle p-1 rounded-sm border border-outline-variant">
              <button
                type="button"
                onClick={() => setAnalysisMode('tickers')}
                className={`px-2.5 py-1 rounded-[4px] font-mono text-[11px] font-medium whitespace-nowrap transition-colors ${
                  analysisMode === 'tickers'
                    ? 'bg-surface-card border border-outline-variant text-on-surface'
                    : 'text-on-surface-variant hover:text-on-surface border border-transparent'
                }`}
              >
                {lang === 'vi'
                  ? `So sánh mã (${selectedTickers.length}/${MAX_TICKERS})`
                  : `Multi-Ticker (${selectedTickers.length}/${MAX_TICKERS})`}
              </button>
              <button
                type="button"
                onClick={() => setAnalysisMode('top-n')}
                className={`px-2.5 py-1 rounded-[4px] font-mono text-[11px] font-medium whitespace-nowrap transition-colors ${
                  analysisMode === 'top-n'
                    ? 'bg-surface-card border border-outline-variant text-on-surface'
                    : 'text-on-surface-variant hover:text-on-surface border border-transparent'
                }`}
              >
                {lang === 'vi' ? 'Chênh lệch Top N' : 'Top-N Spread'}
              </button>
            </div>

            {analysisMode === 'tickers' ? (
              <>
                {/* Selected Tickers (1 to 5) */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {selectedTickers.map((sym, idx) => {
                    const isFocused = focusedTicker === sym;
                    return (
                      <div
                        key={sym}
                        className={`inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-[4px] border font-mono text-[11px] font-medium transition-colors ${
                          isFocused
                            ? 'bg-surface-card border-inflow text-on-surface shadow-xs'
                            : 'bg-surface-subtle border-outline-variant text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: SERIES_COLORS[idx % SERIES_COLORS.length] }}
                          aria-hidden="true"
                        />
                        <button
                          type="button"
                          onClick={() => setFocusedTicker(sym)}
                          className="hover:underline whitespace-nowrap"
                        >
                          {sym}
                        </button>
                        {selectedTickers.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeTicker(sym)}
                            aria-label={`Remove ${sym}`}
                            className="p-0.5 rounded hover:bg-surface-card text-on-surface-variant hover:text-on-surface"
                          >
                            <X className="w-3 h-3" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Add any Vietnamese Ticker (max 5) */}
                <div className="relative">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      addTicker(query);
                    }}
                    className="flex items-center gap-1"
                  >
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-on-surface-variant absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                      <input
                        type="text"
                        value={query}
                        onFocus={() => setShowSuggestions(true)}
                        onBlur={() => setTimeout(() => setShowSuggestions(false), 160)}
                        onChange={(e) => {
                          setQuery(e.target.value.toUpperCase());
                          setShowSuggestions(true);
                        }}
                        disabled={selectedTickers.length >= MAX_TICKERS}
                        placeholder={
                          selectedTickers.length >= MAX_TICKERS
                            ? lang === 'vi'
                              ? 'Đã đủ 5 mã'
                              : 'Max 5 reached'
                            : lang === 'vi'
                            ? 'Thêm mã (VIC, MSN, DGC...)'
                            : 'Add ticker (VIC, MSN...)'
                        }
                        aria-label={t.filterPlaceholder}
                        className="pl-8 pr-2.5 py-1 rounded-sm bg-surface-card border border-outline-variant text-[12px] font-mono text-on-surface placeholder:font-body placeholder:text-on-surface-variant focus:outline-none focus:ring-2 focus:ring-inflow w-[195px] disabled:opacity-60"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={!query.trim() || selectedTickers.length >= MAX_TICKERS}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-primary text-on-primary text-[11px] font-medium disabled:opacity-45 whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      {lang === 'vi' ? 'Thêm' : 'Add'}
                    </button>
                  </form>

                  {showSuggestions && selectedTickers.length < MAX_TICKERS && (
                    <div className="absolute left-0 top-full mt-1 w-[260px] max-h-[220px] overflow-y-auto rounded bg-surface-card border border-outline-variant shadow-md z-20 p-1.5 flex flex-wrap gap-1">
                      {filteredSuggestions.map((sym) => {
                        const already = selectedTickers.includes(sym);
                        const suggestionProfile = getOrCreateStockProfile(sym);
                        const suggestionName = lang === 'vi' ? suggestionProfile.nameVi : suggestionProfile.name;
                        return (
                          <button
                            key={sym}
                            type="button"
                            disabled={already}
                            title={suggestionName}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              addTicker(sym);
                            }}
                            className={`px-2 py-1 rounded-[4px] font-mono text-[11px] border transition-colors ${
                              already
                                ? 'bg-surface-subtle border-outline-variant text-on-surface-variant opacity-50'
                                : 'bg-surface border-outline-variant text-on-surface hover:border-inflow hover:text-inflow-text'
                            }`}
                          >
                            {sym}
                          </button>
                        );
                      })}
                      {query.trim().length >= 2 && !allUniverseTickers.includes(query.trim()) && (
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            addTicker(query);
                          }}
                          className="w-full text-left px-2 py-1 rounded-[4px] bg-inflow-surface text-on-inflow-surface font-mono text-[11px] font-medium"
                        >
                          + {lang === 'vi' ? `Phân tích mã "${query.trim()}"` : `Analyze "${query.trim()}"`}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </>
            ) : null}
          </div>

          {/* Right: Top 10 / Top 20 / Top 50 / Top 100 Spread Buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[11px] text-on-surface-variant mr-1 whitespace-nowrap">
              {lang === 'vi' ? 'Vốn hóa niêm yết' : 'Listed capitalization'}
            </span>
            {TOP_N_TIERS.map((tier) => {
              const isSelected = analysisMode === 'top-n' && primaryTopTier === tier;
              const isVisibleInChart = analysisMode === 'top-n' && activeTopTiers.includes(tier);
              return (
                <button
                  key={tier}
                  type="button"
                  onClick={() => handleClickTopTier(tier)}
                  className={`px-2.5 py-1 rounded-[4px] font-mono text-[11px] font-medium border whitespace-nowrap transition-colors ${
                    isSelected
                      ? 'bg-primary text-on-primary border-primary'
                      : isVisibleInChart
                      ? 'bg-inflow-surface text-on-inflow-surface border-inflow/40'
                      : 'bg-surface-card border-outline-variant text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Top {tier}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Mode A: Multi-Ticker Analysis (1 to 5 Tickers) */}
      {analysisMode === 'tickers' ? (
        <>
          {/* Active Tickers Comparison Strip (1..5 cards) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
            {activeRegimeDatasets.map(({ profile: prof, assessment }, idx) => {
              const isFocused = prof.ticker === focusedProfile.ticker;
              const folRemainingPct = Math.max(0, prof.folMaxPct - prof.folCurrentPct);
              const displayName = lang === 'vi' ? prof.nameVi : prof.name;
              const displaySector = lang === 'vi' ? prof.sectorVi : prof.sector;
              const rec = getRegimeFollowUp(assessment.dominantIds, lang);
              const recToneClass =
                rec.tone === 'inflow'
                  ? 'bg-inflow-surface text-on-inflow-surface border-inflow/25'
                  : rec.tone === 'outflow'
                  ? 'bg-outflow-surface text-on-outflow-surface border-outflow/25'
                  : 'bg-surface-subtle text-on-surface border-outline-variant';
              return (
                <article
                  key={prof.ticker}
                  onClick={() => setFocusedTicker(prof.ticker)}
                  className={`rounded bg-surface-card border p-3.5 flex flex-col gap-2 cursor-pointer transition-colors min-w-0 ${
                    isFocused ? 'border-inflow ring-1 ring-inflow/40' : 'border-outline-variant hover:border-outline'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: SERIES_COLORS[idx % SERIES_COLORS.length] }}
                      />
                      <span className="font-mono text-[14px] font-semibold text-on-surface">{prof.ticker}</span>
                      <span className="font-mono text-[10px] text-on-surface-variant">{prof.exchange}</span>
                    </div>
                    <span
                      className={`font-mono text-[11px] font-semibold tabular-nums ${
                        prof.changePct >= 0 ? 'text-inflow-text' : 'text-outflow-text'
                      }`}
                    >
                      {formatSigned(prof.changePct, 2)}%
                    </span>
                  </div>

                  <div className="flex flex-col gap-0.5 min-w-0">
                    <div className="text-[12px] font-medium text-on-surface truncate" title={displayName}>
                      {displayName}
                    </div>
                    <div className="text-[10px] text-on-surface-variant truncate" title={displaySector}>
                      {displaySector}
                    </div>
                  </div>

                  <div className="flex items-baseline justify-between font-mono text-[12px] tabular-nums pt-1.5 border-t border-outline-variant">
                    <span className="text-on-surface font-semibold">{fixed(prof.price, 2)}</span>
                    <span className={prof.net20DB >= 0 ? 'text-inflow-text' : 'text-outflow-text'}>
                      {lang === 'vi' ? '20P' : '20D'}: {formatSigned(prof.net20DB, 1)}
                      {lang === 'vi' ? ' tỷ' : 'B'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between font-mono text-[10px] text-on-surface-variant tabular-nums">
                    <span>
                      {lang === 'vi' ? 'Room còn' : 'Room'}: {fixed(folRemainingPct, 1)}%
                    </span>
                    <span>
                      {lang === 'vi' ? 'Độ trễ 0 β' : 'Lag0 β'}: {formatSigned(prof.ticker === researchTicker ? latestAssociation?.ols?.coefficients.find(row => row.name === 'net')?.b ?? NaN : NaN, 2)}
                    </span>
                  </div>

                  <div className={`mt-auto rounded-sm border px-2.5 py-2 flex flex-col gap-1 ${recToneClass}`}>
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[10px] font-medium uppercase tracking-wider opacity-80">
                        {lang === 'vi' ? 'Khuyến nghị theo dõi' : 'Monitoring suggestion'}
                      </span>
                      <span className="text-[11px] font-semibold text-right leading-tight">
                        {rec.actionLabel}
                      </span>
                    </div>
                    <p className="text-[11px] leading-snug opacity-90 text-pretty">
                      {rec.rationale}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Multi-Ticker Comparison Line Chart (Date Range Filter) */}
          <article className="rounded bg-surface-card border border-outline-variant p-4 flex flex-col gap-3">
            <header className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[14px] font-semibold tracking-tight text-on-surface">
                  {lang === 'vi'
                    ? `Đồ thị đường so sánh ${activeProfiles.map((p) => p.ticker).join(' · ')} (${formatShortDate(
                        dateRange.startDate,
                        lang
                      )} – ${formatShortDate(dateRange.endDate, lang)})`
                    : `Multi-Ticker Comparison Line Chart: ${activeProfiles
                        .map((p) => p.ticker)
                        .join(' · ')} (${dateRange.startDate} – ${dateRange.endDate})`}
                </h2>
                <p className="text-[12px] text-on-surface-variant">
                  {metricView === 'cumFlow'
                    ? lang === 'vi'
                      ? `Dòng tiền khối ngoại mua/bán ròng lũy kế theo từng mã (${lineChartDates.length} phiên · tỷ VND)`
                      : `Cumulative net foreign investor flow per ticker (${lineChartDates.length} sessions · B VND)`
                    : lang === 'vi'
                    ? `Tỷ suất sinh lợi giá chuẩn hóa từ đầu kỳ (${lineChartDates.length} phiên · %)`
                    : `Normalized price performance from period start (${lineChartDates.length} sessions · %)`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {renderDateRangeControl(
                  lang === 'vi' ? 'Chọn khoảng thời gian biểu đồ so sánh' : 'Select comparison date range'
                )}

                <div className="inline-flex items-center gap-1 bg-surface-subtle p-1 rounded-sm border border-outline-variant">
                  <button
                    type="button"
                    onClick={() => setMetricView('cumFlow')}
                    className={`px-2.5 py-1 rounded-[4px] font-mono text-[11px] font-medium whitespace-nowrap ${
                      metricView === 'cumFlow'
                        ? 'bg-surface-card border border-outline-variant text-on-surface'
                        : 'text-on-surface-variant hover:text-on-surface border border-transparent'
                    }`}
                  >
                    {lang === 'vi' ? 'Dòng tiền lũy kế (Tỷ)' : 'Cum. Flow (B)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMetricView('pricePct')}
                    className={`px-2.5 py-1 rounded-[4px] font-mono text-[11px] font-medium whitespace-nowrap ${
                      metricView === 'pricePct'
                        ? 'bg-surface-card border border-outline-variant text-on-surface'
                        : 'text-on-surface-variant hover:text-on-surface border border-transparent'
                    }`}
                  >
                    {lang === 'vi' ? 'Biến động giá (%)' : 'Price Return (%)'}
                  </button>
                </div>
              </div>
            </header>

            {lineChartDates.length === 0 ? (
              <div className="py-10 text-center font-mono text-[12px] text-on-surface-variant border border-dashed border-outline-variant rounded-sm">
                {lang === 'vi'
                  ? 'Không có phiên giao dịch trong khoảng thời gian đã chọn. Vui lòng mở rộng khoảng ngày.'
                  : 'No trading sessions found in the selected date range. Please expand the range.'}
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] tabular-nums">
                  <span className="text-on-surface font-semibold">{lineChartDates[safeLineHoverIdx]}</span>
                  {lineChartData.series.map((item, idx) => {
                    const pt = item.points[safeLineHoverIdx];
                    if (!pt) return null;
                    const val = metricView === 'cumFlow' ? pt.cumFlowB : pt.priceReturnPct;
                    return (
                      <span key={item.ticker} className="inline-flex items-center gap-1.5">
                        <span
                          className="w-2.5 h-0.5 inline-block"
                          style={{ backgroundColor: SERIES_COLORS[idx % SERIES_COLORS.length] }}
                        />
                        <span className="text-on-surface font-semibold">{item.ticker}:</span>
                        <span className={val >= 0 ? 'text-inflow-text' : 'text-outflow-text'}>
                          {formatSigned(val, metricView === 'cumFlow' ? 1 : 2)}
                          {metricView === 'cumFlow' ? (lang === 'vi' ? ' tỷ' : 'B') : '%'}
                        </span>
                        {pt.isMissing && (
                          <span className="text-[10px] text-on-surface-variant">
                            ({lang === 'vi' ? 'khuyết' : 'null'})
                          </span>
                        )}
                      </span>
                    );
                  })}
                </div>

                <div className="w-full overflow-x-auto">
                  <svg viewBox="0 0 780 235" className="w-full h-[225px] select-none" role="img" aria-label={t.chartTitle}>
                    {[0, 0.25, 0.5, 0.75, 1].map((r) => {
                      const y = 200 - r * 170;
                      const val = tickerChartBounds.min + r * tickerChartBounds.span;
                      return (
                        <g key={r}>
                          <line x1={54} x2={750} y1={y} y2={y} stroke="var(--color-outline-variant)" strokeWidth={1} />
                          <text x={48} y={y + 4} textAnchor="end" className="fill-on-surface-variant font-mono text-[10px]">
                            {val.toFixed(metricView === 'cumFlow' ? 0 : 1)}
                          </text>
                        </g>
                      );
                    })}
                    {(() => {
                      const y0 = 200 - ((0 - tickerChartBounds.min) / tickerChartBounds.span) * 170;
                      return (
                        <line x1={54} x2={750} y1={y0} y2={y0} stroke="var(--color-outline)" strokeWidth={1} strokeDasharray="3 3" />
                      );
                    })()}

                    {lineChartData.series.map((item, idx) => {
                      const color = SERIES_COLORS[idx % SERIES_COLORS.length];
                      const isFocused = item.ticker === focusedProfile.ticker;
                      const denom = Math.max(1, item.points.length - 1);
                      const pts = item.points
                        .map((pt, i) => {
                          const val = metricView === 'cumFlow' ? pt.cumFlowB : pt.priceReturnPct;
                          const x = 62 + (i / denom) * 680;
                          const y = 200 - ((val - tickerChartBounds.min) / tickerChartBounds.span) * 170;
                          return Number.isFinite(y) ? `${x},${y}` : null;
                        })
                        .filter(Boolean).join(' ');
                      return (
                        <polyline
                          key={item.ticker}
                          fill="none"
                          stroke={color}
                          strokeWidth={isFocused ? 2.6 : 1.8}
                          opacity={isFocused ? 1 : 0.85}
                          points={pts}
                        />
                      );
                    })}

                    {(() => {
                      const len = lineChartDates.length;
                      const denom = Math.max(1, len - 1);
                      const hitWidth = Math.max(6, 680 / denom);
                      const tickStep = len <= 16 ? 3 : len <= 35 ? 5 : len <= 65 ? 10 : 15;
                      return lineChartDates.map((d, i) => {
                        const x = len === 1 ? 402 : 62 + (i / denom) * 680;
                        const isHover = hoveredIdx === i;
                        return (
                          <g
                            key={d}
                            onMouseEnter={() => setHoveredIdx(i)}
                            onMouseLeave={() => setHoveredIdx(null)}
                            className="cursor-pointer"
                          >
                            <rect x={x - hitWidth / 2} y={20} width={hitWidth} height={190} fill="transparent" />
                            {isHover && (
                              <>
                                <line x1={x} x2={x} y1={24} y2={200} stroke="var(--color-outline)" strokeWidth={1.2} />
                                {lineChartData.series.map((item, idx) => {
                                  const pt = item.points[i];
                                  if (!pt) return null;
                                  const val = metricView === 'cumFlow' ? pt.cumFlowB : pt.priceReturnPct;
                                  if (!Number.isFinite(val)) return null;
                                  const y = 200 - ((val - tickerChartBounds.min) / tickerChartBounds.span) * 170;
                                  return (
                                    <circle
                                      key={item.ticker}
                                      cx={x}
                                      cy={y}
                                      r={4.5}
                                      fill={SERIES_COLORS[idx % SERIES_COLORS.length]}
                                      stroke="var(--color-surface-card)"
                                      strokeWidth={1.5}
                                    />
                                  );
                                })}
                              </>
                            )}
                            {i % tickStep === 0 && (
                              <text x={x} y={222} textAnchor="middle" className="fill-on-surface-variant font-mono text-[10px]">
                                {d.slice(5)}
                              </text>
                            )}
                          </g>
                        );
                      });
                    })()}
                  </svg>
                </div>
              </>
            )}
          </article>

          {/* Unified Price & Foreign Flow Combo Chart Section (Follows Top Ticker Selection 1..5) */}
          <section
            aria-label={lang === 'vi' ? 'Biểu đồ nến giá & dòng tiền ngoại hợp nhất' : 'Unified Price & Foreign Flow Combo Chart'}
            className="flex flex-col gap-3"
          >
            {/* Shared Controls Bar: Synchronized Date Range Filter (Ticker selection governed by top bar) */}
            <div className="rounded bg-surface-card border border-outline-variant px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-[14px] font-semibold tracking-tight text-on-surface">
                  {activeProfiles.length === 1
                    ? lang === 'vi'
                      ? `Biểu đồ Nến Giá & Dòng tiền Khối ngoại — ${focusedProfile.ticker}`
                      : `Price & Foreign Flow Combo Chart — ${focusedProfile.ticker}`
                    : lang === 'vi'
                    ? `Biểu đồ Nến Giá & Dòng tiền Khối ngoại (${activeProfiles.length} mã: ${activeProfiles
                        .map((p) => p.ticker)
                        .join(' · ')})`
                    : `Price & Foreign Flow Combo Chart (${activeProfiles.length} Tickers: ${activeProfiles
                        .map((p) => p.ticker)
                        .join(' · ')})`}
                </h2>
                <p className="text-[12px] text-on-surface-variant">
                  {lang === 'vi'
                    ? `Con trỏ đồng bộ hai tầng (Nến OHLC + Thanh khoản / Mua-bán ròng ngoại) · Hiển thị theo các mã đã chọn ở trên (${lineChartDates.length} phiên)`
                    : `Dual-pane synchronized crosshair (OHLC Candlesticks + Volume / Net Foreign Flow) · Synced to selected tickers above (${lineChartDates.length} sessions)`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {renderDateRangeControl(
                  lang === 'vi' ? 'Khoảng thời gian biểu đồ nến giá & dòng tiền ngoại' : 'Combo chart date range filter'
                )}
              </div>
            </div>

            {lineChartDates.length === 0 ? (
              <div className="rounded bg-surface-card border border-outline-variant py-10 text-center font-mono text-[12px] text-on-surface-variant">
                {lang === 'vi'
                  ? 'Không có phiên giao dịch trong khoảng thời gian đã chọn.'
                  : 'No trading sessions in the selected date range.'}
              </div>
            ) : (
              /* Unified Chart Grid: 1 full-width high-detail chart OR responsive 2-col small multiples (2..5) */
              <div
                className={
                  activeRegimeDatasets.length === 1
                    ? 'grid grid-cols-1 gap-4'
                    : 'grid grid-cols-1 xl:grid-cols-2 gap-4'
                }
              >
                {activeRegimeDatasets.map(({ profile, sessions }) => (
                  <PriceForeignFlowChart
                    key={profile.ticker}
                    ticker={profile.ticker}
                    companyName={lang === 'vi' ? profile.nameVi : profile.name}
                    exchange={profile.exchange}
                    sessions={sessions}
                    lang={lang}
                    theme={theme}
                    height={activeRegimeDatasets.length === 1 ? 450 : 350}
                    isFocused={activeRegimeDatasets.length > 1 && profile.ticker === focusedProfile.ticker}
                    onFocus={
                      activeRegimeDatasets.length > 1
                        ? () => setFocusedTicker(profile.ticker)
                        : undefined
                    }
                  />
                ))}
              </div>
            )}
          </section>

          {/* Economic Assessment & Recommendation Panel */}
          <RegimeAnalysisPanel
            series={activeRegimeDatasets}
            focusedTicker={focusedProfile.ticker}
            onSelectFocusedTicker={setFocusedTicker}
            startDate={dateRange.startDate}
            endDate={dateRange.endDate}
            lang={lang}
            researchNote={artifact && <div className="mt-1 pt-2 border-t border-outline-variant text-[11px] text-on-surface-variant">
              <p className="font-semibold text-on-surface">
                {lang === 'vi' ? 'Liên hệ với lợi suất trong kỳ nghiên cứu' : 'Association with returns in the research period'}
              </p>
              <p>{artifact.daily[0]?.date ?? '—'} → {artifact.daily.at(-1)?.date ?? '—'}</p>
              {returnAssociations.length > 0 && <ul className="my-1 space-y-1">
                {returnAssociations.map(row => {
                  const model = row.ols;
                  const estimate = model?.coefficients.find(coefficient => coefficient.name === 'net');
                  const vi = lang === 'vi';
                  const horizon = row.horizon === 0 ? (vi ? 'Cùng phiên' : 'Same session') : `T+${row.horizon}`;
                  const evidence = row.evidence === 'positive_association'
                    ? (vi ? 'ngoại ròng cao hơn đi cùng lợi suất cao hơn' : 'higher net flow accompanies higher returns')
                    : row.evidence === 'negative_association'
                    ? (vi ? 'ngoại ròng cao hơn đi cùng lợi suất thấp hơn' : 'higher net flow accompanies lower returns')
                    : row.evidence === 'no_statistical_evidence'
                    ? (vi ? 'chưa đủ bằng chứng về mối liên hệ' : 'insufficient evidence of an association')
                    : (vi ? 'chưa có kết quả kiểm định' : 'inference unavailable');
                  return <li key={row.horizon}>
                    <strong className="text-on-surface">{horizon}</strong>{' · '}{evidence}
                    {estimate && model && <>
                      {' · '}{formatSigned(estimate.b * 100, 4)} {vi ? 'điểm % mỗi +1 tỷ đồng' : 'pp per +1 bn VND'}
                      {estimate.p_holm != null && <> · p Holm {fixed(estimate.p_holm, 4)}</>}
                      {' · '}n = {model.n}
                    </>}
                  </li>;
                })}
              </ul>}
              <p>{lang === 'vi'
                ? 'Hồi quy OLS dùng sai số chuẩn Newey–West. Hệ số mô tả mối liên hệ trong mẫu, chưa xác lập tác động nhân quả.'
                : 'OLS uses Newey–West standard errors. Estimates describe sample associations and do not establish causation.'}</p>
              {artifact.evaluation.status === 'exploratory' && <p className="mt-1">
                Walk-forward · {artifact.evaluation.first} → {artifact.evaluation.last} · N = {artifact.evaluation.n}
                {' · '}MAE (baseline / +flow): {fixed((artifact.evaluation.baseline?.mae ?? NaN) * 100, 4)}% / {fixed((artifact.evaluation.extended?.mae ?? NaN) * 100, 4)}%
              </p>}
            </div>}
          />

          {/* Most recent ledger rows for one or multiple tickers */}
          <article className="rounded bg-surface-card border border-outline-variant overflow-hidden">
            <header className="p-4 border-b border-outline-variant flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-[14px] font-semibold tracking-tight text-on-surface">
                  {effectiveLedgerScope === 'all'
                    ? lang === 'vi'
                      ? `${t.ledgerTitle} — Tổng hợp ${activeProfiles.length} mã (${activeProfiles.map((p) => p.ticker).join(' · ')})`
                      : `${t.ledgerTitle} — Combined ${activeProfiles.length} Tickers (${activeProfiles.map((p) => p.ticker).join(' · ')})`
                    : `${t.ledgerTitle} — ${focusedProfile.ticker} (${lang === 'vi' ? focusedProfile.nameVi : focusedProfile.name})`}
                </h2>
                <p className="text-[12px] text-on-surface-variant">
                  {effectiveLedgerScope === 'all'
                    ? lang === 'vi'
                      ? 'Tổng hợp giá trị mua/bán khối ngoại toàn nhóm và đóng góp dòng tiền ròng từng mã theo phiên (tỷ VND)'
                      : 'Aggregated group buy/sell/net value and per-ticker daily net contribution across sessions (B VND)'
                    : t.ledgerDesc}
                  {' · '}{lang === 'vi' ? `Tối đa ${LEDGER_ROW_LIMIT} phiên gần nhất trong kỳ lọc` : `Latest ${LEDGER_ROW_LIMIT} sessions in the selected period`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeProfiles.length > 1 && (
                  <div
                    role="tablist"
                    aria-label={lang === 'vi' ? 'Phạm vi sổ lệnh' : 'Ledger scope'}
                    className="inline-flex flex-wrap items-center gap-1 bg-surface-subtle p-1 rounded-sm border border-outline-variant"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={effectiveLedgerScope === 'all'}
                      onClick={() => setLedgerScope('all')}
                      className={`px-2.5 py-1 rounded-[4px] font-mono text-[11px] font-medium whitespace-nowrap transition-colors ${
                        effectiveLedgerScope === 'all'
                          ? 'bg-surface-card border border-outline-variant text-on-surface'
                          : 'text-on-surface-variant hover:text-on-surface border border-transparent'
                      }`}
                    >
                      {lang === 'vi' ? `Tổng hợp (${activeProfiles.length} mã)` : `All (${activeProfiles.length})`}
                    </button>
                    {activeProfiles.map((prof, idx) => {
                      const isActiveSingle =
                        effectiveLedgerScope === 'single' && focusedProfile.ticker === prof.ticker;
                      return (
                        <button
                          key={prof.ticker}
                          type="button"
                          role="tab"
                          aria-selected={isActiveSingle}
                          onClick={() => {
                            setFocusedTicker(prof.ticker);
                            setLedgerScope('single');
                          }}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] font-mono text-[11px] font-medium whitespace-nowrap transition-colors ${
                            isActiveSingle
                              ? 'bg-surface-card border border-outline-variant text-on-surface'
                              : 'text-on-surface-variant hover:text-on-surface border border-transparent'
                          }`}
                        >
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: SERIES_COLORS[idx % SERIES_COLORS.length] }}
                            aria-hidden="true"
                          />
                          {prof.ticker}
                        </button>
                      );
                    })}
                  </div>
                )}

                <button
                  type="button"
                  onClick={exportCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-outline-variant bg-surface hover:bg-surface-subtle text-[12px] font-medium text-on-surface whitespace-nowrap transition-colors"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  {t.exportCsv}
                </button>
              </div>
            </header>

            <div className="overflow-x-auto">
              {effectiveLedgerScope === 'all' ? (
                <table className="w-full border-collapse text-left">
                  <thead className="bg-surface-subtle border-b border-outline-variant">
                    <tr>
                      <th className="px-4 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider whitespace-nowrap">
                        {t.colDate}
                      </th>
                      <th className="px-3 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right whitespace-nowrap">
                        {lang === 'vi' ? 'Tổng Mua (Tỷ)' : 'Total Buy'}
                      </th>
                      <th className="px-3 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right whitespace-nowrap">
                        {lang === 'vi' ? 'Tổng Bán (Tỷ)' : 'Total Sell'}
                      </th>
                      <th className="px-3 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right whitespace-nowrap">
                        {lang === 'vi' ? 'Ròng nhóm (Tỷ)' : 'Group Net'}
                      </th>
                      <th className="px-3 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right whitespace-nowrap">
                        {lang === 'vi' ? 'Lũy kế nhóm' : 'Group Cum.'}
                      </th>
                      {activeProfiles.map((prof, idx) => (
                        <th
                          key={prof.ticker}
                          className="px-3 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right whitespace-nowrap"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setFocusedTicker(prof.ticker);
                              setLedgerScope('single');
                            }}
                            title={lang === 'vi' ? `Xem sổ lệnh chi tiết ${prof.nameVi}` : `Inspect ${prof.name} ledger`}
                            className="inline-flex items-center justify-end gap-1.5 hover:text-on-surface"
                          >
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: SERIES_COLORS[idx % SERIES_COLORS.length] }}
                              aria-hidden="true"
                            />
                            <span>{prof.ticker}</span>
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {multiLedger.rows.slice(-LEDGER_ROW_LIMIT).reverse().map((row) => (
                      <tr key={row.date} className="hover:bg-surface-subtle">
                        <td className="px-4 py-2 font-mono text-[12px] text-on-surface tabular-nums whitespace-nowrap">
                          {row.date}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-[12px] text-inflow-text tabular-nums">
                          {fixed(row.totalBuyB, 1)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-[12px] text-outflow-text tabular-nums">
                          {fixed(row.totalSellB, 1)}
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-mono text-[12px] font-semibold tabular-nums ${
                            row.totalNetB >= 0 ? 'text-inflow-text' : 'text-outflow-text'
                          }`}
                        >
                          {formatSigned(row.totalNetB, 1)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-[12px] text-on-surface tabular-nums">
                          {formatSigned(row.totalCumB, 1)}
                        </td>
                        {row.perTicker.map((pt) => (
                          <td
                            key={pt.ticker}
                            onClick={() => {
                              setFocusedTicker(pt.ticker);
                              setLedgerScope('single');
                            }}
                            className={`px-3 py-2 text-right font-mono text-[12px] tabular-nums cursor-pointer hover:underline ${
                              pt.netB >= 0 ? 'text-inflow-text' : 'text-outflow-text'
                            }`}
                          >
                            {formatSigned(pt.netB, 1)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-surface-subtle border-t border-outline-variant font-mono text-[12px] font-semibold tabular-nums">
                    <tr>
                      <td className="px-4 py-2 text-on-surface whitespace-nowrap">
                        {lang === 'vi' ? 'Tổng kỳ lọc' : 'Selected-period total'}
                      </td>
                      <td className="px-3 py-2 text-right text-inflow-text">
                        {multiLedger.totals.buyB.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
                      </td>
                      <td className="px-3 py-2 text-right text-outflow-text">
                        {multiLedger.totals.sellB.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
                      </td>
                      <td
                        className={`px-3 py-2 text-right ${
                          multiLedger.totals.netB >= 0 ? 'text-inflow-text' : 'text-outflow-text'
                        }`}
                      >
                        {formatSigned(multiLedger.totals.netB, 1)}
                      </td>
                      <td className="px-3 py-2 text-right text-on-surface-variant">—</td>
                      {multiLedger.totals.perTickerNet.map((netSum, i) => (
                        <td
                          key={activeProfiles[i].ticker}
                          className={`px-3 py-2 text-right ${
                            netSum >= 0 ? 'text-inflow-text' : 'text-outflow-text'
                          }`}
                        >
                          {formatSigned(netSum, 1)}
                        </td>
                      ))}
                    </tr>
                  </tfoot>
                </table>
              ) : (
                <table className="w-full border-collapse text-left">
                  <thead className="bg-surface-subtle border-b border-outline-variant">
                    <tr>
                      <th className="px-4 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider whitespace-nowrap">{t.colDate}</th>
                      <th className="px-3 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right whitespace-nowrap">{t.colPrice}</th>
                      <th className="px-3 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right whitespace-nowrap">{t.colBuy}</th>
                      <th className="px-3 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right whitespace-nowrap">{t.colSell}</th>
                      <th className="px-3 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right whitespace-nowrap">{t.colNet}</th>
                      <th className="px-3 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right whitespace-nowrap">{t.colCum}</th>
                      <th className="px-4 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right whitespace-nowrap">{t.colVol}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {multiLedger.focusedRows.slice(-LEDGER_ROW_LIMIT).reverse().map((row) => (
                      <tr key={row.date} className="hover:bg-surface-subtle">
                        <td className="px-4 py-2 font-mono text-[12px] text-on-surface tabular-nums whitespace-nowrap">{row.date}</td>
                        <td className="px-3 py-2 text-right font-mono text-[12px] text-on-surface tabular-nums">{fixed(row.price, 2)}</td>
                        <td className="px-3 py-2 text-right font-mono text-[12px] text-inflow-text tabular-nums">{fixed(row.buyB, 1)}</td>
                        <td className="px-3 py-2 text-right font-mono text-[12px] text-outflow-text tabular-nums">{fixed(row.sellB, 1)}</td>
                        <td
                          className={`px-3 py-2 text-right font-mono text-[12px] font-semibold tabular-nums ${
                            row.netB >= 0 ? 'text-inflow-text' : 'text-outflow-text'
                          }`}
                        >
                          {formatSigned(row.netB, 1)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-[12px] text-on-surface tabular-nums">
                          {formatSigned(row.cumFlowB, 1)}
                        </td>
                        <td className="px-4 py-2 text-right font-mono text-[12px] text-on-surface-variant tabular-nums">
                          {row.volK.toLocaleString('en-US')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-surface-subtle border-t border-outline-variant font-mono text-[12px] font-semibold tabular-nums">
                    <tr>
                      <td className="px-4 py-2 text-on-surface whitespace-nowrap">
                        {lang === 'vi' ? 'Tổng kỳ lọc' : 'Selected-period total'}
                      </td>
                      <td className="px-3 py-2 text-right text-on-surface-variant">—</td>
                      <td className="px-3 py-2 text-right text-inflow-text">
                        {multiLedger.focusedTotals.buyB.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
                      </td>
                      <td className="px-3 py-2 text-right text-outflow-text">
                        {multiLedger.focusedTotals.sellB.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
                      </td>
                      <td
                        className={`px-3 py-2 text-right ${
                          multiLedger.focusedTotals.netB >= 0 ? 'text-inflow-text' : 'text-outflow-text'
                        }`}
                      >
                        {formatSigned(multiLedger.focusedTotals.netB, 1)}
                      </td>
                      <td className="px-3 py-2 text-right text-on-surface-variant">—</td>
                      <td className="px-4 py-2 text-right text-on-surface-variant">
                        {multiLedger.focusedTotals.volK.toLocaleString('en-US')}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              )}
            </div>
          </article>
        </>
      ) : (
        /* Mode B: Top 10 / Top 20 / Top 50 / Top 100 Cohort Spread Analysis */
        <>
          <div className="rounded bg-surface-card border border-outline-variant p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 text-[12px] text-on-surface-variant">
              <h2 className="font-semibold text-on-surface">{lang === 'vi' ? 'Xếp hạng theo vốn hóa niêm yết' : 'Listed-capitalization ranking'}</h2>
              <p>{lang === 'vi'
                ? `Giá đóng cửa × số cổ phiếu niêm yết tại snapshot SSI ngày ${formatShortDate(TRADING_DATE_BOUNDS.maxDate, lang)} (${history.listedCapCount} mã đủ dữ liệu).`
                : `Close × listed shares from the SSI snapshot on ${TRADING_DATE_BOUNDS.maxDate} (${history.listedCapCount} eligible stocks).`}</p>
              <p>{lang === 'vi'
                ? 'Thành phần nhóm cố định theo snapshot. Top lớn bao gồm Top nhỏ. Dòng tiền cộng từ các mã có số liệu trong kỳ lọc. Tỷ trọng vốn hóa tính trên tập mã đủ dữ liệu.'
                : 'Membership is fixed at the snapshot. Larger cohorts include smaller cohorts. Flows sum observed values in the selected period. Capitalization share uses all eligible stocks.'}</p>
            </div>
            {renderDateRangeControl(lang === 'vi' ? 'Kỳ lọc nhóm vốn hóa' : 'Listed-cap cohort period')}
          </div>
          {history.listedCapCount === 0 || !primaryCohort.sessions.length || !topCohorts[100].observed ? (
            <p className="rounded bg-surface-card border border-outline-variant p-4 text-[12px] text-on-surface-variant">
              {lang === 'vi' ? 'Không có dữ liệu để so sánh trong kỳ này.' : 'No comparison data for this period.'}
            </p>
          ) : <>
          {/* Cohort Comparison KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {TOP_N_TIERS.map((tier) => {
              const cohort = topCohorts[tier];
              const isPrimary = primaryTopTier === tier;
              const isCompare = compareTopTier === tier;
              return (
                <button
                  key={tier}
                  type="button"
                  onClick={() => handleClickTopTier(tier)}
                  className={`text-left rounded bg-surface-card border p-3.5 flex flex-col gap-1.5 transition-colors ${
                    isPrimary
                      ? 'border-inflow ring-1 ring-inflow/40'
                      : isCompare
                      ? 'border-outflow ring-1 ring-outflow/35'
                      : 'border-outline-variant hover:border-outline'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[13px] font-semibold text-on-surface">
                      {cohort.label}
                    </span>
                    <span className="font-mono text-[10px] font-medium text-on-surface-variant">
                      {isPrimary
                        ? lang === 'vi'
                          ? 'ĐANG CHỌN'
                          : 'PRIMARY'
                        : isCompare
                        ? lang === 'vi'
                          ? 'SO SÁNH'
                          : 'COMPARE'
                        : `${cohort.memberCount} ${lang === 'vi' ? 'mã' : 'stocks'}`}
                    </span>
                  </div>
                  <div className={`font-mono text-[18px] font-semibold tabular-nums ${cohort.cumFlowB >= 0 ? 'text-inflow-text' : 'text-outflow-text'}`}>
                    {formatSigned(cohort.cumFlowB, 1)} {lang === 'vi' ? 'tỷ' : 'B'}
                  </div>
                  <div className="flex items-center justify-between font-mono text-[11px] text-on-surface-variant tabular-nums">
                    <span>{lang === 'vi' ? 'TB/phiên' : 'Avg/session'} {formatSigned(cohort.avgDailyNetB, 1)}</span>
                    <span>{lang === 'vi' ? 'Phiên có số liệu' : 'Observed sessions'} {cohort.observed}/{cohort.sessions.length}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Spread Banner */}
          <div className="rounded bg-surface-card border border-outline-variant p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <span className="text-[11px] font-medium text-on-surface-variant uppercase tracking-wider">
                {lang === 'vi'
                  ? `Chênh lệch dòng tiền: ${primaryCohort.label} vs. ${compareCohort.label}`
                  : `Cohort Spread: ${primaryCohort.label} vs. ${compareCohort.label}`}
              </span>
              <div className="flex flex-wrap items-baseline gap-4 font-mono tabular-nums">
                <span
                  className={`text-[20px] font-semibold ${
                    cohortSpread >= 0 ? 'text-inflow-text' : 'text-outflow-text'
                  }`}
                >
                  {formatSigned(cohortSpread, 1)} {lang === 'vi' ? 'tỷ' : 'B'}
                </span>
                <span className="text-[12px] text-on-surface-variant">
                  {lang === 'vi' ? 'Chênh lệch TB phiên:' : 'Daily Avg Spread:'}{' '}
                  <strong className="text-on-surface">{formatSigned(cohortSpreadAvg, 1)}B</strong>
                </span>
                <span className="text-[12px] text-on-surface-variant">
                  {lang === 'vi' ? 'Chênh tỷ trọng vốn hóa:' : 'Listed cap share delta:'}{' '}
                  <strong className="text-on-surface">
                    {formatSigned(primaryCohort.capSharePct - compareCohort.capSharePct, 1)} {lang === 'vi' ? 'điểm %' : 'pp'}
                  </strong>
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {TOP_N_TIERS.map((tier) => {
                const visible = activeTopTiers.includes(tier);
                return (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => toggleTopTierVisibility(tier)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] font-mono text-[11px] font-medium border transition-colors ${
                      visible
                        ? 'bg-surface border-outline text-on-surface'
                        : 'bg-surface-subtle border-transparent text-on-surface-variant opacity-55'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: TOP_N_COLORS[tier] }}
                    />
                    Top {tier}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Interactive Top-N Spread Line Chart */}
          <article className="rounded bg-surface-card border border-outline-variant p-4 flex flex-col gap-3">
            <header className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[14px] font-semibold tracking-tight text-on-surface">
                  {lang === 'vi'
                    ? `Diễn biến chênh lệch dòng tiền lũy kế: Top 10 / 20 / 50 / 100`
                    : `Cumulative Foreign Flow Spread: Top 10 / 20 / 50 / 100`}
                </h2>
                <p className="text-[12px] text-on-surface-variant">
                  {lang === 'vi'
                    ? 'Nhấn chọn các nhóm Top 10, Top 20, Top 50, Top 100 phía trên để thay đổi trọng tâm và đường chênh lệch'
                    : 'Click Top 10, Top 20, Top 50, or Top 100 above to shift cohort focus and recalculate spread'}
                </p>
              </div>
              <button
                type="button"
                onClick={exportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-outline-variant bg-surface hover:bg-surface-subtle text-[12px] font-medium text-on-surface whitespace-nowrap transition-colors"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                {t.exportCsv}
              </button>
            </header>

            <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] tabular-nums">
              <span className="text-on-surface font-semibold">
                {primaryCohort.sessions[safeTopNHoverIdx].date}
              </span>
              {activeTopTiers.map((tier) => {
                const cohort = topCohorts[tier];
                const pt = cohort.sessions[safeTopNHoverIdx];
                return (
                  <span key={tier} className="inline-flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-0.5 inline-block"
                      style={{ backgroundColor: TOP_N_COLORS[tier] }}
                    />
                    <span className="text-on-surface font-semibold">Top {tier}:</span>
                    <span className="text-inflow-text">{formatSigned(pt.cumFlowB, 1)}B</span>
                    <span className="text-on-surface-variant">{pt.observedMembers}/{cohort.memberCount}</span>
                  </span>
                );
              })}
            </div>

            <div className="w-full overflow-x-auto">
              <svg viewBox="0 0 780 245" className="w-full h-[235px] select-none" role="img" aria-label="Top N cohort flow spread chart">
                {[0, 0.25, 0.5, 0.75, 1].map((r) => {
                  const y = 210 - r * 175;
                  const val = topNChartBounds.min + r * topNChartBounds.span;
                  return (
                    <g key={r}>
                      <line x1={58} x2={752} y1={y} y2={y} stroke="var(--color-outline-variant)" strokeWidth={1} />
                      <text x={50} y={y + 4} textAnchor="end" className="fill-on-surface-variant font-mono text-[10px]">
                        {Math.round(val)}B
                      </text>
                    </g>
                  );
                })}

                {/* Shaded Spread Polygon between Primary and Compare Tier */}
                {activeTopTiers.includes(primaryTopTier) && activeTopTiers.includes(compareTopTier)
                  && primaryCohort.sessions.every(row => Number.isFinite(row.cumFlowB))
                  && compareCohort.sessions.every(row => Number.isFinite(row.cumFlowB)) && <polygon
                  fill="var(--color-inflow)"
                  opacity="0.12"
                  points={[
                    ...primaryCohort.sessions.map((s, i) => {
                      return `${topChartX(i)},${topChartY(s.cumFlowB)}`;
                    }),
                    ...[...compareCohort.sessions].reverse().map((s, revIdx) => {
                      const i = compareCohort.sessions.length - 1 - revIdx;
                      return `${topChartX(i)},${topChartY(s.cumFlowB)}`;
                    }),
                  ].join(' ')}
                />}

                {activeTopTiers.map((tier) => {
                  const cohort = topCohorts[tier];
                  const isPrimary = tier === primaryTopTier;
                  return (
                    <path
                      key={tier}
                      fill="none"
                      stroke={TOP_N_COLORS[tier]}
                      strokeWidth={isPrimary ? 2.8 : 1.8}
                      strokeDasharray={tier === compareTopTier ? '5 3' : undefined}
                      d={cohort.sessions
                        .map((s, i) => {
                          if (!Number.isFinite(s.cumFlowB)) return '';
                          const cmd = Number.isFinite(cohort.sessions[i - 1]?.cumFlowB) ? 'L' : 'M';
                          return `${cmd}${topChartX(i)},${topChartY(s.cumFlowB)}`;
                        })
                        .join(' ')}
                    />
                  );
                })}

                {primaryCohort.sessions.map((s, i) => {
                  const x = topChartX(i);
                  const isHover = hoveredIdx === i;
                  const hitWidth = Math.max(3, 680 / primaryCohort.sessions.length);
                  return (
                    <g
                      key={s.date}
                      onMouseEnter={() => setHoveredIdx(i)}
                      onMouseLeave={() => setHoveredIdx(null)}
                      className="cursor-pointer"
                    >
                      <rect x={x - hitWidth / 2} y={24} width={hitWidth} height={195} fill="transparent" />
                      {(isHover || primaryCohort.sessions.length === 1) && (
                        <>
                          <line x1={x} x2={x} y1={30} y2={210} stroke="var(--color-outline)" strokeWidth={1.2} />
                          {activeTopTiers.map((tier) => {
                            const pt = topCohorts[tier].sessions[i];
                            if (!Number.isFinite(pt.cumFlowB)) return null;
                            const y = topChartY(pt.cumFlowB);
                            return (
                              <circle
                                key={tier}
                                cx={x}
                                cy={y}
                                r={4.5}
                                fill={TOP_N_COLORS[tier]}
                                stroke="var(--color-surface-card)"
                                strokeWidth={1.5}
                              />
                            );
                          })}
                        </>
                      )}
                      {i % Math.ceil(primaryCohort.sessions.length / 8) === 0 && (
                        <text x={x} y={230} textAnchor="middle" className="fill-on-surface-variant font-mono text-[10px]">
                          {s.date.slice(5)}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          </article>

          {/* Pairwise Spread Matrix Table */}
          <article className="rounded bg-surface-card border border-outline-variant overflow-hidden">
            <header className="p-4 border-b border-outline-variant flex items-center justify-between gap-2">
              <h2 className="text-[14px] font-semibold tracking-tight text-on-surface">
                {lang === 'vi'
                  ? 'Bảng chênh lệch lũy kế · 10 phiên gần nhất'
                  : 'Cumulative spread ledger · Latest 10 sessions'}
              </h2>
              <span className="font-mono text-[11px] font-medium text-on-surface-variant">UNIT: B VND</span>
            </header>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead className="bg-surface-subtle border-b border-outline-variant">
                  <tr>
                    <th className="px-4 py-2 text-[11px] font-medium text-on-surface-variant uppercase whitespace-nowrap">{t.colDate}</th>
                    <th className="px-3 py-2 text-[11px] font-medium text-on-surface-variant uppercase text-right whitespace-nowrap">Top 10</th>
                    <th className="px-3 py-2 text-[11px] font-medium text-on-surface-variant uppercase text-right whitespace-nowrap">Top 20</th>
                    <th className="px-3 py-2 text-[11px] font-medium text-on-surface-variant uppercase text-right whitespace-nowrap">Top 50</th>
                    <th className="px-3 py-2 text-[11px] font-medium text-on-surface-variant uppercase text-right whitespace-nowrap">Top 100</th>
                    <th className="px-4 py-2 text-[11px] font-medium text-inflow-text uppercase text-right whitespace-nowrap">
                      {primaryCohort.label} − {compareCohort.label}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant font-mono text-[12px] tabular-nums">
                  {primaryCohort.sessions.slice(-LEDGER_ROW_LIMIT).reverse().map((row, revIdx) => {
                    const idx = primaryCohort.sessions.length - 1 - revIdx;
                    const s10 = topCohorts[10].sessions[idx].cumFlowB;
                    const s20 = topCohorts[20].sessions[idx].cumFlowB;
                    const s50 = topCohorts[50].sessions[idx].cumFlowB;
                    const s100 = topCohorts[100].sessions[idx].cumFlowB;
                    const spread = row.cumFlowB - compareCohort.sessions[idx].cumFlowB;
                    return (
                      <tr key={row.date} className="hover:bg-surface-subtle">
                        <td className="px-4 py-2 text-on-surface whitespace-nowrap">{row.date}</td>
                        <td className="px-3 py-2 text-right text-inflow-text">{formatSigned(s10, 1)}</td>
                        <td className="px-3 py-2 text-right text-on-surface">{formatSigned(s20, 1)}</td>
                        <td className="px-3 py-2 text-right text-on-surface">{formatSigned(s50, 1)}</td>
                        <td className="px-3 py-2 text-right text-outflow-text">{formatSigned(s100, 1)}</td>
                        <td
                          className={`px-4 py-2 text-right font-semibold ${
                            spread >= 0 ? 'text-inflow-text' : 'text-outflow-text'
                          }`}
                        >
                          {formatSigned(spread, 1)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </article>
          </>}
        </>
      )}
    </div>
  );
};
