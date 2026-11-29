import React, { useMemo, useState } from 'react';
import type { TapePrintItem } from '../../finance/liveSummary';
import { ArrowUpDown, ArrowUpRight, Download, Pin, Search } from 'lucide-react';
import { UILang, UI_COPY } from '../i18n';
import type { ExchangeFilter, ExchangeSummary, LiveTickerItem, OrderBookLevel, OrderBookQuote } from '../../finance/marketTypes';
import { fixed, formatSigned } from '../display';
import { observedSum } from '../../finance/uxHistory';
import { LiveOutsideSessionNotice } from './LiveOutsideSessionNotice';

interface LiveForeignTapeViewProps {
  lang: UILang;
  isLive: boolean;
  onToggleLive: () => void;
  liveTime: string;
  exchanges: ExchangeSummary[];
  tickers: LiveTickerItem[];
  prints: TapePrintItem[];
  depth: OrderBookLevel[];
  quotes: OrderBookQuote[];
  selectedBookTicker: string | null;
  onSelectBookTicker: (symbol: string | null) => void;
  streamState: string;
  outsideSession: boolean;
  onOpenTicker: (ticker: string) => void;
  onSelectExchangePulse: (ex: ExchangeFilter) => void;
  onDockAsDrawer: () => void;
}

type SortField = 'netB' | 'volK' | 'time';

export const LiveForeignTapeView: React.FC<LiveForeignTapeViewProps> = ({
  lang,
  isLive,
  onToggleLive,
  liveTime,
  exchanges,
  tickers,
  prints,
  depth: selectedBookDepth,
  quotes,
  selectedBookTicker,
  onSelectBookTicker: setSelectedBookTicker,
  streamState,
  outsideSession,
  onOpenTicker,
  onSelectExchangePulse,
  onDockAsDrawer,
}) => {
  const t = UI_COPY[lang].liveMonitor;
  const [exchangeFilter, setExchangeFilter] = useState<ExchangeFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('netB');
  const [sortDesc, setSortDesc] = useState<boolean>(true);

  const totalBuy = observedSum(exchanges.map(e => e.buyB));
  const totalSell = observedSum(exchanges.map(e => e.sellB));
  const totalNet = observedSum(exchanges.map(e => e.netB));
  const totalTurnover = totalBuy + totalSell;
  const inflowPct = totalTurnover > 0 ? (totalBuy / totalTurnover) * 100 : NaN;
  const outflowPct = 100 - inflowPct;

  const filteredTickers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = tickers.filter((item) => {
      if (exchangeFilter !== 'ALL' && item.exchange !== exchangeFilter) return false;
      if (
        q &&
        !item.ticker.toLowerCase().includes(q) &&
        !item.name.toLowerCase().includes(q) &&
        !item.nameVi.toLowerCase().includes(q) &&
        !item.sector.toLowerCase().includes(q) &&
        !item.sectorVi.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      let diff = 0;
      if (sortField === 'netB') diff = (Number.isFinite(a.netB) ? Math.abs(a.netB) : -1) - (Number.isFinite(b.netB) ? Math.abs(b.netB) : -1);
      else if (sortField === 'volK') diff = (Number.isFinite(a.volK) ? a.volK : -1) - (Number.isFinite(b.volK) ? b.volK : -1);
      else diff = a.time.localeCompare(b.time);
      return sortDesc ? -diff : diff;
    }).slice(0, 10);
  }, [tickers, exchangeFilter, searchQuery, sortField, sortDesc]);

  const filteredPrints = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return prints.filter((p) => {
      if (selectedBookTicker && p.ticker !== selectedBookTicker) return false;
      if (exchangeFilter !== 'ALL' && p.exchange !== exchangeFilter) return false;
      if (q && !p.ticker.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [prints, exchangeFilter, searchQuery, selectedBookTicker]);

  const selectedBookProfile = tickers.find(item => item.ticker === selectedBookTicker);
  const filteredOrderBookQuotes = quotes.filter(quote => exchangeFilter === 'ALL'
    || tickers.some(ticker => ticker.ticker === quote.ticker && ticker.exchange === exchangeFilter));

  const maxDepthVol = useMemo(() => {
    if (selectedBookDepth.length === 0) return 100;
    return Math.max(
      1,
      ...selectedBookDepth.flatMap((lvl) => [lvl.bidVolK, lvl.askVolK]).filter(Number.isFinite)
    );
  }, [selectedBookDepth]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDesc((d) => !d);
    } else {
      setSortField(field);
      setSortDesc(true);
    }
  };

  const exportTapeCsv = () => {
    const header = 'Ticker,Name,Exchange,Sector,Buy_B,Sell_B,Net_B,Volume_K,Time\n';
    const rows = filteredTickers
      .map(
        (item) =>
          `${item.ticker},"${lang === 'vi' ? item.nameVi : item.name}",${item.exchange},"${lang === 'vi' ? item.sectorVi : item.sector}",${fixed(item.buyB, 1)},${fixed(item.sellB, 1)},${fixed(item.netB, 1)},${item.volK},${item.time}`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `live_foreign_monitor_${liveTime.replace(/:/g, '')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 p-4 md:p-6 flex flex-col gap-4 min-w-0">
      {/* Page Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-outline-variant">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${isLive ? 'bg-inflow' : 'bg-outline'}`}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-[18px] font-semibold tracking-tight text-on-surface">
                {t.title}
              </h1>
              <span className="font-mono text-[12px] font-medium text-on-surface-variant tabular-nums">
                {liveTime}
              </span>
            </div>
            <p className="text-[12px] text-on-surface-variant">{t.subtitle}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Tape exchange filter"
            className="inline-flex items-center gap-1 bg-surface-subtle p-1 rounded-sm border border-outline-variant"
          >
            {(['ALL', 'HOSE', 'HNX', 'UPCoM'] as ExchangeFilter[]).map((ex) => (
              <button
                key={ex}
                type="button"
                role="tab"
                aria-selected={exchangeFilter === ex}
                onClick={() => setExchangeFilter(ex)}
                className={`px-2.5 py-1 rounded-[4px] font-mono text-[11px] font-medium whitespace-nowrap transition-colors ${
                  exchangeFilter === ex
                    ? 'bg-surface-card border border-outline-variant text-on-surface'
                    : 'text-on-surface-variant hover:text-on-surface border border-transparent'
                }`}
              >
                {ex === 'ALL' ? t.allExchanges : ex}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-on-surface-variant absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              aria-label={t.searchPlaceholder}
              className="pl-8 pr-3 py-1 rounded-sm bg-surface-card border border-outline-variant text-[12px] text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:ring-2 focus:ring-inflow w-[150px]"
            />
          </div>

          <button
            type="button"
            onClick={onToggleLive}
            className={`px-3 py-1.5 rounded-sm border font-mono text-[11px] font-medium whitespace-nowrap transition-colors ${
              isLive
                ? 'bg-inflow-surface border-inflow/40 text-on-inflow-surface'
                : 'bg-surface-subtle border-outline-variant text-on-surface-variant'
            }`}
          >
            {isLive ? t.streamLive : streamState === 'paused' ? t.streamPaused
              : streamState === 'disabled' ? (lang === 'vi' ? 'Bản web chỉ có dữ liệu lịch sử' : 'Historical data only')
              : outsideSession ? (lang === 'vi' ? 'Ngoài phiên giao dịch' : 'Outside trading hours')
              : ['failed', 'disconnected'].includes(streamState)
              ? (lang === 'vi' ? 'Mất kết nối SSI' : 'SSI disconnected') : (lang === 'vi' ? 'Chờ dữ liệu SSI' : 'Waiting for SSI data')}
          </button>

          <button
            type="button"
            onClick={onDockAsDrawer}
            title={t.pin}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-outline-variant bg-surface-card hover:bg-surface-subtle text-[12px] font-medium text-on-surface whitespace-nowrap transition-colors"
          >
            <Pin className="w-3.5 h-3.5" aria-hidden="true" />
            {t.pin}
          </button>

          <button
            type="button"
            onClick={exportTapeCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-primary text-on-primary text-[12px] font-medium whitespace-nowrap hover:opacity-95 transition-opacity"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            {t.exportCsv}
          </button>
        </div>
      </div>

      {outsideSession && <LiveOutsideSessionNotice lang={lang} />}

      {/* All Exchanges Summary Strip */}
      <section className="rounded bg-surface-card border border-outline-variant p-4 flex flex-col gap-3" aria-label={t.allExSummary}>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3 rounded-sm bg-surface border border-outline-variant flex flex-col gap-1">
            <span className="text-[11px] font-medium text-on-surface-variant">{t.buyValue}</span>
            <span className="font-mono text-[18px] font-semibold text-inflow-text tabular-nums">
              {fixed(totalBuy, 1)} B
            </span>
          </div>
          <div className="p-3 rounded-sm bg-surface border border-outline-variant flex flex-col gap-1">
            <span className="text-[11px] font-medium text-on-surface-variant">{t.sellValue}</span>
            <span className="font-mono text-[18px] font-semibold text-outflow-text tabular-nums">
              {fixed(totalSell, 1)} B
            </span>
          </div>
          <div
            className={`p-3 rounded-sm border border-outline-variant flex flex-col gap-1 ${
              totalNet >= 0 ? 'bg-inflow-surface' : 'bg-outflow-surface'
            }`}
          >
            <span
              className={`text-[11px] font-medium ${
                totalNet >= 0 ? 'text-on-inflow-surface' : 'text-on-outflow-surface'
              }`}
            >
              {t.netValue}
            </span>
            <span
              className={`font-mono text-[18px] font-semibold tabular-nums ${
                totalNet >= 0 ? 'text-on-inflow-surface' : 'text-on-outflow-surface'
              }`}
            >
              {formatSigned(totalNet, 1)} B
            </span>
          </div>
          <div className="p-3 rounded-sm bg-surface border border-outline-variant flex flex-col gap-1">
            <span className="text-[11px] font-medium text-on-surface-variant">{t.totalTurnover}</span>
            <span className="font-mono text-[18px] font-semibold text-on-surface tabular-nums">
              {fixed(totalTurnover, 1)} B
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="w-full h-2.5 rounded-full bg-surface-subtle overflow-hidden flex">
            <div className="h-full bg-inflow transition-all duration-300" style={{ width: `${Number.isFinite(inflowPct) ? inflowPct : 0}%` }} />
            <div className="h-full bg-outflow transition-all duration-300" style={{ width: `${Number.isFinite(outflowPct) ? outflowPct : 0}%` }} />
          </div>
          <div className="flex items-center justify-between font-mono text-[11px] font-medium text-on-surface-variant tabular-nums">
            <span>{Number.isFinite(inflowPct) ? fixed(inflowPct, 1) + '%' : '—'} {t.inflowPct}</span>
            <span>{Number.isFinite(outflowPct) ? fixed(outflowPct, 1) + '%' : '—'} {t.outflowPct}</span>
          </div>
        </div>
      </section>

      {/* Main 2-Column Content: Top 10 Active Foreign Flow (Left 7 cols) + Per-Ticker Order Book & Recent Prints (Right 5 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Top 10 Active Foreign Flow Table */}
        <article className="xl:col-span-7 rounded bg-surface-card border border-outline-variant overflow-hidden">
          <header className="p-4 border-b border-outline-variant flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[14px] font-semibold tracking-tight text-on-surface">
                {lang === 'vi' ? '10 mã giao dịch sôi động nhất' : t.top10Title}
              </h2>
              <p className="text-[12px] text-on-surface-variant">
                {lang === 'vi'
                  ? 'Khối lượng khớp lệnh lũy kế trong phiên · HOSE, HNX và UPCoM · Chọn mã để xem sổ lệnh kế bên'
                  : 'Cumulative intraday foreign volume across HOSE, HNX & UPCoM · Click a ticker to inspect its order book'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {selectedBookTicker ? (
                <button
                  type="button"
                  onClick={() => setSelectedBookTicker(null)}
                  className="px-2.5 py-1 rounded-[4px] bg-inflow-surface text-on-inflow-surface font-mono text-[11px] font-semibold whitespace-nowrap hover:opacity-90 transition-opacity"
                >
                  {lang === 'vi' ? `Sổ lệnh: ${selectedBookTicker} ×` : `Book: ${selectedBookTicker} ×`}
                </button>
              ) : (
                <span className="font-mono text-[11px] font-medium text-on-surface-variant tabular-nums whitespace-nowrap">
                  {t.activeBadge}
                </span>
              )}
            </div>
          </header>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead className="bg-surface-subtle border-b border-outline-variant">
                <tr>
                  <th className="px-4 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider whitespace-nowrap">{t.colTicker}</th>
                  <th className="px-2.5 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider whitespace-nowrap">{t.colEx}</th>
                  <th className="px-2.5 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right whitespace-nowrap">{t.colBuy}</th>
                  <th className="px-2.5 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right whitespace-nowrap">{t.colSell}</th>
                  <th className="px-2.5 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('netB')}
                      className="inline-flex items-center gap-1 hover:text-on-surface"
                    >
                      {t.colNet}
                      <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </th>
                  <th className="px-2.5 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('volK')}
                      className="inline-flex items-center gap-1 hover:text-on-surface"
                    >
                      {t.colVol}
                      <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </th>
                  <th className="px-3 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('time')}
                      className="inline-flex items-center gap-1 hover:text-on-surface"
                    >
                      {t.colTime}
                      <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </th>
                  <th className="px-3 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right whitespace-nowrap">
                    <span className="sr-only">{lang === 'vi' ? 'Chi tiết' : 'Inspect'}</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {filteredTickers.map((item) => {
                  const isPos = item.netB >= 0;
                  const isSelected = selectedBookTicker === item.ticker;
                  return (
                    <tr
                      key={item.ticker}
                      onClick={() =>
                        setSelectedBookTicker(selectedBookTicker === item.ticker ? null : item.ticker)
                      }
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-inflow-surface/55'
                          : 'hover:bg-surface-subtle'
                      }`}
                    >
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-mono text-[12px] font-semibold ${
                              isSelected ? 'text-inflow-text underline underline-offset-2' : 'text-on-surface'
                            }`}
                          >
                            {item.ticker}
                          </span>
                          <span
                            className="text-[11px] text-on-surface-variant truncate max-w-[145px]"
                            title={lang === 'vi' ? item.nameVi : item.name}
                          >
                            {lang === 'vi' ? item.nameVi : item.name}
                          </span>
                        </div>
                      </td>
                      <td className="px-2.5 py-2.5 font-mono text-[11px] text-on-surface-variant">
                        {item.exchange}
                      </td>
                      <td className="px-2.5 py-2.5 text-right font-mono text-[12px] text-on-surface-variant tabular-nums">
                        {fixed(item.buyB, 1)}
                      </td>
                      <td className="px-2.5 py-2.5 text-right font-mono text-[12px] text-on-surface-variant tabular-nums">
                        {fixed(item.sellB, 1)}
                      </td>
                      <td
                        className={`px-2.5 py-2.5 text-right font-mono text-[12px] font-semibold tabular-nums ${
                          isPos ? 'text-inflow-text' : 'text-outflow-text'
                        }`}
                      >
                        {formatSigned(item.netB, 1)}
                      </td>
                      <td className="px-2.5 py-2.5 text-right font-mono text-[12px] text-on-surface-variant tabular-nums">
                        {fixed(item.volK, 1)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-[11px] text-on-surface-variant tabular-nums">
                        {item.time}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenTicker(item.ticker);
                          }}
                          title={lang === 'vi' ? `Phân tích sâu ${item.ticker}` : `Open ${item.ticker} in Stock Lab`}
                          aria-label={lang === 'vi' ? `Mở phân tích ${item.ticker}` : `Inspect ${item.ticker}`}
                          className="inline-flex items-center justify-center w-6 h-6 rounded-[4px] border border-outline-variant bg-surface-card text-on-surface-variant hover:text-on-surface hover:border-inflow transition-colors"
                        >
                          <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </article>

        {/* Right Column: Side-by-Side Order Book + Recent Matched Prints + Exchange Breakdown */}
        <div className="xl:col-span-5 flex flex-col gap-4 min-w-0">
          {/* Combined Sổ lệnh & Khớp lệnh gần đây Card */}
          <article className="rounded bg-surface-card border border-outline-variant overflow-hidden flex flex-col">
            {/* Sổ lệnh Header */}
            <header className="p-4 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-[14px] font-semibold tracking-tight text-on-surface">
                    {lang === 'vi' ? 'Sổ lệnh' : t.orderBookTitle}
                    {selectedBookTicker ? ` — ${selectedBookTicker}` : ''}
                  </h2>
                  {selectedBookProfile && (
                    <span className="text-[11px] text-on-surface-variant truncate">
                      {lang === 'vi' ? selectedBookProfile.nameVi : selectedBookProfile.name}
                    </span>
                  )}
                </div>
                <p className="text-[12px] text-on-surface-variant mt-0.5">
                  {selectedBookTicker
                    ? lang === 'vi'
                      ? `Độ sâu giá đặt mua / bán của mã ${selectedBookTicker}.`
                      : `SSI bid/ask order book depth for ${selectedBookTicker}.`
                    : lang === 'vi'
                    ? 'Chọn mã từ bảng giao dịch sôi động hoặc nhấn vào dòng bên dưới.'
                    : 'Select a ticker from the active table or click any quote row below.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBookTicker(null)}
                className={`px-3 py-1.5 rounded-sm border text-[12px] font-medium whitespace-nowrap transition-colors ${
                  selectedBookTicker === null
                    ? 'bg-surface-subtle border-outline text-on-surface'
                    : 'bg-surface-card border-outline-variant text-on-surface-variant hover:text-on-surface hover:bg-surface-subtle'
                }`}
              >
                {lang === 'vi' ? 'Toàn thị trường' : 'All Market'}
              </button>
            </header>

            {/* Order Book Depth Table */}
            <div className="overflow-x-auto px-4 pb-3">
              <table className="w-full border-collapse text-left">
                <thead className="bg-surface-subtle border-y border-outline-variant">
                  <tr>
                    <th className="px-2.5 py-2 text-[11px] font-medium text-on-surface-variant uppercase whitespace-nowrap">
                      {selectedBookTicker
                        ? lang === 'vi'
                          ? 'Bước'
                          : 'Lvl'
                        : t.colTicker}
                    </th>
                    <th className="px-2.5 py-2 text-[11px] font-medium text-inflow-text uppercase text-right whitespace-nowrap">
                      {t.colBidVol}
                    </th>
                    <th className="px-2.5 py-2 text-[11px] font-medium text-inflow-text uppercase text-right whitespace-nowrap">
                      {t.colBidPrice}
                    </th>
                    <th className="px-2.5 py-2 text-[11px] font-medium text-outflow-text uppercase text-right whitespace-nowrap">
                      {t.colAskPrice}
                    </th>
                    <th className="px-2.5 py-2 text-[11px] font-medium text-outflow-text uppercase text-right whitespace-nowrap">
                      {t.colAskVol}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant font-mono text-[11px] tabular-nums">
                  {selectedBookTicker
                    ? selectedBookDepth.map((lvl) => {
                        const bidRatio = Math.min(100, Math.round((lvl.bidVolK / maxDepthVol) * 100));
                        const askRatio = Math.min(100, Math.round((lvl.askVolK / maxDepthVol) * 100));
                        return (
                          <tr key={lvl.level} className="hover:bg-surface-subtle transition-colors">
                            <td className="px-2.5 py-2 font-semibold text-on-surface-variant">
                              #{lvl.level}
                            </td>
                            <td className="px-2.5 py-2 text-right font-medium text-inflow-text relative">
                              <span
                                className="inline-block absolute right-1 top-1 bottom-1 rounded-[2px] bg-inflow/12 pointer-events-none"
                                style={{ width: `${Number.isFinite(bidRatio) ? bidRatio * 0.78 : 0}%` }}
                                aria-hidden="true"
                              />
                              <span className="relative z-10">{fixed(lvl.bidVolK, 1)}K</span>
                            </td>
                            <td className="px-2.5 py-2 text-right text-on-surface font-semibold">
                              {fixed(lvl.bidPrice * 1000, 0)}
                            </td>
                            <td className="px-2.5 py-2 text-right text-on-surface font-semibold">
                              {fixed(lvl.askPrice * 1000, 0)}
                            </td>
                            <td className="px-2.5 py-2 text-right font-medium text-outflow-text relative">
                              <span
                                className="inline-block absolute left-1 top-1 bottom-1 rounded-[2px] bg-outflow/12 pointer-events-none"
                                style={{ width: `${Number.isFinite(askRatio) ? askRatio * 0.78 : 0}%` }}
                                aria-hidden="true"
                              />
                              <span className="relative z-10">{fixed(lvl.askVolK, 1)}K</span>
                            </td>
                          </tr>
                        );
                      })
                    : filteredOrderBookQuotes.slice(0, 6).map((q) => (
                        <tr
                          key={q.ticker}
                          onClick={() => setSelectedBookTicker(q.ticker)}
                          className="hover:bg-surface-subtle cursor-pointer transition-colors"
                        >
                          <td className="px-2.5 py-2 font-semibold text-on-surface">{q.ticker}</td>
                          <td className="px-2.5 py-2 text-right text-inflow-text font-medium">{q.bidVolK.toFixed(1)}K</td>
                          <td className="px-2.5 py-2 text-right text-on-surface">
                            {(q.bidPrice * 1000).toLocaleString('en-US')}
                          </td>
                          <td className="px-2.5 py-2 text-right text-on-surface">
                            {(q.askPrice * 1000).toLocaleString('en-US')}
                          </td>
                          <td className="px-2.5 py-2 text-right text-outflow-text font-medium">{q.askVolK.toFixed(1)}K</td>
                        </tr>
                      ))}
                </tbody>
              </table>
            </div>

            {/* Khớp lệnh gần đây Section (inside same panel directly below Sổ lệnh) */}
            <div className="border-t border-outline-variant px-4 pt-3.5 pb-2 flex items-center justify-between gap-2">
              <h3 className="text-[13px] font-semibold tracking-tight text-on-surface">
                {lang === 'vi' ? 'Khớp lệnh gần đây' : t.printsTitle}
              </h3>
              <span className="font-mono text-[11px] font-medium text-on-surface-variant">
                {selectedBookTicker ?? (lang === 'vi' ? 'Toàn thị trường' : 'All Market')} ({filteredPrints.length})
              </span>
            </div>

            <div className="px-4 pb-3 overflow-x-auto">
              <div className="max-h-[220px] overflow-y-auto">
                <table className="w-full border-collapse text-left">
                  <thead className="sticky top-0 bg-surface-subtle border-y border-outline-variant">
                    <tr>
                      <th className="px-2.5 py-2 text-[11px] font-medium text-on-surface-variant uppercase whitespace-nowrap">
                        {lang === 'vi' ? 'Mã' : 'Ticker'}
                      </th>
                      <th className="px-2.5 py-2 text-[11px] font-medium text-on-surface-variant uppercase whitespace-nowrap">
                        {lang === 'vi' ? 'Giờ khớp' : 'Time'}
                      </th>
                      <th className="px-2.5 py-2 text-[11px] font-medium text-on-surface-variant uppercase text-right whitespace-nowrap">
                        {lang === 'vi' ? 'Giá (đ)' : 'Price (đ)'}
                      </th>
                      <th className="px-2.5 py-2 text-[11px] font-medium text-on-surface-variant uppercase text-right whitespace-nowrap">
                        {lang === 'vi' ? 'KL' : 'Vol'}
                      </th>
                      <th className="px-2.5 py-2 text-[11px] font-medium text-on-surface-variant uppercase text-right whitespace-nowrap">
                        {lang === 'vi' ? 'Chiều chủ động' : 'Aggressor side'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant font-mono text-[11px] tabular-nums">
                    {filteredPrints.map((p) => {
                      const matchPrice = p.price;
                      return (
                        <tr
                          key={p.id}
                          onClick={() => setSelectedBookTicker(p.ticker)}
                          className="hover:bg-surface-subtle cursor-pointer transition-colors"
                        >
                          <td className="px-2.5 py-2 font-semibold text-on-surface">{p.ticker}</td>
                          <td className="px-2.5 py-2 text-on-surface-variant">{p.time}</td>
                          <td className="px-2.5 py-2 text-right text-on-surface">
                            {matchPrice.toLocaleString('en-US')}
                          </td>
                          <td className="px-2.5 py-2 text-right text-on-surface-variant">
                            {(p.volK * 1000).toLocaleString('en-US')}
                          </td>
                          <td className="px-2.5 py-2 text-right">
                            <span
                              className={`inline-block px-1.5 py-0.5 rounded-[3px] text-[10px] font-semibold ${
                                p.side === 'BUY'
                                  ? 'bg-inflow-surface text-on-inflow-surface'
                                  : 'bg-outflow-surface text-on-outflow-surface'
                              }`}
                            >
                              {p.side === 'BUY' ? (lang === 'vi' ? 'MUA' : 'BUY') : lang === 'vi' ? 'BÁN' : 'SELL'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </article>

          {/* Exchange Breakdown */}
          <article className="rounded bg-surface-card border border-outline-variant p-4 flex flex-col gap-3">
            <header className="flex items-center justify-between">
              <h2 className="text-[14px] font-semibold tracking-tight text-on-surface">
                {t.exBreakdown}
              </h2>
              <span className="font-mono text-[11px] font-medium text-on-surface-variant">
                NET / BUY / SELL
              </span>
            </header>
            <div className="flex flex-col gap-2">
              {exchanges.map((ex) => {
                const isPos = ex.netB >= 0;
                return (
                  <div
                    key={ex.exchange}
                    className="p-3 rounded-sm bg-surface border border-outline-variant flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-1.5 h-5 rounded-[2px] ${isPos ? 'bg-inflow' : 'bg-outflow'}`}
                        aria-hidden="true"
                      />
                      <button
                        type="button"
                        onClick={() => onSelectExchangePulse(ex.exchange)}
                        className="font-mono text-[12px] font-semibold text-on-surface hover:underline"
                      >
                        {ex.exchange}
                      </button>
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
                        {formatSigned(ex.netB, 1)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </article>
        </div>
      </div>
    </div>
  );
};
