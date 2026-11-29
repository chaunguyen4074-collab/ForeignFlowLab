import React, { useMemo, useRef, useState } from 'react';
import { Calendar } from 'lucide-react';
import { UILang, UI_COPY } from '../i18n';
import type { ExchangeFilter } from '../../finance/marketTypes';
import { macroReference } from '../../data-access/macroReference';
import { fixed, formatSigned } from '../display';
import { observedSum, type UxHistory } from '../../finance/uxHistory';

interface MarketPulseViewProps {
  lang: UILang;
  exchangeFilter: ExchangeFilter;
  onSelectExchange: (ex: ExchangeFilter) => void;
  history: UxHistory;
  onOpenTicker: (ticker: string) => void;
}

type TimeframePreset = '1M' | '3M' | '6M' | '1Y' | 'ALL' | 'CUSTOM';
const presetMonths = { '1M': 1, '3M': 3, '6M': 6, '1Y': 12 };

function subtractMonths(isoDate: string, months: number, minimum: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1 - months, d);
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  const candidate = `${yyyy}-${mm}-${dd}`;
  return candidate < minimum ? minimum : candidate;
}

function formatShortDate(isoDate: string): string {
  const [, m, d] = isoDate.split('-');
  return `${d}/${m}`;
}

export const MarketPulseView: React.FC<MarketPulseViewProps> = ({
  lang,
  exchangeFilter,
  onSelectExchange,
  history,
  onOpenTicker,
}) => {
  const t = UI_COPY[lang].marketPulse;
  const MARKET_PULSE_SESSIONS = history.market;
  const { minDate: MIN_SESSION_DATE, maxDate: MAX_SESSION_DATE } = history.bounds;
  const [timeframePreset, setTimeframePreset] = useState<TimeframePreset>('3M');
  const [customStart, setStartDate] = useState('');
  const [customEnd, setEndDate] = useState('');
  const startDate = timeframePreset === 'CUSTOM' ? customStart : timeframePreset === 'ALL' ? MIN_SESSION_DATE
    : subtractMonths(MAX_SESSION_DATE, presetMonths[timeframePreset], MIN_SESSION_DATE);
  const endDate = timeframePreset === 'CUSTOM' ? customEnd : MAX_SESSION_DATE;
  const reference = macroReference.date <= endDate ? macroReference : null;
  const numberLocale = lang === 'vi' ? 'vi-VN' : 'en-US';
  const [sectorSortMode, setSectorSortMode] = useState<'turnover' | 'absNet'>('turnover');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const startInputRef = useRef<HTMLInputElement>(null);

  const handleSelectPreset = (preset: Exclude<TimeframePreset, 'CUSTOM'>) => {
    setTimeframePreset(preset);
    setHoveredIdx(null);
  };

  const handleStartDateChange = (nextStart: string) => {
    if (!nextStart) return;
    const clampedStart =
      nextStart < MIN_SESSION_DATE
        ? MIN_SESSION_DATE
        : nextStart > MAX_SESSION_DATE
        ? MAX_SESSION_DATE
        : nextStart;
    setTimeframePreset('CUSTOM');
    setHoveredIdx(null);
    setStartDate(clampedStart);
    setEndDate(clampedStart > endDate ? clampedStart : endDate);
  };

  const handleEndDateChange = (nextEnd: string) => {
    if (!nextEnd) return;
    const clampedEnd =
      nextEnd > MAX_SESSION_DATE
        ? MAX_SESSION_DATE
        : nextEnd < MIN_SESSION_DATE
        ? MIN_SESSION_DATE
        : nextEnd;
    setTimeframePreset('CUSTOM');
    setHoveredIdx(null);
    setEndDate(clampedEnd);
    setStartDate(clampedEnd < startDate ? clampedEnd : startDate);
  };

  const sessions = useMemo(() => {
    const slice = MARKET_PULSE_SESSIONS.filter(
      (s) => s.date >= startDate && s.date <= endDate
    );
    let runningCum = 0;
    let observed = false;
    return slice.map((s) => {
      const flow =
        exchangeFilter === 'HOSE'
          ? s.hoseNetB
          : exchangeFilter === 'HNX'
          ? s.hnxNetB
          : exchangeFilter === 'UPCoM'
          ? s.upcomNetB
          : observedSum([s.hoseNetB, s.hnxNetB, s.upcomNetB]);
      if (Number.isFinite(flow)) { runningCum += flow; observed = true; }
      return { ...s, flow, runningCum: observed ? runningCum : NaN };
    });
  }, [exchangeFilter, startDate, endDate, MARKET_PULSE_SESSIONS]);

  const latest = sessions[sessions.length - 1];
  const first = sessions[0];
  const cumTotal = latest ? latest.runningCum : 0;
  const vniPeriodChangePct =
    sessions.length >= 2 && first && latest
      ? ((latest.vnIndex - first.vnIndex) / first.vnIndex) * 100
      : 0;
  const maxAbsFlow = Math.max(100, ...sessions.map((s) => Math.abs(s.flow)).filter(Number.isFinite));
  const indexValues = sessions.map(s => s.vnIndex).filter(Number.isFinite);
  const minVni = indexValues.length ? Math.min(...indexValues) : NaN;
  const maxVni = indexValues.length ? Math.max(...indexValues) : NaN;
  const vniSpan = Math.max(1, maxVni - minVni);

  const timeframeLabel =
    timeframePreset === 'CUSTOM'
      ? `${formatShortDate(startDate)}–${formatShortDate(endDate)}`
      : timeframePreset === 'ALL'
      ? t.timeframeAll
      : timeframePreset;

  const { tickers: filteredTickers, sectors } = useMemo(
    () => history.marketBreakdown(startDate, endDate, exchangeFilter), [history, startDate, endDate, exchangeFilter],
  );
  const top10Sectors = useMemo(() => [...sectors].sort((a, b) => sectorSortMode === 'turnover'
    ? b.turnoverB - a.turnoverB : Math.abs(b.netB) - Math.abs(a.netB)).slice(0, 10), [sectors, sectorSortMode]);

  const maxSectorMetric = useMemo(() => {
    return Math.max(
      1,
      ...top10Sectors.map((s) =>
        sectorSortMode === 'turnover' ? s.turnoverB : Math.abs(s.netB)
      )
    );
  }, [top10Sectors, sectorSortMode]);

  const hoveredSession =
    hoveredIdx !== null && sessions[hoveredIdx] ? sessions[hoveredIdx] : latest;

  return (
    <div className="flex-1 p-4 md:p-6 flex flex-col gap-4 min-w-0">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-outline-variant">
        <div
          role="tablist"
          aria-label="Exchange scope filter"
          className="inline-flex items-center gap-1 bg-surface-subtle p-1 rounded-sm border border-outline-variant"
        >
          {(['ALL', 'HOSE', 'HNX', 'UPCoM'] as ExchangeFilter[]).map((ex) => (
            <button
              key={ex}
              type="button"
              role="tab"
              aria-selected={exchangeFilter === ex}
              onClick={() => onSelectExchange(ex)}
              className={`px-3 py-1 rounded-[4px] font-mono text-[11px] font-medium whitespace-nowrap transition-colors ${
                exchangeFilter === ex
                  ? 'bg-surface-card border border-outline-variant text-on-surface'
                  : 'text-on-surface-variant hover:text-on-surface border border-transparent'
              }`}
            >
              {ex === 'ALL' ? t.allExchanges : ex}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label={lang === 'vi' ? 'Khung thời gian' : 'Timeframe'}
            className="inline-flex items-center gap-1 bg-surface-subtle p-1 rounded-sm border border-outline-variant"
          >
            {(['1M', '3M', '6M', '1Y', 'ALL'] as const).map((preset) => (
              <button
                key={preset}
                type="button"
                aria-pressed={timeframePreset === preset}
                onClick={() => handleSelectPreset(preset)}
                className={`px-2.5 py-1 rounded-[4px] font-mono text-[11px] font-medium whitespace-nowrap transition-colors ${
                  timeframePreset === preset
                    ? 'bg-surface-card border border-outline-variant text-on-surface'
                    : 'text-on-surface-variant hover:text-on-surface border border-transparent'
                }`}
              >
                {preset === 'ALL' ? t.timeframeAll : preset}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={timeframePreset === 'CUSTOM'}
              onClick={() => {
                setTimeframePreset('CUSTOM');
                startInputRef.current?.focus();
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] font-mono text-[11px] font-medium whitespace-nowrap transition-colors ${
                timeframePreset === 'CUSTOM'
                  ? 'bg-surface-card border border-outline-variant text-on-surface'
                  : 'text-on-surface-variant hover:text-on-surface border border-transparent'
              }`}
            >
              <Calendar className="w-3 h-3" aria-hidden="true" />
              {t.timeframeCustom}
            </button>
          </div>

          <div className="inline-flex items-center gap-1.5 bg-surface-subtle px-2 py-1 rounded-sm border border-outline-variant">
            <input
              ref={startInputRef}
              type="date"
              aria-label={t.fromDate}
              value={startDate}
              min={MIN_SESSION_DATE}
              max={MAX_SESSION_DATE}
              onChange={(e) => handleStartDateChange(e.target.value)}
              className="bg-surface-card border border-outline-variant rounded-[4px] px-1.5 py-0.5 font-mono text-[11px] text-on-surface focus:outline-none focus:border-inflow tabular-nums"
            />
            <span className="font-mono text-[11px] text-on-surface-variant select-none">→</span>
            <input
              type="date"
              aria-label={t.toDate}
              value={endDate}
              min={MIN_SESSION_DATE}
              max={MAX_SESSION_DATE}
              onChange={(e) => handleEndDateChange(e.target.value)}
              className="bg-surface-card border border-outline-variant rounded-[4px] px-1.5 py-0.5 font-mono text-[11px] text-on-surface focus:outline-none focus:border-inflow tabular-nums"
            />
          </div>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded bg-surface-card border border-outline-variant p-3.5 flex flex-col gap-1">
          <span className="text-[11px] font-medium text-on-surface-variant truncate">
            {t.latestSession} ({exchangeFilter})
          </span>
          <span
            className={`font-mono text-[18px] font-semibold tabular-nums ${
              latest
                ? latest.flow >= 0
                  ? 'text-inflow-text'
                  : 'text-outflow-text'
                : 'text-on-surface-variant'
            }`}
          >
            {latest ? `${formatSigned(latest.flow, 1)}B` : '--'}
          </span>
          <span className="font-mono text-[11px] text-on-surface-variant tabular-nums">
            {latest ? latest.date : `${startDate} → ${endDate}`}
          </span>
        </div>

        <div className="rounded bg-surface-card border border-outline-variant p-3.5 flex flex-col gap-1">
          <span className="text-[11px] font-medium text-on-surface-variant truncate">
            {t.cumFlow} · {timeframeLabel}
          </span>
          <span
            className={`font-mono text-[18px] font-semibold tabular-nums ${
              sessions.length === 0
                ? 'text-on-surface-variant'
                : cumTotal >= 0
                ? 'text-inflow-text'
                : 'text-outflow-text'
            }`}
          >
            {sessions.length > 0 ? `${formatSigned(cumTotal, 1)}B` : '--'}
          </span>
          <span className="font-mono text-[11px] text-on-surface-variant truncate tabular-nums">
            {sessions.length} {t.sessionsLabel} · {t.netInstFlow}
          </span>
        </div>

        <div className="rounded bg-surface-card border border-outline-variant p-3.5 flex flex-col gap-1">
          <span className="text-[11px] font-medium text-on-surface-variant truncate">{t.vniClose}</span>
          <span className="font-mono text-[18px] font-semibold text-on-surface tabular-nums">
            {latest ? fixed(latest.vnIndex, 2) : '--'}
          </span>
          <span
            className={`font-mono text-[11px] tabular-nums ${
              vniPeriodChangePct >= 0 ? 'text-inflow-text' : 'text-outflow-text'
            }`}
          >
            {sessions.length >= 2
              ? `${formatSigned(vniPeriodChangePct, 2)}% (${timeframeLabel})`
              : '--'}
          </span>
        </div>

        <div className="rounded bg-surface-card border border-outline-variant p-3.5 flex flex-col gap-1">
          <span className="text-[11px] font-medium text-on-surface-variant truncate">{t.fxAndBond}</span>
          {reference ? <>
            <span className="font-mono text-[18px] font-semibold text-on-surface tabular-nums">
              {reference.usdVnd.value.toLocaleString(numberLocale)} <span className="text-[11px] font-normal">VND/USD</span>
            </span>
            <span className="font-mono text-[11px] text-on-surface-variant tabular-nums">
              VN10Y: {reference.vn10y.value.toLocaleString(numberLocale, { minimumFractionDigits: 3, maximumFractionDigits: 3 })}%{lang === 'vi' ? '/năm' : ' p.a.'}
            </span>
            <span className="text-[11px] text-on-surface-variant">
              <a href={reference.usdVnd.source} className="text-inflow-text underline" target="_blank" rel="noreferrer">
                {lang === 'vi' ? 'Tỷ giá trung tâm NHNN' : 'SBV central rate'}
              </a>{' · '}
              <a href={reference.vn10y.source} className="text-inflow-text underline" target="_blank" rel="noreferrer">HNX par yield</a>{' · '}
              <time dateTime={reference.date}>{lang === 'vi' ? reference.date.split('-').reverse().join('/') : reference.date}</time>
            </span>
          </> : <span className="text-[12px] text-on-surface-variant">
            {lang === 'vi' ? 'Chưa có số liệu tham chiếu đến ngày đã chọn.' : 'No reference observations through the selected date.'}
          </span>}
        </div>
      </div>

      {/* Main Chart */}
      <article className="rounded bg-surface-card border border-outline-variant p-4 flex flex-col gap-3">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[14px] font-semibold tracking-tight text-on-surface">
              {t.chartTitle} ({exchangeFilter})
            </h2>
            <p className="text-[12px] text-on-surface-variant">{t.chartDesc}</p>
          </div>
          {hoveredSession && (
            <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
              <span className="text-on-surface font-medium">{hoveredSession.date}</span>
              <span className={hoveredSession.flow >= 0 ? 'text-inflow-text' : 'text-outflow-text'}>
                Flow: {formatSigned(hoveredSession.flow, 1)}B
              </span>
              <span className="text-on-surface-variant">VNI: {fixed(hoveredSession.vnIndex, 2)}</span>
            </div>
          )}
        </header>

        {sessions.length === 0 ? (
          <div className="h-[230px] flex items-center justify-center rounded border border-dashed border-outline-variant text-[12px] text-on-surface-variant font-mono">
            {t.noSessionsInRange}
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <svg viewBox="0 0 760 250" className="w-full h-[230px] select-none" role="img" aria-label={t.chartTitle}>
              <line x1={48} x2={720} y1={130} y2={130} stroke="var(--color-outline)" strokeWidth={1} />
              <line x1={48} x2={720} y1={40} y2={40} stroke="var(--color-outline-variant)" strokeWidth={1} />
              <line x1={48} x2={720} y1={220} y2={220} stroke="var(--color-outline-variant)" strokeWidth={1} />

              {sessions.map((s, idx) => {
                const slotW = 660 / sessions.length;
                const barW = Math.max(1.2, Math.min(18, slotW * 0.68));
                const x = 54 + idx * slotW + (slotW - barW) / 2;
                if (!Number.isFinite(s.flow)) return null;
                const h = (Math.abs(s.flow) / maxAbsFlow) * 82;
                const y = s.flow >= 0 ? 130 - h : 130;
                const isHover = hoveredIdx === idx;
                return (
                  <g
                    key={s.date}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="cursor-pointer"
                  >
                    <rect x={54 + idx * slotW} y={20} width={Math.max(2, slotW)} height={210} fill="transparent" />
                    <rect
                      x={x}
                      y={y}
                      width={barW}
                      height={Math.max(2, h)}
                      rx={barW > 3 ? 1.5 : 0.5}
                      fill={s.flow >= 0 ? 'var(--color-inflow)' : 'var(--color-outflow)'}
                      opacity={isHover ? 1 : 0.82}
                    />
                  </g>
                );
              })}

              {sessions.length >= 2 && (
                <polyline
                  fill="none"
                  stroke="var(--color-on-surface)"
                  strokeWidth="1.75"
                  points={sessions
                    .map((s, idx) => {
                      const slotW = 660 / sessions.length;
                      const x = 54 + idx * slotW + slotW / 2;
                      const y = 205 - ((s.vnIndex - minVni) / vniSpan) * 165;
                      return Number.isFinite(y) ? `${x},${y}` : null;
                    })
                    .filter(Boolean).join(' ')}
                />
              )}

              <text x={42} y={48} textAnchor="end" className="fill-inflow-text font-mono text-[10px]">
                +{Math.round(maxAbsFlow)}B
              </text>
              <text x={42} y={134} textAnchor="end" className="fill-on-surface-variant font-mono text-[10px]">
                0
              </text>
              <text x={42} y={216} textAnchor="end" className="fill-outflow-text font-mono text-[10px]">
                -{Math.round(maxAbsFlow)}B
              </text>
              <text x={726} y={44} textAnchor="start" className="fill-on-surface font-mono text-[10px]">
                {fixed(maxVni, 0)}
              </text>
              <text x={726} y={208} textAnchor="start" className="fill-on-surface font-mono text-[10px]">
                {fixed(minVni, 0)}
              </text>

              <text x={54} y={240} textAnchor="start" className="fill-on-surface-variant font-mono text-[10px]">
                {sessions[0].date}
              </text>
              {sessions.length > 4 && (
                <text x={384} y={240} textAnchor="middle" className="fill-on-surface-variant font-mono text-[10px]">
                  {sessions[Math.floor(sessions.length / 2)].date}
                </text>
              )}
              <text x={714} y={240} textAnchor="end" className="fill-on-surface-variant font-mono text-[10px]">
                {sessions[sessions.length - 1].date}
              </text>
            </svg>
          </div>
        )}
      </article>

      {/* Bottom 2-Column Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <article className="xl:col-span-5 rounded bg-surface-card border border-outline-variant p-4 flex flex-col gap-3">
          <header className="flex flex-wrap items-start justify-between gap-2 pb-2 border-b border-outline-variant">
            <div className="min-w-0">
              <h2 className="text-[14px] font-semibold tracking-tight text-on-surface truncate">
                {t.sectorTitle} ({exchangeFilter})
              </h2>
              <p className="text-[11px] text-on-surface-variant">
                {lang === 'vi'
                  ? 'Xếp hạng theo dòng tiền khối ngoại giao dịch mạnh nhất'
                  : 'Ranked by most active institutional foreign flow'}
              </p>
            </div>
            <div className="inline-flex items-center gap-1 bg-surface-subtle p-0.5 rounded-[4px] border border-outline-variant shrink-0">
              <button
                type="button"
                onClick={() => setSectorSortMode('turnover')}
                className={`px-2 py-0.5 rounded-[3px] font-mono text-[10px] font-medium transition-colors ${
                  sectorSortMode === 'turnover'
                    ? 'bg-surface-card border border-outline-variant text-on-surface'
                    : 'text-on-surface-variant hover:text-on-surface border border-transparent'
                }`}
              >
                {lang === 'vi' ? 'Tổng GTGD' : 'Turnover'}
              </button>
              <button
                type="button"
                onClick={() => setSectorSortMode('absNet')}
                className={`px-2 py-0.5 rounded-[3px] font-mono text-[10px] font-medium transition-colors ${
                  sectorSortMode === 'absNet'
                    ? 'bg-surface-card border border-outline-variant text-on-surface'
                    : 'text-on-surface-variant hover:text-on-surface border border-transparent'
                }`}
              >
                {lang === 'vi' ? '|Ròng|' : '|Net|'}
              </button>
            </div>
          </header>
          <div className="flex flex-col gap-2.5">
            {top10Sectors.map((sec, idx) => {
              const isPos = sec.netB >= 0;
              const metricVal =
                sectorSortMode === 'turnover' ? sec.turnoverB : Math.abs(sec.netB);
              const widthPct = Math.min(100, Math.max(8, (metricVal / maxSectorMetric) * 100));
              return (
                <div key={sec.name} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2 text-[12px]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-mono text-[10px] font-semibold text-on-surface-variant tabular-nums w-4 shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="text-on-surface font-medium truncate">
                        {lang === 'vi' ? sec.nameVi.replace('ICB · ', '') : sec.name.replace('ICB · ', '')}
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenTicker(sec.leadTicker)}
                        title={lang === 'vi' ? `Mở phân tích mã ${sec.leadTicker}` : `Open ${sec.leadTicker} in Stock Lab`}
                        className="px-1.5 py-0 rounded-[3px] bg-surface-subtle border border-outline-variant font-mono text-[10px] font-medium text-on-surface-variant hover:text-on-surface hover:border-inflow shrink-0 transition-colors"
                      >
                        {sec.leadTicker}
                      </button>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                      <span className="text-[10px] text-on-surface-variant">
                        {lang === 'vi' ? `GT ${sec.turnoverB.toFixed(0)}B` : `Val ${sec.turnoverB.toFixed(0)}B`}
                      </span>
                      <span
                        className={`text-[12px] font-semibold ${
                          isPos ? 'text-inflow-text' : 'text-outflow-text'
                        }`}
                      >
                        {formatSigned(sec.netB, 1)}B
                      </span>
                    </div>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-surface-subtle overflow-hidden">
                    <div
                      className={`h-full rounded-full ${isPos ? 'bg-inflow' : 'bg-outflow'}`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </article>

        <article className="xl:col-span-7 rounded bg-surface-card border border-outline-variant overflow-hidden">
          <header className="p-4 border-b border-outline-variant flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[14px] font-semibold tracking-tight text-on-surface">
                {t.moversTitle} ({exchangeFilter})
              </h2>
              <p className="text-[12px] text-on-surface-variant">{t.moversDesc}</p>
            </div>
            <span className="font-mono text-[11px] font-medium text-on-surface-variant whitespace-nowrap">
              {filteredTickers.length} {t.tickersCount}
            </span>
          </header>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead className="bg-surface-subtle border-b border-outline-variant">
                <tr>
                  <th className="px-4 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider whitespace-nowrap">{t.colTicker}</th>
                  <th className="px-3 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider whitespace-nowrap">{t.colSector}</th>
                  <th className="px-3 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right whitespace-nowrap">{t.colBuy}</th>
                  <th className="px-3 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right whitespace-nowrap">{t.colSell}</th>
                  <th className="px-4 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right whitespace-nowrap">{t.colNet}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {filteredTickers.map((item) => {
                  const isPos = item.netB >= 0;
                  return (
                    <tr
                      key={item.ticker}
                      onClick={() => onOpenTicker(item.ticker)}
                      className="hover:bg-surface-subtle cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[12px] font-semibold text-on-surface">{item.ticker}</span>
                          <span
                            className="text-[11px] text-on-surface-variant truncate max-w-[160px]"
                            title={lang === 'vi' ? item.nameVi : item.name}
                          >
                            {lang === 'vi' ? item.nameVi : item.name}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2 text-[12px] text-on-surface-variant whitespace-nowrap">
                        {lang === 'vi' ? item.sectorVi : item.sector}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-[12px] text-on-surface-variant tabular-nums">
                        {fixed(item.buyB)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-[12px] text-on-surface-variant tabular-nums">
                        {fixed(item.sellB)}
                      </td>
                      <td
                        className={`px-4 py-2 text-right font-mono text-[12px] font-semibold tabular-nums ${
                          isPos ? 'text-inflow-text' : 'text-outflow-text'
                        }`}
                      >
                        {formatSigned(item.netB, 1)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </article>
      </div>
    </div>
  );
};
