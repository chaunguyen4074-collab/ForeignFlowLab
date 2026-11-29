import React from 'react';
import { Maximize2, PanelRightClose, Pin, PinOff } from 'lucide-react';
import { UILang, UI_COPY } from '../i18n';
import { fixed } from '../display';
import { observedSum } from '../../finance/uxHistory';
import { LiveOutsideSessionNotice } from './LiveOutsideSessionNotice';
import type { ExchangeFilter, ExchangeSummary, LiveTickerItem } from '../../finance/marketTypes';

interface LiveDrawerProps {
  lang: UILang;
  isOpen: boolean;
  isPinned: boolean;
  isLive: boolean;
  outsideSession: boolean;
  liveTime: string;
  exchanges: ExchangeSummary[];
  tickers: LiveTickerItem[];
  onTogglePin: () => void;
  onMaximize: () => void;
  onClose: () => void;
  onSelectTicker: (ticker: string) => void;
  onSelectExchange: (exchange: ExchangeFilter) => void;
}

export const LiveDrawer: React.FC<LiveDrawerProps> = ({
  lang,
  isOpen,
  isPinned,
  isLive,
  outsideSession,
  liveTime,
  exchanges,
  tickers,
  onTogglePin,
  onMaximize,
  onClose,
  onSelectTicker,
  onSelectExchange,
}) => {
  if (!isOpen) return null;

  const t = UI_COPY[lang].liveMonitor;
  const totalBuy = observedSum(exchanges.map(e => e.buyB));
  const totalSell = observedSum(exchanges.map(e => e.sellB));
  const totalNet = observedSum(exchanges.map(e => e.netB));
  const totalTurnover = totalBuy + totalSell;
  const inflowPct = totalTurnover > 0 ? (totalBuy / totalTurnover) * 100 : NaN;
  const outflowPct = 100 - inflowPct;

  return (
    <aside
      aria-label={t.title}
      className={`w-full lg:w-[420px] shrink-0 bg-surface-card border-t lg:border-t-0 lg:border-l border-outline-variant flex flex-col transition-colors ${
        isPinned ? 'lg:sticky lg:top-[56px] lg:h-[calc(100vh-56px)]' : ''
      }`}
    >
      {/* Drawer Header */}
      <div className="px-4 py-3 border-b border-outline-variant flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${isLive ? 'bg-inflow' : 'bg-outline'}`}
            aria-hidden="true"
          />
          <h2 className="text-[14px] font-semibold tracking-tight text-on-surface truncate">
            {t.title}
          </h2>
          <span className="font-mono text-[11px] font-medium text-on-surface-variant tabular-nums shrink-0">
            {liveTime}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            aria-label={t.maximize}
            title={t.maximize}
            onClick={onMaximize}
            className="inline-flex items-center justify-center w-8 h-8 rounded-sm border border-outline-variant bg-surface-card text-on-surface-variant hover:bg-surface-subtle hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inflow transition-colors"
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-pressed={isPinned}
            aria-label={t.pin}
            title={t.pin}
            onClick={onTogglePin}
            className={`inline-flex items-center justify-center w-8 h-8 rounded-sm border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inflow ${
              isPinned
                ? 'border-outline-variant bg-surface-subtle text-on-surface'
                : 'border-outline-variant bg-surface-card text-on-surface-variant hover:bg-surface-subtle hover:text-on-surface'
            }`}
          >
            {isPinned ? <Pin className="w-3.5 h-3.5" aria-hidden="true" /> : <PinOff className="w-3.5 h-3.5" aria-hidden="true" />}
          </button>
          <button
            type="button"
            aria-label={t.collapse}
            title={t.collapse}
            onClick={onClose}
            className="inline-flex items-center justify-center w-8 h-8 rounded-sm border border-outline-variant bg-surface-card text-on-surface-variant hover:bg-surface-subtle hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inflow transition-colors"
          >
            <PanelRightClose className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {outsideSession && <div className="px-4 pt-3"><LiveOutsideSessionNotice lang={lang} /></div>}

      {/* All Exchanges Summary */}
      <section className="p-4 border-b border-outline-variant flex flex-col gap-3" aria-label={t.allExSummary}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-on-surface-variant uppercase tracking-wider truncate">
            {t.allExSummary}
          </span>
          <span className="font-mono text-[11px] font-medium text-on-surface-variant whitespace-nowrap">
            {t.unitB}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div className="p-2.5 rounded-sm bg-surface border border-outline-variant flex flex-col gap-1 min-w-0">
            <span className="text-[11px] font-medium text-on-surface-variant truncate">{t.buyValue}</span>
            <span className="font-mono text-[13px] font-semibold text-inflow-text tabular-nums">
              {fixed(totalBuy, 1)}
            </span>
          </div>
          <div className="p-2.5 rounded-sm bg-surface border border-outline-variant flex flex-col gap-1 min-w-0">
            <span className="text-[11px] font-medium text-on-surface-variant truncate">{t.sellValue}</span>
            <span className="font-mono text-[13px] font-semibold text-outflow-text tabular-nums">
              {fixed(totalSell, 1)}
            </span>
          </div>
          <div
            className={`p-2.5 rounded-sm border border-outline-variant flex flex-col gap-1 min-w-0 ${
              totalNet >= 0 ? 'bg-inflow-surface' : 'bg-outflow-surface'
            }`}
          >
            <span
              className={`text-[11px] font-medium truncate ${
                totalNet >= 0 ? 'text-on-inflow-surface' : 'text-on-outflow-surface'
              }`}
            >
              {t.netValue}
            </span>
            <span
              className={`font-mono text-[13px] font-semibold tabular-nums ${
                totalNet >= 0 ? 'text-on-inflow-surface' : 'text-on-outflow-surface'
              }`}
            >
              {totalNet >= 0 ? '+' : ''}
              {fixed(totalNet, 1)}
            </span>
          </div>
        </div>

        {/* Proportion bar */}
        <div className="flex flex-col gap-1">
          <div className="w-full h-2 rounded-full bg-surface-subtle overflow-hidden flex">
            <div className="h-full bg-inflow transition-all duration-300" style={{ width: `${Number.isFinite(inflowPct) ? inflowPct : 0}%` }} />
            <div className="h-full bg-outflow transition-all duration-300" style={{ width: `${Number.isFinite(outflowPct) ? outflowPct : 0}%` }} />
          </div>
          <div className="flex items-center justify-between font-mono text-[11px] font-medium text-on-surface-variant tabular-nums">
            <span>{Number.isFinite(inflowPct) ? fixed(inflowPct, 1) + '%' : '—'} {t.inflowPct}</span>
            <span>{Number.isFinite(outflowPct) ? fixed(outflowPct, 1) + '%' : '—'} {t.outflowPct}</span>
          </div>
        </div>
      </section>

      {/* Exchange Breakdown */}
      <section className="p-4 border-b border-outline-variant flex flex-col gap-2.5" aria-label={t.exBreakdown}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-on-surface-variant uppercase tracking-wider truncate">
            {t.exBreakdown}
          </span>
          <span className="font-mono text-[11px] font-medium text-on-surface-variant whitespace-nowrap">
            NET / BUY / SELL
          </span>
        </div>
        <div className="flex flex-col gap-1.5">
          {exchanges.map((ex) => {
            const isPos = ex.netB >= 0;
            return (
              <button
                key={ex.exchange}
                type="button"
                onClick={() => onSelectExchange(ex.exchange)}
                className="w-full px-3 py-2 rounded-sm bg-surface border border-outline-variant hover:bg-surface-subtle transition-colors flex items-center justify-between gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inflow"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`w-1.5 h-4 rounded-[2px] ${isPos ? 'bg-inflow' : 'bg-outflow'}`}
                    aria-hidden="true"
                  />
                  <span className="font-mono text-[12px] font-medium text-on-surface">
                    {ex.exchange}
                  </span>
                </div>
                <div className="flex items-center gap-3 font-mono text-[11px] font-medium tabular-nums">
                  <span className="text-on-surface-variant">
                    {fixed(ex.buyB, 1)} /{' '}
                    {fixed(ex.sellB, 1)}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-[4px] min-w-[64px] text-right ${
                      isPos
                        ? 'bg-inflow-surface text-on-inflow-surface'
                        : 'bg-outflow-surface text-on-outflow-surface'
                    }`}
                  >
                    {isPos ? '+' : ''}
                    {fixed(ex.netB, 1)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Top 10 Active Foreign Flow Table */}
      <section className="flex-1 flex flex-col min-h-0" aria-label={t.top10Title}>
        <div className="px-4 py-2.5 flex items-center justify-between border-b border-outline-variant gap-2">
          <span className="text-[11px] font-medium text-on-surface-variant uppercase tracking-wider truncate">
            {t.top10Title}
          </span>
          <span className="font-mono text-[11px] font-medium text-on-surface-variant tabular-nums whitespace-nowrap">
            {t.activeBadge}
          </span>
        </div>
        <div className="flex-1 overflow-y-auto">
          <table className="w-full border-collapse text-left">
            <thead className="sticky top-0 bg-surface-subtle border-b border-outline-variant">
              <tr>
                <th scope="col" className="px-4 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider">
                  {t.colTicker}
                </th>
                <th scope="col" className="px-3 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right">
                  {t.colNet}
                </th>
                <th scope="col" className="px-3 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right">
                  {t.colVol}
                </th>
                <th scope="col" className="px-4 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right">
                  {t.colTime}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {tickers.map((item) => {
                const isPos = item.netB >= 0;
                return (
                  <tr
                    key={item.ticker}
                    onClick={() => onSelectTicker(item.ticker)}
                    className="hover:bg-surface-subtle cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-2 font-mono text-[12px] font-semibold text-on-surface">
                      {item.ticker}
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-mono text-[12px] font-medium tabular-nums ${
                        isPos ? 'text-inflow-text' : 'text-outflow-text'
                      }`}
                    >
                      {isPos ? '+' : ''}
                      {fixed(item.netB, 1)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-[12px] font-medium text-on-surface-variant tabular-nums">
                      {fixed(item.volK, 1)}
                    </td>
                    <td className="px-4 py-2 text-right font-mono text-[11px] font-medium text-on-surface-variant tabular-nums">
                      {item.time}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </aside>
  );
};
