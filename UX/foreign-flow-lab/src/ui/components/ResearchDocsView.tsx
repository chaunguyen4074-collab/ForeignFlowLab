import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { UILang, UI_COPY } from '../i18n';
import type { useResearchData } from '../hooks/useResearchData';
import { exchangeIds, uxRegression } from '../../finance/groupResearch';
import { useUxGroups } from '../hooks/useUxResearch';
import { boardLabel } from '../display';
import { boards, type DashboardData } from '../../data-access/dashboardData';

interface ResearchDocsViewProps {
  lang: UILang;
  data: DashboardData | null;
  research: Pick<ReturnType<typeof useResearchData>, 'manifest' | 'manifestStatus' | 'compatibilityStatus' | 'reloadManifest'>;
}

function snapshotCoverage(data: DashboardData) {
  const byBoard = Object.fromEntries(boards.map(board => [board, {
    listed: 0, rows: 0, observed: new Set<number>(), foreignValuePairs: 0,
  }]));
  data.securities.forEach(security => { byBoard[security.board].listed += 1; });
  for (const [index, , , , , net] of data.rows) {
    const board = byBoard[data.securities[index].board];
    board.rows += 1;
    board.observed.add(index);
    if (net != null) board.foreignValuePairs += 1;
  }
  return byBoard;
}

export const ResearchDocsView: React.FC<ResearchDocsViewProps> = ({ lang, data, research }) => {
  const t = UI_COPY[lang].research;
  const vi = lang === 'vi';
  const locale = vi ? 'vi-VN' : 'en-US';
  const number = (value: number) => value.toLocaleString(locale);
  const { manifest, manifestStatus, compatibilityStatus, reloadManifest } = research;
  const coverage = useMemo(() => data ? snapshotCoverage(data) : null, [data]);
  const [bwInput, setBwInput] = useState<number>(3);
  const groups = useUxGroups(manifest, exchangeIds);
  const regressions = exchangeIds.map(id => uxRegression(id, groups[id]));
  const publishedBandwidth = regressions.find(row => row.bandwidth != null)?.bandwidth;
  const manifestMessage = manifestStatus === 'loading'
    ? (vi ? 'Đang kiểm tra manifest với snapshot…' : 'Checking the manifest against the snapshot…')
    : !data ? (vi ? 'Chờ tải snapshot SSI.' : 'Waiting for the SSI snapshot.')
      : !data.identity ? (vi ? 'Chưa xác minh được SHA-256 của snapshot.' : 'The snapshot SHA-256 could not be verified.')
        : compatibilityStatus === 'snapshot_mismatch'
          ? (vi ? 'Manifest và snapshot hiện tại khác phiên bản.' : 'The manifest belongs to a different snapshot.')
          : compatibilityStatus === 'research_not_published'
            ? (vi ? 'Chưa công bố nghiên cứu cho snapshot hiện tại.' : 'Research has not been published for this snapshot.')
            : (vi ? 'Chưa tải được manifest nghiên cứu đã xác minh.' : 'A verified research manifest could not be loaded.');

  const dictionary = vi ? [
    ['Flow', 'Giá trị mua trừ bán của khối ngoại khi có đủ hai vế SSI. Hồi quy chia cho 1 tỷ.', 'VND · tỷ VND khi hồi quy'],
    ['Net volume', 'Khối lượng mua trừ bán của khối ngoại khi có đủ hai vế.', 'cổ phiếu'],
    ['Return', 'Giá đóng cửa phiên hiện tại chia giá đóng cửa phiên trước hợp lệ, trừ 1.', 'thập phân'],
    ['Volume / Value', 'Khối lượng và giá trị khớp lệnh.', 'cổ phiếu / VND'],
    ['Intensity', 'Dòng tiền ngoại ròng chia giá trị khớp lệnh dương. Chỉ tính khi đã xác minh cùng phạm vi.', 'thập phân'],
    ['Volatility20 / Momentum20', 'Độ lệch chuẩn mẫu và lợi suất lũy kế của 20 lợi suất hợp lệ liên tiếp.', 'thập phân'],
    ['β / SE / CI', 'Hệ số dòng tiền, sai số chuẩn và khoảng tin cậy 95% trên giao diện.', 'điểm % / tỷ VND'],
    ['Chỉ số', 'VN-Index, HNX-Index và UPCoM-Index từ snapshot SSI.', 'điểm chỉ số · lợi suất thập phân'],
    ['FX / VN10Y', 'Tỷ giá trung tâm NHNN và par yield TPCP 10 năm của HNX. Trang Tổng quan hiển thị các mốc tham chiếu công bố riêng ngoài snapshot SSI.', 'VND/USD · %/năm'],
  ] : [
    ['Flow', 'Foreign buy value minus sell value when both SSI observations are present. Regression divides by one billion.', 'VND · bn VND in regression'],
    ['Net volume', 'Foreign shares bought minus sold when both observations are present.', 'shares'],
    ['Return', 'Current close divided by the previous eligible session close, minus one.', 'decimal'],
    ['Volume / Value', 'Matched trading volume and value.', 'shares / VND'],
    ['Intensity', 'Net foreign flow divided by positive matched value when their scope is verified to match.', 'decimal'],
    ['Volatility20 / Momentum20', 'Sample standard deviation and cumulative return of 20 consecutive valid returns.', 'decimal'],
    ['β / SE / CI', 'Displayed flow coefficient, standard error, and 95% confidence interval.', 'pp / bn VND'],
    ['Indices', 'VN-Index, HNX-Index, and UPCoM-Index from the SSI snapshot.', 'index points · decimal return'],
    ['FX / VN10Y', 'The SBV central exchange rate and HNX 10-year government bond par yield. Market Pulse displays separately published reference observations outside the SSI snapshot.', 'VND/USD · % p.a.'],
  ];

  const weights = Array.from({ length: bwInput + 1 }, (_, j) => ({
    lag: j,
    weight: j === 0 ? 1 : Number((1 - j / (bwInput + 1)).toFixed(3)),
  }));

  const exportEconometricCsv = () => {
    const header = 'Scope,Lag0_Beta_pp_per_bn_VND,Lag1_Beta_pp_per_bn_VND,Lag3_Beta_pp_per_bn_VND,Lag0_HAC_PValue,Lag0_R2,Lag0_Bandwidth\n';
    const csvNumber = (value: number) => Number.isFinite(value) ? String(value) : '';
    const rows = regressions
      .map(
        (r) =>
          `"${r.scope}",${[r.lag0Beta, r.lag1Beta, r.lag3Beta, r.hacP, r.adjR2].map(csvNumber).join(',')},${r.bandwidth ?? ''}`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `macro_econometrics_${manifest?.quality.first_date ?? 'ssi'}_${manifest?.quality.last_date ?? 'ssi'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 p-4 md:p-6 flex flex-col gap-4 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-outline-variant">
        <div>
          <h1 className="text-[18px] font-semibold tracking-tight text-on-surface">{t.title}</h1>
          <p className="text-[12px] text-on-surface-variant">{t.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={exportEconometricCsv}
          disabled={!regressions.some(row => row.bandwidth != null)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-primary text-on-primary text-[12px] font-medium whitespace-nowrap hover:opacity-95 transition-opacity"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          {t.exportCsv}
        </button>
      </div>

      {data && coverage && <article className="rounded bg-surface-card border border-outline-variant p-4 flex flex-col gap-3">
        <header className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-[14px] font-semibold text-on-surface">{vi ? 'Nguồn dữ liệu và độ phủ' : 'Data source and coverage'}</h2>
            <p className="text-[12px] text-on-surface-variant">
              {data.meta.source} · {data.sessions[0] ?? '—'} → {data.sessions.at(-1) ?? '—'} · {vi ? 'Tạo lúc' : 'Generated'}{' '}
              <time dateTime={data.meta.generated_at}>{new Date(data.meta.generated_at).toLocaleString(locale, {
                timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'medium', hour12: false,
              })} (UTC+7)</time>
            </p>
          </div>
          <a href="/data.json" download className="text-[12px] text-inflow-text underline">
            {vi ? 'Tải snapshot SSI (JSON)' : 'Download SSI snapshot (JSON)'}
          </a>
        </header>
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {([
            [vi ? 'Bản ghi cổ phiếu' : 'Equity records', data.rows.length],
            [vi ? 'Phiên quan sát' : 'Observed sessions', data.sessions.length],
            [vi ? 'Bản ghi chỉ số' : 'Index records', data.indices.length],
            [vi ? 'Sự kiện doanh nghiệp' : 'Corporate events', data.events.length],
          ] as const).map(([label, value]) => <div key={label} className="rounded-sm bg-surface-subtle border border-outline-variant p-2.5">
            <dt className="text-[11px] text-on-surface-variant">{label}</dt>
            <dd className="font-mono text-[15px] font-semibold tabular-nums text-on-surface">{number(value)}</dd>
          </div>)}
        </dl>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[12px] tabular-nums">
            <thead className="bg-surface-subtle border-b border-outline-variant text-on-surface-variant">
              <tr>
                <th scope="col" className="px-3 py-2">{vi ? 'Sàn' : 'Exchange'}</th>
                <th scope="col" className="px-3 py-2 text-right">{vi ? 'Mã có dữ liệu / danh mục' : 'Observed / universe'}</th>
                <th scope="col" className="px-3 py-2 text-right">{vi ? 'Bản ghi' : 'Records'}</th>
                <th scope="col" className="px-3 py-2 text-right">{vi ? 'Có đủ giá trị mua và bán ngoại' : 'With paired foreign buy and sell values'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {boards.map(board => {
                const { listed, rows, observed, foreignValuePairs } = coverage[board];
                return <tr key={board}>
                  <th scope="row" className="px-3 py-2 font-medium">{boardLabel(board)}</th>
                  <td className="px-3 py-2 text-right font-mono">{number(observed.size)} / {number(listed)}</td>
                  <td className="px-3 py-2 text-right font-mono">{number(rows)}</td>
                  <td className="px-3 py-2 text-right font-mono">{number(foreignValuePairs)}</td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>
        <p className="text-[12px] leading-[18px] text-on-surface-variant">
          {vi ? 'Ô trống được giữ là thiếu dữ liệu. Một số giá trị 0 từ SSI có thể là giá trị mặc định của nguồn. Danh mục mã hiện tại có thể gây thiên lệch sống sót.'
            : 'Missing values are kept as missing. Some zeros may be SSI defaults. The current universe can introduce survivorship bias.'}
        </p>
      </article>}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className="xl:col-span-7 flex flex-col gap-4">
          <article className="rounded bg-surface-card border border-outline-variant p-4 flex flex-col gap-2">
            <h2 className="text-[14px] font-semibold text-on-surface">{t.sec1Title}</h2>
            <p className="text-[13px] leading-[20px] text-on-surface-variant">
              {vi ? 'OLS ước lượng riêng cho từng độ trễ 0, 1 và 3 phiên. Mỗi hồi quy cần ít nhất 30 cặp hợp lệ. Sai số chuẩn Newey–West HAC dùng trọng số Bartlett theo khoảng cách phiên. Hệ số mô tả mối liên hệ trong mẫu.' : 'OLS fits a separate model at lags 0, 1, and 3 sessions and requires at least 30 valid pairs. Newey–West HAC applies Bartlett weights at trading-session distances. The coefficient describes an association within the sample.'}
            </p>
            <div className="mt-1 p-3 rounded-sm bg-surface border border-outline-variant font-mono text-[12px] text-on-surface overflow-x-auto">
              R_(t+h) = α + β_h · Flow_t + ε_(t+h), h ∈ {'{0, 1, 3}'}
            </div>
            <p className="text-[12px] leading-[18px] text-on-surface-variant">
              {vi ? 'Pearson đo quan hệ tuyến tính. Spearman đo quan hệ theo thứ hạng. Rổ theo sàn hoặc ngành dùng lợi suất đồng trọng số của các mã có đủ lợi suất và ngoại ròng, với ngưỡng độ phủ 50% ở trang Nghiên cứu vĩ mô.'
                : 'Pearson measures linear association. Spearman measures rank association. Exchange and sector baskets use equally weighted returns from symbols with paired returns and flow, with a 50% coverage floor in Macro Econometrics.'}
            </p>
          </article>

          <article className="rounded bg-surface-card border border-outline-variant p-4 flex flex-col gap-2">
            <h2 className="text-[14px] font-semibold text-on-surface">{vi ? 'Kiểm định ngoài mẫu T+1' : 'T+1 out-of-sample evaluation'}</h2>
            <p className="text-[12px] leading-[18px] text-on-surface-variant">
              {vi ? 'Walk-forward dùng cửa sổ huấn luyện mở rộng với ít nhất 80 cặp. Mô hình cơ sở dùng lợi suất phiên gốc, biến động 20 phiên và log giá trị khớp lệnh. Mô hình mở rộng thêm ngoại ròng. Kết quả cần ít nhất 40 dự báo có lợi suất thực tế.'
                : 'Walk-forward uses an expanding window with at least 80 training pairs. The baseline uses origin return, 20-session volatility, and log matched value. The extended model adds net foreign flow. Evaluation requires at least 40 scored forecasts.'}
            </p>
            <p className="text-[12px] leading-[18px] text-on-surface-variant">
              {vi ? 'MAE và RMSE càng thấp thì sai số càng nhỏ. ΔMAE bằng MAE của mô hình thêm dòng tiền trừ MAE cơ sở. Nếu khoảng tin cậy HAC chứa 0, mức cải thiện còn chưa rõ.'
                : 'Lower MAE and RMSE indicate smaller errors. ΔMAE subtracts baseline MAE from extended-model MAE. Improvement is inconclusive when the HAC interval contains zero.'}
            </p>
          </article>

          <article className="rounded bg-surface-card border border-outline-variant p-4 flex flex-col gap-3">
            <h2 className="text-[14px] font-semibold text-on-surface">{t.sec2Title}</h2>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead className="bg-surface-subtle border-b border-outline-variant">
                  <tr>
                    <th className="px-3 py-2 text-[11px] font-medium text-on-surface-variant uppercase whitespace-nowrap">{t.colSymbol}</th>
                    <th className="px-3 py-2 text-[11px] font-medium text-on-surface-variant uppercase whitespace-nowrap">{t.colDef}</th>
                    <th className="px-3 py-2 text-[11px] font-medium text-on-surface-variant uppercase whitespace-nowrap">{t.colUnit}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant text-[12px]">
                  {dictionary.map(([symbol, definition, unit]) => <tr key={symbol}>
                    <th scope="row" className="px-3 py-2 font-mono font-semibold text-on-surface">{symbol}</th>
                    <td className="px-3 py-2 text-on-surface-variant">{definition}</td>
                    <td className="px-3 py-2 text-on-surface-variant">{unit}</td>
                  </tr>)}
                </tbody>
              </table>
            </div>
            <p className="text-[12px] leading-[18px] text-on-surface-variant">
              {vi ? 'Giá cổ phiếu lấy từ SSI ở dạng chưa điều chỉnh. Lợi suất nghiên cứu loại các cặp có khoảng trống phiên, cờ giá lỗi, thiếu kiểm tra sự kiện hoặc ngày giao dịch không hợp lệ.'
                : 'SSI equity prices are unadjusted. Research returns exclude pairs with session gaps, price flags, missing corporate-action checks, or ineligible sessions.'}
            </p>
          </article>
        </div>

        <article className="xl:col-span-5 rounded bg-surface-card border border-outline-variant p-4 flex flex-col gap-3">
          <header className="flex items-center justify-between gap-2 pb-2 border-b border-outline-variant">
            <h2 className="text-[14px] font-semibold text-on-surface">{t.kernelTitle}</h2>
            <span className="font-mono text-[11px] text-inflow-text font-medium whitespace-nowrap">q = {bwInput}</span>
          </header>
          <p className="text-[12px] text-on-surface-variant leading-[18px]">{t.kernelDesc}</p>
          <p className="text-[12px] text-on-surface-variant leading-[18px]">
            {publishedBandwidth != null && <>{vi ? 'Băng thông trong kết quả hồi quy theo sàn' : 'Bandwidth in the published exchange regression'}: <strong>{publishedBandwidth}</strong>.{' '}</>}
            {vi ? 'Thanh trượt chỉ minh họa trọng số Bartlett.' : 'The slider illustrates the Bartlett weights.'}
          </p>

          <div className="flex items-center gap-3">
            <label htmlFor="bw-range" className="font-mono text-[11px] text-on-surface-variant whitespace-nowrap">
              {t.bandwidthLabel}
            </label>
            <input
              id="bw-range"
              type="range"
              min={1}
              max={6}
              value={bwInput}
              onChange={(e) => setBwInput(Number(e.target.value))}
              className="flex-1 accent-inflow cursor-pointer"
            />
            <span className="font-mono text-[12px] font-semibold text-on-surface w-6 text-right tabular-nums">
              {bwInput}
            </span>
          </div>

          <div className="flex flex-col gap-2 pt-1">
            {weights.map((w) => (
              <div key={w.lag} className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
                <span className="w-12 text-on-surface-variant">Lag {w.lag}</span>
                <div className="flex-1 h-2 rounded-full bg-surface-subtle overflow-hidden">
                  <div className="h-full bg-inflow rounded-full transition-all" style={{ width: `${w.weight * 100}%` }} />
                </div>
                <span className="w-12 text-right text-on-surface font-medium">{w.weight.toFixed(3)}</span>
              </div>
            ))}
          </div>

          <div className="p-3 min-w-0 rounded-sm bg-surface border border-outline-variant text-[12px] text-on-surface-variant leading-[18px]">
            <h3 className="mb-2 font-semibold text-on-surface">{vi ? 'Công bố nghiên cứu và chất lượng dữ liệu' : 'Research publication and data quality'}</h3>
            {manifest ? <>
              <dl className="grid gap-1.5">
                {([
                  [vi ? 'Phiên bản phương pháp' : 'Method version', manifest.method_version],
                  [vi ? 'Phiên bản dữ liệu nghiên cứu' : 'Research generation', manifest.generation],
                  [vi ? 'Kỳ dữ liệu' : 'Sample dates', `${manifest.quality.first_date ?? '—'} → ${manifest.quality.last_date ?? '—'}`],
                  [vi ? 'Tệp kết quả' : 'Published artifacts', vi ? `${number(Object.keys(manifest.stocks).length)} mã · ${number(Object.keys(manifest.groups).length)} nhóm`
                    : `${number(Object.keys(manifest.stocks).length)} stocks · ${number(Object.keys(manifest.groups).length)} groups`],
                  [vi ? 'Cờ OHLC không nhất quán' : 'Inconsistent OHLC flags', number(manifest.quality.issue_counts.inconsistent_ohlc ?? 0)],
                  ['SHA-256', manifest.snapshot_sha256],
                ] as const).map(([label, value]) => <div key={label}>
                  <dt className="text-[11px]">{label}</dt>
                  <dd className="font-mono text-on-surface break-all">{value}</dd>
                </div>)}
              </dl>
              <p className="my-2">
                {manifest.flow_scope_verified
                  ? (vi ? 'Đã xác minh dòng tiền ngoại và giá trị khớp lệnh có cùng phạm vi.' : 'Foreign flow and matched value have verified matching scope.')
                  : (vi ? 'Chưa xác minh dòng tiền ngoại và giá trị khớp lệnh có cùng phạm vi, nên chỉ tiêu Intensity để trống.' : 'Foreign flow and matched value have unverified scope, so Intensity is unavailable.')}
              </p>
              <a href="/research/manifest.json" className="text-inflow-text underline">{vi ? 'Manifest mới nhất (JSON)' : 'Latest manifest (JSON)'}</a>
            </> : <div role="status" className="flex flex-wrap items-center gap-2">
              {manifestMessage}
              {data?.identity && manifestStatus !== 'loading' && <button type="button" onClick={reloadManifest} className="text-inflow-text underline">
                {vi ? 'Thử tải lại' : 'Retry'}
              </button>}
            </div>}
          </div>
        </article>
      </div>
    </div>
  );
};
