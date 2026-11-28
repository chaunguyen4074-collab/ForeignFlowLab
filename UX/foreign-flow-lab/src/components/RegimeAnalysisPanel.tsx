import { useState, type ReactNode } from 'react';
import type { UILang } from '../data/i18n';
import type { StockProfile } from '../data/marketData';
import { periodLabel } from '../services/dashboardData';
import { formatSigned } from '../services/uxHistory';
import { getRegimeFollowUp, REGIME_DEFINITIONS, SIDEWAYS_PRICE_RETURN_PCT, type summarizePriceFlow, type RegimeId } from '../utils/regimeEngine';

interface RegimeAnalysisPanelProps {
  series: readonly { profile: Pick<StockProfile, 'ticker' | 'name' | 'nameVi'>; assessment: ReturnType<typeof summarizePriceFlow> }[];
  focusedTicker: string;
  onSelectFocusedTicker: (ticker: string) => void;
  startDate: string;
  endDate: string;
  lang: UILang;
  researchNote?: ReactNode;
}

const buyTone = 'bg-inflow-surface text-on-inflow-surface border-inflow/30';
const sellTone = 'bg-outflow-surface text-on-outflow-surface border-outflow/30';
const neutralTone = 'bg-surface-subtle text-on-surface-variant border-outline-variant';
const badge = 'inline-block px-2.5 py-1 rounded-[4px] border font-mono text-[11px] font-semibold';
const th = 'px-3 py-2 text-[11px] font-medium text-on-surface-variant uppercase whitespace-nowrap';
const detailBox = 'p-3 rounded-sm bg-surface-card border border-outline-variant flex flex-col gap-1.5 min-w-0';
const detailTitle = 'text-[11px] font-semibold text-on-surface uppercase tracking-wider';

function numberWithUnit(value: number | null, unit: string, digits: number) {
  return value == null ? '—' : formatSigned(value, digits) + unit;
}

function valueTone(value: number | null) {
  return value == null || value === 0 ? 'text-on-surface-variant' : value > 0 ? 'text-inflow-text' : 'text-outflow-text';
}

function regimeTone(ids: readonly RegimeId[]) {
  if (ids.length && ids.every(id => id.endsWith('_buy'))) return buyTone;
  if (ids.length && ids.every(id => id.endsWith('_sell'))) return sellTone;
  return neutralTone;
}

export function RegimeAnalysisPanel({ series, focusedTicker, onSelectFocusedTicker, startDate, endDate, lang, researchNote }: RegimeAnalysisPanelProps) {
  const vi = lang === 'vi';
  const vnd = vi ? ' tỷ' : 'B VND';
  const date = (value: string) => vi ? periodLabel(value) : value;
  const name = (id: RegimeId) => {
    const definition = REGIME_DEFINITIONS.find(def => def.id === id)!;
    return vi ? definition.nameVi : definition.nameEn;
  };
  const summaries = series.map(({ profile, assessment }) => ({ profile, ...assessment }));
  const active = summaries.find(({ profile }) => profile.ticker === focusedTicker) ?? summaries[0];
  const ticker = active?.profile.ticker;
  const [inspection, setInspection] = useState<{ ticker: string; start: string; end: string; id: RegimeId }>();
  if (!active) return null;

  const hasInspection = inspection && inspection.ticker === ticker && inspection.start === startDate && inspection.end === endDate;
  const selected = hasInspection ? inspection.id : active.dominantIds[0];
  const inspected = selected ? active.regimes[selected] : null;
  const followUp = getRegimeFollowUp(hasInspection
    ? (inspected?.count ? [inspection.id] : []) : active.dominantIds, lang);
  const share = (count: number, total: number, digits = 0) => total ? ((count / total) * 100).toFixed(digits) + '%' : '—';
  const trendLabel = (ids: readonly RegimeId[]) => ids.length === 1 ? name(ids[0]) : ids.length
    ? (vi ? 'Đồng hạng' : 'Tied trends') : (vi ? 'Chưa đủ dữ liệu' : 'No qualifying sessions');
  const activeShare = active.dominantIds.length ? share(active.regimes[active.dominantIds[0]].count, active.validCount) : null;
  const freq = active.buying.count - active.selling.count;
  const flowFrequency = !active.validCount ? '—' : vi
    ? (freq > 0 ? 'Mua ròng xuất hiện thường xuyên hơn' : freq < 0 ? 'Bán ròng xuất hiện thường xuyên hơn' : 'Số phiên mua và bán ròng bằng nhau')
    : (freq > 0 ? 'Net buying was more frequent' : freq < 0 ? 'Net selling was more frequent' : 'Buying and selling occurred equally often');
  const direction = selected?.endsWith('_buy');
  const priceDirection = selected?.startsWith('up_') ? (vi ? 'giá tăng' : 'price rose')
    : selected?.startsWith('down_') ? (vi ? 'giá giảm' : 'price fell') : (vi ? 'giá đi ngang' : 'price was sideways');

  return (
    <section id="price-flow-assessment" aria-labelledby="price-flow-title"
      className="scroll-mt-28 min-w-0 rounded bg-surface-card border border-outline-variant p-4 md:p-5 flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-outline-variant">
        <div className="min-w-0">
          <h2 id="price-flow-title" className="text-[14px] font-semibold tracking-tight text-on-surface">
            {vi ? 'Đánh giá Kinh tế Giá & Dòng tiền Ngoại' : 'Economic Price–Flow Assessment'} — {ticker}
          </h2>
          <p className="text-[12px] text-on-surface-variant mt-0.5 tabular-nums">
            {vi ? 'Kỳ lọc' : 'Period'} {date(startDate)} – {date(endDate)}
            {' · '}{active.validCount} {vi ? 'phiên phân loại' : 'classified sessions'}
            {' · '}{vi ? 'Giá' : 'Price'} {numberWithUnit(active.periodPriceReturnPct, '%', 2)}
            {' · '}{vi ? 'Ngoại ròng' : 'Net foreign flow'} {numberWithUnit(active.periodNetB, vnd, 1)}
          </p>
        </div>
        <span className={badge + ' ' + regimeTone(active.dominantIds)} title={active.dominantIds.map(name).join(' · ')}>
          {vi ? 'Xu hướng chủ yếu' : 'Primary trend'} · {trendLabel(active.dominantIds)}{activeShare && ' (' + activeShare + ')'}
        </span>
      </header>

      {summaries.length > 1 && (
        <div className="flex flex-col gap-2.5 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[12px] text-on-surface-variant">
              {vi ? 'Chọn mã để xem xu hướng và ý nghĩa kinh tế' : 'Select a ticker to inspect its trend and economic context'}
            </span>
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              {summaries.map(item => (
                <button key={item.profile.ticker} type="button" aria-pressed={item === active} onClick={() => onSelectFocusedTicker(item.profile.ticker)}
                  className={'text-left px-2.5 py-1 rounded-sm border font-mono text-[11px] font-semibold ' + (item === active
                    ? 'bg-inflow-surface border-inflow text-on-inflow-surface'
                    : 'bg-surface border-outline-variant text-on-surface-variant hover:text-on-surface')}>
                  {item.profile.ticker} · {trendLabel(item.dominantIds)}
                </button>
              ))}
            </div>
          </div>
          <div className="overflow-x-auto rounded-sm border border-outline-variant">
            <table className="w-full border-collapse text-left">
              <thead className="bg-surface-subtle border-b border-outline-variant">
                <tr>
                  <th scope="col" className={th}>{vi ? 'Mã CK' : 'Ticker'}</th>
                  <th scope="col" className={th + ' text-right'}>{vi ? 'Giá trong kỳ' : 'Period price'}</th>
                  <th scope="col" className={th + ' text-right'}>{vi ? 'Ngoại ròng kỳ' : 'Period net flow'}</th>
                  <th scope="col" className={th}>{vi ? 'Xu hướng chủ yếu' : 'Primary trend'}</th>
                  <th scope="col" className={th + ' text-right'}>{vi ? 'Tỷ trọng phiên' : 'Share of sessions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant text-[12px]">
                {summaries.map(item => {
                  const count = item.dominantIds.length ? item.regimes[item.dominantIds[0]].count : null;
                  return <tr key={item.profile.ticker} className={item === active ? 'bg-inflow-surface/35' : 'hover:bg-surface-subtle'}>
                    <th scope="row" className="px-3 py-2 font-mono font-semibold text-on-surface">
                      <button type="button" className="hover:underline" onClick={() => onSelectFocusedTicker(item.profile.ticker)}>{item.profile.ticker}</button>
                    </th>
                    <td className={'px-3 py-2 text-right whitespace-nowrap font-mono tabular-nums ' + valueTone(item.periodPriceReturnPct)}>
                      {numberWithUnit(item.periodPriceReturnPct, '%', 2)}
                    </td>
                    <td className={'px-3 py-2 text-right whitespace-nowrap font-mono tabular-nums ' + valueTone(item.periodNetB)}>
                      {numberWithUnit(item.periodNetB, vnd, 1)}
                    </td>
                    <td className="px-3 py-2">
                      <span className={badge + ' ' + regimeTone(item.dominantIds)} title={item.dominantIds.map(name).join(' · ')}>{trendLabel(item.dominantIds)}</span>
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap font-mono tabular-nums text-on-surface-variant">
                      {count === null ? '—' : count + '/' + item.validCount + ' (' + share(count, item.validCount) + ')'}
                    </td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {REGIME_DEFINITIONS.map(({ id }) => {
          const metrics = active.regimes[id];
          const dominant = active.dominantIds.includes(id);
          const price = metrics.count ? metrics.returnPct / metrics.count : null;
          const flow = metrics.count ? metrics.netB / metrics.count : null;
          return (
            <button key={id} type="button" aria-pressed={selected === id} onClick={() => setInspection({ ticker: active.profile.ticker, start: startDate, end: endDate, id })}
              className={'min-w-0 text-left rounded-sm border bg-surface p-3 flex flex-col gap-1.5 transition-colors ' + (selected === id
                ? 'border-inflow ring-1 ring-inflow/40' : 'border-outline-variant hover:border-outline')}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span className="text-[12px] font-semibold text-on-surface leading-snug">{name(id)}</span>
                  {dominant && <span className={'px-1.5 py-0.5 rounded-[3px] border font-mono text-[9px] font-semibold uppercase ' + regimeTone([id])}>
                    {active.dominantIds.length > 1 ? (vi ? 'Đồng hạng' : 'Tied') : (vi ? 'Chủ yếu' : 'Primary')}
                  </span>}
                </div>
                <span className="shrink-0 font-mono text-[11px] font-semibold text-on-surface-variant tabular-nums">
                  {metrics.count} ({share(metrics.count, active.validCount)})
                </span>
              </div>
              <div className="flex flex-wrap justify-between gap-x-2 gap-y-1 font-mono text-[11px] tabular-nums text-on-surface-variant">
                <span>{vi ? 'Giá TB' : 'Avg price'} · <strong className={valueTone(price)}>{numberWithUnit(price, '%', 2)}</strong></span>
                <span>{vi ? 'Ngoại TB' : 'Avg net flow'} · <strong className={valueTone(flow)}>{numberWithUnit(flow, vnd, 1)}</strong></span>
              </div>
            </button>
          );
        })}
      </div>

      <article className="min-w-0 rounded-sm bg-surface border border-outline-variant p-4 flex flex-col gap-3">
        <header className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-outline-variant">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[13px] font-semibold text-on-surface">
              {ticker} · {vi ? active.profile.nameVi : active.profile.name}
            </span>
            {selected && <span className={'text-[13px] font-semibold ' + (direction ? 'text-inflow-text' : 'text-outflow-text')}>{name(selected)}</span>}
          </div>
          {selected && inspected && active.validCount > 0 && <span className={badge + ' ' + regimeTone([selected])}>
            {share(inspected.count, active.validCount, 1)} {vi ? 'số phiên phân loại' : 'of classified sessions'}
          </span>}
        </header>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[12px] leading-relaxed">
          <div className={detailBox}>
            <span className={detailTitle}>{vi ? '1. Xu hướng chủ yếu trong kỳ' : '1. Primary trends in period'}</span>
            {active.dominantIds.length ? (
              <ul className="space-y-1 text-on-surface">
                {active.dominantIds.map(id => <li key={id}>{name(id)} · {active.regimes[id].count}/{active.validCount} ({share(active.regimes[id].count, active.validCount, 1)})</li>)}
              </ul>
            ) : <p className="text-on-surface-variant">{vi ? 'Không có phiên đủ dữ liệu để phân loại.' : 'No sessions could be classified.'}</p>}
          </div>
          <div className={detailBox}>
            <span className={detailTitle}>{vi ? '2. Ý nghĩa kinh tế' : '2. Economic context'}</span>
            {inspected?.count ? (
              <>
                <p className="text-on-surface">
                  {vi ? `Khối ngoại ${direction ? 'mua' : 'bán'} ròng trong ${inspected.count} phiên ${priceDirection} đã chọn. Giá thay đổi trung bình ${numberWithUnit(inspected.returnPct / inspected.count, '%', 2)} và giá trị ngoại ròng bình quân ${numberWithUnit(inspected.netB / inspected.count, vnd, 1)}/phiên.`
                    : `Foreign investors were net ${direction ? 'buyers' : 'sellers'} on ${inspected.count} selected sessions when ${priceDirection}. The mean price change was ${numberWithUnit(inspected.returnPct / inspected.count, '%', 2)} and mean net flow was ${numberWithUnit(inspected.netB / inspected.count, vnd, 1)} per session.`}
                </p>
                <p className="text-on-surface-variant">
                  {vi
                    ? direction
                      ? 'Mua ròng có thể hỗ trợ lợi suất khi lực cầu ngoại hấp thụ lượng bán. Nếu áp lực bán toàn thị trường mạnh hơn, giá cổ phiếu vẫn có thể giảm.'
                      : 'Bán ròng có thể gây áp lực lên lợi suất khi lượng bán vượt khả năng hấp thụ của bên mua. Nếu lực cầu còn lại đủ mạnh, giá cổ phiếu vẫn có thể tăng.'
                    : direction
                      ? 'Net buying may support returns when foreign demand absorbs selling. The share price can still fall if broader selling pressure is stronger.'
                      : 'Net selling may weigh on returns when buyers cannot absorb the supply. The share price can still rise if other demand is strong enough.'}
                </p>
              </>
            ) : <p className="text-on-surface-variant">{vi ? 'Chưa ghi nhận phiên thuộc trạng thái đang xem.' : 'No sessions observed for the selected state.'}</p>}
            {researchNote}
            <div className="mt-1 pt-2 border-t border-outline-variant">
              <p className={detailTitle}>{vi ? 'Khuyến nghị theo dõi' : 'Monitoring suggestion'}</p>
              <p className="mt-1 font-medium text-on-surface">{followUp.actionLabel}</p>
              <p className="mt-1 text-on-surface-variant">{followUp.rationale}</p>
            </div>
          </div>
          <div className={detailBox}>
            <span className={detailTitle}>{vi ? '3. Cán cân mua/bán ròng' : '3. Net buying and selling balance'}</span>
            <p className="text-on-surface font-medium">{flowFrequency}</p>
            <dl className="grid grid-cols-[1fr_auto] gap-x-2 gap-y-1 font-mono text-[11px] tabular-nums">
              <dt className="text-inflow-text">{vi ? 'Mua ròng' : 'Net buying'} · {active.buying.count} ({share(active.buying.count, active.validCount)})</dt>
              <dd className="text-right text-inflow-text">{numberWithUnit(active.buying.count ? active.buying.netB : null, vnd, 1)}</dd>
              <dt className="text-outflow-text">{vi ? 'Bán ròng' : 'Net selling'} · {active.selling.count} ({share(active.selling.count, active.validCount)})</dt>
              <dd className="text-right text-outflow-text">{numberWithUnit(active.selling.count ? active.selling.netB : null, vnd, 1)}</dd>
            </dl>
            <p className="text-on-surface-variant">
              {vi ? 'Ngoại ròng lũy kế kỳ lọc' : 'Cumulative net flow in period'} · <strong className={valueTone(active.periodNetB)}>{numberWithUnit(active.periodNetB, vnd, 1)}</strong>
            </p>
          </div>
        </div>

        <p className="text-[11px] text-on-surface-variant">
          {vi
            ? `Giá đi ngang khi lợi suất phiên nằm trong ±${SIDEWAYS_PRICE_RETURN_PCT.toFixed(2)}%. Tỷ trọng dùng ${active.validCount} phiên có lợi suất hợp lệ và ngoại ròng khác 0; loại ${active.zeroNetCount} phiên ròng bằng 0 và ${active.incompleteCount} phiên thiếu điều kiện. Tổng ngoại ròng dùng mọi giá trị có thể xác định trong kỳ.`
            : `Sideways means daily return within ±${SIDEWAYS_PRICE_RETURN_PCT.toFixed(2)}%. Shares use ${active.validCount} sessions with a valid return and nonzero net flow; ${active.zeroNetCount} zero-flow and ${active.incompleteCount} incomplete sessions are excluded. Total net flow uses all observed values in the period.`}
        </p>
      </article>
    </section>
  );
}
