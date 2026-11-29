import React, { useMemo, useState } from 'react';
import { BookOpen, Plus, Search, X } from 'lucide-react';
import { UILang, UI_COPY } from '../i18n';
import type { CorrelationMatrix, RegressionRow } from '../../finance/marketTypes';
import type { MacroSubTab } from '../navigation';
import type { ResearchManifest } from '../../data-access/contracts/research';
import { exchangeIds, normalizeSectorText, uxRegression, uxResearchDataset } from '../../finance/groupResearch';
import { useUxGroups } from '../hooks/useUxResearch';
import { fixed, formatSigned } from '../display';
import { type UxHistory } from '../../finance/uxHistory';
import { GroupComparisonNotes } from './GroupComparisonNotes';
import { OutOfSamplePanel } from './OutOfSamplePanel';
import type { useResearchData } from '../hooks/useResearchData';

interface MacroEconometricsViewProps {
  lang: UILang;
  activeSubTab: MacroSubTab;
  onSelectSubTab: (tab: MacroSubTab) => void;
  manifest: ResearchManifest | null;
  history: UxHistory;
  research: ReturnType<typeof useResearchData>;
  selectedTicker: string;
}

const SUB_TAB_IDS: MacroSubTab[] = [
  'comparison',
  'statistics',
  'out-of-sample',
];

const readingGuides = {
  comparison: {
    vi: [
      ['Bắt đầu từ kỳ so sánh', 'Chọn khoảng ngày và nhóm muốn so sánh. Trong phần nhận xét, ngoại ròng dương là mua ròng, âm là bán ròng. Xem số phiên có dữ liệu trước khi so sánh tổng giá trị.'],
      ['Đọc hệ số và độ trễ', 'β dương nghĩa là ngoại ròng cao hơn đi cùng lợi suất rổ cao hơn. β âm cho thấy quan hệ ngược chiều. Độ trễ 0 là cùng phiên, T+1 và T+3 là sau 1 và 3 phiên giao dịch.'],
      ['So sánh trên đúng kỳ mẫu', 'Ngày bạn chọn cập nhật dòng tiền và lợi suất quan sát. Bảng hồi quy dùng kỳ mẫu công bố. Xem n (số quan sát) và R² (phần biến động lợi suất được giải thích trong mẫu). Dấu — báo thiếu kết quả.'],
    ],
    en: [
      ['Start with the comparison period', 'Select the dates and groups to compare. In the notes, positive net flow means net buying and negative means net selling. Check the number of observed sessions before comparing totals.'],
      ['Read the coefficient and lag', 'Positive β means higher net flow accompanies higher basket returns. Negative β indicates the opposite. Lag 0 is the same session, while T+1 and T+3 are one and three trading sessions later.'],
      ['Compare on the right sample', 'Your date filter updates observed flows and returns. Regressions use the published sample. Check n (observations) and R² (the share of return variation explained in sample). A dash marks an unavailable result.'],
    ],
  },
  statistics: {
    vi: [
      ['Đọc ma trận tương quan', 'Chọn một ô để xem cặp biến. Pearson đo quan hệ tuyến tính, Spearman đo mức độ hai biến cùng đổi thứ hạng. Dấu + là cùng chiều, dấu − là ngược chiều. Giá trị càng gần 0 thì mối liên hệ theo thước đo đó càng yếu.'],
      ['Đọc biểu đồ hệ số β', 'Chọn sàn hoặc ngành để xem hệ số ở từng độ trễ. Đường biểu diễn cho biết chiều và độ lớn ước lượng. Nếu khoảng tin cậy Newey–West 95% cắt 0, khoảng ước lượng còn bao gồm khả năng hệ số bằng 0.'],
      ['Đối chiếu độ tin cậy', 'Xem số quan sát và p-value HAC của từng độ trễ cùng với hệ số. p nhỏ cho thấy bằng chứng rõ hơn chống lại giả thuyết β = 0 trong kỳ đã chọn.'],
    ],
    en: [
      ['Read the correlation matrix', 'Select a cell to inspect a pair. Pearson measures a linear relationship and Spearman measures how ranks move together. Positive values move together, negative values move in opposite directions, and values near zero indicate a weaker relationship by that measure.'],
      ['Read the coefficient chart', 'Select an exchange or sector to inspect estimates at each lag. The line shows direction and magnitude. A 95% Newey–West interval that crosses zero includes a zero coefficient.'],
      ['Check reliability', 'Read the sample size and the HAC p-value for each lag alongside its coefficient. A smaller p-value gives stronger evidence against β = 0 in the selected period.'],
    ],
  },
  'out-of-sample': {
    vi: [
      ['Chọn phạm vi kiểm định', 'Chọn sàn, ngành hoặc mã. Khoảng ngày lọc theo ngày mục tiêu của dự báo T+1. Mỗi dự báo giữ nguyên kỳ huấn luyện đã dùng khi phát hành.'],
      ['Đọc R² và đường sai số', 'R² ngoài mẫu dương nghĩa là mô hình thêm dòng tiền có tổng sai số bình phương thấp hơn mô hình cơ sở. Trên biểu đồ, đường thấp hơn cho biết sai số tuyệt đối lũy kế nhỏ hơn đến thời điểm đó.'],
      ['Đọc kết quả theo đúng phạm vi', 'Chênh lệch âm nghĩa là mô hình thêm dòng tiền có MAE thấp hơn. Nếu khoảng tin cậy chứa 0, chưa rõ mức cải thiện trong mẫu. Mỗi nhóm có thể có kỳ kiểm định khác nhau do độ phủ dữ liệu.'],
    ],
    en: [
      ['Select the evaluation scope', 'Choose an exchange, sector, or stock. The date filter uses the target date of each T+1 forecast. Each forecast retains its original training window.'],
      ['Read R² and the error chart', 'Positive out-of-sample R² means the model with foreign flow has a lower total squared error than the baseline. A lower line indicates less cumulative absolute error up to that date.'],
      ['Check the scope of the results', 'A negative difference means the flow model had lower MAE. If the interval includes zero, improvement is inconclusive in this sample. Test periods can differ across groups because coverage varies.'],
    ],
  },
} satisfies Record<MacroSubTab, Record<UILang, readonly [string, string][]>>;

function getHeatmapCellStyle(val: number, isDiagonal: boolean): string {
  if (isDiagonal) return 'bg-slate-900 text-white dark:bg-slate-800 dark:text-slate-100 font-semibold';
  if (val >= 0.18) return 'bg-inflow-surface text-on-inflow-surface';
  if (val <= -0.16) return 'bg-outflow-surface text-on-outflow-surface';
  return 'bg-surface-subtle text-on-surface-variant';
}

type ScopeViewMode = 'split' | 'exchanges' | 'sectors';

function getScopeLabel(row: RegressionRow, lang: UILang): string {
  return lang === 'vi' ? row.scopeVi ?? row.scope : row.scope;
}

const MAX_SECTORS = 5;

export const MacroEconometricsView: React.FC<MacroEconometricsViewProps> = ({
  lang,
  activeSubTab,
  onSelectSubTab,
  manifest,
  history,
  research,
  selectedTicker,
}) => {
  const t = UI_COPY[lang].macro;
  const { minDate, maxDate } = history.bounds;
  const [customRange, setRange] = useState<{ from: string; through: string } | null>(null);
  const range = useMemo(() => customRange ?? { from: minDate, through: maxDate }, [customRange, minDate, maxDate]);
  const { from, through } = range;
  const observedFlows = useMemo(() => activeSubTab === 'comparison' ? history.groupFlowsForRange(from, through) : new Map(),
    [activeSubTab, history, from, through]);
  const [selectedScopeId, setSelectedScopeId] = useState<string>('exchange:HOSE');
  const [scopeView, setScopeView] = useState<ScopeViewMode>('split');
  const [sectorSelection, setSelectedSectorIds] = useState<string[] | null>(null);
  const sectors = useMemo(() => Object.keys(manifest?.groups ?? {}).filter(id => id.startsWith('sector:')).map(id => {
    const name = id.slice('sector:'.length);
    return { id, labelVi: name, labelEn: name };
  }), [manifest]);
  const selectedSectorIds = sectorSelection ?? (
    ['ngan hang', 'phan mem', 'bat dong san'].flatMap(label =>
      sectors.filter(item => normalizeSectorText(item.labelVi) === label).map(item => item.id))
  );
  const groups = useUxGroups(manifest, [...exchangeIds, ...selectedSectorIds]);
  const statisticsPeriod = activeSubTab === 'statistics' ? range : undefined;
  const dataset = useMemo(() => uxResearchDataset(manifest, groups, selectedScopeId, statisticsPeriod),
    [manifest, groups, selectedScopeId, statisticsPeriod]);
  const getOrCreateSectorRegression = (id: string) => uxRegression(id, groups[id]);
  const [sectorQuery, setSectorQuery] = useState<string>('');
  const [showSectorSuggestions, setShowSectorSuggestions] = useState<boolean>(false);
  const [selectedPair, setSelectedPair] = useState<[number, number]>([0, 1]);
  const [hoveredLag, setHoveredLag] = useState<number | null>(null);
  const [hoveredScatterIdx, setHoveredScatterIdx] = useState<number | null>(null);

  const exchangeRows = dataset.regressions;
  const visibleSectorRows = selectedSectorIds.map(getOrCreateSectorRegression);

  const filteredSectorSuggestions = useMemo(() => {
    const qNorm = normalizeSectorText(sectorQuery);
    return sectors.filter((s) => {
      if (selectedSectorIds.includes(s.id)) return false;
      if (!qNorm) return true;
      return (
        normalizeSectorText(s.labelVi).includes(qNorm) ||
        normalizeSectorText(s.labelEn).includes(qNorm) ||
        normalizeSectorText(s.id).includes(qNorm)
      );
    }).slice(0, 10);
  }, [sectorQuery, selectedSectorIds, sectors]);

  const addSector = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    const item = sectors.find(sector => sector.id === trimmed || normalizeSectorText(sector.labelVi) === normalizeSectorText(trimmed));
    if (!item || selectedSectorIds.length >= MAX_SECTORS || selectedSectorIds.includes(item.id)) return;
    const row = getOrCreateSectorRegression(item.id);
    setSelectedScopeId(row.id);
    setSelectedSectorIds((prev) => {
      prev = prev ?? selectedSectorIds;
      if (prev.includes(row.id)) return prev;
      if (prev.length >= MAX_SECTORS) return prev;
      return [...prev, row.id];
    });
    setSectorQuery('');
    setShowSectorSuggestions(false);
  };

  const removeSector = (sectorId: string) => {
    setSelectedSectorIds((prev) => {
      prev = prev ?? selectedSectorIds;
      if (prev.length <= 1) return prev;
      const next = prev.filter((id) => id !== sectorId);
      if (selectedScopeId === sectorId) {
        setSelectedScopeId(next[0]);
      }
      return next;
    });
  };

  const selectedRegression = useMemo(() => uxRegression(selectedScopeId, groups[selectedScopeId], statisticsPeriod),
    [selectedScopeId, groups, statisticsPeriod]);
  const hacBandwidth = selectedRegression.bandwidth;
  const curve = selectedRegression.lagCurve;
  const activeLag = curve.find(point => point.lag === hoveredLag);
  const lagX = (lag: number) => 96 + (lag / 3) * 480;
  const betaSpan = Math.max(Number.EPSILON, ...curve.flatMap(row => [Math.abs(row.ciLow), Math.abs(row.ciHigh), Math.abs(row.beta)]));
  const lagY = (beta: number) => 107.5 - (beta / betaSpan) * 82.5;
  const scatterX = Math.max(1, ...dataset.scatterPoints.map(point => Math.abs(point.flow)));
  const scatterY = Math.max(0.01, ...dataset.scatterPoints.map(point => Math.abs(point.ret)));

  const renderSectorSelectorBar = (compact = false) => {
    const atLimit = selectedSectorIds.length >= MAX_SECTORS;
    const trimmedQuery = sectorQuery.trim();
    const resolvedQuery = trimmedQuery
      ? getOrCreateSectorRegression(sectors.find(item => normalizeSectorText(item.labelVi) === normalizeSectorText(trimmedQuery))?.id ?? trimmedQuery)
      : null;
    const queryAlreadySelected = resolvedQuery
      ? selectedSectorIds.includes(resolvedQuery.id)
      : false;

    return (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          {visibleSectorRows.map((sec) => {
            const isFocused = selectedScopeId === sec.id;
            return (
              <div
                key={sec.id}
                className={`inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-[4px] border text-[11px] font-medium transition-colors ${
                  isFocused
                    ? 'bg-surface-card border-inflow text-on-surface shadow-xs'
                    : 'bg-inflow-surface/70 border-inflow/40 text-on-inflow-surface'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedScopeId(sec.id)}
                  className="hover:underline whitespace-nowrap"
                >
                  {getScopeLabel(sec, lang).replace('ICB · ', '')}
                </button>
                {selectedSectorIds.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeSector(sec.id)}
                    aria-label={
                      lang === 'vi'
                        ? `Xóa ngành ${getScopeLabel(sec, lang).replace('ICB · ', '')}`
                        : `Remove ${sec.scope}`
                    }
                    className="p-0.5 rounded hover:bg-surface-card text-on-surface-variant hover:text-on-surface"
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="relative shrink-0">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addSector(sectorQuery);
            }}
            className="flex items-center gap-1"
          >
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-on-surface-variant absolute left-2.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                value={sectorQuery}
                onFocus={() => setShowSectorSuggestions(true)}
                onBlur={() => setTimeout(() => setShowSectorSuggestions(false), 160)}
                onChange={(e) => {
                  setSectorQuery(e.target.value);
                  setShowSectorSuggestions(true);
                }}
                disabled={atLimit}
                placeholder={
                  atLimit
                    ? lang === 'vi'
                      ? `Đã đủ ${MAX_SECTORS} ngành`
                      : `Max ${MAX_SECTORS} reached`
                    : lang === 'vi'
                    ? 'Thêm ngành (Cảng biển, Điện...)'
                    : 'Add sector (Utilities, Ports...)'
                }
                aria-label={lang === 'vi' ? 'Thêm ngành phân tích' : 'Add sector'}
                className={`pl-8 pr-2.5 py-1 rounded-sm bg-surface-card border border-outline-variant text-[12px] text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:ring-2 focus:ring-inflow disabled:opacity-60 ${
                  compact ? 'w-[185px]' : 'w-[215px]'
                }`}
              />
            </div>
            <button
              type="submit"
              disabled={atLimit || !trimmedQuery}
              className="px-2.5 py-1 rounded-sm bg-inflow text-white font-mono text-[11px] font-medium inline-flex items-center gap-1 hover:opacity-90 disabled:opacity-40 whitespace-nowrap"
            >
              <Plus className="w-3 h-3" aria-hidden="true" />
              {lang === 'vi' ? 'Thêm' : 'Add'}
            </button>
          </form>

          {showSectorSuggestions && !atLimit && (
            <div className="absolute right-0 z-30 mt-1 w-72 max-h-64 overflow-y-auto rounded bg-surface-card border border-outline shadow-lg py-1">
              {filteredSectorSuggestions.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    addSector(item.id);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-surface-subtle flex items-center justify-between gap-2 text-[12px]"
                >
                  <span className="font-medium text-on-surface truncate">
                    {lang === 'vi' ? item.labelVi : item.labelEn}
                  </span>
                  <span className="text-on-surface-variant font-mono text-[10px] shrink-0">
                    {lang === 'vi' ? item.labelEn : item.labelVi}
                  </span>
                </button>
              ))}
              {trimmedQuery && !queryAlreadySelected && (
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    addSector(trimmedQuery);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-surface-subtle text-[12px] text-inflow-text font-medium border-t border-outline-variant"
                >
                  + {lang === 'vi' ? `Thêm ngành "${trimmedQuery}"` : `Add sector "${trimmedQuery}"`}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderHeatmap = (title: string, badge: string, matrix: CorrelationMatrix) => (
    <article className="rounded bg-surface-card border border-outline-variant p-4 flex flex-col gap-3">
      <header className="flex items-center justify-between gap-2">
        <h2 className="text-[14px] font-semibold tracking-tight text-on-surface truncate">{title}</h2>
        <span className="font-mono text-[11px] font-medium text-on-surface-variant whitespace-nowrap">{badge}</span>
      </header>
      <div className="w-full overflow-x-auto">
        <table className="w-full border-collapse text-center font-mono text-[11px] font-medium tabular-nums">
          <thead>
            <tr>
              <th className="p-1.5 text-left text-on-surface-variant font-medium" />
              {matrix.labels.map((label) => (
                <th key={label} className="p-1.5 text-on-surface-variant font-medium">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant">
            {matrix.labels.map((rowLabel, rIdx) => (
              <tr key={rowLabel}>
                <td className="p-1.5 text-left text-on-surface font-medium">{rowLabel}</td>
                {matrix.values[rIdx].map((val, cIdx) => {
                  const isDiag = rIdx === cIdx;
                  const isSelectedPair =
                    !isDiag &&
                    ((selectedPair[0] === rIdx && selectedPair[1] === cIdx) ||
                      (selectedPair[0] === cIdx && selectedPair[1] === rIdx));
                  return (
                    <td
                      key={`${rIdx}-${cIdx}`}
                      onClick={() => {
                        if (!isDiag) setSelectedPair([rIdx, cIdx]);
                      }}
                      className={`p-1.5 transition-all ${getHeatmapCellStyle(val, isDiag)} ${
                        !isDiag ? 'cursor-pointer hover:opacity-90' : ''
                      } ${isSelectedPair ? 'ring-2 ring-inset ring-inflow font-semibold' : ''}`}
                    >
                      {isDiag ? fixed(val, 2) : formatSigned(val, 2)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </article>
  );

  return (
    <div className="flex-1 p-4 md:p-6 flex flex-col gap-4 min-w-0">
      {/* Sub-navigation: 4-tab segmented control bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-outline-variant">
        <div
          role="tablist"
          aria-label="Econometric analysis modules"
          className="inline-flex flex-wrap items-center gap-1 bg-surface-subtle p-1 rounded-sm border border-outline-variant"
        >
          {SUB_TAB_IDS.map((tabId) => {
            const active = activeSubTab === tabId;
            return (
              <button
                key={tabId}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectSubTab(tabId)}
                className={`px-3 py-1 rounded-[4px] text-[11px] font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inflow ${
                  active
                    ? 'bg-surface-card border border-outline-variant text-on-surface shadow-xs'
                    : 'text-on-surface-variant hover:text-on-surface border border-transparent'
                }`}
              >
                {t.subTabs[tabId]}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label={lang === 'vi' ? 'Khoảng ngày nghiên cứu' : 'Research date range'}
              className="inline-flex flex-wrap items-center gap-2 bg-surface-subtle p-1 rounded-sm border border-outline-variant font-mono text-[11px]">
              <label className="inline-flex items-center gap-1">
                {lang === 'vi' ? 'Từ ngày' : 'From'}
                <input type="date" min={minDate} max={maxDate} value={from}
                  onChange={({ currentTarget }) => {
                    const next = currentTarget.value;
                    if (next && currentTarget.validity.valid) setRange(current => {
                      const previous = current ?? range;
                      return { from: next, through: next > previous.through ? next : previous.through };
                    });
                  }}
                  className="bg-surface-card rounded-[4px] border border-outline-variant px-1.5 py-0.5 text-on-surface tabular-nums" />
              </label>
              <label className="inline-flex items-center gap-1">
                {lang === 'vi' ? 'Đến ngày' : 'Through'}
                <input type="date" min={minDate} max={maxDate} value={through}
                  onChange={({ currentTarget }) => {
                    const next = currentTarget.value;
                    if (next && currentTarget.validity.valid) setRange(current => {
                      const previous = current ?? range;
                      return { from: next < previous.from ? next : previous.from, through: next };
                    });
                  }}
                  className="bg-surface-card rounded-[4px] border border-outline-variant px-1.5 py-0.5 text-on-surface tabular-nums" />
              </label>
              <button type="button" onClick={() => setRange(null)}
                className="rounded-[4px] bg-surface-card border border-outline-variant px-2 py-1 text-inflow-text hover:text-on-surface">
                {lang === 'vi' ? 'Toàn kỳ' : 'Full period'}
              </button>
          </div>
          {activeSubTab !== 'out-of-sample' && <span className="px-2.5 py-1 rounded-[4px] bg-surface-card border border-outline-variant font-mono text-[11px] text-on-surface-variant tabular-nums">
            {activeSubTab === 'statistics'
              ? (lang === 'vi' ? 'Kỳ phân tích' : 'Analysis period')
              : (lang === 'vi' ? 'Kỳ mẫu hồi quy công bố' : 'Published regression sample')} · {dataset.label}
          </span>}
        </div>
      </div>

      {/* Main Content Layout: 2-Column Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className={`flex flex-col gap-4 min-w-0 ${activeSubTab === 'out-of-sample' ? 'xl:col-span-12' : 'xl:col-span-8'}`}>
          {activeSubTab === 'comparison' && (
            <>
              <article className="rounded bg-surface-card border border-outline-variant flex flex-col overflow-hidden">
                <header className="p-4 border-b border-outline-variant flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-col gap-1 min-w-0">
                    <h2 className="text-[14px] font-semibold tracking-tight text-on-surface">
                      {lang === 'vi'
                        ? 'So sánh tác động dòng tiền ngoại theo Sàn & Ngành (HAC)'
                        : 'Exchange vs. Sector Foreign Flow Regression Summary (HAC)'}
                    </h2>
                    <p className="text-[12px] text-on-surface-variant">
                      {lang === 'vi'
                        ? 'Tách riêng nhóm Sàn giao dịch và nhóm Ngành ICB (tuỳ chọn đến 5 ngành để so sánh trực tiếp)'
                        : 'Separated Exchange and ICB Sector estimates with customizable up-to-5 sector comparison'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div
                      role="tablist"
                      aria-label={lang === 'vi' ? 'Chế độ hiển thị sàn và ngành' : 'Exchange and sector scope view'}
                      className="inline-flex items-center gap-1 bg-surface-subtle p-1 rounded-sm border border-outline-variant"
                    >
                      {(
                        [
                          { id: 'split', vi: 'Tách Sàn & Ngành', en: 'Split View' },
                          { id: 'exchanges', vi: 'Các sàn', en: 'Exchanges' },
                          { id: 'sectors', vi: 'Các ngành', en: 'Sectors' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          role="tab"
                          aria-selected={scopeView === opt.id}
                          onClick={() => setScopeView(opt.id)}
                          className={`px-2 py-0.5 rounded-[4px] font-mono text-[11px] font-medium whitespace-nowrap transition-colors ${
                            scopeView === opt.id
                              ? 'bg-surface-card border border-outline-variant text-on-surface'
                              : 'text-on-surface-variant hover:text-on-surface border border-transparent'
                          }`}
                        >
                          {lang === 'vi' ? opt.vi : opt.en}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1">
                      {(hacBandwidth != null && ![1, 3, 5].includes(hacBandwidth) ? [1, 3, 5, hacBandwidth] : [1, 3, 5]).map((bw) => (
                        <button
                          key={bw}
                          type="button"
                          disabled
                          aria-pressed={hacBandwidth === bw}
                          className={`px-2 py-0.5 rounded-[4px] font-mono text-[11px] font-medium border whitespace-nowrap transition-colors ${
                            hacBandwidth === bw
                              ? 'bg-surface-subtle border-outline text-on-surface'
                              : 'bg-surface-card border-transparent text-on-surface-variant hover:text-on-surface'
                          }`}
                        >
                          HAC BW = {bw}
                        </button>
                      ))}
                    </div>
                  </div>
                </header>

                {/* Group 1: Exchanges (HOSE, HNX, UPCoM) */}
                {(scopeView === 'split' || scopeView === 'exchanges') && (
                  <div className="flex flex-col">
                    <div className="px-4 py-2 bg-surface-subtle/70 border-b border-outline-variant flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-on-surface">
                        {lang === 'vi'
                          ? `Nhóm 1 · Các sàn giao dịch (${exchangeRows.length} sàn)`
                          : `Group 1 · Exchanges (${exchangeRows.length})`}
                      </span>
                      <span className="font-mono text-[10px] text-on-surface-variant">
                        HOSE · HNX · UPCoM
                      </span>
                    </div>
                    <div className="w-full overflow-x-auto">
                      <table className="w-full border-collapse text-left">
                        <thead className="bg-surface-subtle border-b border-outline-variant">
                          <tr>
                            <th scope="col" className="px-3 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider whitespace-nowrap">
                              {lang === 'vi' ? 'Sàn giao dịch' : 'Exchange'}
                            </th>
                            <th scope="col" className="px-2 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right whitespace-nowrap">
                              {t.colLag0}
                            </th>
                            <th scope="col" className="px-2 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right whitespace-nowrap">
                              {t.colLag1}
                            </th>
                            <th scope="col" className="px-2 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right whitespace-nowrap">
                              {t.colLag3}
                            </th>
                            <th scope="col" className="px-2 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right whitespace-nowrap">
                              {t.colHacP}
                            </th>
                            <th scope="col" className="px-3 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right whitespace-nowrap">
                              {t.colAdjR2}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-outline-variant">
                          {exchangeRows.map((row) => {
                            const isSelected = row.id === selectedScopeId;
                            const adjP = row.hacP;
                            return (
                              <tr
                                key={row.id}
                                onClick={() => setSelectedScopeId(row.id)}
                                className={`cursor-pointer transition-colors ${
                                  isSelected ? 'bg-inflow-surface/40' : 'hover:bg-surface-subtle'
                                }`}
                              >
                                <td className="px-3 py-2 font-mono text-[12px] font-medium text-on-surface whitespace-nowrap">
                                  {getScopeLabel(row, lang)}
                                </td>
                                <td
                                  className={`px-2 py-2 text-right font-mono text-[12px] font-medium tabular-nums ${
                                    row.lag0Beta >= 0.25 ? 'text-inflow-text' : 'text-on-surface-variant'
                                  }`}
                                >
                                  {formatSigned(row.lag0Beta, 3)}
                                </td>
                                <td
                                  className={`px-2 py-2 text-right font-mono text-[12px] font-medium tabular-nums ${
                                    row.lag1Beta >= 0.1
                                      ? 'text-inflow-text'
                                      : row.lag1Beta < 0
                                      ? 'text-outflow-text'
                                      : 'text-on-surface-variant'
                                  }`}
                                >
                                  {formatSigned(row.lag1Beta, 3)}
                                </td>
                                <td
                                  className={`px-2 py-2 text-right font-mono text-[12px] font-medium tabular-nums ${
                                    row.lag3Beta < 0 ? 'text-outflow-text' : 'text-on-surface-variant'
                                  }`}
                                >
                                  {formatSigned(row.lag3Beta, 3)}
                                </td>
                                <td
                                  className={`px-2 py-2 text-right font-mono text-[12px] font-medium tabular-nums ${
                                    adjP < 0.05 ? 'text-inflow-text' : 'text-on-surface-variant'
                                  }`}
                                >
                                  {fixed(adjP, 4)}
                                </td>
                                <td className="px-3 py-2 text-right font-mono text-[12px] font-medium text-on-surface tabular-nums">
                                  {fixed(row.adjR2, 3)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Group 2: Sectors (ICB) with Dynamic Multi-Sector Picker (Max 5) */}
                {(scopeView === 'split' || scopeView === 'sectors') && (
                  <div className="flex flex-col border-t border-outline-variant">
                    <div className="px-4 py-2.5 bg-surface-subtle/70 border-b border-outline-variant flex flex-col gap-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-on-surface">
                          {lang === 'vi'
                            ? `Nhóm 2 · Các ngành ICB (${visibleSectorRows.length}/${MAX_SECTORS} ngành)`
                            : `Group 2 · ICB Sectors (${visibleSectorRows.length}/${MAX_SECTORS} max)`}
                        </span>
                        <span className="font-mono text-[10px] text-on-surface-variant">
                          {lang === 'vi'
                            ? 'Nhập bất kỳ ngành nào · Tối đa 5'
                            : 'Add any sector · Max 5'}
                        </span>
                      </div>
                      {renderSectorSelectorBar()}
                    </div>

                    <div className="w-full overflow-x-auto">
                      <table className="w-full border-collapse text-left">
                        <thead className="bg-surface-subtle border-b border-outline-variant">
                          <tr>
                            <th scope="col" className="px-3 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider whitespace-nowrap">
                              {lang === 'vi' ? 'Ngành (ICB)' : 'Sector (ICB)'}
                            </th>
                            <th scope="col" className="px-2 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right whitespace-nowrap">
                              {t.colLag0}
                            </th>
                            <th scope="col" className="px-2 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right whitespace-nowrap">
                              {t.colLag1}
                            </th>
                            <th scope="col" className="px-2 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right whitespace-nowrap">
                              {t.colLag3}
                            </th>
                            <th scope="col" className="px-2 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right whitespace-nowrap">
                              {t.colHacP}
                            </th>
                            <th scope="col" className="px-3 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right whitespace-nowrap">
                              {t.colAdjR2}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-outline-variant">
                          {visibleSectorRows.map((row) => {
                            const isSelected = row.id === selectedScopeId;
                            const adjP = row.hacP;
                            return (
                              <tr
                                key={row.id}
                                onClick={() => setSelectedScopeId(row.id)}
                                className={`cursor-pointer transition-colors ${
                                  isSelected ? 'bg-inflow-surface/40' : 'hover:bg-surface-subtle'
                                }`}
                              >
                                <td className="px-3 py-2 font-body text-[12px] font-medium text-on-surface whitespace-nowrap">
                                  {getScopeLabel(row, lang)}
                                </td>
                                <td
                                  className={`px-2 py-2 text-right font-mono text-[12px] font-medium tabular-nums ${
                                    row.lag0Beta >= 0.25 ? 'text-inflow-text' : 'text-on-surface-variant'
                                  }`}
                                >
                                  {formatSigned(row.lag0Beta, 3)}
                                </td>
                                <td
                                  className={`px-2 py-2 text-right font-mono text-[12px] font-medium tabular-nums ${
                                    row.lag1Beta >= 0.1
                                      ? 'text-inflow-text'
                                      : row.lag1Beta < 0
                                      ? 'text-outflow-text'
                                      : 'text-on-surface-variant'
                                  }`}
                                >
                                  {formatSigned(row.lag1Beta, 3)}
                                </td>
                                <td
                                  className={`px-2 py-2 text-right font-mono text-[12px] font-medium tabular-nums ${
                                    row.lag3Beta < 0 ? 'text-outflow-text' : 'text-on-surface-variant'
                                  }`}
                                >
                                  {formatSigned(row.lag3Beta, 3)}
                                </td>
                                <td
                                  className={`px-2 py-2 text-right font-mono text-[12px] font-medium tabular-nums ${
                                    adjP < 0.05 ? 'text-inflow-text' : 'text-on-surface-variant'
                                  }`}
                                >
                                  {fixed(adjP, 4)}
                                </td>
                                <td className="px-3 py-2 text-right font-mono text-[12px] font-medium text-on-surface tabular-nums">
                                  {fixed(row.adjR2, 3)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Comparative Commentary: Exchanges and/or Selected Sectors */}
                <div id="group-comparison-notes" className="p-4 border-t border-outline-variant bg-surface-subtle/40 flex flex-col gap-2.5">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-on-surface">
                    {lang === 'vi'
                      ? 'Nhận xét so sánh giữa các sàn & các ngành'
                      : 'Cross-Exchange & Cross-Sector Commentary'}
                  </span>
                  <div
                    className={`grid grid-cols-1 ${
                      scopeView === 'split' ? 'md:grid-cols-2' : ''
                    } gap-3 text-[12px] leading-relaxed`}
                  >
                    {scopeView !== 'sectors' && <GroupComparisonNotes lang={lang} kind="exchange" scopes={exchangeRows} observedFlows={observedFlows} groups={groups} from={from} through={through} />}
                    {scopeView !== 'exchanges' && <GroupComparisonNotes lang={lang} kind="sector" scopes={visibleSectorRows} observedFlows={observedFlows} groups={groups} from={from} through={through} />}
                  </div>
                  <p className="text-[11px] leading-relaxed text-on-surface-variant">
                    {lang === 'vi'
                      ? 'Bộ lọc ngày áp dụng cho xếp hạng và lợi suất quan sát. Lợi suất là trung bình theo phiên của rổ đồng trọng số, tính trên các phiên đạt độ phủ tối thiểu 50%.'
                      : 'The date filter applies to rankings and observed returns. Returns average the daily equal-weighted basket across sessions with at least 50% coverage.'}
                  </p>
                  <p className="text-[11px] leading-relaxed text-on-surface-variant">
                    {lang === 'vi'
                      ? 'Các hệ số và kiểm định giữ theo kỳ mẫu đã công bố ở đầu trang. β tính bằng điểm % lợi suất trên mỗi +1 tỷ đồng ngoại ròng. Nhận xét dùng p hiệu chỉnh Holm. HAC p và R² ở bảng trên thuộc hồi quy cùng phiên.'
                      : 'Coefficients and inference use the published sample shown at the top of the page. β is in percentage points per +1 bn VND of net flow. Inference uses Holm-adjusted p-values. Table HAC p and R² refer to the same-session model.'}
                  </p>
                </div>
              </article>

              <article className="rounded bg-surface-card border border-outline-variant p-4 flex flex-col gap-4">
                <header className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-[14px] font-semibold tracking-tight text-on-surface">
                      {lang === 'vi'
                        ? 'Biểu đồ độ co giãn tác động theo Sàn & Ngành'
                        : 'Cross-Exchange vs. Cross-Sector Elasticity Chart'}
                    </h2>
                    <p className="text-[12px] text-on-surface-variant">{lang === 'vi' ? 'Hệ số OLS tại độ trễ 0, theo điểm % lợi suất trên mỗi tỷ đồng ngoại ròng. Chưa có độ co giãn lũy kế 3 phiên.' : 'Lag-0 OLS coefficients in return percentage points per billion VND of net foreign flow. Cumulative three-session elasticity is unavailable.'}</p>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-[11px]">
                    <span className="inline-flex items-center gap-1.5 text-on-surface-variant">
                      <span className="w-2.5 h-2.5 rounded-[2px] bg-inflow inline-block" /> Lag 0 β
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-on-surface-variant">
                      <span className="w-2.5 h-2.5 rounded-[2px] bg-on-surface inline-block" /> 3D Cumul.
                    </span>
                  </div>
                </header>

                {(scopeView === 'split' || scopeView === 'exchanges') && (
                  <div className="flex flex-col gap-2.5">
                    <div className="flex items-center justify-between pb-1 border-b border-outline-variant">
                      <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-on-surface">
                        {lang === 'vi' ? 'Nhóm 1 · Các sàn giao dịch' : 'Group 1 · Exchanges'}
                      </span>
                      <span className="font-mono text-[10px] text-on-surface-variant">HOSE · HNX · UPCoM</span>
                    </div>
                    <div className="flex flex-col gap-2.5">
                      {exchangeRows.map((row) => {
                        const lag0Pct = Number.isFinite(row.lag0Beta) ? Math.min(100, Math.abs(row.lag0Beta) / Math.max(0.000001, ...[...exchangeRows, ...visibleSectorRows].map(row => Math.abs(row.lag0Beta)).filter(Number.isFinite)) * 100) : 0;
                        const cumPct = 0;
                        const isSelected = row.id === selectedScopeId;
                        return (
                          <div
                            key={row.id}
                            onClick={() => setSelectedScopeId(row.id)}
                            className={`p-2.5 rounded-sm border cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-inflow-surface/35 border-inflow/40'
                                : 'bg-surface border-outline-variant hover:bg-surface-subtle'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                              <span className="font-mono text-[12px] font-semibold text-on-surface">
                                {getScopeLabel(row, lang)}
                              </span>
                              <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
                                <span className="text-inflow-text">Lag 0: {formatSigned(row.lag0Beta, 3)}</span>
                                <span className="text-on-surface font-medium">3D: {formatSigned(row.cum3DayElasticity, 3)}</span>
                                <span className="text-on-surface-variant">R²: {fixed(row.adjR2, 3)}</span>
                              </div>
                            </div>
                            <div className="flex flex-col gap-1">
                              <div className="w-full h-2 rounded-full bg-surface-subtle overflow-hidden">
                                <div className="h-full bg-inflow rounded-full" style={{ width: `${lag0Pct}%` }} />
                              </div>
                              <div className="w-full h-2 rounded-full bg-surface-subtle overflow-hidden">
                                <div className="h-full bg-on-surface rounded-full" style={{ width: `${cumPct}%` }} />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {(scopeView === 'split' || scopeView === 'sectors') && (
                  <div className="flex flex-col gap-2.5">
                    <div className="flex items-center justify-between pb-1 border-b border-outline-variant">
                      <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-on-surface">
                        {lang === 'vi'
                          ? `Nhóm 2 · Các ngành ICB (${visibleSectorRows.length}/${MAX_SECTORS})`
                          : `Group 2 · ICB Sectors (${visibleSectorRows.length}/${MAX_SECTORS})`}
                      </span>
                      <span className="font-mono text-[10px] text-on-surface-variant">
                        {lang === 'vi' ? 'Đồng bộ theo các ngành đang chọn' : 'Synced with selected sectors'}
                      </span>
                    </div>
                    <div className="flex flex-col gap-2.5">
                      {visibleSectorRows.map((row) => {
                        const lag0Pct = Number.isFinite(row.lag0Beta) ? Math.min(100, Math.abs(row.lag0Beta) / Math.max(0.000001, ...[...exchangeRows, ...visibleSectorRows].map(row => Math.abs(row.lag0Beta)).filter(Number.isFinite)) * 100) : 0;
                        const cumPct = 0;
                        const isSelected = row.id === selectedScopeId;
                        return (
                          <div
                            key={row.id}
                            onClick={() => setSelectedScopeId(row.id)}
                            className={`p-2.5 rounded-sm border cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-inflow-surface/35 border-inflow/40'
                                : 'bg-surface border-outline-variant hover:bg-surface-subtle'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                              <span className="text-[12px] font-semibold text-on-surface">
                                {getScopeLabel(row, lang)}
                              </span>
                              <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
                                <span className="text-inflow-text">Lag 0: {formatSigned(row.lag0Beta, 3)}</span>
                                <span className="text-on-surface font-medium">3D: {formatSigned(row.cum3DayElasticity, 3)}</span>
                                <span className="text-on-surface-variant">R²: {fixed(row.adjR2, 3)}</span>
                              </div>
                            </div>
                            <div className="flex flex-col gap-1">
                              <div className="w-full h-2 rounded-full bg-surface-subtle overflow-hidden">
                                <div className="h-full bg-inflow rounded-full" style={{ width: `${lag0Pct}%` }} />
                              </div>
                              <div className="w-full h-2 rounded-full bg-surface-subtle overflow-hidden">
                                <div className="h-full bg-on-surface rounded-full" style={{ width: `${cumPct}%` }} />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </article>

              <article className="rounded bg-surface-card border border-outline-variant overflow-hidden">
                <header className="p-4 border-b border-outline-variant flex items-center justify-between">
                  <h2 className="text-[14px] font-semibold tracking-tight text-on-surface">
                    {t.seMatrixTitle}
                  </h2>
                  <span className="font-mono text-[11px] font-medium text-on-surface-variant">
                    NEWEY–WEST SE
                  </span>
                </header>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead className="bg-surface-subtle border-b border-outline-variant">
                      <tr>
                        <th className="px-4 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider whitespace-nowrap">{t.colScope}</th>
                        <th className="px-3 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right whitespace-nowrap">SE (Lag 0)</th>
                        <th className="px-3 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right whitespace-nowrap">SE (Lag 1)</th>
                        <th className="px-3 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right whitespace-nowrap">3D Cumul.</th>
                        <th className="px-4 py-2 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider text-right whitespace-nowrap">{t.sigLabel}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant">
                      {(scopeView === 'exchanges'
                        ? exchangeRows
                        : scopeView === 'sectors'
                        ? visibleSectorRows
                        : [...exchangeRows, ...visibleSectorRows]
                      ).map((r) => {
                        const sigLabel = r.hacP < 0.01 ? 'p < 0.01 (***)' : r.hacP < 0.05 ? 'p < 0.05 (**)' : 'ns';
                        return (
                          <tr
                            key={r.id}
                            onClick={() => setSelectedScopeId(r.id)}
                            className="hover:bg-surface-subtle cursor-pointer"
                          >
                            <td className="px-4 py-2 text-[12px] font-medium text-on-surface whitespace-nowrap">
                              {getScopeLabel(r, lang)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono text-[12px] text-on-surface-variant tabular-nums">
                              {fixed(r.seLag0, 3)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono text-[12px] text-on-surface-variant tabular-nums">
                              {fixed(r.seLag1, 3)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono text-[12px] font-medium text-on-surface tabular-nums">
                              {formatSigned(r.cum3DayElasticity, 3)}
                            </td>
                            <td
                              className={`px-4 py-2 text-right font-mono text-[11px] font-medium tabular-nums ${
                                r.hacP < 0.05 ? 'text-inflow-text' : 'text-on-surface-variant'
                              }`}
                            >
                              {sigLabel}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </article>
            </>
          )}

          {activeSubTab === 'statistics' && (
            <>
              {groups[selectedScopeId] && <p role="status" className="text-[12px] text-on-surface-variant">
                {dataset.nObs === 0
                  ? (lang === 'vi' ? 'Kỳ chọn chưa có phiên đạt độ phủ 50% cho nhóm này.' : 'No session in the selected period meets 50% coverage for this group.')
                  : `${dataset.nObs} ${lang === 'vi' ? 'phiên đạt độ phủ 50%. Hồi quy cần ít nhất 30 cặp quan sát cho từng độ trễ.' : 'sessions meet 50% coverage. Regression requires at least 30 pairs per lag.'}`}
              </p>}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {renderHeatmap(t.pearsonTitle, t.pearsonBadge, dataset.pearson)}
                {renderHeatmap(t.spearmanTitle, t.spearmanBadge, dataset.spearman)}
              </div>

              <div className="rounded bg-surface-card border border-outline-variant p-4 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant mr-1">
                      {lang === 'vi' ? 'Các sàn:' : 'Exchanges:'}
                    </span>
                    {exchangeRows.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setSelectedScopeId(r.id)}
                        className={`px-2.5 py-1 rounded-[4px] font-mono text-[11px] font-medium border whitespace-nowrap transition-colors ${
                          selectedScopeId === r.id
                            ? 'bg-primary text-on-primary border-primary'
                            : 'bg-surface border-outline-variant text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        {getScopeLabel(r, lang)}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1 bg-surface-subtle p-1 rounded-[4px] border border-outline-variant">
                    {(hacBandwidth != null && ![1, 3, 5].includes(hacBandwidth) ? [1, 3, 5, hacBandwidth] : [1, 3, 5]).map((bw) => (
                      <button
                        key={bw}
                        type="button"
                        disabled
                          aria-pressed={hacBandwidth === bw}
                        className={`px-2 py-0.5 rounded-[3px] font-mono text-[11px] font-medium transition-colors ${
                          hacBandwidth === bw
                            ? 'bg-surface-card text-on-surface border border-outline-variant'
                            : 'text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        BW={bw}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-2 pt-2 border-t border-outline-variant">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">
                      {lang === 'vi'
                        ? `Các ngành đang chọn (${visibleSectorRows.length}/${MAX_SECTORS}):`
                        : `Selected Sectors (${visibleSectorRows.length}/${MAX_SECTORS}):`}
                    </span>
                    <span className="font-mono text-[10px] text-on-surface-variant">
                      {lang === 'vi' ? 'Tối đa 5 ngành đồng thời' : 'Max 5 concurrent'}
                    </span>
                  </div>
                  {renderSectorSelectorBar(true)}
                </div>
              </div>

              <article className="rounded bg-surface-card border border-outline-variant p-4 flex flex-col gap-3">
                <header className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[14px] font-semibold tracking-tight text-on-surface">
                      {t.lagCurveTitle} — {getScopeLabel(selectedRegression, lang)}
                    </h2>
                    <p className="text-[12px] text-on-surface-variant">
                      {t.lagCurveDesc} (BW = {hacBandwidth ?? '—'})
                    </p>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
                    <span className="text-inflow-text">Lag 0 β: {formatSigned(selectedRegression.lag0Beta, 3)}</span>
                    <span className="text-on-surface-variant">R²: {fixed(selectedRegression.adjR2, 3)}</span>
                  </div>
                </header>

                <div className="w-full overflow-x-auto">
                  <svg viewBox="0 0 640 240" className="w-full h-[220px] select-none" role="img" aria-label={t.lagCurveTitle}>
                    {[-1, -0.5, 0, 0.5, 1].map((fraction) => {
                      const tick = fraction * betaSpan;
                      const y = lagY(tick);
                      return (
                        <g key={tick}>
                          <line
                            x1={56}
                            x2={610}
                            y1={y}
                            y2={y}
                            stroke={tick === 0 ? 'var(--color-on-surface)' : 'var(--color-outline-variant)'}
                            strokeWidth={tick === 0 ? 1.25 : 1}
                            strokeDasharray={tick === 0 ? '4 3' : undefined}
                          />
                          <text x={48} y={y + 4} textAnchor="end" className="fill-on-surface-variant font-mono text-[10px]">
                            {fixed(tick, 4)}
                          </text>
                        </g>
                      );
                    })}

                    <polygon
                      fill="var(--color-inflow)"
                      opacity="0.16"
                      points={[
                        ...selectedRegression.lagCurve.map((pt) => {
                          const x = lagX(pt.lag);
                          const y = lagY(pt.ciHigh);
                          return `${x},${y}`;
                        }),
                        ...[...selectedRegression.lagCurve].reverse().map((pt) => {
                          const x = lagX(pt.lag);
                          const y = lagY(pt.ciLow);
                          return `${x},${y}`;
                        }),
                      ].join(' ')}
                    />

                    <polyline
                      fill="none"
                      stroke="var(--color-inflow)"
                      strokeWidth="2.2"
                      points={selectedRegression.lagCurve
                        .map((pt) => {
                          const x = lagX(pt.lag);
                          const y = lagY(pt.beta);
                          return `${x},${y}`;
                        })
                        .join(' ')}
                    />

                    {selectedRegression.lagCurve.map((pt) => {
                      const x = lagX(pt.lag);
                      const yBeta = lagY(pt.beta);
                      const hi = pt.beta + (pt.ciHigh - pt.beta);
                      const lo = pt.beta - (pt.beta - pt.ciLow);
                      const yHi = lagY(hi);
                      const yLo = lagY(lo);
                      const isPos = pt.beta >= 0;
                      const isHovered = hoveredLag === pt.lag;

                      return (
                        <g
                          key={pt.lag}
                          onMouseEnter={() => setHoveredLag(pt.lag)}
                          onMouseLeave={() => setHoveredLag(null)}
                          className="cursor-pointer"
                        >
                          <line x1={x} x2={x} y1={yHi} y2={yLo} stroke="var(--color-inflow-text)" strokeWidth={1.5} opacity={0.65} />
                          <line x1={x - 5} x2={x + 5} y1={yHi} y2={yHi} stroke="var(--color-inflow-text)" strokeWidth={1.5} opacity={0.65} />
                          <line x1={x - 5} x2={x + 5} y1={yLo} y2={yLo} stroke="var(--color-inflow-text)" strokeWidth={1.5} opacity={0.65} />
                          <circle
                            cx={x}
                            cy={yBeta}
                            r={isHovered ? 6 : 4.5}
                            fill={isPos ? 'var(--color-inflow)' : 'var(--color-outflow)'}
                            stroke="var(--color-surface-card)"
                            strokeWidth={1.5}
                          />
                          <text x={x} y={216} textAnchor="middle" className="fill-on-surface font-mono text-[11px] font-medium">
                            Lag {pt.lag}
                          </text>
                          <text
                            x={x}
                            y={yBeta - 10}
                            textAnchor="middle"
                            className={`font-mono text-[10px] font-semibold ${
                              isPos ? 'fill-inflow-text' : 'fill-outflow-text'
                            }`}
                          >
                            {formatSigned(pt.beta, 3)}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>

                {activeLag && (
                  <div className="px-3 py-2 rounded-sm bg-surface-subtle border border-outline-variant flex items-center justify-between font-mono text-[11px] tabular-nums">
                    <span className="text-on-surface font-medium">Lag {activeLag.lag}</span>
                    <span className="text-on-surface-variant">
                      β = {formatSigned(activeLag.beta, 3)} | 95% HAC CI: [
                      {fixed(activeLag.ciLow, 6)}
                      ,{' '}
                      {fixed(activeLag.ciHigh, 6)}
                      ] · n = {activeLag.n ?? '—'} · p = {activeLag.p == null ? '—'
                        : activeLag.p < 0.0001 ? activeLag.p.toExponential(2) : fixed(activeLag.p, 4)}
                    </span>
                  </div>
                )}
              </article>

              <article className="rounded bg-surface-card border border-outline-variant p-4 flex flex-col gap-3">
                <header className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[14px] font-semibold tracking-tight text-on-surface">
                      {t.scatterTitle}
                    </h2>
                    <p className="text-[12px] text-on-surface-variant">{t.scatterDesc}</p>
                  </div>
                  <span className="font-mono text-[11px] font-medium text-on-surface-variant">
                    β = {fixed(selectedRegression.lag0Beta, 6)} {lang === 'vi' ? 'điểm % / tỷ đồng' : 'pp / bn VND'}
                  </span>
                </header>

                <div className="w-full overflow-x-auto">
                  <svg viewBox="0 0 640 220" className="w-full h-[210px] select-none" role="img" aria-label={t.scatterTitle}>
                    <line x1={56} x2={610} y1={105} y2={105} stroke="var(--color-outline)" strokeWidth={1} strokeDasharray="3 3" />
                    <line x1={333} x2={333} y1={20} y2={190} stroke="var(--color-outline)" strokeWidth={1} strokeDasharray="3 3" />
                    {[-1, -0.5, 0, 0.5, 1].map((fraction) => {
                      const retTick = fraction * scatterY;
                      const y = 105 - fraction * 78;
                      return (
                        <text key={retTick} x={48} y={y + 4} textAnchor="end" className="fill-on-surface-variant font-mono text-[10px]">
                          {formatSigned(retTick, 2) + '%'}
                        </text>
                      );
                    })}
                    {[-1, -0.5, 0, 0.5, 1].map((fraction) => {
                      const flowTick = fraction * scatterX;
                      const x = 333 + fraction * 260;
                      return (
                        <text key={flowTick} x={x} y={208} textAnchor="middle" className="fill-on-surface-variant font-mono text-[10px]">
                          {formatSigned(flowTick, 0) + 'B'}
                        </text>
                      );
                    })}



                    {dataset.scatterPoints.map((pt, idx) => {
                      const x = 333 + (pt.flow / scatterX) * 260;
                      const y = 105 - (pt.ret / scatterY) * 78;
                      const isPos = pt.flow >= 0;
                      const isHover = hoveredScatterIdx === idx;
                      return (
                        <circle
                          key={idx}
                          cx={x}
                          cy={y}
                          r={isHover ? 5.5 : 3.8}
                          fill={isPos ? 'var(--color-inflow)' : 'var(--color-outflow)'}
                          opacity={isHover ? 1 : 0.8}
                          stroke="var(--color-surface-card)"
                          strokeWidth={1}
                          onMouseEnter={() => setHoveredScatterIdx(idx)}
                          onMouseLeave={() => setHoveredScatterIdx(null)}
                          className="cursor-pointer"
                        />
                      );
                    })}
                  </svg>
                </div>

                {hoveredScatterIdx !== null && dataset.scatterPoints[hoveredScatterIdx] && (
                  <div className="px-3 py-2 rounded-sm bg-surface-subtle border border-outline-variant flex items-center justify-between font-mono text-[11px] tabular-nums">
                    <span className="text-on-surface font-medium">{dataset.scatterPoints[hoveredScatterIdx].date}</span>
                    <span className="text-on-surface-variant">
                      Flow: {formatSigned(dataset.scatterPoints[hoveredScatterIdx].flow, 1)}B | Return:{' '}
                      {formatSigned(dataset.scatterPoints[hoveredScatterIdx].ret, 2)}%
                    </span>
                  </div>
                )}
              </article>
            </>
          )}

          {activeSubTab === 'out-of-sample' && (
            <OutOfSamplePanel research={research} history={history} initialTicker={selectedTicker} lang={lang}
              selectedScope={selectedScopeId} preferSectors={scopeView === 'sectors'}
              sectorIds={selectedSectorIds} groups={groups} onSelectScope={setSelectedScopeId} period={range} />
          )}
        </div>

        {/* Sticky Statistical Interpreter & Guide */}
        <aside
          aria-label={t.interpreterTitle}
          className={`rounded bg-surface-card border border-outline-variant p-4 flex flex-col gap-3 ${activeSubTab === 'out-of-sample' ? 'xl:col-span-12' : 'xl:col-span-4 xl:sticky xl:top-[72px]'}`}
        >
          <header className="flex items-center justify-between gap-2 pb-2 border-b border-outline-variant">
            <div className="flex items-center gap-1.5 min-w-0">
              <BookOpen className="w-4 h-4 text-inflow-text shrink-0" aria-hidden="true" />
              <h2 className="text-[14px] font-semibold tracking-tight text-on-surface truncate">
                {t.interpreterTitle}
              </h2>
            </div>
            <span className="font-mono text-[11px] font-medium text-on-surface-variant whitespace-nowrap">
              {lang.toUpperCase()}
            </span>
          </header>

          <div className="flex flex-col gap-3">
            {readingGuides[activeSubTab][lang].map(([title, description], index) => (
              <div key={title} className="p-3 rounded-sm bg-surface border border-outline-variant flex flex-col gap-1.5">
                <h3 className={`text-[11px] font-semibold uppercase tracking-wider ${['text-inflow-text', 'text-on-surface', 'text-outflow-text'][index]}`}>
                  {index + 1}. {title}
                </h3>
                <p className="text-[12px] leading-[18px] text-on-surface-variant">{description}</p>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
};
