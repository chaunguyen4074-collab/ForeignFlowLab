import { useEffect, useState } from 'react';
import { Activity, ArrowUpRight, BarChart3, CandlestickChart, Database, FlaskConical, Moon, Radio, Sun } from 'lucide-react';
import { useDashboardData } from './hooks/useDashboardData';
import { periodLabel } from './services/dashboardData';
import { Empty, Panel, type DateRange } from './components/DashboardUI';
import { SSIOverview } from './components/SSIOverview';
import { SSIStockLab } from './components/SSIStockLab';
import { SSIDocs, SSIMacro } from './components/SSIResearch';
import './dashboard.css';

const pages = {
  'market-pulse': { label: 'Toàn cảnh thị trường', title: 'Toàn cảnh thị trường', icon: BarChart3, detail: 'Theo dõi dòng tiền khối ngoại theo phiên, sàn và ngành.' },
  'stock-lab': { label: 'Phân tích cổ phiếu', title: 'Phân tích cổ phiếu', icon: CandlestickChart, detail: 'Xem giá, dòng tiền và so sánh tối đa 6 mã trên cùng mốc giao dịch.' },
  macro: { label: 'Nghiên cứu thị trường', title: 'Nghiên cứu thị trường', icon: FlaskConical, detail: 'Khảo sát quan hệ giữa dòng tiền, lợi suất và thanh khoản theo kỳ mẫu.' },
  research: { label: 'Cơ sở nghiên cứu', title: 'Cơ sở nghiên cứu', icon: Database, detail: 'Nguồn dữ liệu, chất lượng quan sát và phương pháp tính.' },
  'live-tape': { label: 'Live', title: 'Thị trường Live', icon: Radio, detail: 'Theo dõi dữ liệu trong phiên từ SSI FastConnect.' },
} as const;

type Page = keyof typeof pages;
const routes = Object.keys(pages) as Page[];
function currentPage(): Page {
  const route = window.location.hash.slice(1);
  return routes.find(item => item === route) ?? 'market-pulse';
}

export default function DashboardApp() {
  const [page, setPage] = useState(currentPage);
  const [dark, setDark] = useState(() => localStorage.getItem('foreignflow-theme') === 'dark');
  const [range, setRange] = useState<DateRange | null>(null);
  const [symbols, setSymbols] = useState<string[]>([]);
  const { result, reload } = useDashboardData(page !== 'live-tape');
  const data = result && 'data' in result ? result.data : null;
  const dataError = result && 'error' in result ? result.error : null;
  const selection = symbols.length ? symbols : data?.securities.some(item => item.symbol === 'FPT') ? ['FPT'] : data?.securities.slice(0, 1).map(item => item.symbol) ?? [];
  const last = data?.sessions.at(-1);
  const activeRange = range ?? (data && last ? { start: data.sessions[Math.max(0, data.sessions.length - 20)], end: last } : null);
  const section = pages[page];

  useEffect(() => {
    const change = () => setPage(currentPage());
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('foreignflow-theme', dark ? 'dark' : 'light');
  }, [dark]);
  useEffect(() => {
    document.title = `${section.title} · Foreign Flow Lab`;
    window.scrollTo(0, 0);
  }, [section.title]);

  function openStock(symbol: string) {
    setSymbols([symbol, ...selection.filter(value => value !== symbol)].slice(0, 6));
    window.location.hash = 'stock-lab';
  }

  return <div className="ff-shell">
    <a className="ff-skip" href="#ff-main" onClick={event => {
      event.preventDefault();
      document.getElementById('ff-main')?.focus();
    }}>Chuyển đến nội dung chính</a>
    <aside className="ff-sidebar">
      <a className="ff-brand" href="#market-pulse">
        <span className="ff-brand-icon"><Activity size={22} strokeWidth={2.4} /></span><span>Foreign Flow<span className="ff-brand-lab"> Lab</span></span>
      </a>
      <nav className="ff-nav" aria-label="Điều hướng chính">
        {routes.map(route => {
          const { label, icon: Icon } = pages[route];
          return <a key={route} href={`#${route}`} aria-current={page === route ? 'page' : undefined}>
            <Icon size={18} strokeWidth={1.8} aria-hidden="true" /><span>{label}</span>
          </a>;
        })}
      </nav>
      <div className="ff-sidebar-bottom">
        <button type="button" className="ff-theme" onClick={() => setDark(!dark)}>
          {dark ? <Sun size={17} /> : <Moon size={17} />}<span>{dark ? 'Giao diện sáng' : 'Giao diện tối'}</span>
        </button>
      </div>
    </aside>
    <main id="ff-main" className="ff-main" tabIndex={-1}>
      <div className="ff-content">
        <header className="ff-page-head" data-enter>
          <div><h1>{section.title}</h1><p>{section.detail}</p></div>
          {page !== 'live-tape' && last && <span className="ff-source"><span />SSI · Phiên {periodLabel(last)}</span>}
          {page === 'live-tape' && <a className="ff-button" href="/live.html" target="_blank" rel="noreferrer">Mở Live riêng <ArrowUpRight size={16} /></a>}
        </header>
        {page === 'live-tape' ? <Panel title="Bảng giao dịch trong phiên">
          <iframe className="ff-live-frame" title="Dữ liệu giao dịch Live của SSI" src="/live.html" />
        </Panel> : data && activeRange ? <>
          {page === 'market-pulse' && <SSIOverview data={data} range={activeRange} setRange={setRange} dark={dark} openStock={openStock} />}
          {page === 'stock-lab' && <SSIStockLab data={data} range={activeRange} setRange={setRange} dark={dark} selected={selection} setSelected={setSymbols} />}
          {page === 'macro' && <SSIMacro data={data} dark={dark} />}
          {page === 'research' && <SSIDocs data={data} />}
        </> : dataError ? <Empty>Không tải được snapshot SSI ({dataError}). <button type="button" onClick={reload}>Tải lại</button></Empty>
          : data ? <Empty>Snapshot SSI chưa có phiên giao dịch.</Empty>
            : <div className="ff-loading" role="status"><span />Đang tải và kiểm tra snapshot SSI…</div>}
        <footer className="ff-footer">Foreign Flow Lab <span>·</span> Dữ liệu SSI</footer>
      </div>
    </main>
  </div>;
}
