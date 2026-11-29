import type { UILang } from '../i18n';
import type { RegressionRow } from '../../finance/marketTypes';
import type { GroupResearchArtifact, LagResult } from '../../data-access/contracts/research';
import { fixed, formatSigned } from '../display';
import { type ObservedGroupFlow } from '../../finance/uxHistory';

interface GroupComparisonNotesProps {
  lang: UILang;
  kind: 'exchange' | 'sector';
  scopes: readonly RegressionRow[];
  observedFlows: ReadonlyMap<string, ObservedGroupFlow>;
  groups: Readonly<Record<string, GroupResearchArtifact>>;
  from: string;
  through: string;
}

function associationCaption(evidence: LagResult['evidence'], vi: boolean) {
  switch (evidence) {
    case 'positive_association': return vi ? 'cùng chiều' : 'positive association';
    case 'negative_association': return vi ? 'ngược chiều' : 'negative association';
    case 'no_statistical_evidence': return vi ? 'chưa đủ bằng chứng' : 'insufficient evidence';
    default: return vi ? 'chưa thể kiểm định' : 'inference unavailable';
  }
}

export function GroupComparisonNotes({ lang, kind, scopes, observedFlows, groups, from, through }: GroupComparisonNotesProps) {
  const vi = lang === 'vi';
  const unit = vi ? 'tỷ đồng' : 'bn VND';
  const entries = scopes.map(scope => {
    const group = groups[scope.id];
    const variant = group?.coverage_variants['0.5'];
    const associations = variant?.associations.filter(row => row.predictor === 'net' && row.outcome === 'return') ?? [];
    const returns = variant?.daily.flatMap(row => row.included && row.date >= from && row.date <= through && row.return != null
      ? [row.return] : []) ?? [];
    return {
      id: scope.id,
      name: (vi ? scope.scopeVi ?? scope.scope : scope.scope).replace(/^ICB · /, ''),
      amount: observedFlows.get(scope.id),
      returnCount: returns.length,
      meanReturnPct: returns.length ? returns.reduce((sum, value) => sum + value, 0) * 100 / returns.length : null,
      included: variant?.daily.filter(row => row.included).length,
      lag0: associations.find(row => row.horizon === 0),
      associations,
    };
  });
  const flows = entries.flatMap(entry => entry.amount ? [{ name: entry.name, value: entry.amount.netVnd }] : []);
  const positiveMax = Math.max(0, ...flows.map(flow => flow.value));
  const negativeMin = Math.min(0, ...flows.map(flow => flow.value));
  const sensitivities = entries.flatMap(entry => {
    const model = entry.lag0?.ols;
    const evidence = entry.lag0?.evidence;
    const coefficient = model?.coefficients.find(item => item.name === 'net');
    return model && !model.reason && coefficient && (evidence === 'positive_association' || evidence === 'negative_association')
      ? [{ name: entry.name, coefficient }] : [];
  });
  const highestSensitivity = Math.max(0, ...sensitivities.map(item => Math.abs(item.coefficient.b)));
  const strongest = sensitivities.filter(item => Math.abs(item.coefficient.b) === highestSensitivity);
  const lead = (value: number) => flows.filter(flow => flow.value === value).map(flow => flow.name).join(' / ');
  const flowLabel = (value: number) => `${formatSigned(value / 1e9, 1)} ${unit}`;
  const label = kind === 'exchange'
    ? (vi ? 'So sánh giữa các sàn' : 'Exchange comparison')
    : (vi ? `So sánh giữa ${scopes.length} ngành đang chọn` : `Comparison of ${scopes.length} selected sectors`);

  return (
    <article className="min-w-0 rounded-sm bg-surface-card border border-outline-variant p-3 flex flex-col gap-2">
      <h3 className="text-[11px] font-semibold text-inflow-text uppercase tracking-wider">{label}</h3>
      {entries.length > 0 ? <>
        {flows.length ? <p className="text-on-surface-variant">
          {positiveMax > 0 && <><strong className="text-inflow-text">{lead(positiveMax)}</strong>
            {vi ? ' mua ròng lớn nhất ' : ' had the highest net buying '}({flowLabel(positiveMax)}). </>}
          {negativeMin < 0 && <><strong className="text-outflow-text">{lead(negativeMin)}</strong>
            {vi ? ' bán ròng lớn nhất ' : ' had the highest net selling '}({flowLabel(negativeMin)}). </>}
          {positiveMax === 0 && (vi ? 'Chưa ghi nhận nhóm mua ròng trong kỳ. ' : 'No group recorded net buying. ')}
          {negativeMin === 0 && (vi ? 'Chưa ghi nhận nhóm bán ròng trong kỳ.' : 'No group recorded net selling.')}
        </p> : <p className="text-on-surface-variant">{vi ? 'Chưa có giá trị ròng quan sát được cho các nhóm này.' : 'Observed net flow is unavailable for these groups.'}</p>}
        <p className="text-on-surface-variant">
          {strongest.length > 0 ? <>
            {vi ? 'Trong mẫu hồi quy đã công bố, ' : 'In the published regression sample, '}
            <strong className="text-on-surface">{strongest.map(item => item.name).join(' / ')}</strong>
            {vi ? ' có độ nhạy lợi suất cùng phiên lớn nhất theo |β| trong các nhóm có bằng chứng thống kê.' : ' had the largest same-session return sensitivity by |β| among groups with statistical evidence.'}
          </> : (vi ? 'Trong mẫu hồi quy đã công bố, chưa thấy bằng chứng thống kê về mối liên hệ cùng phiên.' : 'The published sample shows no statistical evidence of a same-session association.')}
        </p>
        <ul className="divide-y divide-outline-variant border-t border-outline-variant text-on-surface-variant">
          {entries.map(entry => (
            <li key={entry.id} className="py-1.5">
              <p><strong className="text-on-surface">{entry.name}</strong>
                {' · '}{entry.amount ? `${flowLabel(entry.amount.netVnd)} (${entry.amount.sessions} ${vi ? 'phiên có số liệu ròng' : 'sessions with net flow'})`
                  : (vi ? 'chưa có số liệu ròng' : 'net flow unavailable')}
              </p>
              <p>
                {vi ? 'Lợi suất TB trong kỳ chọn' : 'Average return in selected period'} · {entry.meanReturnPct == null ? '—'
                  : `${formatSigned(entry.meanReturnPct, 3)}% ${vi ? '/phiên' : '/session'} (${entry.returnCount} ${vi ? 'phiên' : 'sessions'})`}
              </p>
              {entry.included === undefined ? <p>{vi ? 'Chưa tải được kết quả hồi quy.' : 'Regression results unavailable.'}</p>
                : entry.included === 0 ? <p>{vi ? 'Không có phiên đạt độ phủ 50% để ước lượng lợi suất rổ.' : 'No session reached 50% coverage to estimate basket returns.'}</p>
                : ([0, 1, 3] as const).map(horizon => {
                  const result = entry.associations.find(row => row.horizon === horizon);
                  const model = result?.ols;
                  const beta = model?.coefficients.find(item => item.name === 'net');
                  return <p key={horizon}>
                    {horizon === 0 ? (vi ? 'Cùng phiên' : 'Same session') : `T+${horizon}`} · {associationCaption(result?.evidence, vi)}
                    {beta && model && <> · β {formatSigned(beta.b * 100, 4)}
                      {beta.p_holm != null && <> · p Holm {fixed(beta.p_holm, 4)}</>}
                      {' · '}n {model.n}</>}
                  </p>;
                })}
            </li>
          ))}
        </ul>
      </> : <p className="text-on-surface-variant">{vi ? 'Chọn ngành ICB để so sánh.' : 'Select ICB sectors to compare.'}</p>}
    </article>
  );
}
