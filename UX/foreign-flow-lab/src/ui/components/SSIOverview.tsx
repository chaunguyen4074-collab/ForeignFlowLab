import { useMemo, useState } from 'react';
import { ArrowDownToLine, ArrowUpRight } from 'lucide-react';
import { billions, boardLabel, number, periodLabel, sign } from '../display';
import { boards, type DashboardData } from '../../data-access/dashboardData';
import { summarizeFlows } from '../../finance/flowSummary';
import { DashboardChart, chartAxes, flowColor } from './DashboardChart';
import { DateControls, Empty, Metric, Panel, sessionBounds, type DateRange } from './DashboardUI';

export function SSIOverview({ data, range, setRange, dark, openStock }: {
  data: DashboardData; range: DateRange; setRange: (value: DateRange) => void; dark: boolean; openStock: (symbol: string) => void;
}) {
  const [board, setBoard] = useState('');
  const [industry, setIndustry] = useState('');
  const [search, setSearch] = useState('');
  const [descending, setDescending] = useState(true);
  const [all, setAll] = useState(false);
  const industries = useMemo(() => [...new Map(data.securities.filter(security => security.icbCode && security.icbName)
    .map(security => [security.icbCode!, security.icbName!]))].sort((a, b) => a[1].localeCompare(b[1], 'vi')), [data]);
  const universe = useMemo(() => new Set(data.securities.flatMap((security, index) =>
    (!board || security.board === board) && (!industry || security.icbCode === industry)
      && `${security.symbol} ${security.nameVi ?? ''}`.toLocaleLowerCase('vi').includes(search.trim().toLocaleLowerCase('vi')) ? [index] : [])),
  [data, board, industry, search]);
  const [start, end] = sessionBounds(data.sessions, range);
  const { total, days, securities, exchanges } = useMemo(() => summarizeFlows(data, universe, start, end), [data, universe, start, end]);
  const ranked = useMemo(() => securities.map((value, index) => ({ value, security: data.securities[index] }))
    .filter(({ value }) => value.rows)
    .sort((a, b) => a.value.net == null ? (b.value.net == null ? a.security.symbol.localeCompare(b.security.symbol) : 1)
      : b.value.net == null ? -1 : (descending ? b.value.net - a.value.net : a.value.net - b.value.net)), [data, securities, descending]);
  const chart = useMemo(() => ({
    ...chartAxes(data.sessions.slice(start, end + 1), 'Tỷ ₫', dark),
    series: [
      { name: 'Mua', type: 'line', symbol: 'none', data: days.map(day => billions(day.buy)), lineStyle: { width: 1.5 } },
      { name: 'Bán', type: 'line', symbol: 'none', data: days.map(day => billions(day.sell)), lineStyle: { width: 1.5 } },
      { name: 'Ròng', type: 'bar', data: days.map(day => day.net == null ? null : { value: billions(day.net), itemStyle: { color: flowColor(day.net) } }) },
    ],
  }), [data.sessions, start, end, dark, days]);

  function exportRanking() {
    const csv = ['symbol,board,buy_vnd,sell_vnd,net_vnd,observed_sessions,paired_sessions',
      ...ranked.map(({ security, value }) => [security.symbol, security.board, value.buy, value.sell, value.net, value.rows, value.paired].join(','))].join('\r\n');
    const href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = href;
    link.download = `foreign-flow-${range.start}-${range.end}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(href), 1000);
  }

  return <>
    <div className="ff-toolbar">
      <DateControls dates={data.sessions} range={range} onChange={setRange} />
      <div className="ff-filter"><label>Sàn<select value={board} onChange={event => setBoard(event.target.value)}>
        <option value="">Tất cả sàn</option>{boards.map(value => <option key={value} value={value}>{boardLabel(value)}</option>)}
      </select></label>
      <label>Ngành ICB<select value={industry} onChange={event => setIndustry(event.target.value)}>
        <option value="">Tất cả ngành</option>{industries.map(([id, name]) => <option value={id} key={id}>{name}</option>)}
      </select></label><label>Tìm mã<input type="search" placeholder="Mã hoặc tên công ty" value={search} onChange={event => setSearch(event.target.value)} /></label></div>
    </div>
    <div className="ff-metrics">
      <Metric label="Giá trị mua ròng" value={number(billions(total.net), 2)} unit="tỷ ₫" tone={sign(total.net)} note={`${number(total.paired)} bản ghi có đủ hai vế`} />
      <Metric label="Giá trị mua" value={number(billions(total.buy), 2)} unit="tỷ ₫" note="Tổng quan sát có giá trị mua" />
      <Metric label="Giá trị bán" value={number(billions(total.sell), 2)} unit="tỷ ₫" note="Tổng quan sát có giá trị bán" />
      <Metric label="Mã có bản ghi" value={number(ranked.length)} note={`${number(universe.size)} mã thuộc bộ lọc`} />
    </div>
    <div className="ff-split">
      <Panel title="Dòng tiền theo phiên" detail="Mua ròng là giá trị mua trừ bán trên những bản ghi có đủ hai vế.">
        {total.rows ? <DashboardChart label="Giá trị mua, bán và mua ròng theo phiên" option={chart} /> : <Empty>Không có bản ghi trong phạm vi đã chọn.</Empty>}
      </Panel>
      <Panel title="Phân bổ theo sàn" detail="Giá trị mua ròng trong bộ lọc hiện tại">
        <div className="ff-board-list">{boards.map(item => {
          const value = exchanges.get(item)!;
          const max = Math.max(1, ...[...exchanges.values()].map(totals => Math.abs(totals.net ?? 0)));
          return <div className="ff-board" key={item}><div><strong>{boardLabel(item)}</strong><strong className={sign(value.net)}>{number(billions(value.net), 2)} <small>tỷ ₫</small></strong></div>
            <div className="ff-track"><span style={{ width: `${100 * Math.abs(value.net ?? 0) / max}%`, background: flowColor(value.net ?? 0) }} /></div>
            <small>{number(value.paired)} / {number(value.rows)} bản ghi đủ hai vế</small></div>;
        })}</div>
        <p className="ff-note">Tổng chỉ phản ánh các quan sát hiện có trong danh mục SSI.</p>
      </Panel>
    </div>
    <Panel title="Chỉ số thị trường" detail="Giá đóng cửa gần nhất quan sát được trong khoảng ngày đã chọn">
      <div className="ff-indexes">{[['VNINDEX', 'VN-Index'], ['HNXINDEX', 'HNX-Index'], ['UPCOMINDEX', 'UPCoM-Index']].map(([symbol, label]) => {
        const index = data.indices.filter(row => row.symbol === symbol && row.tradingDate >= range.start && row.tradingDate <= range.end
          && row.close != null).reduce<typeof data.indices[number] | null>((current, row) =>
          current == null || row.tradingDate > current.tradingDate ? row : current, null);
        return <Metric key={symbol} label={label} value={number(index?.close, 2)} unit="điểm" note={periodLabel(index?.tradingDate)} />;
      })}</div>
    </Panel>
    <Panel title="Xếp hạng dòng tiền" detail="Chọn mã để mở phân tích cổ phiếu.">
      <div className="ff-actions"><button type="button" aria-pressed={descending} onClick={() => setDescending(!descending)}>{descending ? 'Mua ròng cao nhất' : 'Bán ròng cao nhất'}</button>
      <button type="button" disabled={!ranked.length} onClick={exportRanking}><ArrowDownToLine size={15} /> Tải CSV</button></div>
      {ranked.length ? <div className="ff-table-scroll"><table><thead><tr><th>Mã</th><th>Sàn</th><th>Mua (tỷ ₫)</th><th>Bán (tỷ ₫)</th><th>Ròng (tỷ ₫)</th><th>Phiên đủ hai vế</th></tr></thead>
        <tbody>{(all ? ranked : ranked.slice(0, 12)).map(({ security, value }) => <tr key={security.symbol}>
          <td><button type="button" className="ff-text-button" onClick={() => openStock(security.symbol)}>{security.symbol} <ArrowUpRight size={13} /></button></td>
          <td>{boardLabel(security.board)}</td><td>{number(billions(value.buy), 2)}</td><td>{number(billions(value.sell), 2)}</td>
          <td className={sign(value.net)}>{number(billions(value.net), 2)}</td><td>{number(value.paired)} / {number(value.rows)}</td>
        </tr>)}</tbody></table></div> : <Empty>Không tìm thấy mã có dữ liệu trong khoảng chọn.</Empty>}
      {ranked.length > 12 && <div className="ff-actions"><button type="button" onClick={() => setAll(!all)}>{all ? 'Thu gọn' : `Hiện ${number(ranked.length)} mã`}</button></div>}
    </Panel>
  </>;
}
