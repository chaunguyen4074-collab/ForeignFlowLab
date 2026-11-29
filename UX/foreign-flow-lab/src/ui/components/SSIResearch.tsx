import { useEffect, useMemo, useState } from 'react';
import { useResearchData } from '../hooks/useResearchData';
import { boardLabel, number, periodLabel, sign } from '../display';
import { type DashboardData } from '../../data-access/dashboardData';
import type { LagResult, ResearchFailureStatus, ResearchSnapshotIdentity } from '../../data-access/contracts/research';
import { DashboardChart, chartAxes } from './DashboardChart';
import { Empty, Metric, Panel, PValue, rangeText } from './DashboardUI';

const variables: Record<LagResult['predictor'], string> = {
  net: 'Giá trị ròng', net_volume: 'Khối lượng ròng', intensity: 'Tỷ lệ dòng tiền',
  return: 'Lợi suất', volume: 'Khối lượng khớp', value: 'Giá trị khớp',
  volatility20: 'Biến động 20 phiên', momentum20: 'Động lượng 20 phiên',
};
const reasons: Record<string, string> = {
  insufficient_pairs: 'Không đủ cặp', constant_input: 'Biến đầu vào không thay đổi',
  insufficient_rows: 'Không đủ dòng', constant_outcome: 'Biến kết quả không thay đổi', singular_design: 'Ma trận không đủ hạng',
};
const coefficientNumber = (value: number | undefined | null) =>
  value != null && value !== 0 && Math.abs(value) < 0.00001 ? value.toExponential(3) : number(value, 7);
const failures: Record<ResearchFailureStatus, string> = {
  research_not_published: 'Chưa có kết quả nghiên cứu được xuất bản.',
  snapshot_mismatch: 'Phiên bản nghiên cứu khác snapshot SSI đang mở. Hãy cập nhật cùng thế hệ dữ liệu.',
  unsupported_schema_version: 'Phiên bản cấu trúc manifest chưa được hỗ trợ.',
  unsupported_method_version: 'Phiên bản phương pháp nghiên cứu chưa được hỗ trợ.',
  invalid_manifest: 'Manifest nghiên cứu có cấu trúc không hợp lệ.',
  network_error: 'Không kết nối được với nguồn nghiên cứu.',
  artifact_not_listed: 'Mã hoặc nhóm này chưa có trong danh mục nghiên cứu.',
  artifact_not_found: 'Không tìm thấy tệp nghiên cứu đã đăng ký.',
  artifact_schema_mismatch: 'Tệp nghiên cứu có cấu trúc hoặc định danh không khớp.',
  aborted: 'Đã hủy tải kết quả.',
};

export function ResearchStatus({ research, identity }: { research: ReturnType<typeof useResearchData>; identity: ResearchSnapshotIdentity | null }) {
  if (!identity) return <Empty>Trình duyệt chưa xác minh được mã băm của snapshot SSI.</Empty>;
  if (research.error) return <Empty>{failures[research.error.status]} <button type="button" onClick={research.reloadManifest}>Tải lại</button></Empty>;
  if (research.artifactStatus === 'empty_artifact') return <Empty>Tệp nghiên cứu hiện tại không có quan sát.</Empty>;
  if (research.artifactStatus === 'insufficient_sample') return <Empty>Kỳ nghiên cứu không đủ quan sát để ước lượng.</Empty>;
  return <Empty>Đang tải và xác minh kết quả nghiên cứu…</Empty>;
}

export function AssociationTable({ results }: { results: readonly LagResult[] }) {
  if (!results.length) return <Empty>Không có phép tính cho lựa chọn này.</Empty>;
  return <div className="ff-table-scroll"><table><thead><tr>
    <th>Biến giải thích → Kết quả</th><th>Độ trễ</th><th>Số cặp</th><th>Pearson r</th><th>p Pearson</th><th>Spearman ρ</th><th>p Spearman</th><th>Trạng thái</th>
  </tr></thead><tbody>{results.map(result =>
    <tr key={`${result.predictor}:${result.outcome}:${result.horizon}`}>
      <th scope="row">{variables[result.predictor]} → {variables[result.outcome]}</th><td>{result.horizon}</td><td>{number(result.pearson.n)}</td>
      <td className={sign(result.pearson.r)}>{number(result.pearson.r, 3)}</td><td><PValue value={result.pearson.p} /></td>
      <td className={sign(result.spearman.r)}>{number(result.spearman.r, 3)}</td><td><PValue value={result.spearman.p} /></td>
      <td>{result.pearson.reason ? reasons[result.pearson.reason] : 'Đã tính'}</td>
    </tr>)}</tbody></table></div>;
}

export function SSIMacro({ data, dark }: { data: DashboardData; dark: boolean }) {
  const research = useResearchData(data.identity);
  const [groupId, setGroupId] = useState('market:ALL');
  const [coverage, setCoverage] = useState<'1.0' | '0.8' | '0.5'>('0.5');
  const [lag, setLag] = useState<0 | 1 | 3>(0);
  const { loadGroup, compatibilityStatus } = research;
  useEffect(() => {
    if (compatibilityStatus === 'compatible') void loadGroup(groupId);
  }, [groupId, compatibilityStatus, loadGroup]);
  const group = research.data && 'coverage_variants' in research.data
    && `${research.data.kind}:${research.data.name}` === groupId ? research.data : null;
  const variant = group?.coverage_variants[coverage];
  const dates = useMemo(() => variant?.daily.map(row => row.date) ?? [], [variant]);
  const included = variant?.daily.filter(row => row.included).length ?? 0;
  const models = variant?.associations.filter(result => result.horizon === lag) ?? [];
  const coverageChart = {
    ...chartAxes(dates, '%', dark),
    series: [{ name: 'Độ phủ', type: 'line', symbol: 'none', data: variant?.daily.map(row => row.coverage == null ? null : row.coverage * 100) }],
  };
  return <>
    <div className="ff-toolbar ff-filter">
      <label>Phạm vi nghiên cứu<select value={groupId} onChange={event => setGroupId(event.target.value)}>
        <option value="market:ALL">Toàn bộ danh mục SSI</option>
        {Object.keys(research.manifest?.groups ?? {}).filter(id => id !== 'market:ALL').map(id => {
          const [kind, name] = id.split(/:(.*)/s);
          return <option key={id} value={id}>{kind === 'exchange' ? `Sàn ${boardLabel(name)}` : `Ngành · ${name}`}</option>;
        })}
      </select></label>
      <label>Độ phủ tối thiểu<select value={coverage} onChange={event => setCoverage(event.target.value as typeof coverage)}>
        <option value="0.5">50%</option><option value="0.8">80%</option><option value="1.0">100%</option>
      </select></label>
      <label>Độ trễ<select value={lag} onChange={event => setLag(Number(event.target.value) as typeof lag)}>
        <option value={0}>Cùng phiên</option><option value={1}>1 phiên</option><option value={3}>3 phiên</option>
      </select></label>
    </div>
    {!variant || !group ? <ResearchStatus research={research} identity={data.identity} /> : <>
      <div className="ff-metrics">
        <Metric label="Lịch phiên của nhóm" value={rangeText(dates)} />
        <Metric label="Mã có dữ liệu" value={number(variant.symbols_with_data)} note={`Trong ${number(variant.member_count)} mã của nhóm`} />
        <Metric label="Phiên đạt điều kiện độ phủ" value={number(included)} note={`Trong ${number(dates.length)} phiên lịch nhóm`} />
        <Metric label="Bản ghi mã–phiên" value={number(variant.observations)} />
      </div>
      {included === 0 && <Empty>Không có phiên đạt độ phủ đã chọn. Hãy chọn độ phủ hoặc nhóm khác để xem mẫu khả dụng.</Empty>}
      <Panel title="Tương quan theo độ trễ" detail="Pearson và Spearman được tính trên các cặp hợp lệ. Số cặp ở mỗi dòng có thể nhỏ hơn số phiên đạt độ phủ.">
        <AssociationTable results={models} />
      </Panel>
      <Panel title="Hồi quy OLS và Newey–West HAC" detail="Kết quả từ Python. Hệ số giá trị ròng tính trên mỗi tỷ đồng; lợi suất là số thập phân.">
        {models.some(result => result.ols) ? <div className="ff-table-scroll"><table><thead><tr>
          <th>Biến giải thích → Kết quả</th><th>Mô hình</th><th>N</th><th>Bandwidth</th><th>Hệ số β</th><th>SE HAC</th><th>p-value</th><th>p Holm</th><th>Khoảng tin cậy</th><th>R²</th>
        </tr></thead><tbody>{models.flatMap(result => ([
          ['OLS', result.ols], ['Có kiểm soát', result.controlled], ['Cùng mẫu kiểm soát', result.on_controlled_sample],
        ] as const).flatMap(([label, model]) => {
          if (!model) return [];
          const coefficient = model.coefficients.find(value => value.name === result.predictor);
          return <tr key={`${result.predictor}:${result.outcome}:${label}`}>
            <th scope="row">{variables[result.predictor]} → {variables[result.outcome]}</th><td>{label}</td><td>{number(model.n)}</td><td>{model.reason ? '—' : model.bandwidth}</td>
            <td>{model.reason ? reasons[model.reason] : coefficientNumber(coefficient?.b)}</td><td>{coefficientNumber(coefficient?.se)}</td>
            <td><PValue value={coefficient?.p} /></td><td><PValue value={coefficient?.p_holm} /></td>
            <td>{coefficientNumber(coefficient?.low)} / {coefficientNumber(coefficient?.high)}</td><td>{number(model.r2, 4)}</td>
          </tr>;
        }))}</tbody></table></div> : <Empty>Artifact không có hồi quy cho độ trễ và phạm vi này.</Empty>}
      </Panel>
      <Panel title="Độ phủ mẫu theo phiên" detail="Thành viên trong rổ có quan sát hợp lệ theo quy tắc của research engine.">
        {dates.length ? <DashboardChart label="Độ phủ của nhóm theo phiên" option={coverageChart} /> : <Empty>Không có phiên quan sát trong nhóm.</Empty>}
      </Panel>
      <Panel title="Tương quan cùng phiên" detail="Các cặp biến được công bố cho nhóm và mức độ phủ đã chọn.">
        <AssociationTable results={variant.matrix} />
      </Panel>
      {group.comparison && <Panel title="So sánh cấp sàn và cấp mã" detail="Tương quan với chỉ số sàn từ artifact Python">
        <div className="ff-indexes">
          <Metric label="Pearson · Dòng tiền ròng và lợi suất chỉ số" value={number(group.comparison.net_and_index.pearson.r, 3)} note={`${group.comparison.net_and_index.pearson.n} cặp quan sát`} />
          <Metric label="Trung vị Pearson từng mã" value={number(group.comparison.individual_pearson_median, 3)} note={`${group.comparison.individual_n} mã có kết quả`} />
        </div>
      </Panel>}
    </>}
  </>;
}

const qualityLabels: Record<string, string> = {
  inconsistent_ohlc: 'Các giá OHLC không nhất quán',
  invalid_ohlc: 'OHLC không hợp lệ', unknown_security: 'Mã không có trong danh mục SSI',
  invalid_record: 'Bản ghi sai cấu trúc', invalid_calendar_date: 'Ngày không hợp lệ',
};

export function SSIDocs({ data }: { data: DashboardData }) {
  const research = useResearchData(data.identity);
  const issues = Object.entries(data.issues.reduce<Record<string, number>>((result, issue) => {
    result[issue.code] = (result[issue.code] ?? 0) + 1;
    return result;
  }, {})).sort((a, b) => b[1] - a[1]);
  const manifest = research.manifest;
  const snapshotTime = new Date(data.meta.generated_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
  return <>
    <div className="ff-metrics">
      <Metric label="Bản ghi theo mã và phiên" value={number(data.rows.length)} />
      <Metric label="Mã trong danh mục" value={number(data.securities.length)} />
      <Metric label="Phiên giao dịch quan sát" value={number(data.sessions.length)} note={rangeText(data.sessions)} />
      <Metric label="Sự kiện doanh nghiệp" value={number(data.events.length)} />
    </div>
    <div className="ff-split ff-even">
      <Panel title="Nguồn và phiên bản dữ liệu"><dl className="ff-dl">
        <dt>Nguồn</dt><dd>{data.meta.source}</dd>
        <dt>Snapshot xuất lúc</dt><dd>{snapshotTime} (UTC+7)</dd>
        <dt>Phiên gần nhất</dt><dd>{periodLabel(data.sessions.at(-1))}</dd>
        <dt>Phạm vi dòng tiền</dt><dd>{data.meta.flow_scope_verified ? 'Đã xác minh trong snapshot' : 'Chưa xác minh đối chiếu với giá trị khớp lệnh'}</dd>
        <dt>SHA-256</dt><dd className="ff-hash">{data.identity?.sha256 ?? 'Chưa xác minh'}</dd>
      </dl></Panel>
      <Panel title="Tình trạng nghiên cứu">
        {manifest ? <><dl className="ff-dl">
          <dt>Phiên bản phương pháp</dt><dd>{manifest.method_version}</dd>
          <dt>Thế hệ</dt><dd>{manifest.generation}</dd>
          <dt>Kỳ dữ liệu</dt><dd>{periodLabel(manifest.quality.first_date)} – {periodLabel(manifest.quality.last_date)}</dd>
          <dt>Mã / nhóm có artifact</dt><dd>{number(Object.keys(manifest.stocks).length)} / {number(Object.keys(manifest.groups).length)}</dd>
          <dt>Mã có quan sát giá</dt><dd>{number(manifest.quality.symbols_with_bars)}</dd>
        </dl><a href="/research/manifest.json" target="_blank" rel="noreferrer">Mở manifest nghiên cứu ↗</a></> : <ResearchStatus research={research} identity={data.identity} />}
      </Panel>
    </div>
    <Panel title="Kiểm tra chất lượng snapshot" detail="Các lỗi dưới đây được phát hiện bởi bộ đọc dữ liệu của dashboard.">
      {issues.length ? <div className="ff-table-scroll"><table><thead><tr><th>Kiểm tra</th><th>Số lần</th></tr></thead><tbody>
        {issues.map(([code, count]) => <tr key={code}><th scope="row">{qualityLabels[code] ?? code}</th><td>{number(count)}</td></tr>)}
      </tbody></table></div> : <Empty>Không phát hiện lỗi cấu trúc dữ liệu qua các kiểm tra hiện hành.</Empty>}
    </Panel>
    <Panel title="Phương pháp">
      <div className="ff-method">
        <section><h3>Giá, dòng tiền và kỳ giao dịch</h3><p>Giá dùng đồng/cổ phiếu. Khối lượng dùng cổ phiếu. Giá trị ròng bằng mua trừ bán khi cả hai vế có dữ liệu. Mỗi kết quả nghiên cứu xác định kỳ mẫu và số quan sát riêng.</p></section>
        <section><h3>Quan hệ trong và sau phiên</h3><p>Pearson đo liên hệ tuyến tính, Spearman đo liên hệ theo thứ hạng. Độ trễ tính theo phiên quan sát của sàn hoặc nhóm. Hồi quy dùng sai số chuẩn Newey–West HAC với trọng số Bartlett và bandwidth do Python công bố.</p></section>
        <section><h3>Chất lượng mẫu và đánh giá ngoài mẫu</h3><p>Danh mục SSI hiện tại có thể chịu thiên lệch sống sót. Đánh giá ngoài mẫu trong Stock Lab là phép thử hồi cứu theo thời gian, so sánh mô hình cơ sở với mô hình thêm dòng tiền trên các mục tiêu đã chấm.</p></section>
        <section><h3>Diễn giải kết quả</h3><p>Hệ số mô tả quan hệ thống kê trong kỳ mẫu. Quan hệ có thể thay đổi theo nhóm, độ phủ và độ trễ. Đối chiếu hệ số với số quan sát, p-value và khoảng tin cậy.</p></section>
      </div>
    </Panel>
  </>;
}
