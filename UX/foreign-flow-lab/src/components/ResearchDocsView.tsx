import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { UILang, UI_COPY } from '../data/i18n';
import type { ResearchManifest } from '../types/research';
import { exchangeIds, useUxGroups, uxRegression } from '../hooks/useUxResearch';

interface ResearchDocsViewProps {
  lang: UILang;
  manifest: ResearchManifest | null;
}

export const ResearchDocsView: React.FC<ResearchDocsViewProps> = ({ lang, manifest }) => {
  const t = UI_COPY[lang].research;
  const [bwInput, setBwInput] = useState<number>(3);
  const groups = useUxGroups(manifest, exchangeIds);
  const regressions = exchangeIds.map(id => uxRegression(id, groups[id]));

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

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className="xl:col-span-7 flex flex-col gap-4">
          <article className="rounded bg-surface-card border border-outline-variant p-4 flex flex-col gap-2">
            <h2 className="text-[14px] font-semibold text-on-surface">{t.sec1Title}</h2>
            <p className="text-[13px] leading-[20px] text-on-surface-variant">
              {lang === 'vi' ? 'Hồi quy OLS liên hệ giá trị mua ròng khối ngoại ở phiên gốc với lợi suất tại độ trễ 0, 1 và 3 phiên. Sai số chuẩn dùng Newey–West HAC với trọng số Bartlett.' : 'OLS relates foreign net buy value at origin to returns at horizons 0, 1 and 3 sessions. Standard errors use Bartlett Newey–West HAC.'}
            </p>
            <div className="mt-1 p-3 rounded-sm bg-surface border border-outline-variant font-mono text-[12px] text-on-surface overflow-x-auto">
              R_(t+h) = α + β_h · Flow_t + ε_(t+h), h ∈ {'{0, 1, 3}'}
            </div>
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
                  <tr>
                    <td className="px-3 py-2 font-mono font-semibold text-on-surface">Flow</td>
                    <td className="px-3 py-2 text-on-surface-variant">
                      {lang === 'vi' ? 'Giá trị Mua trừ Bán của khối ngoại khi có đủ hai vế SSI' : 'Foreign Buy Value minus Foreign Sell Value on paired SSI observations'}
                    </td>
                    <td className="px-3 py-2 font-mono text-on-surface-variant whitespace-nowrap">B VND</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-mono font-semibold text-on-surface">VNI</td>
                    <td className="px-3 py-2 text-on-surface-variant">
                      {lang === 'vi' ? 'Lợi suất ngày được cung cấp trong dữ liệu chỉ số VN-Index' : 'Daily return from the VN-Index series'}
                    </td>
                    <td className="px-3 py-2 font-mono text-on-surface-variant whitespace-nowrap">decimal</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-mono font-semibold text-on-surface">FX</td>
                    <td className="px-3 py-2 text-on-surface-variant">
                      {lang === 'vi' ? 'Chưa có chuỗi SSI trong snapshot' : 'Unavailable in the SSI snapshot'}
                    </td>
                    <td className="px-3 py-2 font-mono text-on-surface-variant whitespace-nowrap">—</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-mono font-semibold text-on-surface">VN10Y</td>
                    <td className="px-3 py-2 text-on-surface-variant">
                      {lang === 'vi' ? 'Chưa có chuỗi SSI trong snapshot' : 'Unavailable in the SSI snapshot'}
                    </td>
                    <td className="px-3 py-2 font-mono text-on-surface-variant whitespace-nowrap">—</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </article>
        </div>

        <article className="xl:col-span-5 rounded bg-surface-card border border-outline-variant p-4 flex flex-col gap-3">
          <header className="flex items-center justify-between gap-2 pb-2 border-b border-outline-variant">
            <h2 className="text-[14px] font-semibold text-on-surface">{t.kernelTitle}</h2>
            <span className="font-mono text-[11px] text-inflow-text font-medium whitespace-nowrap">q = {bwInput}</span>
          </header>
          <p className="text-[12px] text-on-surface-variant leading-[18px]">{t.kernelDesc}</p>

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

          <div className="p-3 rounded-sm bg-surface border border-outline-variant text-[12px] text-on-surface-variant leading-[18px]">
            {manifest ? (
              <>{manifest.method_version} · {manifest.quality.first_date} → {manifest.quality.last_date}
                {' · '}{manifest.quality.observations.toLocaleString('en-US')} {lang === 'vi' ? 'bản ghi' : 'observations'}
                {' · '}<a href="/research/manifest.json" className="text-inflow-text underline">Manifest</a>
              </>
            ) : (lang === 'vi' ? 'Chưa có manifest nghiên cứu khớp snapshot.' : 'No research manifest matches this snapshot.')}
          </div>
        </article>
      </div>
    </div>
  );
};
