import { useEffect, useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { useResearchData } from '../hooks/useResearchData';
import { billions, boardLabel, number, periodLabel, sign } from '../display';
import { comparisonBase } from '../../finance/flowSummary';
import { type DashboardData, type DashboardRow } from '../../data-access/dashboardData';
import { DashboardChart, chartAxes, flowColor } from './DashboardChart';
import { DateControls, Empty, Metric, Panel, sessionBounds, type DateRange } from './DashboardUI';
import { AssociationTable, ResearchStatus } from './SSIResearch';

export function SSIStockLab({ data, range, setRange, dark, selected, setSelected }: {
  data: DashboardData; range: DateRange; setRange: (value: DateRange) => void; dark: boolean;
  selected: string[]; setSelected: (value: string[]) => void;
}) {
  const [input, setInput] = useState('');
  const [invalid, setInvalid] = useState(false);
  const research = useResearchData(data.identity);
  const active = selected[0];
  const { loadStock, compatibilityStatus } = research;
  useEffect(() => {
    if (active && compatibilityStatus === 'compatible') void loadStock(active);
  }, [active, compatibilityStatus, loadStock]);

  const securityIndex = useMemo(() => new Map(data.securities.map((security, index) => [security.symbol, index])), [data]);
  const rows = useMemo(() => {
    const selectedRows = new Map(selected.map(symbol => [securityIndex.get(symbol), new Map<number, DashboardRow>()]));
    for (const row of data.rows) selectedRows.get(row[0])?.set(row[1], row);
    return selected.map(symbol => selectedRows.get(securityIndex.get(symbol))!);
  }, [data, selected, securityIndex]);
  const [start, end] = sessionBounds(data.sessions, range);
  const firstRows = rows[0] ?? new Map<number, DashboardRow>();
  const dates = data.sessions.slice(start, end + 1);
  const series = dates.map((_, offset) => firstRows.get(start + offset));
  const observed = series.filter((row): row is DashboardRow => row !== undefined);
  const close = [...observed].reverse().find(row => row[2]);
  const flows = observed.flatMap(row => row[5] == null ? [] : [row[5]]);
  const net = flows.length ? flows.reduce((sum, value) => sum + value, 0) : null;
  const base = rows.length > 1 ? comparisonBase(rows, start, end) : null;
  const price = {
    ...chartAxes(dates, '₫/CP', dark),
    series: [{ name: active, type: 'candlestick', data: series.map(row => row?.[2] ?? '-'),
      itemStyle: { color: '#18837b', color0: '#b95547', borderColor: '#18837b', borderColor0: '#b95547' } }],
  };
  const flow = {
    ...chartAxes(dates, 'Tỷ ₫', dark),
    series: [{ name: 'Mua ròng', type: 'bar', data: series.map(row => row?.[5] == null ? null
      : { value: billions(row[5]), itemStyle: { color: flowColor(row[5]) } }) }],
  };
  const comparison = base == null ? null : {
    ...chartAxes(dates, '%', dark),
    series: rows.map((map, index) => {
      const anchor = map.get(base)![2]![1];
      return { name: selected[index], type: 'line', symbol: 'none', connectNulls: false, data: dates.map((_, offset) => {
        const candle = map.get(start + offset)?.[2];
        return start + offset < base || !candle ? null : (candle[1] / anchor - 1) * 100;
      }) };
    }),
  };
  const events = data.events.filter(event => event.symbol === active && event.date && event.date >= range.start && event.date <= range.end)
    .sort((a, b) => b.date!.localeCompare(a.date!));
  const artifact = research.data && 'symbol' in research.data && research.data.symbol === active ? research.data : null;
  const security = active ? data.securities[securityIndex.get(active) ?? -1] : undefined;

  return <>
    <div className="ff-toolbar"><DateControls dates={data.sessions} range={range} onChange={setRange} />
      <form className="ff-filter" onSubmit={event => {
        event.preventDefault();
        const symbol = input.trim().toUpperCase();
        if (!securityIndex.has(symbol)) { setInvalid(true); return; }
        if (!selected.includes(symbol) && selected.length < 6) setSelected([...selected, symbol]);
        setInput('');
        setInvalid(false);
      }}>
        <label>Thêm mã so sánh<input list="ff-stock-symbols" value={input} placeholder="VD: FPT" onChange={event => {
          setInput(event.target.value); setInvalid(false);
        }} /></label>
        <datalist id="ff-stock-symbols">{data.securities.map(item => <option key={item.symbol} value={item.symbol}>{item.nameVi}</option>)}</datalist>
        <button type="submit" disabled={!input.trim() || selected.length >= 6}><Plus size={16} /> Thêm mã</button>
      </form>
      {invalid && <p className="ff-note" role="alert">Mã này không có trong danh mục SSI.</p>}
      <div className="ff-chips" aria-label="Mã đang phân tích">{selected.map(symbol => <span key={symbol}>
        <button type="button" aria-pressed={symbol === active} onClick={() => setSelected([symbol, ...selected.filter(value => value !== symbol)])}>{symbol}</button>
        <button type="button" aria-label={`Bỏ mã ${symbol}`} disabled={selected.length < 2} onClick={() => setSelected(selected.filter(value => value !== symbol))}><X size={14} /></button>
      </span>)}</div>
    </div>
    {!security ? <Empty>Chọn mã cổ phiếu để phân tích.</Empty> : <>
      <div className="ff-metrics">
        <Metric label={active} value={boardLabel(security.board)} note={security.nameVi || security.nameEn || undefined} />
        <Metric label="Đóng cửa gần nhất" value={number(close?.[2]?.[1])} unit="₫" note={close ? periodLabel(data.sessions[close[1]]) : 'Chưa có giá hợp lệ'} />
        <Metric label="Mua ròng trong kỳ" value={number(billions(net), 2)} unit="tỷ ₫" note={`${number(flows.length)} phiên đủ hai vế`} tone={sign(net)} />
        <Metric label="Phiên có dữ liệu" value={number(observed.length)} note={`${number(dates.length)} phiên quan sát trên thị trường`} />
      </div>
      <div className="ff-split ff-even">
        <Panel title={`${active} · Giá theo phiên`} detail="OHLC gốc của SSI, tính bằng đồng/cổ phiếu.">
          {close ? <DashboardChart label={`Biểu đồ nến ${active}`} option={price} /> : <Empty>Không có OHLC hợp lệ trong kỳ.</Empty>}
        </Panel>
        <Panel title={`${active} · Dòng tiền ròng`} detail="Tỷ đồng theo phiên">
          {flows.length ? <DashboardChart label={`Dòng tiền ròng ${active}`} option={flow} /> : <Empty>Không có phiên đủ giá trị mua và bán.</Empty>}
        </Panel>
      </div>
      <Panel title="So sánh giá đóng cửa" detail={base == null ? 'Thêm tối đa 6 mã để so sánh.' : `Mốc chung ${periodLabel(data.sessions[base])} · Thay đổi giá gốc SSI so với mốc, chưa điều chỉnh sự kiện doanh nghiệp.`}>
        {comparison ? <DashboardChart label="So sánh giá đóng cửa cùng mốc" option={comparison} /> : <Empty>
          {rows.length > 1 ? 'Không có phiên chung với giá đóng cửa hợp lệ cho tất cả mã.' : 'Thêm ít nhất một mã nữa để mở biểu đồ.'}
        </Empty>}
      </Panel>
      <Panel title="Sự kiện doanh nghiệp" detail={`${active} · Ngày giao dịch không hưởng quyền trong khoảng chọn`}>
        {events.length ? <div className="ff-table-scroll"><table><thead><tr><th>Ngày</th><th>Sự kiện</th><th>Tỷ lệ</th></tr></thead>
          <tbody>{events.map((event, index) => <tr key={index}><td>{periodLabel(event.date)}</td><td>{event.title || '—'}</td><td>{event.ratio || '—'}</td></tr>)}</tbody>
        </table></div> : <Empty>Snapshot không có sự kiện của mã này trong khoảng chọn.</Empty>}
      </Panel>
      <Panel title={`${active} · Quan hệ và kiểm định ngoài mẫu`} detail="Kỳ mẫu nghiên cứu được công bố riêng, độc lập với bộ lọc giá phía trên.">
        {artifact ? <>
          <p className="ff-note">Kỳ của artifact {periodLabel(artifact.daily[0]?.date)} – {periodLabel(artifact.daily.at(-1)?.date)}.</p>
          <AssociationTable results={artifact.associations} />
          <div className="ff-actions"><strong>Đánh giá ngoài mẫu</strong></div>
          {artifact.evaluation.status === 'exploratory' ? <>
            <p className="ff-note">{periodLabel(artifact.evaluation.first)} – {periodLabel(artifact.evaluation.last)} · {number(artifact.evaluation.n)} dự báo được chấm · Kết quả hồi cứu thăm dò.</p>
            <div className="ff-indexes">
              <Metric label="MAE dự báo 0" value={number(artifact.evaluation.zero ? artifact.evaluation.zero.mae * 100 : null, 4)} unit="điểm %" />
              <Metric label="MAE mô hình cơ sở" value={number(artifact.evaluation.baseline ? artifact.evaluation.baseline.mae * 100 : null, 4)} unit="điểm %" />
              <Metric label="MAE mô hình thêm dòng tiền" value={number(artifact.evaluation.extended ? artifact.evaluation.extended.mae * 100 : null, 4)} unit="điểm %" />
            </div>
          </> : <Empty>Chưa đủ mẫu ngoài mẫu ({number(artifact.evaluation.n)} / {number(artifact.evaluation.minimum_scored)} kết quả được chấm).</Empty>}
        </> : <ResearchStatus research={research} identity={data.identity} />}
      </Panel>
    </>}
  </>;
}
