import { useEffect, useMemo, useState } from 'react';
import type { UILang } from '../i18n';
import type { useResearchData } from '../hooks/useResearchData';
import type { ForecastPrediction, GroupResearchArtifact } from '../../data-access/contracts/research';
import { fixed, formatSigned } from '../display';
import { type UxHistory } from '../../finance/uxHistory';
import { scoreForecastPeriod, summarizeForecastPath } from '../../finance/outOfSampleSummary';
import { inResearchPeriod, type ResearchPeriod } from '../../finance/researchPeriod';
import { exchangeIds } from '../../finance/groupResearch';

const card = 'rounded bg-surface-card border border-outline-variant p-4 flex flex-col gap-2';
const metric = (value: number | null | undefined, signed = false) => value == null ? '—'
  : signed ? formatSigned(value * 100, 4) : fixed(value * 100, 4);
const modelColors = ['var(--color-on-surface)', 'var(--color-inflow)', 'var(--color-outflow)'];
const predictionKeys = ['actual', 'baseline', 'extended'] as const;

function CumulativeErrorChart({ points, vi }: {
  points: ReturnType<typeof summarizeForecastPath>['points']; vi: boolean;
}) {
  const [hovered, setHovered] = useState<number>();
  const bound = Math.max(0.01, (points.at(-1)?.baseline ?? 0) * 100, (points.at(-1)?.extended ?? 0) * 100);
  const x = (index: number) => 58 + (index / Math.max(1, points.length - 1)) * 550;
  const y = (value: number) => 181 - (value / bound) * 147;
  const step = Math.max(1, Math.ceil(points.length / 6));
  const inspect = hovered === undefined ? undefined : points[hovered];
  return (
    <figure className="mx-auto w-full max-w-[850px]">
      <svg viewBox="0 0 640 222" className="w-full select-none" role="img"
        aria-label={vi ? 'Sai số tuyệt đối lũy kế của hai mô hình' : 'Cumulative absolute errors for both models'}>
        {[0, 0.25, 0.5, 0.75, 1].map(fraction => <g key={fraction}>
          <line x1={58} x2={608} y1={y(fraction * bound)} y2={y(fraction * bound)} stroke="var(--color-outline-variant)" />
          <text x={49} y={y(fraction * bound) + 4} textAnchor="end" className="fill-on-surface-variant font-mono text-[10px]">
            {fixed(fraction * bound, 1)}
          </text>
        </g>)}
        {(['baseline', 'extended'] as const).map(key => <polyline key={key} fill="none"
          stroke={key === 'extended' ? 'var(--color-inflow)' : 'var(--color-on-surface)'}
          strokeWidth={key === 'extended' ? 2.7 : 1.7} strokeDasharray={key === 'baseline' ? '4 3' : undefined}
          points={points.map((point, index) => `${x(index)},${y(point[key] * 100)}`).join(' ')} />)}
        {points.map((point, index) => <g key={point.target}>
          {index % step === 0 && <text x={x(index)} y={206} textAnchor="middle" className="fill-on-surface-variant font-mono text-[10px]">{point.target.slice(5)}</text>}
          {hovered === index && <line x1={x(index)} x2={x(index)} y1={34} y2={181} stroke="var(--color-outline)" strokeDasharray="3 3" />}
          <rect x={x(index) - 275 / points.length} y={34} width={Math.max(3, 550 / points.length)} height={147}
            fill="transparent" onMouseEnter={() => setHovered(index)} onMouseLeave={() => setHovered(undefined)} />
        </g>)}
      </svg>
      <p className="min-h-5 text-center font-mono text-[11px] text-on-surface-variant">
        {inspect ? `${inspect.target} · ${vi ? 'Cơ sở' : 'Baseline'} ${metric(inspect.baseline)} · ${vi ? 'Thêm dòng tiền' : 'With foreign flow'} ${metric(inspect.extended)}`
          : vi ? 'Trục dọc: sai số tuyệt đối lũy kế (điểm %)' : 'Vertical axis: cumulative absolute error (pp)'}
      </p>
    </figure>
  );
}

function ForecastPath({ predictions, vi }: { predictions: readonly ForecastPrediction[]; vi: boolean }) {
  const [inspected, setInspected] = useState<string>();
  const latest = [...predictions].reverse().find(point => point.actual != null);
  const point = predictions.find(row => row.target === inspected) ?? latest;
  const bound = Math.max(0.001, ...predictions.flatMap(row => row.actual == null ? [] : [Math.abs(row.actual), Math.abs(row.baseline), Math.abs(row.extended)]));
  const x = (index: number) => 61 + (index / Math.max(1, predictions.length - 1)) * 548;
  const y = (value: number) => 103 - value / bound * 79;
  const labels = vi ? ['Thực tế', 'Cơ sở', 'Thêm dòng tiền'] : ['Actual', 'Baseline', 'With foreign flow'];
  const dateStep = Math.max(1, Math.ceil(predictions.length / 5));
  return <>
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-mono text-on-surface-variant">
      {labels.map((label, index) => <span key={label} className="inline-flex gap-1.5 items-center">
        <span className="inline-block w-3 h-0.5" style={{ backgroundColor: modelColors[index] }} />{label}
      </span>)}
    </div>
    <svg viewBox="0 0 640 220" className="w-full h-auto select-none" role="img"
      aria-label={vi ? 'Dự báo lợi suất và lợi suất thực tế theo phiên' : 'Predicted and actual returns by session'}>
      {[-1, -0.5, 0, 0.5, 1].map(tick => <g key={tick}>
        <line x1={61} x2={609} y1={y(tick * bound)} y2={y(tick * bound)} stroke="var(--color-outline-variant)" />
        <text x={54} y={y(tick * bound) + 3} textAnchor="end" className="fill-on-surface-variant font-mono text-[10px]">
          {fixed(tick * bound * 100, 1)}%
        </text>
      </g>)}
      {predictionKeys.map((key, index) => <path key={key} fill="none" stroke={modelColors[index]} strokeWidth={index === 0 ? 1.7 : 1.3}
        d={predictions.map((row, i) => row.actual == null ? '' :
          `${i > 0 && predictions[i - 1].actual != null ? 'L' : 'M'}${x(i)},${y(row[key]!)}`).join(' ')} />)}
      {predictions.map((row, index) => <g key={row.target}>
        {index % dateStep === 0 && <text x={x(index)} y={203} textAnchor="middle" className="fill-on-surface-variant font-mono text-[10px]">{row.target.slice(5)}</text>}
        {point?.target === row.target && <line x1={x(index)} x2={x(index)} y1={24} y2={182} stroke="var(--color-outline)" strokeDasharray="3 3" />}
        <rect x={x(index) - 274 / predictions.length} y={22} width={Math.max(3, 548 / predictions.length)} height={163}
          fill="transparent" onMouseEnter={() => setInspected(row.target)} />
      </g>)}
    </svg>
    {point && <p className="px-3 py-2 rounded-sm bg-surface-subtle text-[11px] font-mono text-on-surface-variant">
      {point.target} · {labels[0]} {point.actual == null ? '—' : `${metric(point.actual, true)}%`} · {labels[1]} {metric(point.baseline, true)}% · {labels[2]} {metric(point.extended, true)}%
    </p>}
  </>;
}

type ForecastScope = 'exchange' | 'sector' | 'stock';

function scopeName(id: string) {
  return id.slice(id.indexOf(':') + 1).replace(/^UPCOM$/, 'UPCoM');
}

export function OutOfSamplePanel({ research, history, initialTicker, selectedScope, sectorIds, groups, onSelectScope, preferSectors, lang, period }: {
  research: ReturnType<typeof useResearchData>; history: UxHistory; initialTicker: string; lang: UILang;
  selectedScope: string; sectorIds: readonly string[]; onSelectScope: (id: string) => void; preferSectors: boolean;
  groups: Readonly<Record<string, GroupResearchArtifact>>;
  period: ResearchPeriod;
}) {
  const vi = lang === 'vi';
  const [ticker, setTicker] = useState(initialTicker);
  const [scope, setScope] = useState<ForecastScope>(() => preferSectors || selectedScope.startsWith('sector:') ? 'sector' : 'exchange');
  const groupIds = scope === 'exchange' ? exchangeIds : scope === 'sector' ? sectorIds : [];
  const groupId = groupIds.includes(selectedScope) ? selectedScope : groupIds[0];
  const cachedGroup = groupId ? groups[groupId] : undefined;
  const { loadStock, loadGroup, compatibilityStatus, manifest } = research;
  useEffect(() => {
    if (compatibilityStatus !== 'compatible' || !manifest) return;
    if (scope === 'stock') {
      if (manifest.stocks[ticker]) void loadStock(ticker);
    } else if (groupId && !cachedGroup && manifest.groups[groupId]) {
      void loadGroup(groupId);
    }
  }, [cachedGroup, compatibilityStatus, groupId, loadGroup, loadStock, manifest, scope, ticker]);
  const data = research.data;
  const listed = scope === 'stock' ? manifest?.stocks[ticker] : groupId && manifest?.groups[groupId];
  const group = cachedGroup ?? (scope !== 'stock' && data && 'coverage_variants' in data && `${data.kind}:${data.name}` === groupId && listed ? data : null);
  const variant = group?.coverage_variants['0.5'];
  const publishedForecast = scope === 'stock' ? (data && 'symbol' in data && data.symbol === ticker && listed ? data : null)
    : variant?.forecast;
  const forecast = useMemo(() => publishedForecast ? scoreForecastPeriod(publishedForecast, period) : null, [publishedForecast, period]);
  const subject = scope === 'stock' ? ticker : groupId ? scopeName(groupId) : '—';
  const evaluation = forecast?.evaluation;
  const complete = evaluation?.status === 'exploratory';
  const summary = useMemo(() => summarizeForecastPath(forecast?.predictions ?? []), [forecast]);
  const firstScored = forecast?.predictions.find(prediction => prediction.actual != null);
  const interval = evaluation?.paired_loss_intervals?.absolute_loss_delta;
  const intervalReading = interval && (interval.high < 0
    ? (vi ? 'Mô hình thêm dòng tiền có sai số tuyệt đối thấp hơn trong mẫu kiểm định.' : 'Adding foreign flow reduced absolute error in the test sample.')
    : interval.low > 0
    ? (vi ? 'Mô hình cơ sở có sai số tuyệt đối thấp hơn trong mẫu kiểm định.' : 'The baseline had lower absolute error in the test sample.')
    : (vi ? 'Khoảng tin cậy chứa 0. Chưa rõ việc thêm dòng tiền có cải thiện dự báo trong mẫu này.' : 'The interval includes zero. Improvement from adding foreign flow is inconclusive in this sample.'));
  const unit = vi ? 'điểm %' : 'pp';
  const tiles = [
    [vi ? 'R² ngoài mẫu' : 'Out-of-sample R²', complete && summary.r2 != null ? formatSigned(summary.r2, 4) : '—',
      vi ? 'T+1 · So với mô hình cơ sở' : 'T+1 · Relative to the baseline'],
    [vi ? 'Tỷ lệ dự báo đúng chiều' : 'Directional accuracy', complete && summary.directionalAccuracy != null ? `${fixed(summary.directionalAccuracy * 100, 1)}%` : '—',
      complete ? `${summary.correct}/${summary.points.length} ${vi ? 'dự báo đúng dấu' : 'forecast signs matched'}` : 'T+1'],
    [vi ? 'Kiểm định chênh lệch sai số' : 'Paired error comparison', complete ? `${metric(evaluation.delta_mae, true)} ${unit}` : '—',
      interval ? `HAC 95% [${metric(interval.low, true)}, ${metric(interval.high, true)}]` : (vi ? 'Chênh lệch MAE' : 'MAE difference')],
    [vi ? 'Alpha quy năm' : 'Annualized alpha', '—', vi ? 'Chưa có backtest chiến lược' : 'No strategy backtest published'],
  ];

  return <>
    <section className="flex flex-col gap-2" aria-labelledby="walk-forward-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="walk-forward-title" className="text-[14px] font-semibold text-on-surface">{vi ? 'Kiểm định ngoài mẫu' : 'Out-of-sample evaluation'}</h2>
          <p className="text-[12px] text-on-surface-variant">
            {scope === 'stock' ? (vi ? 'Dự báo lợi suất phiên kế tiếp bằng cửa sổ huấn luyện mở rộng.' : 'Next-session returns use an expanding training window.')
              : (vi ? 'Dự báo lợi suất phiên kế tiếp của rổ đồng trọng số, với độ phủ tối thiểu 50%.' : 'Next-session return forecasts for an equal-weighted basket with at least 50% coverage.')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-[12px] font-medium text-on-surface">
            {vi ? 'Phạm vi' : 'Scope'}
            <select value={scope} onChange={event => {
              const next = event.target.value as ForecastScope;
              setScope(next);
              if (next !== 'stock') {
                const ids = next === 'exchange' ? exchangeIds : sectorIds;
                if (ids.length && !ids.includes(selectedScope)) onSelectScope(ids[0]);
              }
            }} className="rounded-sm border border-outline-variant bg-surface-card p-1.5 text-[12px]">
              <option value="exchange">{vi ? 'Sàn' : 'Exchange'}</option>
              <option value="sector">{vi ? 'Ngành' : 'Sector'}</option>
              <option value="stock">{vi ? 'Cổ phiếu' : 'Stock'}</option>
            </select>
          </label>
          {scope === 'stock' ? <label className="flex items-center gap-2 text-[12px] font-medium text-on-surface">
            {vi ? 'Mã cổ phiếu' : 'Ticker'}
            <select value={ticker} onChange={event => setTicker(event.target.value)} disabled={!manifest}
              className="max-w-[210px] rounded-sm border border-outline-variant bg-surface-card p-1.5 text-[12px]">
              {!manifest?.stocks[ticker] && <option value={ticker}>{ticker}</option>}
              {Object.keys(manifest?.stocks ?? {}).sort().map(symbol =>
                <option key={symbol} value={symbol}>{symbol} · {history.security(symbol)?.nameVi ?? symbol}</option>)}
            </select>
          </label> : <label className="flex items-center gap-2 text-[12px] font-medium text-on-surface">
            {scope === 'exchange' ? (vi ? 'Sàn giao dịch' : 'Exchange') : (vi ? 'Ngành ICB' : 'ICB sector')}
            <select value={groupId ?? ''} onChange={event => onSelectScope(event.target.value)} disabled={!groupIds.length}
              className="max-w-[210px] rounded-sm border border-outline-variant bg-surface-card p-1.5 text-[12px]">
              {!groupIds.length && <option value="">—</option>}
              {groupIds.map(id => <option key={id} value={id}>{scopeName(id)}</option>)}
            </select>
          </label>}
          {evaluation?.first && <span className="rounded-sm border border-outline-variant bg-surface-card px-2.5 py-1.5 font-mono text-[11px] text-on-surface-variant">
            {vi ? 'Mẫu' : 'Sample'} · {evaluation.first} → {evaluation.last} (N={evaluation.n})
          </span>}
        </div>
      </div>
      {!forecast && <p role="status" className="text-[12px] text-on-surface-variant">
        {scope === 'sector' && !groupId
          ? (vi ? 'Chọn ngành trong tab So sánh Ngành & Sàn trước.' : 'Select sectors in the Industry & Exchange Comparison tab first.')
          : research.error
          ? (vi ? 'Không tải được kết quả nghiên cứu khớp snapshot.' : 'Research matching the snapshot could not be loaded.')
          : manifest && (!listed || (scope !== 'stock' && (group || !manifest.group_forecast_version)))
          ? (vi ? 'Chưa có kết quả ngoài mẫu công bố cho lựa chọn này.' : 'No published out-of-sample results for this selection.')
          : compatibilityStatus === 'idle'
          ? (vi ? 'Chưa xác minh được snapshot SSI.' : 'The SSI snapshot could not be verified.')
          : (vi ? 'Đang tải kết quả nghiên cứu…' : 'Loading published research…')}
      </p>}
      {evaluation && !complete && <p role="status" className="text-[12px] text-on-surface-variant">
        {variant && !variant.daily.some(row => row.included && inResearchPeriod(row.date, period))
          ? (vi ? 'Không có phiên đạt độ phủ 50% trong kỳ chọn.' : 'No sessions in the selected period meet 50% coverage.')
          : vi ? `Chưa đủ mẫu kiểm định. Đã chấm ${evaluation.n}/${evaluation.minimum_scored} dự báo cần thiết.`
          : `Insufficient evaluation sample. ${evaluation.n} of the required ${evaluation.minimum_scored} forecasts scored.`}
      </p>}
    </section>
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {tiles.map(([label, value, detail], index) => <div key={label} className={card + ' min-w-0'}>
        <span className="text-[12px] text-on-surface-variant">{label}</span>
        <strong className={`font-mono text-[19px] tabular-nums ${index === 1 || value === '—' ? 'text-on-surface' : 'text-inflow-text'}`}>{value}</strong>
        <span className="font-mono text-[11px] text-on-surface-variant">{detail}</span>
      </div>)}
    </div>
    {forecast && complete && <>
      <section className={card}>
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[14px] font-semibold text-on-surface">{vi ? 'Sai số lũy kế Walk-Forward' : 'Cumulative walk-forward error'} · {subject}</h2>
            <p className="mt-1 text-[12px] text-on-surface-variant">
              {firstScored && <>{vi ? 'Huấn luyện ban đầu' : 'Initial training'} {firstScored.train_first_target} → {firstScored.train_last_target} (N={firstScored.train_n}) · </>}
              {vi ? 'Kỳ kiểm định' : 'Test period'} {evaluation.first} → {evaluation.last} · {evaluation.n}/{evaluation.issued} {vi ? 'dự báo đã chấm' : 'forecasts scored'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
            <span className="inline-flex items-center gap-1.5 text-inflow-text"><span className="w-3 border-t-2 border-inflow" />{vi ? 'Thêm dòng tiền' : 'With foreign flow'}</span>
            <span className="inline-flex items-center gap-1.5 text-on-surface"><span className="w-3 border-t-2 border-dashed border-on-surface" />{vi ? 'Cơ sở' : 'Baseline'}</span>
          </div>
        </header>
        <CumulativeErrorChart key={`${scope}:${subject}:${period.from}:${period.through}`} points={summary.points} vi={vi} />
      </section>
      <section className={card}>
        <h2 className="text-[14px] font-semibold text-on-surface">{vi ? 'So sánh sai số dự báo' : 'Forecast error comparison'}</h2>
        <p className="text-[12px] text-on-surface-variant">
          {vi ? 'Mô hình cơ sở dùng lợi suất phiên gốc, biến động 20 phiên và log giá trị khớp lệnh. Mô hình mở rộng thêm giá trị mua/bán ròng khối ngoại.'
            : 'The baseline uses origin-session returns, 20-session volatility, and log traded value. The extended model adds foreign net flow.'}
        </p>
        <div className="overflow-x-auto"><table className="w-full border-collapse text-left text-[12px]">
          <thead className="bg-surface-subtle text-on-surface-variant"><tr>
            <th scope="col" className="px-2 py-1.5">{vi ? 'Mô hình' : 'Model'}</th><th scope="col" className="px-2 py-1.5">MAE ({unit})</th><th scope="col" className="px-2 py-1.5">RMSE ({unit})</th>
          </tr></thead>
          <tbody className="divide-y divide-outline-variant">
            {([['zero', vi ? 'Dự báo lợi suất bằng 0' : 'Zero-return forecast'], ['baseline', vi ? 'Cơ sở' : 'Baseline'],
              ['extended', vi ? 'Thêm dòng tiền' : 'With foreign flow']] as const).map(([key, label]) => (
              <tr key={key}><th scope="row" className="px-2 py-1.5 font-medium">{label}</th>
                <td className="px-2 py-1.5 font-mono">{metric(evaluation[key]?.mae)}</td><td className="px-2 py-1.5 font-mono">{metric(evaluation[key]?.rmse)}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
        {interval && <p className="text-[12px] text-on-surface-variant">
          {vi ? 'Khoảng tin cậy 95% của chênh lệch MAE' : '95% interval for the MAE difference'} · [{metric(interval.low, true)}, {metric(interval.high, true)}] {unit} · HAC BW {evaluation.paired_loss_intervals!.bandwidth}. {intervalReading}
        </p>}
        <p className="text-[12px] text-on-surface-variant">
          {vi ? 'Chênh lệch tính bằng MAE mô hình thêm dòng tiền trừ MAE cơ sở. Đây là đánh giá hồi cứu cho lựa chọn đang xem.'
            : 'The difference subtracts baseline MAE from the foreign-flow model MAE. This is a retrospective evaluation for the current selection.'}
        </p>
      </section>
      <details className={card}>
        <summary className="cursor-pointer text-[13px] font-semibold text-on-surface">{vi ? 'Dự báo so với lợi suất thực tế theo phiên' : 'Forecasts versus actual returns by session'}</summary>
        <ForecastPath key={`${scope}:${subject}:${period.from}:${period.through}`} predictions={forecast.predictions} vi={vi} />
      </details>
    </>}
    {scope !== 'stock' && groupIds.length > 0 && <section className={card}>
      <h2 className="text-[14px] font-semibold text-on-surface">
        {scope === 'exchange' ? (vi ? 'So sánh ngoài mẫu giữa các sàn' : 'Out-of-sample comparison across exchanges')
          : (vi ? 'So sánh ngoài mẫu giữa các ngành đang chọn' : 'Out-of-sample comparison across selected sectors')}
      </h2>
      <p className="text-[12px] text-on-surface-variant">
        {vi ? 'Đọc kỳ kiểm định và số dự báo đã chấm trước khi so sánh sai số giữa các nhóm.'
          : 'Check the test period and the number of scored forecasts before comparing group errors.'}
      </p>
      <div className="overflow-x-auto"><table className="w-full border-collapse text-left text-[12px]">
        <thead className="bg-surface-subtle text-on-surface-variant"><tr>
          <th scope="col" className="px-2 py-1.5">{vi ? 'Nhóm' : 'Group'}</th>
          <th scope="col" className="px-2 py-1.5">{vi ? 'Kỳ kiểm định' : 'Test period'}</th>
          <th scope="col" className="px-2 py-1.5">{vi ? 'Đã chấm / đã tạo' : 'Scored / issued'}</th>
          <th scope="col" className="px-2 py-1.5">{vi ? 'MAE cơ sở' : 'Baseline MAE'} ({unit})</th>
          <th scope="col" className="px-2 py-1.5">{vi ? 'MAE thêm dòng tiền' : 'Flow model MAE'} ({unit})</th>
          <th scope="col" className="px-2 py-1.5">ΔMAE ({unit})</th>
        </tr></thead>
        <tbody className="divide-y divide-outline-variant">
          {groupIds.map(id => {
            const published = (groups[id] ?? (id === groupId ? group : null))?.coverage_variants['0.5'].forecast;
            const result = id === groupId ? evaluation : published && scoreForecastPeriod(published, period).evaluation;
            const scored = result?.status === 'exploratory';
            return <tr key={id} className={id === groupId ? 'bg-inflow-surface/40' : undefined}>
              <th scope="row" className="px-2 py-1.5 font-medium"><button type="button" onClick={() => onSelectScope(id)}
                className="text-inflow-text hover:underline" aria-pressed={id === groupId}>{scopeName(id)}</button></th>
              <td className="px-2 py-1.5 whitespace-nowrap">{scored ? `${result.first} → ${result.last}` : result
                ? (vi ? 'Chưa đủ mẫu' : 'Insufficient sample') : '—'}</td>
              <td className="px-2 py-1.5 font-mono">{result ? `${result.n} / ${result.issued}` : '—'}</td>
              <td className="px-2 py-1.5 font-mono">{scored ? metric(result.baseline?.mae) : '—'}</td>
              <td className="px-2 py-1.5 font-mono">{scored ? metric(result.extended?.mae) : '—'}</td>
              <td className="px-2 py-1.5 font-mono">{scored ? metric(result.delta_mae, true) : '—'}</td>
            </tr>;
          })}
        </tbody>
      </table></div>
    </section>}
  </>;
}
