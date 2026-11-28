import React, { useEffect, useMemo, useRef } from 'react';
import * as echarts from 'echarts';
import { AlertTriangle } from 'lucide-react';
import { UILang } from '../data/i18n';
import { StockSessionData } from '../data/stockRegimeData';

interface PriceForeignFlowChartProps {
  ticker: string;
  companyName: string;
  exchange: string;
  sessions: StockSessionData[];
  lang: UILang;
  theme: 'light' | 'dark';
  height?: number;
  isFocused?: boolean;
  onFocus?: () => void;
  syncGroupId?: string;
}

export const PriceForeignFlowChart: React.FC<PriceForeignFlowChartProps> = ({
  ticker,
  companyName,
  exchange,
  sessions,
  lang,
  theme,
  height = 440,
  isFocused = false,
  onFocus,
  syncGroupId = 'stock-lab-combo-sync',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);

  const missingSessions = useMemo(
    () => sessions.filter((s) => s.isMissingSession || s.close === null || s.netForeignB === null),
    [sessions]
  );

  const latestValid = useMemo(() => {
    for (let i = sessions.length - 1; i >= 0; i--) {
      if (!sessions[i].isMissingSession && sessions[i].close !== null) {
        return sessions[i];
      }
    }
    return null;
  }, [sessions]);

  const cumNetWindow = useMemo(() => {
    let sum = 0;
    for (const s of sessions) {
      if (s.netForeignB !== null) sum += s.netForeignB;
    }
    return Number(sum.toFixed(1));
  }, [sessions]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = echarts.init(el, undefined, { renderer: 'canvas' });
    chart.group = syncGroupId;
    echarts.connect(syncGroupId);
    chartRef.current = chart;

    const ro = new ResizeObserver(() => {
      chart.resize();
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, [syncGroupId]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;

    const isDark = theme === 'dark';
    const upColor = isDark ? '#38BDF8' : '#0284C7';
    const downColor = isDark ? '#FBBF24' : '#D97706';
    const textPrimary = isDark ? '#F1F5F9' : '#0F172A';
    const textSecondary = isDark ? '#94A3B8' : '#475569';
    const gridBorder = isDark ? '#1E293B' : '#E2E8F0';
    const cardBg = isDark ? '#111827' : '#FFFFFF';
    const tooltipBorder = isDark ? '#334155' : '#CBD5E1';
    const volBarColor = isDark ? 'rgba(148, 163, 184, 0.24)' : 'rgba(100, 116, 139, 0.22)';
    const missingBandColor = isDark ? 'rgba(148, 163, 184, 0.08)' : 'rgba(148, 163, 184, 0.12)';

    const dates = sessions.map((s) => s.date);

    // ECharts Candlestick format: [open, close, low, high] — preserve nulls for missing sessions
    const candleData = sessions.map((s) =>
      s.open !== null && s.close !== null && s.low !== null && s.high !== null
        ? [s.open, s.close, s.low, s.high]
        : ['-', '-', '-', '-']
    );

    const volumeData = sessions.map((s) =>
      s.totalVolume !== null ? Number((s.totalVolume / 1000).toFixed(0)) : null
    );

    const maxVolK = Math.max(
      10,
      ...sessions.map((s) => (s.totalVolume !== null ? s.totalVolume / 1000 : 0))
    );

    const netFlowData = sessions.map((s) => {
      if (s.netForeignB === null) return null;
      return {
        value: s.netForeignB,
        itemStyle: {
          color: s.netForeignB >= 0 ? upColor : downColor,
          borderRadius: s.netForeignB >= 0 ? [2, 2, 0, 0] : [0, 0, 2, 2],
        },
      };
    });

    const missingMarkAreas = missingSessions.map((ms) => [
      { xAxis: ms.date, itemStyle: { color: missingBandColor } },
      { xAxis: ms.date },
    ]);

    const option: echarts.EChartsOption = {
      animationDuration: 220,
      backgroundColor: 'transparent',
      axisPointer: {
        link: [{ xAxisIndex: 'all' }],
        lineStyle: {
          color: textSecondary,
          width: 1,
          type: 'dashed',
        },
      },
      tooltip: {
        trigger: 'axis',
        axisPointer: {
          type: 'cross',
          crossStyle: {
            color: textSecondary,
            width: 1,
            type: 'dashed',
          },
          label: {
            backgroundColor: isDark ? '#1E293B' : '#0F172A',
            color: '#F8FAFC',
            fontFamily: 'JetBrains Mono, monospace',
            fontSize: 10,
          },
        },
        backgroundColor: cardBg,
        borderColor: tooltipBorder,
        borderWidth: 1,
        padding: [10, 12],
        textStyle: {
          color: textPrimary,
          fontFamily: 'JetBrains Mono, monospace',
          fontSize: 11,
        },
        extraCssText:
          'box-shadow: 0 8px 24px rgba(15, 23, 42, 0.14); border-radius: 6px; min-width: 230px;',
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : [params];
          const first = list[0] as { dataIndex?: number } | undefined;
          const idx = first?.dataIndex ?? -1;
          const s = idx >= 0 ? sessions[idx] : undefined;
          if (!s) return '';

          const header = `
            <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid ${gridBorder};padding-bottom:6px;margin-bottom:6px;gap:12px;">
              <span style="font-weight:700;color:${textPrimary};">${ticker}</span>
              <span style="color:${textSecondary};">${s.date}</span>
            </div>
          `;

          if (s.isMissingSession || s.close === null) {
            const msg =
              lang === 'vi'
                ? s.missingReasonVi ?? 'Thiếu dữ liệu phiên giao dịch (null — không nội suy về 0)'
                : s.missingReasonEn ?? 'Missing trading session data (null — not coerced to 0)';
            return `${header}<div style="color:${downColor};font-size:11px;white-space:normal;max-width:240px;">${msg}</div>`;
          }

          const rows: string[] = [];

          // OHLC Prices (only non-null fields)
          if (s.open !== null && s.high !== null && s.low !== null && s.close !== null) {
            const isUp = s.close >= s.open;
            const retTxt =
              s.dailyReturnPct !== null
                ? ` (${s.dailyReturnPct >= 0 ? '+' : ''}${s.dailyReturnPct.toFixed(2)}%)`
                : '';
            rows.push(`
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:2px 12px;margin-bottom:6px;">
                <span style="color:${textSecondary};">${lang === 'vi' ? 'Mở' : 'Open'}: <b style="color:${textPrimary};">${s.open.toFixed(2)}</b></span>
                <span style="color:${textSecondary};">${lang === 'vi' ? 'Cao' : 'High'}: <b style="color:${textPrimary};">${s.high.toFixed(2)}</b></span>
                <span style="color:${textSecondary};">${lang === 'vi' ? 'Thấp' : 'Low'}: <b style="color:${textPrimary};">${s.low.toFixed(2)}</b></span>
                <span style="color:${textSecondary};">${lang === 'vi' ? 'Đóng' : 'Close'}: <b style="color:${isUp ? upColor : downColor};">${s.close.toFixed(2)}${retTxt}</b></span>
              </div>
            `);
          }

          // Market Liquidity
          if (s.totalVolume !== null || s.totalValueB !== null) {
            const volLine =
              s.totalVolume !== null
                ? `<div style="display:flex;justify-content:space-between;"><span>${lang === 'vi' ? 'KLGD toàn thị trường' : 'Total Volume'}</span><b style="color:${textPrimary};">${(s.totalVolume / 1000).toLocaleString('en-US', { maximumFractionDigits: 0 })}K</b></div>`
                : '';
            const valLine =
              s.totalValueB !== null
                ? `<div style="display:flex;justify-content:space-between;"><span>${lang === 'vi' ? 'GTGD toàn thị trường' : 'Total Value'}</span><b style="color:${textPrimary};">${s.totalValueB.toFixed(1)} ${lang === 'vi' ? 'tỷ' : 'B'}</b></div>`
                : '';
            rows.push(`<div style="border-top:1px dashed ${gridBorder};padding-top:5px;margin-bottom:5px;color:${textSecondary};">${volLine}${valLine}</div>`);
          }

          // Foreign Activity
          if (s.foreignBuyB !== null || s.foreignSellB !== null || s.netForeignB !== null) {
            const buyLine =
              s.foreignBuyB !== null
                ? `<div style="display:flex;justify-content:space-between;"><span>${lang === 'vi' ? 'Ngoại mua' : 'Foreign Buy'}</span><b style="color:${upColor};">${s.foreignBuyB.toFixed(1)} ${lang === 'vi' ? 'tỷ' : 'B'}</b></div>`
                : '';
            const sellLine =
              s.foreignSellB !== null
                ? `<div style="display:flex;justify-content:space-between;"><span>${lang === 'vi' ? 'Ngoại bán' : 'Foreign Sell'}</span><b style="color:${downColor};">${s.foreignSellB.toFixed(1)} ${lang === 'vi' ? 'tỷ' : 'B'}</b></div>`
                : '';
            const netLine =
              s.netForeignB !== null
                ? `<div style="display:flex;justify-content:space-between;margin-top:2px;"><span>${lang === 'vi' ? 'Mua/bán ròng' : 'Net Foreign'}</span><b style="color:${s.netForeignB >= 0 ? upColor : downColor};">${s.netForeignB >= 0 ? '+' : ''}${s.netForeignB.toFixed(1)} ${lang === 'vi' ? 'tỷ' : 'B'}</b></div>`
                : '';
            rows.push(`<div style="border-top:1px dashed ${gridBorder};padding-top:5px;color:${textSecondary};">${buyLine}${sellLine}${netLine}</div>`);
          }

          return `${header}${rows.join('')}`;
        },
      },
      grid: [
        {
          left: 52,
          right: 16,
          top: '6%',
          height: '55%',
        },
        {
          left: 52,
          right: 16,
          top: '68%',
          height: '24%',
        },
      ],
      xAxis: [
        {
          type: 'category',
          gridIndex: 0,
          data: dates,
          boundaryGap: true,
          axisLine: { lineStyle: { color: gridBorder } },
          axisTick: { show: false },
          axisLabel: { show: false },
          splitLine: { show: false },
        },
        {
          type: 'category',
          gridIndex: 1,
          data: dates,
          boundaryGap: true,
          axisLine: { lineStyle: { color: gridBorder } },
          axisTick: { show: false },
          axisLabel: {
            color: textSecondary,
            fontFamily: 'JetBrains Mono, monospace',
            fontSize: 10,
            formatter: (val: string) => val.slice(5),
          },
          splitLine: { show: false },
        },
      ],
      yAxis: [
        {
          type: 'value',
          gridIndex: 0,
          scale: true,
          splitNumber: 4,
          axisLabel: {
            color: textSecondary,
            fontFamily: 'JetBrains Mono, monospace',
            fontSize: 10,
            formatter: (v: number) => v.toFixed(1),
          },
          splitLine: {
            lineStyle: { color: gridBorder, type: 'solid', width: 1 },
          },
        },
        {
          type: 'value',
          gridIndex: 0,
          show: false,
          min: 0,
          max: maxVolK * 4.5,
        },
        {
          type: 'value',
          gridIndex: 1,
          scale: true,
          splitNumber: 2,
          axisLabel: {
            color: textSecondary,
            fontFamily: 'JetBrains Mono, monospace',
            fontSize: 10,
            formatter: (v: number) => `${v > 0 ? '+' : ''}${Math.round(v)}`,
          },
          splitLine: {
            lineStyle: { color: gridBorder, type: 'solid', width: 1 },
          },
        },
      ],
      series: [
        {
          name: `${ticker} OHLC`,
          type: 'candlestick',
          xAxisIndex: 0,
          yAxisIndex: 0,
          data: candleData,
          itemStyle: {
            color: upColor,
            color0: downColor,
            borderColor: upColor,
            borderColor0: downColor,
          },
          markArea:
            missingMarkAreas.length > 0
              ? {
                  silent: true,
                  data: missingMarkAreas as never,
                }
              : undefined,
        },
        {
          name: lang === 'vi' ? 'KLGD toàn thị trường' : 'Total Volume',
          type: 'bar',
          xAxisIndex: 0,
          yAxisIndex: 1,
          data: volumeData,
          barWidth: '62%',
          itemStyle: {
            color: volBarColor,
          },
          z: 1,
        },
        {
          name: lang === 'vi' ? 'Mua/bán ròng khối ngoại' : 'Net Foreign Flow',
          type: 'bar',
          xAxisIndex: 1,
          yAxisIndex: 2,
          data: netFlowData,
          barWidth: '64%',
          markLine: {
            symbol: ['none', 'none'],
            silent: true,
            lineStyle: {
              color: textSecondary,
              width: 1.2,
              type: 'dashed',
            },
            label: { show: false },
            data: [{ yAxis: 0 }],
          },
          markArea:
            missingMarkAreas.length > 0
              ? {
                  silent: true,
                  data: missingMarkAreas as never,
                }
              : undefined,
        },
      ],
    };

    chart.setOption(option, true);
  }, [sessions, ticker, lang, theme, missingSessions]);

  const latestClose = latestValid?.close ?? null;
  const latestRet = latestValid?.dailyReturnPct ?? null;
  const latestNet = latestValid?.netForeignB ?? null;

  return (
    <article
      onClick={onFocus}
      className={`rounded bg-surface-card border p-4 flex flex-col gap-3 transition-colors min-w-0 ${
        isFocused
          ? 'border-inflow ring-1 ring-inflow/35'
          : 'border-outline-variant hover:border-outline'
      } ${onFocus ? 'cursor-pointer' : ''}`}
    >
      {/* Chart Header */}
      <header className="flex flex-wrap items-start justify-between gap-2 pb-2 border-b border-outline-variant">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[14px] font-semibold text-on-surface">{ticker}</span>
            <span className="text-[12px] font-medium text-on-surface-variant truncate max-w-[240px]">
              {companyName}
            </span>
            <span className="font-mono text-[10px] text-on-surface-variant">· {exchange}</span>
          </div>
          <div className="flex flex-wrap items-center gap-3 mt-1 font-mono text-[11px] tabular-nums">
            <span className="text-on-surface">
              {lang === 'vi' ? 'Đóng cửa' : 'Close'}:{' '}
              <strong>{latestClose !== null ? latestClose.toFixed(2) : '—'}</strong>
              {latestRet !== null && (
                <span className={`ml-1.5 ${latestRet >= 0 ? 'text-inflow-text' : 'text-outflow-text'}`}>
                  ({latestRet >= 0 ? '+' : ''}
                  {latestRet.toFixed(2)}%)
                </span>
              )}
            </span>
            <span className="text-on-surface-variant">
              {lang === 'vi' ? 'Ròng ngoại phiên cuối' : 'Latest NFF'}:{' '}
              <strong className={(latestNet ?? 0) >= 0 ? 'text-inflow-text' : 'text-outflow-text'}>
                {latestNet !== null ? `${latestNet >= 0 ? '+' : ''}${latestNet.toFixed(1)}` : '—'}
                {lang === 'vi' ? ' tỷ' : 'B'}
              </strong>
            </span>
            <span className="text-on-surface-variant">
              {lang === 'vi' ? 'Lũy kế kỳ' : 'Period Net'}:{' '}
              <strong className={cumNetWindow >= 0 ? 'text-inflow-text' : 'text-outflow-text'}>
                {cumNetWindow >= 0 ? '+' : ''}
                {cumNetWindow.toFixed(1)}
                {lang === 'vi' ? ' tỷ' : 'B'}
              </strong>
            </span>
          </div>
        </div>

        {/* Pane Legend & Missing Session Disclosure */}
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-on-surface-variant">
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-[2px] bg-inflow inline-block" aria-hidden="true" />
            {lang === 'vi' ? 'Nến tăng / Mua ròng' : 'Up / Net Buy'}
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-[2px] bg-outflow inline-block" aria-hidden="true" />
            {lang === 'vi' ? 'Nến giảm / Bán ròng' : 'Down / Net Sell'}
          </span>
          {missingSessions.length > 0 && (
            <span
              title={missingSessions.map((m) => m.date).join(', ')}
              className="inline-flex items-center gap-1 text-outflow-text whitespace-nowrap"
            >
              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
              {missingSessions.length}{' '}
              {lang === 'vi' ? 'phiên khuyết (null)' : 'missing (null)'}
            </span>
          )}
        </div>
      </header>

      {/* Stacked 2-Pane ECharts Canvas */}
      <div className="relative w-full">
        <div className="flex items-center justify-between text-[10px] font-mono text-on-surface-variant px-1 mb-0.5">
          <span>
            {lang === 'vi'
              ? 'Khung trên (~65%): Nến giá OHLC (kVND) & Thanh khoản tổng'
              : 'Top Pane (~65%): OHLC Candlesticks (kVND) & Total Volume'}
          </span>
          <span>
            {lang === 'vi'
              ? 'Khung dưới (~35%): Mua/bán ròng khối ngoại (tỷ VND · trục 0 nét đứt)'
              : 'Bottom Pane (~35%): Net Foreign Value (B VND · dashed zero line)'}
          </span>
        </div>
        <div
          ref={containerRef}
          style={{ height: `${height}px` }}
          className="w-full"
          role="img"
          aria-label={`${ticker} OHLC candlestick and net foreign flow combo chart`}
        />
      </div>
    </article>
  );
};
