import {valid,mean,sd,prepare,correlation,lagPairs,regressionRows,ols,sectorSessions} from './analytics.js';
import {makeDemo} from './demo.js';
import {refreshRange} from './refresh.js';
const $=s=>document.querySelector(s), esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const state={lang:localStorage.getItem('ff-lang')||'vi',dark:localStorage.getItem('ff-dark')==='true',page:'overview',board:'ALL',sector:'ALL',query:'',from:'',to:'',stock:'SSI',compare:['SSI','FPT','HPG'],compareExpanded:false,sort:'net',desc:true,tablePage:0,researchScope:'stock',researchSector:'',sectorCoverage:1,variable:'net',lag:0,model:'simple',mobile:false};let real,dataset,prepared;let importedData=false,refreshing=false,snapshotRevision=null;
const t=(vi,en)=>state.lang==='vi'?vi:en;const fmt=(n,d=2)=>valid(n)?new Intl.NumberFormat(state.lang==='vi'?'vi-VN':'en-US',{maximumFractionDigits:d,minimumFractionDigits:d}).format(n):'—';const pct=n=>valid(n)?`${n>0?'+':''}${fmt(n*100)}%`:'—';const bn=n=>valid(n)?fmt(n/1e9):'—';const sign=n=>valid(n)?n>=0?'positive':'negative':'';const unit=()=>t('tỷ ₫','bn VND');const dateLabel=d=>d?new Date(d+'T00:00:00').toLocaleDateString(state.lang==='vi'?'vi-VN':'en-GB'):'—';
const icons={overview:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',ranking:'M4 20V10h4v10 M10 20V4h4v16 M16 20v-7h4v7',stock:'M3 17l5-6 4 3 8-10 M3 21h18',compare:'M4 5h16 M4 12h16 M4 19h16 M8 2v6 M16 9v6 M11 16v6',research:'M4 20V4 M4 20h16 M7 16l4-6 4 3 5-8',quality:'M12 3l8 3v6c0 5-8 9-8 9s-8-4-8-9V6z M8 12l3 3 5-6',method:'M4 4h6c2 0 2 2 2 2s0-2 2-2h6v16h-6c-2 0-2 1-2 1s0-1-2-1H4z M12 6v15'};
const nav=()=>[['overview',t('Tổng quan thị trường','Market overview')],['ranking',t('Xếp hạng dòng tiền','Foreign flow ranking')],['stock',t('Chi tiết cổ phiếu','Stock detail')],['compare',t('So sánh cổ phiếu','Compare stocks')],['research',t('Phân tích thống kê','Statistical analysis')],['quality',t('Chất lượng dữ liệu','Data quality')],['method',t('Phương pháp nghiên cứu','Methodology')]];
const icon=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[k]}"/></svg>`;
function setData(data){dataset=data;prepared=prepare(data);const dates=prepared.sessions;state.from=dates[0]||'';state.to=dates.at(-1)||'';state.stock=prepared.groups.SSI?'SSI':Object.keys(prepared.groups)[0]||'';state.compare=state.compare.filter(s=>prepared.groups[s]);if(!state.compare.length)state.compare=Object.keys(prepared.groups).slice(0,3);state.board='ALL';state.sector='ALL';state.query='';state.tablePage=0;}
function universe(){return dataset.securities.filter(s=>(state.board==='ALL'||s.board===state.board)&&(state.sector==='ALL'||s.icb_name===state.sector)&&(!state.query||`${s.symbol} ${s.symbol_name_vi} ${s.symbol_name_en}`.toLowerCase().includes(state.query.toLowerCase())));}
function filtered(){const symbols=new Set(universe().map(s=>s.symbol));return prepared.rows.filter(r=>symbols.has(r.symbol)&&r.trading_date>=state.from&&r.trading_date<=state.to);}
function stockRows(symbol=state.stock){return (prepared.groups[symbol]||[]).filter(r=>r.trading_date>=state.from&&r.trading_date<=state.to);}
const inRange=row=>row.trading_date>=state.from&&row.trading_date<=state.to;
function rangeLagPairs(rows,lag,variable=state.variable){
  // Keep pre-range rows as lag inputs, but only use response dates in the selected range.
  return lagPairs(rows,lag,variable,prepared.sessionIndex,inRange);
}
function fullLags(symbol,lag,variable=state.variable){return rangeLagPairs(prepared.groups[symbol]||[],lag,variable);}

function sectorSelection(){
  const sectors=[...new Set(dataset.securities.map(row=>row.icb_name).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'vi'));
  if(!sectors.includes(state.researchSector)){
    state.researchSector=[state.sector,'Ngân hàng',...sectors].find(name=>sectors.includes(name))||'';
  }
  const members=dataset.securities.filter(row=>row.icb_name===state.researchSector).map(row=>row.symbol);
  const rows=sectorSessions(prepared,members,{minimumCoverage:state.sectorCoverage,flowScopeVerified:dataset.meta.flow_scope_verified});
  return {sectors,members,rows};
}

function researchScopeControls(sector){
  const sectorMode=Boolean(sector);
  return `<div class="research-settings"><div class="field"><label for="research-scope">${t('CẤP PHÂN TÍCH','ANALYSIS LEVEL')}</label><select id="research-scope"><option value="stock" ${!sectorMode?'selected':''}>${t('Từng cổ phiếu','Individual stock')}</option><option value="sector" ${sectorMode?'selected':''}>${t('Toàn ngành','Sector aggregate')}</option></select></div>${sectorMode?`<div class="field"><label for="research-sector">${t('NGÀNH ICB','ICB SECTOR')}</label><select id="research-sector" ${sector.sectors.length?'':'disabled'}>${sector.sectors.map(name=>`<option value="${esc(name)}" ${name===state.researchSector?'selected':''}>${esc(name)}</option>`).join('')||`<option>${t('Chưa có phân ngành','No sector classification')}</option>`}</select></div><div class="field"><label for="sector-coverage">${t('ĐỘ PHỦ TỐI THIỂU','MINIMUM COVERAGE')}</label><select id="sector-coverage">${[1,.8,.5].map(value=>`<option value="${value}" ${value===state.sectorCoverage?'selected':''}>${value===1?t('100% · Đủ toàn ngành','100% · Complete sector'):`${value*100}% · ${t('Mẫu quan sát','Observed subset')}`}</option>`).join('')}</select></div>`:''}</div>${sectorMode?'':stockSelect()}`;
}

function sectorCoveragePanel(sector){
  const rows=sector.rows.filter(inRange), included=rows.filter(row=>row.included);
  const average=sector.members.length&&rows.length?fmt(mean(rows.map(row=>row.coverage))*100,1)+'%':'—';
  const scope=state.sectorCoverage===1?t('Chỉ dùng phiên đủ dữ liệu của mọi mã.','Only sessions with valid data for every constituent are included.'):t('Kết quả chỉ mô tả các mã có dữ liệu trong từng phiên. Thành phần rổ có thể thay đổi theo phiên.','Results cover the stocks observed each session. Basket membership can vary by session.');
  const net=sum(included,'net');
  const summary=[
    kpi(t('Phiên đạt ngưỡng','Sessions meeting threshold'),`${included.length} / ${rows.length}`,t('Trước khi áp dụng độ trễ','Before applying lags')),
    kpi(t('Phiên đủ toàn ngành','Complete sector sessions'),String(rows.filter(row=>row.coverage===1).length),t('Đủ dòng tiền và lợi suất cho mọi mã','Valid flow and return for every stock')),
    kpi(t('Độ phủ bình quân','Mean coverage'),average,t('Tỷ lệ mã có đủ dữ liệu mỗi phiên','Share of stocks with valid data per session')),
    kpi(t('Dòng tiền ròng','Net foreign flow'),bn(net),`${unit()} · ${t('Tổng các phiên đạt ngưỡng','Sum across sessions meeting threshold')}`,sign(net)),
  ].join('');
  const scopeVerified=dataset.meta.flow_scope_verified;
  const modelNote=scopeVerified?t('OLS có kiểm soát dùng VNINDEX làm chỉ số tham chiếu.','Controlled OLS uses VNINDEX as its benchmark.'):t('Tỷ lệ ròng và OLS có kiểm soát cần dữ liệu đã xác minh cùng phạm vi dòng tiền và thanh khoản.','Net intensity and controlled OLS require verified alignment of flow and liquidity coverage.');
  return panel(t('Độ phủ dữ liệu ngành','Sector data coverage'),`${sector.members.length} ${t('mã theo danh mục ICB hiện tại trên cả ba sàn','stocks in the current ICB universe across all three exchanges')}`,`
    <div class="kpis">${summary}</div>
    <p class="scope-note">${scope} ${t('Mua ròng là tổng của rổ quan sát. Lợi suất là trung bình đồng trọng số của chính rổ đó.','Net flow is summed across the observed basket. Its return is the equal-weighted mean of the same stocks.')}</p>
    <p class="scope-note">${modelNote}</p>`,'full');
}

function researchCommentary(pearson,spearman,model,sector,lagResults){
  const label=esc(sector?state.researchSector:state.stock)||'—';
  const net=state.variable==='net';
  const unverified=!dataset.meta.flow_scope_verified;
  const flow=net?t('Dòng tiền ròng của khối ngoại','Net foreign flow'):t('Tỷ lệ mua ròng trên thanh khoản','Net foreign flow relative to liquidity');
  const timing=state.lag
    ?t(`trước ${state.lag} phiên so với lợi suất`,`${state.lag} sessions before returns`)
    :t('trong cùng phiên','within the same session');
  const later=lagResults.filter(result=>result.lag>0);
  const hasLagEvidence=later.some(({pearson})=>valid(pearson.p)&&pearson.p<.05);
  const allLagsTested=later.length===2&&later.every(({pearson})=>valid(pearson.p));
  const nearZero=allLagsTested&&!hasLagEvidence&&later.every(({pearson})=>Math.abs(pearson.r)<.1);

  let statistics;
  if(unverified&&!net){
    statistics=t('Chưa tính được tỷ lệ mua ròng vì phạm vi dòng tiền và thanh khoản chưa được xác minh.','Net intensity is unavailable because flow and liquidity coverage have yet to be verified.');
  }else if(pearson.n<3){
    statistics=t(`Có ${pearson.n} cặp hợp lệ. Cần ít nhất 3 cặp để tính tương quan.`,`There are ${pearson.n} valid pairs. Correlation requires at least 3.`);
  }else if(!valid(pearson.r)){
    statistics=t('Ít nhất một biến không thay đổi trong mẫu, nên hệ số tương quan không xác định.','At least one variable is constant within the sample, making correlation undefined.');
  }else{
    const direction=pearson.r>0?t('tương quan thuận','are positively correlated'):pearson.r<0?t('tương quan nghịch','are negatively correlated'):t('có tương quan bằng 0','have zero correlation');
    const relationship=state.lag
      ?t(`${flow} trước ${state.lag} phiên và lợi suất ${label} ${direction}`,`${flow} measured ${timing} for ${label} and those returns ${direction}`)
      :t(`${flow} và lợi suất ${label} ${direction} ${timing}`,`${flow} and ${label} returns ${direction} ${timing}`);
    statistics=`${relationship} (p-value = ${fmt(pearson.p,4)}, Pearson = ${fmt(pearson.r,3)}).`;
    statistics+=pearson.p<.05
      ?t(' Tương quan có ý nghĩa thống kê ở ngưỡng danh nghĩa 5%.',' The correlation is significant at the nominal 5% level.')
      :t(' Tương quan chưa đạt ngưỡng ý nghĩa thống kê 5%.',' The correlation does not reach the 5% significance threshold.');
    if(!state.lag&&nearZero)statistics+=t(' Tương quan trễ 1 và 3 phiên đều xấp xỉ 0.',' Correlations at lags of 1 and 3 sessions are both close to zero.');
    if(pearson.r*spearman.r<0)statistics+=t(' Pearson và Spearman trái dấu.',' Pearson and Spearman have opposite signs.');
  }

  const controlled=state.model==='controlled';
  let economics;
  if(unverified&&(!net||controlled)&&model.error){
    economics=t('Mô hình cần tỷ lệ mua ròng đã được xác minh phạm vi dữ liệu.','This model requires net intensity based on verified data coverage.');
  }else if(model.error==='insufficient'){
    economics=t(`Hồi quy có ${model.n} quan sát đầy đủ và cần ít nhất 30.`,`The regression has ${model.n} complete observations and requires at least 30.`);
  }else if(model.error){
    economics=t('Chưa thể ước lượng hồi quy vì dữ liệu thiếu biến thiên hoặc các biến giải thích phụ thuộc tuyến tính.','The regression could not be estimated because of constant data or linearly dependent predictors.');
  }else{
    const beta=model.coefficients[1].b;
    const direction=beta>0?t('tăng','increase'):beta<0?t('giảm','decrease'):t('thay đổi ước tính bằng','estimated change of');
    const change=(scale,digits)=>fmt(Math.abs(beta)*scale,digits);
    const signed=(scale,digits)=>`${beta>0?'+':beta<0?'−':''}${change(scale,digits)}`;
    if(net&&!controlled){
      economics=t(
        `Với β = ${fmt(beta,6)}, mỗi <strong>1 tỷ đồng</strong> mua ròng thêm ${state.lag?`từ ${state.lag} phiên trước`:timing} gắn với mức ${direction} lợi suất trung bình <strong>${change(100,3)} điểm phần trăm</strong> của ${label} (tương đương <strong>${signed(10000,1)} điểm phần trăm</strong> mỗi <strong>100 tỷ đồng</strong>).`,
        `With β = ${fmt(beta,6)}, each additional <strong>VND 1 billion</strong> in net foreign buying ${timing} is associated with an average ${direction} of <strong>${change(100,3)} percentage points</strong> in ${label} returns (<strong>${signed(10000,1)} percentage points</strong> per <strong>VND 100 billion</strong>).`);
    }else{
      const modelTiming=controlled?t('trong cùng phiên','within the same session'):timing;
      economics=t(
        `Với β = ${fmt(beta,6)}, tỷ lệ mua ròng trên thanh khoản cao hơn <strong>1 điểm phần trăm</strong> ${!controlled&&state.lag?`từ ${state.lag} phiên trước`:modelTiming} gắn với mức ${direction} lợi suất trung bình <strong>${change(1,3)} điểm phần trăm</strong> của ${label}.`,
        `With β = ${fmt(beta,6)}, a <strong>1 percentage point</strong> higher net-buying share of liquidity ${modelTiming} is associated with an average ${direction} of <strong>${change(1,3)} percentage points</strong> in ${label} returns.`);
      if(controlled)economics+=t(` Ước lượng giữ các biến kiểm soát cố định và dùng ${fmt(model.n,0)} phiên.`,` The estimate holds the control variables fixed and uses ${fmt(model.n,0)} sessions.`);
    }
  }

  let practical;
  if(hasLagEvidence){
    practical=t('Ít nhất một độ trễ có tương quan đạt ngưỡng 5% trong mẫu. Hiệu quả dự báo và chiến lược mua đuổi cần được kiểm định ngoài mẫu.','At least one lag has a significant in-sample correlation at the 5% level. Forecasting and follow-on buying strategies require out-of-sample testing.');
  }else if(allLagsTested){
    practical=t('Kết quả ở độ trễ 1 và 3 phiên chưa cho thấy tín hiệu dự báo, nên chưa có cơ sở cho chiến lược mua đuổi sang phiên sau.','Results at lags of 1 and 3 sessions show no clear forecasting signal to support buying in the next session.');
  }else{
    practical=t('Chưa đủ kết quả ở cả hai độ trễ để đánh giá tín hiệu cho các phiên sau.','The available lag results are insufficient to assess signals for later sessions.');
  }
  if(!state.lag&&valid(pearson.p)&&pearson.p<.05&&nearZero){
    practical=t('Mối liên hệ quan sát được chủ yếu nằm trong cùng phiên.','The observed association is concentrated in the same session.')+' '+practical;
  }
  if(!model.error){
    practical+=controlled
      ?t(' OLS có kiểm soát mô tả mối liên hệ trong mẫu và chưa chứng minh quan hệ nhân quả.',' Controlled OLS describes an in-sample association and does not establish causality.')
      :t(' OLS đơn biến mô tả mối liên hệ trong mẫu và chưa chứng minh quan hệ nhân quả.',' Simple OLS describes an in-sample association and does not establish causality.');
  }

  const start=dateLabel(state.from),end=dateLabel(state.to),n=fmt(pearson.n,0);
  const period=t(`Trong giai đoạn <strong>${start} – ${end}</strong> (N = ${n} phiên)`,`From <strong>${start} to ${end}</strong> (N = ${n} sessions)`);
  const scopeNote=sector&&state.sectorCoverage<1?t('Kết quả ngành mô tả rổ quan sát. Thành phần rổ có thể đổi theo phiên.','Sector results describe the observed basket, whose membership may vary by session.'):'';
  return panel(t('Nhận xét tự động','Results commentary'),period,`
    <ul class="research-commentary">
      <li><strong>${t('Ý nghĩa thống kê','Statistical significance')}:</strong> ${statistics}</li>
      <li><strong>${t('Ý nghĩa kinh tế','Economic significance')}:</strong> ${economics}</li>
      <li><strong>${t('Tác động thực tiễn','Practical implications')}:</strong> ${practical}</li>
    </ul>
    ${scopeNote?`<p class="scope-note">${scopeNote}</p>`:''}`,'full');
}
function sum(rows,key){const vals=rows.map(r=>r[key]).filter(valid);return vals.length?vals.reduce((a,b)=>a+b,0):null;}
function totals(rows){const groups={};rows.forEach(r=>(groups[r.symbol]??=[]).push(r));return Object.entries(groups).map(([symbol,rr])=>{const last=rr.at(-1),net=sum(rr,'net'),value=sum(rr,'total_match_value');return {...last,net,netVolume:sum(rr,'netVolume'),buy:sum(rr,'total_foreign_buy_value'),sell:sum(rr,'total_foreign_sell_value'),intensity:dataset.meta.flow_scope_verified&&valid(net)&&value>0&&rr.every(r=>valid(r.net)&&valid(r.total_match_value)&&r.total_match_value>0)?net/value:null,observations:rr.length};});}
const empty=(title,detail)=>`<div class="empty"><span style="font-size:26px;color:var(--green)">⌁</span><b>${title}</b><span>${detail}</span></div>`;
const panel=(title,sub,body,extra='')=>`<section class="panel ${extra}"><div class="panel-head"><div><h2>${title}</h2><div class="subtitle">${sub}</div></div></div>${body}</section>`;
function kpi(label,value,foot,color='',symbol='↗'){return `<div class="kpi"><div class="kpi-label">${label}<span class="kpi-icon">${symbol}</span></div><div class="kpi-value ${color}">${value}</div><div class="kpi-foot">${foot}</div></div>`;}

const chartTone = tone => [`var(--plot-${tone}-tip)`, `var(--plot-${tone}-base)`];
let chartId = 0;

function chartLegend(series) {
  return `<div class="legend">${series.map(({name, tone, bySign}) => {
    const [bright, shade] = chartTone(tone);
    const swatch = bySign ? `linear-gradient(90deg,${bright} 50%,var(--plot-violet-tip) 50%)` : `linear-gradient(135deg,${bright},${shade})`;
    return `<span><i aria-hidden="true" style="background:${swatch}"></i>${esc(name)}</span>`;
  }).join('')}</div>`;
}

function chartSVG(width, height, label, markup, wide = false) {
  return `<div class="chart"><svg viewBox="0 0 ${width} ${height}" ${wide ? 'data-wide' : ''} role="img" aria-label="${esc(label)}">${markup}</svg><div class="chart-tooltip" aria-hidden="true"></div></div>`;
}

function chartEmpty(title, detail) {
  return `<div class="chart-empty">${empty(title, detail)}</div>`;
}

function chart(series, {kind = 'line', percent = false, wide = false} = {}) {
  const active = series.map(item => ({...item, points: item.data.filter(point => valid(point.y))}))
    .filter(item => item.points.length);
  if (!active.length) {
    return chartEmpty(t('Chưa đủ dữ liệu', 'Insufficient data'), t('Hãy tải lịch sử SSI để hiển thị biểu đồ.', 'Collect SSI history to display this chart.'));
  }

  const width = wide ? 880 : 640;
  const height = 270;
  const left = wide ? 110 : 92, right = width - 28, top = 18, bottom = height - 39;
  const points = active.flatMap(item => item.points);
  const values = points.map(point => point.y);
  const bar = kind === 'bar';
  const low = Math.min(...values), high = Math.max(...values);
  const includeZero = bar || percent;
  const lower = includeZero ? Math.min(0, low) : low;
  const upper = includeZero ? Math.max(0, high) : high;
  const padding = (high - low) * .08 || 1;
  const targetStep = (upper - lower + padding * 2) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(targetStep));
  const tickStep = [1, 2, 2.5, 5, 10].map(value => value * magnitude).find(value => value >= targetStep);
  const firstTick = Math.floor((lower - padding) / tickStep);
  const lastTick = Math.ceil((upper + padding) / tickStep);
  const min = firstTick * tickStep, max = lastTick * tickStep;
  const dates = [...new Set(points.map(point => point.x))].sort((a, b) =>
    typeof a === 'number' ? a - b : String(a).localeCompare(String(b)));
  const positions = new Map(dates.map((date, index) => [date, index]));
  const step = (right - left) / dates.length;
  const x = date => left + (positions.get(date) + .5) * step;
  const y = value => top + (max - value) / (max - min) * (bottom - top);
  const displayStep = percent ? tickStep * 100 : tickStep;
  const precision = Math.min(4, Math.max(0, 1 - Math.floor(Math.log10(displayStep))));
  const label = value => percent ? fmt(value * 100, precision) + '%' : fmt(value, precision);
  const id = `plot-${++chartId}`;
  const tones = new Set(active.flatMap(item => item.bySign ? [item.tone, 'violet'] : [item.tone]));
  const gradients = bar ? `<defs>${[...tones].map(tone => {
    const [bright, shade] = chartTone(tone);
    const stops = tone === 'violet' ? [shade, bright] : [bright, shade];
    return `<linearGradient id="${id}-${tone}" x1="0%" y1="0%" x2="0%" y2="100%"><stop stop-color="${stops[0]}"/><stop offset="100%" stop-color="${stops[1]}"/></linearGradient>`;
  }).join('')}</defs>` : '';

  let grid = '';
  for (let index = firstTick; index <= lastTick; index++) {
    const value = index * tickStep;
    const position = y(value);
    grid += `<line class="${index === 0 && includeZero ? 'zero-line' : 'gridline'}" x1="${left}" y1="${position}" x2="${right}" y2="${position}"/><text x="${left - 10}" y="${position}" dominant-baseline="middle" text-anchor="end">${label(value)}</text>`;
  }
  const ticks = [...new Set(Array.from({length: 5}, (_, index) => Math.round((dates.length - 1) * index / 4)))];
  for (const [index, tick] of ticks.entries()) {
    const date = dates[tick];
    const text = typeof date === 'string' && /^\d{4}-/.test(date) ? t(date.slice(8, 10) + '/' + date.slice(5, 7), date.slice(5).replace('-', '/')) : date;
    const lastIndex = ticks.length - 1;
    const anchor = step >= 48 ? 'middle' : index === 0 ? 'start' : index === lastIndex ? 'end' : 'middle';
    const extra = index !== lastIndex && index % 2;
    grid += `<text ${extra ? 'class="axis-extra"' : ''} x="${x(date)}" y="${height - 10}" text-anchor="${anchor}">${esc(text)}</text>`;
  }

  const marks = active.map((item, index) => {
    const [color] = chartTone(item.tone);
    if (bar) {
      const barWidth = Math.min(28, step * .8 / active.length);
      const baseline = y(0);
      return item.points.map(point => {
        const position = x(point.x) + (index - (active.length - 1) / 2) * barWidth;
        const top = Math.min(y(point.y), baseline);
        const height = Math.max(1, Math.abs(y(point.y) - baseline));
        const tone = item.bySign && point.y < 0 ? 'violet' : item.tone;
        const tip = esc(`${point.x} · ${item.name}: ${percent ? pct(point.y) : fmt(point.y)}`);
        return `<rect x="${position - barWidth / 2}" y="${top}" width="${barWidth}" height="${height}" rx="${Math.min(4, barWidth / 2)}" fill="url(#${id}-${tone})" data-tip="${tip}"><title>${tip}</title></rect>`;
      }).join('');
    }
    const path = item.points.map(point => `${x(point.x)},${y(point.y)}`).join(' ');
    const dots = item.points.map(point => {
      const tip = esc(`${point.x} · ${item.name}: ${percent ? pct(point.y) : fmt(point.y)}`);
      return `<circle ${item.points.length > 60 ? 'class="dense-dot"' : ''} cx="${x(point.x)}" cy="${y(point.y)}" r="${item.points.length === 1 ? 5 : 3}" fill="${color}" data-tip="${tip}"><title>${tip}</title></circle>`;
    }).join('');
    return `<polyline class="chart-line" points="${path}" stroke="${color}"/>${dots}`;
  }).join('');
  return chartSVG(width, height, active.map(item => item.name).join(', '), gradients + grid + marks, wide) + chartLegend(active);
}

function scatterChart(pairs) {
  if (pairs.length < 3) {
    return chartEmpty(t('Cần ít nhất 3 cặp quan sát hợp lệ', 'At least 3 valid pairs required'), t('Dữ liệu thiếu và phiên bị ảnh hưởng được loại tự động.', 'Missing and affected observations are excluded.'));
  }
  const width = 640, height = 300;
  const left = 76, right = width - 36, top = 25, bottom = height - 44;
  const xValues = pairs.map(pair => pair[0]), yValues = pairs.map(pair => pair[1] * 100);
  const xmin = Math.min(...xValues), xmax = Math.max(...xValues), ymin = Math.min(...yValues), ymax = Math.max(...yValues);
  const x = value => xmin === xmax ? (left + right) / 2 : left + (value - xmin) / (xmax - xmin) * (right - left);
  const y = value => ymin === ymax ? (top + bottom) / 2 : bottom - (value - ymin) / (ymax - ymin) * (bottom - top);
  const xLabel = state.variable === 'net' ? t('Mua/bán ròng (tỷ ₫)', 'Net foreign value (bn VND)') : t('Tỷ lệ dòng tiền ròng', 'Net foreign intensity');
  let grid = '';
  for (let index = 0; index < 5; index++) {
    const valueX = xmin + (xmax - xmin) * index / 4, valueY = ymin + (ymax - ymin) * index / 4;
    if (ymin !== ymax || index === 2) {
      grid += `<line class="gridline" x1="${left}" y1="${y(valueY)}" x2="${right}" y2="${y(valueY)}"/><text x="${left - 10}" y="${y(valueY)}" dominant-baseline="middle" text-anchor="end">${fmt(valueY, 1)}%</text>`;
    }
    if (xmin !== xmax || index === 2) {
      const anchor = index === 0 ? 'start' : index === 4 ? 'end' : 'middle';
      grid += `<text ${index % 2 ? 'class="axis-extra"' : ''} x="${x(valueX)}" y="${height - 12}" text-anchor="${anchor}">${fmt(valueX, 1)}</text>`;
    }
  }

  const dots = pairs.map(([valueX, valueY]) => {
    const tip = esc(`X: ${fmt(valueX, 4)} · ${t('Lợi suất', 'Return')}: ${pct(valueY)}`);
    return `<circle class="scatter-dot" cx="${x(valueX)}" cy="${y(valueY * 100)}" r="4" fill="var(--plot-blue-tip)" data-tip="${tip}"><title>${tip}</title></circle>`;
  }).join('');
  const mx = mean(xValues), my = mean(yValues);
  const denominator = xValues.reduce((sum, value) => sum + (value - mx) ** 2, 0);
  const beta = denominator ? xValues.reduce((sum, value, index) => sum + (value - mx) * (yValues[index] - my), 0) / denominator : 0;
  const trend = `<line class="chart-line scatter-trend" x1="${x(xmin)}" y1="${y(my + beta * (xmin - mx))}" x2="${x(xmax)}" y2="${y(my + beta * (xmax - mx))}" stroke="var(--plot-violet-tip)"/>`;
  return chartSVG(width, height, t('Biểu đồ phân tán dòng tiền và lợi suất', 'Foreign flow and returns scatter plot'), grid + trend + dots)
    + `<div class="axis-label">${xLabel}</div>`;
}

function bindChartTooltips() {
  document.querySelectorAll('.chart [data-tip]').forEach(mark => {
    const chart = mark.closest('.chart');
    const tooltip = chart.querySelector('.chart-tooltip');
    mark.onpointermove = event => {
      const bounds = chart.getBoundingClientRect();
      tooltip.textContent = mark.dataset.tip;
      tooltip.style.display = 'block';
      const left = Math.min(event.clientX - bounds.left + 10, bounds.width - tooltip.offsetWidth);
      const top = event.clientY - bounds.top - tooltip.offsetHeight - 10;
      tooltip.style.left = Math.max(0, left) + 'px';
      tooltip.style.top = Math.max(0, top) + 'px';
    };
    mark.onpointerleave = () => { tooltip.style.display = 'none'; };
  });
}

function dateFilter(){
  const min=prepared.sessions[0]||'',max=prepared.sessions.at(-1)||'';
  const input=(id,label)=>`<input aria-label="${label}" id="${id}" type="date" value="${state[id]}" min="${min}" max="${max}">`;
  return `<div class="field"><label>${t('KHOẢNG THỜI GIAN','DATE RANGE')}</label><div class="date-pair">${input('from',t('Từ ngày','From date'))}<span>→</span>${input('to',t('Đến ngày','To date'))}</div></div>`;
}
function filters(onlyDates=false){
  const reset=`<button id="reset" class="filter-reset">↺ ${t('Đặt lại','Reset')}</button>`;
  if(onlyDates)return `<div class="filters">${dateFilter()}${reset}</div>`;
  const sectors=[...new Set(dataset.securities.filter(s=>state.board==='ALL'||s.board===state.board).map(s=>s.icb_name).filter(Boolean))].sort();
  return `<div class="filters">${dateFilter()}<div class="field"><label for="board">${t('SÀN GIAO DỊCH','EXCHANGE')}</label><select id="board">${['ALL','HOSE','HNX','UPCOM'].map(v=>`<option value="${v}" ${state.board===v?'selected':''}>${v==='ALL'?t('Tất cả các sàn','All exchanges'):v}</option>`).join('')}</select></div><div class="field"><label for="sector">${t('NGÀNH','SECTOR')}</label><select id="sector"><option value="ALL">${t('Tất cả ngành','All sectors')}</option>${sectors.map(v=>`<option value="${esc(v)}" ${state.sector===v?'selected':''}>${esc(v)}</option>`).join('')}</select></div><div class="field grow"><label for="query">${t('TÌM CỔ PHIẾU','SEARCH STOCKS')}</label><input id="query" value="${esc(state.query)}" placeholder="${t('Mã hoặc tên công ty…','Symbol or company…')}"></div>${reset}</div>`;}
function table(rows,{preview=false}={}){let sorted=[...rows].sort((a,b)=>{let x=a[state.sort],y=b[state.sort];if(!valid(x))return 1;if(!valid(y))return -1;return state.desc?y-x:x-y;});const max=preview?5:15,count=sorted.length,pages=Math.max(1,Math.ceil(count/max));state.tablePage=Math.min(state.tablePage,pages-1);sorted=sorted.slice(preview?0:state.tablePage*max,(preview?0:state.tablePage*max)+max);if(!count)return empty(t('Không có dữ liệu phù hợp','No matching observations'),t('Thử thay đổi bộ lọc hoặc cập nhật dữ liệu.','Change filters or update the dataset.'));const heads=[['net',t('Ròng','Net')+' ('+unit()+')'],['buy',t('Mua','Buy')+' ('+unit()+')'],['sell',t('Bán','Sell')+' ('+unit()+')'],['netVolume',t('KL ròng (CP)','Net volume (shares)')],['intensity',t('Tỷ lệ ròng','Net intensity')],['return',t('Lợi suất phiên cuối','Last-session return')]];return `<div class="table-wrap"><table><thead><tr><th>${t('CỔ PHIẾU','STOCK')}</th><th>${t('SÀN','EXCHANGE')}</th>${heads.map(([k,h])=>`<th><button class="sorting" data-sort="${k}">${h} ${state.sort===k?(state.desc?'↓':'↑'):''}</button></th>`).join('')}</tr></thead><tbody>${sorted.map(r=>`<tr><td><div class="symbol-cell"><div class="symbol-logo">${esc(r.symbol.slice(0,2))}</div><div><button class="ticker-btn" data-stock="${esc(r.symbol)}">${esc(r.symbol)}</button><div class="company-name">${esc(state.lang==='vi'?r.symbol_name_vi:r.symbol_name_en)}</div></div></div></td><td><span class="badge">${esc(r.board)}</span></td><td class="${sign(r.net)}"><b>${valid(r.net)&&r.net>0?'+':''}${bn(r.net)}</b></td><td>${bn(r.buy)}</td><td>${bn(r.sell)}</td><td class="${sign(r.netVolume)}">${fmt(r.netVolume,0)}</td><td class="${sign(r.intensity)}">${pct(r.intensity)}</td><td class="${sign(r.return)}">${pct(r.return)}</td></tr>`).join('')}</tbody></table></div><div class="table-foot"><span>${t('Hiển thị','Showing')} ${sorted.length}/${count} ${t('mã · Tổng hợp trong khoảng chọn','stocks · Aggregated over selected range')}</span>${!preview?`<div class="pagination"><button id="prev-page" ${state.tablePage===0?'disabled':''}>‹</button><span>${state.tablePage+1} / ${pages}</span><button id="next-page" ${state.tablePage>=pages-1?'disabled':''}>›</button></div>`:''}</div>`;}
function daily(rows){const days={};rows.forEach(r=>{const d=days[r.trading_date]??={date:r.trading_date,net:null,buy:null,sell:null,count:0};if(valid(r.net)){d.net+=r.net;d.buy+=r.total_foreign_buy_value;d.sell+=r.total_foreign_sell_value;d.count++;}});return Object.values(days).sort((a,b)=>a.date.localeCompare(b.date));}
function overview(){const rows=filtered(),agg=totals(rows),buy=sum(rows,'total_foreign_buy_value'),sell=sum(rows,'total_foreign_sell_value'),net=sum(rows,'net'),dd=daily(rows);return `<div class="section-line"><div class="eyebrow">${t('DÒNG TIỀN TRONG KHOẢNG CHỌN','FOREIGN FLOW · SELECTED RANGE')}</div><small>${dateLabel(state.from)} — ${dateLabel(state.to)}</small></div><div class="kpis">${kpi(t('Tổng giá trị mua','Foreign buy value'),`${bn(buy)}<small>${unit()}</small>`,t('Tổng các quan sát hiện có','Sum of available observations'),'','↙')}${kpi(t('Tổng giá trị bán','Foreign sell value'),`${bn(sell)}<small>${unit()}</small>`,t('Tổng các quan sát hiện có','Sum of available observations'),'','↗')}${kpi(t('Giá trị mua/bán ròng','Net foreign value'),`${valid(net)&&net>0?'+':''}${bn(net)}<small>${unit()}</small>`,t('Giá trị mua − Giá trị bán','Buy value − Sell value'),sign(net),'⇄')}${kpi(t('Độ rộng dòng tiền','Foreign flow breadth'),`${agg.filter(r=>r.net>0).length}<small>/ ${agg.filter(r=>r.net<0).length}</small>`,t('Số mã mua ròng / bán ròng','Net-bought / net-sold stocks'),'','◉')}</div><div class="grid">${panel(t('Diễn biến dòng tiền khối ngoại','Foreign flow over time'),t('Giá trị mua, bán và ròng theo phiên · '+unit(),'Daily foreign buy, sell and net value · '+unit()),chart([{name:t('Mua','Buy'),tone:'blue',data:dd.map(d=>({x:d.date,y:valid(d.buy)?d.buy/1e9:null}))},{name:t('Bán','Sell'),tone:'violet',data:dd.map(d=>({x:d.date,y:valid(d.sell)?-d.sell/1e9:null}))},{name:t('Ròng','Net'),tone:'cyan',data:dd.map(d=>({x:d.date,y:valid(d.net)?d.net/1e9:null}))}],{kind:'bar'})+`<p class="scope-note">${t('Dữ liệu của tập mã đang lọc; phiên thiếu mã không đại diện toàn thị trường.','Filtered universe only; incomplete sessions do not represent the whole market.')}</p>`,'chart-panel')}${panel(t('Phân bổ theo sàn','Exchange breakdown'),t('Giá trị giao dịch ròng · '+unit(),'Net foreign value · '+unit()),['HOSE','HNX','UPCOM'].map(board=>{const rr=rows.filter(r=>r.board===board),v=sum(rr,'net'),share=valid(v)?Math.abs(v)/Math.max(...['HOSE','HNX','UPCOM'].map(b=>Math.abs(sum(rows.filter(r=>r.board===b),'net')||0)),1)*100:0;return `<div class="board-row"><div><b>${board}</b><small>${new Set(rr.map(r=>r.symbol)).size} ${t('mã có dữ liệu','stocks with data')}</small></div><b class="${sign(v)}">${valid(v)&&v>0?'+':''}${bn(v)}</b></div><div class="track flow-track" aria-hidden="true"><div class="${v<0?'outflow':'inflow'}" style="width:${share}%"></div></div>`;}).join('')+`<div class="mini-note">${t('Phạm vi đang hiển thị','Displayed coverage')}: <b>${agg.length}/${universe().length}</b> ${t('mã có ít nhất một bản ghi.','stocks have at least one observation.')}<br>${t('Không thay thế dữ liệu thiếu bằng 0.','Missing data is never replaced with zero.')}</div>`,'chart-panel')}</div><section class="panel full"><div class="panel-head"><div><h2>${t('Cổ phiếu nổi bật theo dòng tiền','Leading stocks by foreign flow')}</h2><div class="subtitle">${t('Sắp xếp theo giá trị mua/bán ròng trong khoảng chọn','Ranked by net foreign value over selected range')}</div></div><button class="text-link" data-nav="ranking">${t('Xem tất cả','View all')} →</button></div>${table(agg,{preview:true})}</section>`;}
function ranking(){return panel(t('Bảng xếp hạng dòng tiền','Foreign flow ranking'),t('Bấm tiêu đề cột để đổi thứ tự · bấm mã để xem chi tiết','Click a column to sort · click a symbol for details'),table(totals(filtered())),'full');}
function stockSelect(){const u=universe();if(!u.find(s=>s.symbol===state.stock))state.stock=u[0]?.symbol||'';return `<div class="research-settings"><div class="field"><label for="stock-select">${t('CỔ PHIẾU PHÂN TÍCH','SELECT STOCK')}</label><select id="stock-select">${u.map(s=>`<option value="${esc(s.symbol)}" ${s.symbol===state.stock?'selected':''}>${esc(s.symbol)} · ${esc(state.lang==='vi'?s.symbol_name_vi:s.symbol_name_en)}</option>`).join('')}</select></div></div>`;}
function stock(){const select=stockSelect(),rr=stockRows(),last=rr.at(-1),corr=correlation(fullLags(state.stock,0,'net'));return select+`<div class="kpis">${kpi(t('Giá đóng cửa gần nhất','Latest close'),last?fmt(last.close_price,0)+'<small>₫</small>':'—',last?dateLabel(last.trading_date):'—')}${kpi(t('Mua/bán ròng trong kỳ','Net flow in range'),bn(sum(rr,'net'))+`<small>${unit()}</small>`,state.stock,sign(sum(rr,'net')))}${kpi(t('Lợi suất phiên cuối','Last-session return'),pct(last?.return),t('Giá đóng cửa chưa điều chỉnh','Unadjusted close'),sign(last?.return))}${kpi(t('Biến động 20 phiên','20-session volatility'),valid(last?.volatility)?fmt(last.volatility*100)+'%':'—',t('Độ lệch chuẩn · không thường niên hóa','Standard deviation · not annualized'))}</div>`+panel(`${esc(state.stock)} · ${t('Lịch sử giá đóng cửa','Closing price history')}`,t('Giá gốc từ SSI · ₫','Raw SSI prices · VND'),chart([{name:state.stock,tone:'blue',data:rr.map(r=>({x:r.trading_date,y:r.close_price}))}],{wide:true}),'full chart-panel')+`<div class="grid">${panel(t('Dòng tiền ròng theo ngày','Daily net foreign flow'),unit(),chart([{name:t('Ròng','Net'),tone:'blue',bySign:true,data:rr.map(r=>({x:r.trading_date,y:valid(r.net)?r.net/1e9:null}))}],{kind:'bar'}),'chart-panel')}${panel(t('Chất lượng mẫu phân tích','Analysis sample quality'),t('Giữ dữ liệu gốc; loại phép tính bị ảnh hưởng','Preserve raw data; exclude affected calculations'),`<div class="status-row"><span>${t('Số phiên có dữ liệu','Available observations')}</span><b>${rr.length}</b></div><div class="status-row"><span>${t('Lợi suất hợp lệ','Valid returns')}</span><b>${rr.filter(r=>valid(r.return)).length}</b></div><div class="status-row"><span>${t('Pearson cùng phiên (ròng, lợi suất)','Same-session Pearson (net, return)')}</span><b>${fmt(corr.r,3)}</b></div><div class="status-row"><span>${t('Số cặp quan sát','Paired observations')}</span><b>${corr.n}</b></div><div class="mini-note">${t('Xem trang Phân tích thống kê để kiểm tra độ trễ, p-value và hồi quy.','Open Statistical analysis for lags, p-values and regression.')}</div>`)}</div>`;}
function qualityFlags(rows){
  const flagged=rows.filter(r=>r.data_quality_issues?.length),run=dataset.meta.run||{};
  const labels={inconsistent_ohlc:t('Giá mở/đóng cửa nằm ngoài khoảng thấp–cao','Open/close outside low–high range')};
  const statuses={source_rechecked:t('Đã đối chiếu lại với SSI','Rechecked against SSI'),
    finished:t('Đã hoàn tất','Finished'),finished_with_errors:t('Hoàn tất nhưng còn lỗi','Finished with errors'),
    in_progress:t('Đang thu thập','Collection in progress'),failed:t('Lượt tải thất bại','Collection failed'),
    interrupted:t('Đã bị ngắt','Interrupted'),unknown:t('Chưa xác định','Unknown'),
    prices_not_checked:t('Chưa kiểm tra lại giá','Prices not rechecked')};
  const status=statuses[run.collection_status]||statuses.unknown;
  return panel(t('Bản ghi cần đối chiếu với nguồn','Observations requiring source review'),
    t('Giữ nguyên số liệu SSI; không tự nội suy hoặc sửa giá','SSI values preserved; no interpolation or guessed prices'),
    `<p>${t('Trạng thái lần tải','Collection status')}: <b>${esc(status)}</b>${run.failure_type?' · '+esc(run.failure_type):''} · ${flagged.length} ${t('bản ghi có cờ trong phạm vi chọn','flagged observations in selected range')}</p>`+
    (flagged.length?`<div class="table-wrap"><table><thead><tr><th>${t('Mã','Stock')}</th><th>${t('Ngày','Date')}</th><th>Open</th><th>High</th><th>Low</th><th>Close</th><th>${t('Vấn đề','Issue')}</th></tr></thead><tbody>${flagged.slice(0,50).map(r=>`<tr><td>${esc(r.symbol)}</td><td>${dateLabel(r.trading_date)}</td><td>${fmt(r.open_price)}</td><td>${fmt(r.high_price)}</td><td>${fmt(r.low_price)}</td><td>${fmt(r.close_price)}</td><td>${r.data_quality_issues.map(x=>esc(labels[x]||x)).join('; ')}</td></tr>`).join('')}</tbody></table></div>`:
    `<p>${t('Không phát hiện cờ chất lượng trong các bản ghi đang chọn. Điều này không chứng minh dữ liệu đầy đủ.','No quality flags in selected observations. This does not establish completeness.')}</p>`),'full');
}
const comparisonTones = ['blue', 'violet', 'cyan', 'orchid', 'indigo', 'lilac'];
function compare(){
  const matches=universe().filter(s=>!state.compare.includes(s.symbol));
  const chip=(symbol,selected)=>`<button class="chip ${selected?'selected':''}" data-compare="${esc(symbol)}" aria-label="${esc(t(selected?'Bỏ ':'Thêm ',selected?'Remove ':'Add ')+symbol)}" ${!selected&&state.compare.length>=6?'disabled':''}>${esc(symbol)} ${selected?'✓':'+'}</button>`;
  const series=state.compare.map((symbol,i)=>{const rr=stockRows(symbol).filter(r=>r.close_price>0);const base=rr[0]?.close_price;return {name:symbol,tone:comparisonTones[i],data:rr.map(r=>({x:r.trading_date,y:r.close_price/base-1}))};});
  return panel(t('Chọn tối đa 6 cổ phiếu','Select up to 6 stocks'),t('Các mã đã chọn luôn được giữ khi tìm kiếm','Selected stocks stay selected when searching'),
    `<div class="compare-list" aria-label="${t('Cổ phiếu đã chọn','Selected stocks')}">${state.compare.map(s=>chip(s,true)).join('')||`<span class="mini-note">${t('Chưa chọn cổ phiếu','No stocks selected')}</span>`}</div>
    <details id="compare-picker" ${state.compareExpanded||state.query?'open':''}><summary>${t('Thêm cổ phiếu','Add stocks')} · ${matches.length} ${t('mã phù hợp','matches')}</summary><div class="compare-options compare-list">${matches.map(s=>chip(s.symbol,false)).join('')||`<span class="mini-note">${t('Không có mã khác phù hợp. Hãy đổi từ khóa hoặc bộ lọc.','No other matching stocks. Change your search or filters.')}</span>`}</div></details>`,'full')+panel(t('So sánh thay đổi giá','Compare price changes'),t('Chuẩn hóa từ phiên đầu có dữ liệu của từng mã trong khoảng chọn · giá chưa điều chỉnh','Rebased to each stock’s first available close in range · unadjusted prices'),chart(series,{percent:true,wide:true}), 'full chart-panel')+panel(t('So sánh dòng tiền và rủi ro','Compare foreign flow and risk'),t('Số quan sát hợp lệ có thể khác nhau giữa các mã','Valid sample sizes may differ across stocks'),`<div class="table-wrap"><table><thead><tr><th>${t('Mã','Symbol')}</th><th>${t('Ròng','Net')} (${unit()})</th><th>${t('Biến động 20 phiên','20-session volatility')}</th><th>Pearson r</th><th>p-value</th><th>N</th></tr></thead><tbody>${state.compare.map(s=>{const rr=stockRows(s),c=correlation(fullLags(s,0,'net'));return `<tr><td>${esc(s)}</td><td class="${sign(sum(rr,'net'))}">${bn(sum(rr,'net'))}</td><td>${valid(rr.at(-1)?.volatility)?fmt(rr.at(-1).volatility*100)+'%':'—'}</td><td>${fmt(c.r,3)}</td><td>${fmt(c.p,4)}</td><td>${c.n}</td></tr>`;}).join('')}</tbody></table></div>`,'full');}
const indexSymbol={HOSE:'VNINDEX',HNX:'HNXINDEX',UPCOM:'UPCOMINDEX'};
function exchangeAnalysis(){return ['HOSE','HNX','UPCOM'].map(board=>{const symbols=universe().filter(s=>s.board===board).map(s=>s.symbol),individual=symbols.map(s=>correlation(fullLags(s,0,'net'))).filter(c=>valid(c.r)),dates=daily(filtered().filter(r=>r.board===board)),idx=new Map(dataset.indices.filter(r=>r.symbol===indexSymbol[board]).map(r=>[r.trading_date,r.return])),pairs=dates.filter(d=>d.count===symbols.length&&symbols.length>0).map(d=>[d.net/1e9,idx.get(d.date)]),aggregate=correlation(pairs);return {board,individual,aggregate,median:individual.length?[...individual].sort((a,b)=>a.r-b.r).reduce((_,v,i,a)=>a.length%2?a[Math.floor(a.length/2)].r:(a[a.length/2-1].r+a[a.length/2].r)/2,0):null};});}
function research(){
  const sector=state.researchScope==='sector'?sectorSelection():null;
  const select=researchScopeControls(sector);
  const full=sector?.rows??(prepared.groups[state.stock]||[]);
  const pairsAt=lag=>rangeLagPairs(full,lag);
  const lagResults=[0,1,3].map(lag=>{
    const pairs=pairsAt(lag).map(([x,y])=>[state.variable==='net'?x/1e9:x,y]);
    return {lag,pairs,pearson:correlation(pairs),spearman:correlation(pairs,'spearman')};
  });
  const {pairs,pearson:pear,spearman:spear}=lagResults.find(result=>result.lag===state.lag);
  const benchmark=sector?'VNINDEX':indexSymbol[full[0]?.board];
  const indices=dataset.indices.filter(row=>row.symbol===benchmark);
  const sectorCoverage=sector?sectorCoveragePanel(sector):'';
  const exchanges=sector?[]:exchangeAnalysis();
  let modelRows,names;
  if(state.model==='simple'){
    names=[state.variable==='net'?'Net foreign value (bn VND)':'Foreign intensity'];
    modelRows=pairs.map(([x,y])=>[y,x]);
  }else{
    names=['Intensity t','Intensity t−1','Intensity t−3','Return t−1','Market return t'];
    modelRows=regressionRows(full,indices,prepared.sessionIndex).filter((_,i)=>inRange(full[i]));
  }
  const model=ols(modelRows,names);
  return select+sectorCoverage+`<div class="research-settings"><div class="field"><label>${t('BIẾN DÒNG TIỀN','FLOW VARIABLE')}</label><select id="variable"><option value="net" ${state.variable==='net'?'selected':''}>${t('Giá trị ròng (tỷ ₫)','Net value (bn VND)')}</option><option value="intensity" ${state.variable==='intensity'?'selected':''}>${t('Tỷ lệ ròng / thanh khoản','Net value / liquidity')}</option></select></div><div class="field"><label>${t('ĐỘ TRỄ (PHIÊN)','LAG (SESSIONS)')}</label><select id="lag">${[0,1,3].map(l=>`<option value="${l}" ${state.lag===l?'selected':''}>t${l?' − '+l:''} → Return(t)</option>`).join('')}</select></div><div class="field"><label>${t('MÔ HÌNH HỒI QUY','REGRESSION MODEL')}</label><select id="model"><option value="simple" ${state.model==='simple'?'selected':''}>${t('OLS đơn biến · theo biến và độ trễ chọn','Simple OLS · selected variable and lag')}</option><option value="controlled" ${state.model==='controlled'?'selected':''}>${t('OLS có kiểm soát · độ trễ 0, 1, 3','Controlled OLS · lags 0, 1, 3')}</option></select></div></div><div class="kpis">${kpi('Pearson r',fmt(pear.r,3),`p = ${fmt(pear.p,4)} · N = ${pear.n}`,sign(pear.r))}${kpi('Spearman ρ',fmt(spear.r,3),`p ≈ ${fmt(spear.p,4)} · N = ${spear.n}`,sign(spear.r))}${kpi('R²',fmt(model.r2,3),t('Tỷ lệ biến thiên được mô hình giải thích','Fraction of variation explained'))}${kpi(t('Mẫu hồi quy','Regression sample'),String(model.n),t('Tối thiểu 30 quan sát hợp lệ','Minimum 30 valid observations'))}</div>${researchCommentary(pear,spear,model,sector,lagResults)}<div class="grid">${panel(sector?t('Dòng tiền và lợi suất ngành','Foreign flow vs. sector return'):t('Dòng tiền và lợi suất cổ phiếu','Foreign flow vs. stock return'),`${esc(sector?state.researchSector:state.stock)} · ${t('Lợi suất trục Y · đường OLS tham khảo','Return on Y axis · reference OLS line')}`,scatterChart(pairs),'chart-panel')}${panel(t('Tương quan theo độ trễ','Correlation by lag'),t('Cùng biến dòng tiền đang chọn','Using the selected flow variable'),`<div class="table-wrap"><table><thead><tr><th>${t('Độ trễ','Lag')}</th><th>Pearson</th><th>Spearman</th><th>N</th></tr></thead><tbody>${lagResults.map(({lag:l,pearson:a,spearman:b})=>{return `<tr><td>t${l?'−'+l:''} → t</td><td class="${sign(a.r)}">${fmt(a.r,3)}</td><td>${fmt(b.r,3)}</td><td>${a.n}</td></tr>`;}).join('')}</tbody></table></div><div class="mini-note">${t('Độ trễ tính theo phiên có dữ liệu thị trường, không phải ngày lịch. Tương quan không chứng minh nhân quả.','Lags follow observed market sessions, not calendar days. Correlation does not establish causality.')}</div>`)}</div>`+panel(t('Kết quả hồi quy OLS','OLS regression results'),t('Sai số chuẩn Newey–West HAC · Bartlett · bandwidth 3 · khoảng tin cậy 95%','Newey–West HAC standard errors · Bartlett · bandwidth 3 · 95% confidence intervals'),`<div class="model">${state.model==='simple'?'Return(t) = α + β × '+(state.variable==='net'?'NetForeignValue':'ForeignIntensity')+`(t${state.lag?'−'+state.lag:''}) + ε(t)`:'Return(t) = α + β₀ FI(t) + β₁ FI(t−1) + β₃ FI(t−3) + γ Return(t−1) + δ MarketReturn(t) + ε(t)'}</div>${model.error?empty(t('Chưa thể ước lượng mô hình','Model cannot be estimated'),model.error==='insufficient'?t('Cần ít nhất 30 hàng đầy đủ; kiểm tra lịch sử, sự kiện doanh nghiệp và dữ liệu chỉ số.','At least 30 complete rows are required; check history, corporate actions and index data.'):t('Biến không có độ biến thiên hoặc ma trận suy biến. Hãy đổi biến hoặc khoảng ngày.','Constant variables or singular design matrix. Change the variable or date range.')):`<div class="table-wrap"><table><thead><tr><th>${t('Biến','Variable')}</th><th>β</th><th>SE (HAC)</th><th>p-value</th><th>95% CI</th></tr></thead><tbody>${model.coefficients.map(c=>`<tr><td>${esc(c.name)}</td><td>${fmt(c.b,6)}</td><td>${fmt(c.se,6)}</td><td>${fmt(c.p,4)}</td><td>[${fmt(c.lo,6)}; ${fmt(c.hi,6)}]</td></tr>`).join('')}</tbody></table></div><div class="explain">${t('Lợi suất ở dạng thập phân. Hệ số β thể hiện thay đổi lợi suất gắn với một đơn vị biến giải thích, khi giữ các biến khác cố định. Đây là quan hệ thống kê trong mẫu, chưa phải bằng chứng dự báo hay nhân quả.','Returns are fractions. β describes the return change associated with one unit of a predictor, holding other variables constant. This is an in-sample statistical association, not evidence of forecasting ability or causality.')}</div>`}`,'full')+(sector?'':panel(t('So sánh giữa các sàn','Cross-exchange comparison'),t('Hai cách tổng hợp độc lập · dùng giá trị ròng cùng phiên','Two distinct aggregation methods · same-session net value'),`<div class="table-wrap"><table><thead><tr><th>${t('Sàn','Exchange')}</th><th>${t('Số mã có r hợp lệ','Stocks with valid r')}</th><th>${t('Trung vị r từng mã','Median stock r')}</th><th>${t('r dòng tiền tổng / chỉ số','Aggregate flow / index r')}</th><th>N (${t('phiên đủ mã','complete sessions')})</th></tr></thead><tbody>${exchanges.map(e=>`<tr><td>${e.board}</td><td>${e.individual.length}</td><td>${fmt(e.median,3)}</td><td>${fmt(e.aggregate.r,3)}</td><td>${e.aggregate.n}</td></tr>`).join('')}</tbody></table></div><p class="scope-note">${t('Dòng tiền tổng hợp chỉ dùng phiên có dữ liệu của toàn bộ tập mã đang lọc trên sàn. Chỉ số đối chiếu: VNINDEX, HNXINDEX, UPCOMINDEX. Không gộp các mã thành một hồi quy chung.','Aggregate flows use only sessions with all stocks in the filtered exchange universe. Benchmarks: VNINDEX, HNXINDEX, UPCOMINDEX. Stocks are not pooled into a single regression.')}</p>`,'full'));}
const reasons=()=>({no_previous:t('Chưa có phiên trước','No previous session'),actions_unchecked:t('Chưa kiểm tra sự kiện doanh nghiệp','Corporate actions unchecked'),corporate_event:t('Phiên có sự kiện doanh nghiệp','Corporate action session'),no_trade:t('Không có giao dịch tại một trong hai phiên','No trading in current or previous session'),gap:t('Thiếu phiên giữa hai bản ghi','Missing intervening session'),bad_price:t('Giá không hợp lệ','Invalid price'),bad_data:t('Giá nguồn có cờ chất lượng ở một trong hai phiên','Source prices flagged in current or previous session')});
function quality(){const rows=filtered(),run=dataset.meta.run||{},counts={};rows.forEach(r=>{if(r.reason)counts[r.reason]=(counts[r.reason]||0)+1;});const observed=prepared.sessions.filter(d=>d>=state.from&&d<=state.to).length*universe().length,missing=Math.max(0,observed-rows.length);return `<div class="kpis">${kpi(t('Số mã trong danh mục','Universe size'),String(dataset.securities.length),t('Danh mục hiện tại; có thể có thiên lệch sống sót','Current universe; survivorship bias possible'))}${kpi(t('Bản ghi đang chọn','Selected observations'),fmt(rows.length,0),t('Khóa duy nhất: mã + ngày','Unique key: symbol + date'))}${kpi(t('Lợi suất bị loại','Excluded returns'),fmt(rows.filter(r=>!valid(r.return)).length,0),t('Dữ liệu gốc vẫn được giữ','Raw observations are preserved'))}${kpi(t('Ô mã–phiên chưa có','Missing stock-session cells'),fmt(missing,0),t('Ước tính theo phiên hiện có; không đồng nghĩa API lỗi','Observed-session grid estimate; not necessarily API errors'))}</div><div class="grid">${panel(t('Trạng thái nguồn dữ liệu','Data source status'),t('Thông tin xuất bản và lần thu thập gần nhất','Publication and latest collection run'),`<div class="status-row"><span>${t('Nguồn','Source')}</span><b>${esc(dataset.meta.source)}</b></div><div class="status-row"><span>${t('Ngày dữ liệu gần nhất','Latest observation')}</span><b>${dateLabel(prepared.sessions.at(-1))}</b></div><div class="status-row"><span>${t('Thời điểm xuất dữ liệu','Exported at')}</span><b>${dataset.meta.generated_at?esc(new Date(dataset.meta.generated_at).toLocaleString(state.lang==='vi'?'vi-VN':'en-GB')):t('Chưa chạy bộ thu thập','Collector not run')}</b></div><div class="status-row"><span>${t('Đã tải / yêu cầu (lần chạy)','Successful / requested (run)')}</span><b>${run.successful??0} / ${run.requested??0}</b></div><div class="status-row"><span>${t('Sàn lấy danh sách thành công','Universe fetch succeeded')}</span><b>${esc((run.boards_ok||[]).join(', ')||'—')}</b></div><div class="status-row"><span>${t('Phạm vi khớp lệnh đã xác minh','Matching trading scope verified')}</span><b>${dataset.meta.flow_scope_verified?t('Có','Yes'):t('Chưa · khóa chỉ số tỷ lệ','No · intensity disabled')}</b></div><div class="status-row"><span>${t('Lỗi truy xuất (lần chạy)','Fetch errors (run)')}</span><b>${(run.errors||[]).length}</b></div><div class="status-row"><span>${t('Mã trả dữ liệu rỗng','Symbols with empty response')}</span><b>${(run.empty||[]).length}</b></div><div class="status-row"><span>${t('Cửa sổ sự kiện lỗi','Failed action windows')}</span><b>${(run.actions_failed_windows||[]).length}</b></div><div class="status-row"><span>${t('Lỗi lấy chỉ số','Index fetch errors')}</span><b>${(run.index_errors||[]).length}</b></div>`)}${panel(t('Lý do loại khỏi lợi suất','Return exclusion reasons'),t('Chỉ loại phép tính liên quan, không xóa dữ liệu gốc','Only affected calculations are excluded; raw rows remain'),Object.entries(counts).length?Object.entries(counts).map(([k,v])=>`<div class="status-row"><span>${reasons()[k]}</span><b>${v}</b></div>`).join(''):empty(t('Không có hàng bị loại','No excluded observations'),t('Trong phạm vi đang chọn','Within the selected range'))) }</div>`+panel(t('Chi tiết lỗi thu thập','Collection error details'),t('Chỉ lưu mã lỗi và đối tượng; không lưu thông tin xác thực','Only error types and targets are retained; no credentials'),`<div class="table-wrap"><table><thead><tr><th>${t('Đối tượng','Target')}</th><th>${t('Khoảng ngày','Date range')}</th><th>${t('Loại lỗi','Error type')}</th></tr></thead><tbody>${[...(run.errors||[]),...(run.actions_failed_windows||[]),...(run.index_errors||[])].slice(0,50).map(e=>`<tr><td>${esc(e.symbol||e.board||'Corporate actions')}</td><td>${esc(e.day||[e.from,e.to].filter(Boolean).join(' → '))}</td><td>${esc(e.type)}</td></tr>`).join('')||`<tr><td colspan="3">${t('Không có lỗi được ghi nhận trong lần chạy này.','No errors recorded in this run.')}</td></tr>`}</tbody></table></div>`,'full')+panel(t('Dữ liệu gốc và dấu kiểm tra','Raw observations and quality flags'),t('Hiển thị 50 bản ghi đầu · Xuất CSV để tải toàn bộ phạm vi chọn','First 50 observations · Export CSV for the full selected range'),`<div class="table-wrap"><table><thead><tr><th>${t('Mã','Stock')}</th><th>${t('Ngày','Date')}</th><th>${t('Giá đóng cửa','Close')}</th><th>${t('NN mua (CP)','Foreign buy (shares)')}</th><th>${t('NN bán (CP)','Foreign sell (shares)')}</th><th>${t('Lý do loại lợi suất','Return exclusion')}</th></tr></thead><tbody>${rows.slice(0,50).map(r=>`<tr><td>${esc(r.symbol)}</td><td>${dateLabel(r.trading_date)}</td><td>${fmt(r.close_price,0)}</td><td>${fmt(r.total_foreign_buy,0)}</td><td>${fmt(r.total_foreign_sell,0)}</td><td>${r.reason?reasons()[r.reason]:t('Hợp lệ','Valid')}</td></tr>`).join('')}</tbody></table></div>`,'full')+qualityFlags(rows)+panel(t('Nạp tệp dữ liệu để kiểm tra','Inspect a dataset file'),t('Tệp chỉ được đọc trong trình duyệt; không gửi lên máy chủ. Định dạng giống dist/data.json.','Files are read locally in your browser, never uploaded. Same schema as dist/data.json.'),`<label class="tool">${t('Chọn tệp JSON','Choose JSON file')} <input type="file" id="import-data" accept="application/json,.json"></label><p class="scope-note">${t('Để cập nhật đường dẫn công khai, chạy bộ thu thập rồi triển khai lại. Nạp tệp ở đây chỉ thay đổi phiên xem của bạn.','To update the public URL, run the collector and redeploy. Importing here affects only your current browser session.')}</p>`,'full');}
function methodology(){return panel(t('Đọc kết quả đúng cách','Reading the results'),t('Minh bạch về công thức, phạm vi và giới hạn','Transparent formulas, scope and limitations'),`<div class="prose"><h3>${t('1. Dữ liệu và phạm vi','1. Data and universe')}</h3><p>${t('Nguồn chính: SSI FastConnect API V3. Bộ thu thập lấy danh sách ba sàn, chỉ giữ stock_type = Stock, lưu theo mã và ngày trong SQLite. Danh mục lấy tại thời điểm thu thập; mã đã hủy niêm yết có thể bị bỏ sót. Giao diện chỉ tổng hợp dữ liệu đã tải, không mặc định đại diện toàn thị trường.','Primary source: SSI FastConnect API V3. The collector retrieves all three exchange universes, keeps stock_type = Stock, and stores unique symbol/date rows in SQLite. The universe is current at collection time; delisted stocks may be omitted. Totals cover downloaded observations and are not automatically market-wide.')}</p><h3>${t('2. Công thức','2. Formulas')}</h3><div class="model">NetForeignValue = ForeignBuyValue − ForeignSellValue<br>NetForeignVolume = ForeignBuyVolume − ForeignSellVolume<br>ForeignIntensity = NetForeignValue / TotalMatchValue<br>Return(t) = Close(t) / Close(t−1) − 1<br>Volatility20(t) = sample SD(Return(t−19), …, Return(t))</div><p>${t('Tỷ lệ dòng tiền chỉ tính khi mẫu số dương và đã xác minh phạm vi mua/bán nước ngoài tương thích với thanh khoản khớp lệnh. Giá gốc không được tự coi là giá điều chỉnh. Phiên có sự kiện doanh nghiệp bị loại khỏi lợi suất; khi chưa kiểm tra được sự kiện, lợi suất liên quan cũng bị khóa. Không tự suy đoán hệ số điều chỉnh từ tỷ lệ sự kiện dạng chữ.','Intensity requires a positive denominator and confirmation that foreign values and matched liquidity share the same trading scope. Raw prices are not assumed adjusted. Corporate-action sessions are excluded from returns; unchecked sessions are also excluded. Adjustment factors are never guessed from text event ratios.')}</p><p>${t('Biến động 20 phiên cần đủ 20 lợi suất hợp lệ liên tục và không thường niên hóa. Ngày bắt đầu phân tích vẫn có thể dùng phiên trước đó đã lưu để tính lợi suất; độ trễ cũng lấy từ lịch sử trước khoảng chọn. Giá so sánh được chuẩn hóa theo giá gốc, nên sự kiện doanh nghiệp có thể gây bước nhảy.','20-session volatility requires 20 consecutive valid returns and is not annualized. Returns and lags may use stored observations before the selected start date. Price comparisons rebase raw closes, so corporate actions can create jumps.')}</p><h3>${t('3. Tương quan và độ trễ','3. Correlation and lags')}</h3><p>${t('Pearson đo liên hệ tuyến tính; Spearman dùng thứ hạng trung bình cho giá trị bằng nhau. Cần tối thiểu 3 cặp, hai biến có độ biến thiên. p-value Pearson dùng phân phối t; Spearman dùng xấp xỉ t, cần thận trọng với mẫu nhỏ. Lịch phiên được suy ra từ các ngày có bản ghi trong dữ liệu; nếu toàn bộ nguồn thiếu một ngày, hệ thống chưa phát hiện được ngày đó.','Pearson measures linear association; Spearman uses average ranks for ties. At least 3 pairs and nonconstant variables are required. Pearson p-values use Student’s t; Spearman uses a t approximation, especially limited in small samples. Sessions are inferred from dates present in the dataset; a missing date across the entire source cannot be detected.')}</p><p>${t('Các p-value tương quan là danh nghĩa, chưa điều chỉnh tự tương quan hay kiểm định nhiều lần. Khi rà soát nhiều mã, không dùng riêng ngưỡng p < 0,05 để kết luận có tín hiệu đầu tư.','Correlation p-values are nominal and are not adjusted for serial correlation or multiple testing. When screening many stocks, p < 0.05 alone does not establish an investment signal.')}</p><h3>${t('4. Hồi quy','4. Regression')}</h3><p>${t('OLS dùng chuỗi theo ngày của một cổ phiếu hoặc một ngành, tối thiểu 30 quan sát đầy đủ. Mô hình đơn biến theo biến và độ trễ đang chọn. Mô hình kiểm soát dùng tỷ lệ dòng tiền cùng phiên, trễ 1 và 3 phiên, lợi suất phiên trước và lợi suất chỉ số tham chiếu. Cấp cổ phiếu dùng chỉ số cùng sàn. Cấp ngành dùng VNINDEX. Sai số chuẩn Newey–West HAC, trọng số Bartlett, bandwidth 3, hiệu chỉnh n/(n−k); p-value và khoảng tin cậy dùng xấp xỉ t với n−k bậc tự do.','OLS uses a daily series for one stock or one sector with at least 30 complete observations. Simple OLS follows the selected variable and lag. The controlled model includes intensity at lags 0, 1 and 3, the prior return, and a benchmark return. Stock analysis uses its exchange index. Sector analysis uses VNINDEX. Standard errors use Newey–West HAC, Bartlett weights, bandwidth 3, and n/(n−k) correction. P-values and intervals use a t approximation with n−k degrees of freedom.')}</p><p>${t('Phân tích ngành cộng dòng tiền và lấy lợi suất đồng trọng số của cùng nhóm mã đủ dữ liệu trong mỗi phiên. Mặc định dùng phiên đủ toàn bộ ngành. Khi hạ ngưỡng độ phủ, mỗi phiên có thể dùng nhóm mã khác nhau. Hệ số và R² mô tả quan hệ trong mẫu; chưa có kiểm định ngoài mẫu và không khẳng định nhân quả.','Sector analysis sums flows and takes the equal-weighted return of the same stocks with valid data in each session. The default requires all constituents. At lower coverage thresholds, the set of stocks can vary by session. Coefficients and R² describe in-sample relationships; there is no out-of-sample validation or causal identification.')}</p><h3>${t('5. So sánh sàn và dữ liệu thiếu','5. Exchanges and missing data')}</h3><p>${t('Website báo cáo trung vị tương quan từng mã và tương quan dòng tiền tổng với chỉ số theo hai cách riêng biệt. Tổng dòng tiền chỉ được ghép với chỉ số khi phiên đó có đầy đủ mã trong tập đang lọc. Chỉ số có thể chưa được SSI hỗ trợ qua cùng endpoint; khi truy vấn lỗi, website hiển thị thiếu dữ liệu thay vì thay bằng lợi suất một cổ phiếu. Không có dữ liệu không được coi là mua/bán bằng 0.','The website separately reports the median stock correlation and aggregate flow/index correlation. Aggregate flow is paired only for sessions containing the full filtered universe. If the index endpoint is unsupported or errors, results remain unavailable rather than substituting a stock return. Missing data is never interpreted as zero trading.')}</p><h3>${t('6. Vận hành','6. Operation')}</h3><p>${t('Website đọc ảnh chụp dữ liệu đã xuất, không gọi SSI bằng khóa trong trình duyệt. Chạy collector/sync.py để lấy dữ liệu; triển khai lại dist để cập nhật bản công khai. Không có dịch vụ lập lịch được bật sẵn. Dữ liệu mô phỏng chỉ phục vụ kiểm tra giao diện, có nhãn riêng và không trộn với dữ liệu SSI.','The website reads an exported snapshot; SSI credentials are never sent to the browser. Run collector/sync.py to collect data, then redeploy dist to update the public version. No scheduler is enabled by default. Synthetic fixtures are explicitly labeled and never mixed with SSI observations.')}</p><p><strong>${t('Sản phẩm phục vụ nghiên cứu, không cung cấp khuyến nghị mua/bán.','This product supports research and does not provide trading recommendations.')}</strong></p><p><a href="https://developers.ssi.com.vn/en/docs/sdk/python/service-classes" target="_blank" rel="noopener">SSI SDK · ${t('Tài liệu chính thức','Official documentation')} ↗</a></p></div>`,'full');}
const descriptions=()=>({overview:t('Theo dõi giao dịch nước ngoài. Hiểu rõ hơn chuyển động thị trường.','Track foreign investor activity. Understand the market’s movement.'),ranking:t('Khám phá cổ phiếu dẫn đầu dòng tiền khối ngoại.','Explore the stocks leading foreign investor flows.'),stock:t('Giá, dòng tiền và rủi ro trong một góc nhìn.','Price, foreign flows and risk in a single view.'),compare:t('Đặt các cổ phiếu cạnh nhau để nhìn rõ sự khác biệt.','Put stocks side by side to see what differs.'),research:t('Kiểm tra mối liên hệ bằng dữ liệu, không bằng giả định.','Test relationships with evidence, not assumptions.'),quality:t('Biết dữ liệu đến từ đâu, thiếu gì và được xử lý ra sao.','Know where the data comes from, what is missing, and how it is handled.'),method:t('Cơ sở để đọc, kiểm chứng và diễn giải kết quả.','A basis for reading, validating and interpreting the results.')});

function brand() {
  return `<span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i></span><span>Foreign Flow <strong>Lab</strong></span>`;
}

function flowPreview() {
  const sessions = new Set(prepared.sessions.slice(-24));
  const days = daily(prepared.rows.filter(row => sessions.has(row.trading_date)));
  const observed = days.filter(day => valid(day.net));
  const latest = observed.at(-1);
  const scale = Math.max(1, ...observed.map(day => Math.abs(day.net)));

  return `<div class="hero-visual" data-moment="market-flow">
    <div class="market-frame">
      <div class="market-frame-top">
        <h2>${t('Dòng tiền ròng theo phiên', 'Daily net foreign flow')}</h2>
        <span>${unit()}</span>
      </div>
      <div class="market-reading"><strong>${latest && latest.net > 0 ? '+' : ''}${bn(latest?.net)}</strong>
        <span>${latest ? dateLabel(latest.date) : '—'}</span>
      </div>
      ${latest ? `<div class="market-bars" role="img" aria-label="${t('Giá trị mua và bán ròng trong các phiên gần đây', 'Net foreign flows across recent sessions')}">
        ${days.map(day => valid(day.net) ? `<span class="market-bar ${day.net < 0 ? 'outflow' : 'inflow'}" style="--bar-height:${day.net === 0 ? 0 : Math.max(2, Math.abs(day.net) / scale * 47)}%" title="${dateLabel(day.date)} · ${bn(day.net)} ${unit()}"></span>` : '<span class="market-bar"></span>').join('')}
      </div>
      <div class="market-range"><span>${dateLabel(days[0].date)}</span><span>${dateLabel(days.at(-1).date)}</span></div>`
      : `<p class="market-empty">${t('Chưa có dữ liệu dòng tiền', 'No foreign flow data yet')}</p>`}
    </div>
  </div>`;
}

function overviewHero() {
  const mode = dataset.meta.mode;
  const source = mode === 'demo' ? t('Dữ liệu mô phỏng', 'Synthetic data') : t('Dữ liệu lịch sử · SSI FastConnect', 'Historical data · SSI FastConnect');
  return `<section class="overview-hero" aria-labelledby="overview-title">
    <div class="hero-copy">
      <p class="hero-source">${source}</p>
      <h1 id="overview-title">${t('Dòng tiền khối ngoại<br><span>tại Việt Nam</span>', 'Foreign investor flows<br><span>in Vietnam</span>')}</h1>
      <p class="hero-description">${t('Theo dõi mua bán ròng, so sánh cổ phiếu và phân tích mối liên hệ giữa dòng tiền với lợi suất.', 'Track net buying and selling, compare stocks, and study how foreign flows relate to returns.')}</p>
      <div class="hero-actions">
        <a class="primary" href="#workspace">${t('Khám phá dòng tiền', 'Explore market flows')}</a>
        <a class="hero-live" href="live.html">${t('Xem thị trường trực tiếp', 'View live market')}</a>
      </div>
      <dl class="hero-stats">
        <div><dt>${t('Ngày mới nhất', 'Latest date')}</dt><dd>${dateLabel(prepared.sessions.at(-1))}</dd></div>
        <div><dt>${t('Mã trong danh mục', 'Stocks in universe')}</dt><dd>${fmt(dataset.securities.length, 0)}</dd></div>
        <div><dt>${t('Phiên đã lưu', 'Saved sessions')}</dt><dd>${fmt(prepared.sessions.length, 0)}</dd></div>
      </dl>
    </div>
    ${flowPreview()}
  </section>`;
}

function dataNotice(mode) {
  if (mode === 'demo') return `<div class="notice demo"><span><b>${t('DỮ LIỆU MÔ PHỎNG', 'SYNTHETIC DATA')}</b> · ${t('Chỉ để thử giao diện và phép tính. Không phải số liệu thị trường, không dùng làm kết quả nghiên cứu.', 'For interface and calculation checks only. Not market observations or research findings.')}</span></div>`;
  if (mode === 'sample') return `<div class="notice"><span><b>${t('Bản ghi SSI do bạn cung cấp', 'User-supplied SSI observation')}</b> · ${t('1 mã, 1 phiên. Chưa thu thập toàn thị trường hoặc đủ lịch sử để phân tích.', '1 stock, 1 session. Market-wide history has not been collected.')}</span><button data-nav="quality">${t('Kiểm tra dữ liệu', 'Inspect data')}</button></div>`;
  return `<div class="notice snapshot"><span>${t('Ảnh chụp dữ liệu SSI', 'SSI data snapshot')} · ${t('Ngày mới nhất', 'Latest date')} <b>${dateLabel(prepared.sessions.at(-1))}</b></span><button data-nav="quality">${t('Kiểm tra độ phủ', 'Inspect coverage')}</button></div>`;
}

function render() {
  document.documentElement.lang = state.lang;
  document.body.classList.toggle('dark', state.dark);
  const title = nav().find(([key]) => key === state.page)?.[1];
  const mode = dataset.meta.mode;
  const isOverview = state.page === 'overview';
  const view = {overview, ranking, stock, compare, research, quality, method: methodology}[state.page];
  const invalidRange = state.from && state.to && state.from > state.to;

  $('#app').innerHTML = `<div class="layout">
    <a class="skip-link" href="#workspace">${t('Đến nội dung chính', 'Skip to main content')}</a>
    <header class="topbar">
      <div class="header-row">
        <button class="brand" data-nav="overview">${brand()}</button>
        <div class="tools">
          <button id="lang" class="tool" aria-label="${t('Switch to English', 'Chuyển sang tiếng Việt')}">${state.lang === 'vi' ? 'EN' : 'VI'}</button>
          <button id="theme" class="tool theme-tool" aria-label="${t('Đổi giao diện sáng tối', 'Toggle light and dark theme')}" aria-pressed="${state.dark}">${state.dark ? '☀' : '☾'}</button>
          <a class="tool live-link" href="live.html">${t('Trực tiếp', 'Live')}</a>
          <button id="mobile-menu" class="mobile-menu" aria-label="${t('Menu phân tích', 'Analysis menu')}" aria-controls="main-nav" aria-expanded="${state.mobile}">${state.mobile ? '×' : '☰'}</button>
        </div>
      </div>
      <nav id="main-nav" class="nav ${state.mobile ? 'open' : ''}" aria-label="${t('Các mục phân tích', 'Analysis views')}">
        ${nav().map(([key, name]) => `<button data-nav="${key}" ${state.page === key ? 'aria-current="page"' : ''}>${icon(key)}${name}</button>`).join('')}
        <a class="mobile-live-link" href="live.html">${t('Thị trường trực tiếp', 'Live market')}</a>
      </nav>
    </header>
    <main class="main">
      ${isOverview ? overviewHero() : ''}
      <div class="content" id="workspace" tabindex="-1">
        <div class="heading">
          <div><${isOverview ? 'h2' : 'h1'} class="workspace-title" tabindex="-1">${title}</${isOverview ? 'h2' : 'h1'}>
          <div class="subtitle">${descriptions()[state.page]}</div></div>
          <div class="workspace-actions">
            <button id="demo" class="tool">${mode === 'demo' ? t('Về dữ liệu SSI', 'Back to SSI') : t('Thử dữ liệu mô phỏng', 'Try synthetic data')}</button>
            <button id="export" class="primary">${t('Xuất CSV', 'Export CSV')}</button>
          </div>
        </div>
        ${dataNotice(mode)}
        ${state.page === 'method' ? '' : filters(state.page === 'research' && state.researchScope === 'sector')}
        ${invalidRange ? `<div class="error">${t('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.', 'Start date must be on or before end date.')}</div>` : view()}
      </div>
    </main>
    <footer class="footer"><span>© 2026 Foreign Flow Lab · ${t('Nghiên cứu thị trường chứng khoán Việt Nam', 'Vietnam equity market research')}</span><span>${t('Tương quan không chứng minh nhân quả · Không phải khuyến nghị đầu tư', 'Correlation does not imply causation · Not investment advice')}</span></footer>
  </div>`;
  bind();
}

function exportCSV(){
  const sector=state.page==='research'&&state.researchScope==='sector';
  const stock=state.page==='research'&&!sector;
  const rows=sector?sectorSelection().rows.filter(inRange).map(row=>({...row,sector:state.researchSector,minimum_coverage:state.sectorCoverage})):stock?stockRows():filtered();
  const keys=sector
    ? ['sector','trading_date','member_count','eligible_count','coverage','minimum_coverage','included','net','return','intensity']
    : ['symbol','board','trading_date','close_price','total_match','total_match_value','total_foreign_buy','total_foreign_sell','total_foreign_buy_value','total_foreign_sell_value','net','netVolume','intensity','return','volatility','reason','data_quality_issues'];
  const cell=value=>{
    let escaped=String(value??'');
    if(/^[=+@\-]/.test(escaped)&&!valid(value))escaped="'"+escaped;
    return '"'+escaped.replaceAll('"','""')+'"';
  };
  const text='\ufeff'+[keys.join(','),...rows.map(row=>keys.map(key=>cell(row[key])).join(','))].join('\r\n');
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}));
  const scope=sector?'sector-':stock?'stock-':'';
  link.download=`${dataset.meta.mode==='demo'?'SYNTHETIC-':''}foreign-flow-${scope}${state.from}-${state.to}.csv`;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),500);
}
function setMobileMenu(open) {
  state.mobile = open;
  const button = $('#mobile-menu');
  button.setAttribute('aria-expanded', String(open));
  button.textContent = open ? '×' : '☰';
  $('#main-nav').classList.toggle('open', open);
}

function bind(){
  document.querySelectorAll('[data-nav]').forEach(button => {
    button.onclick = () => {
      state.page = button.dataset.nav;
      state.tablePage = 0;
      state.mobile = false;
      render();
      window.scrollTo({top: 0});
      $(state.page === 'overview' ? '.brand' : '.workspace-title')?.focus({preventScroll: true});
    };
  });
  for(const [id,key] of [['research-scope','researchScope'],['research-sector','researchSector'],['sector-coverage','sectorCoverage']]){
    const input=$('#'+id);
    if(input)input.onchange=event=>{state[key]=id==='sector-coverage'?Number(event.target.value):event.target.value;render();$('#'+id)?.focus();};
  }
if($('#compare-picker'))$('#compare-picker').ontoggle=e=>{state.compareExpanded=e.target.open;};$('#lang').onclick=()=>{state.lang=state.lang==='vi'?'en':'vi';localStorage.setItem('ff-lang',state.lang);render();};$('#theme').onclick=()=>{state.dark=!state.dark;localStorage.setItem('ff-dark',String(state.dark));render();};$('#demo').onclick=()=>{setData(dataset.meta.mode==='demo'?real:makeDemo());render();};$('#mobile-menu').onclick=()=>setMobileMenu(!state.mobile);$('#main-nav').onkeydown=event=>{if(event.key==='Escape'){setMobileMenu(false);$('#mobile-menu').focus();}};$('#export').onclick=exportCSV;for(const key of ['from','to','board','sector'])if($('#'+key))$('#'+key).onchange=e=>{state[key]=e.target.value;if(key==='board')state.sector='ALL';state.tablePage=0;render();};if($('#query'))$('#query').onchange=e=>{state.query=e.target.value;state.tablePage=0;render();};if($('#reset'))$('#reset').onclick=()=>{state.board='ALL';state.sector='ALL';state.query='';state.from=prepared.sessions[0]||'';state.to=prepared.sessions.at(-1)||'';render();};document.querySelectorAll('[data-stock]').forEach(b=>b.onclick=()=>{state.stock=b.dataset.stock;state.page='stock';render();window.scrollTo({top:0});});document.querySelectorAll('[data-sort]').forEach(b=>b.onclick=()=>{const key=b.dataset.sort;state.desc=state.sort===key?!state.desc:true;state.sort=key;state.tablePage=0;render();});if($('#prev-page'))$('#prev-page').onclick=()=>{state.tablePage--;render();};if($('#next-page'))$('#next-page').onclick=()=>{state.tablePage++;render();};if($('#stock-select'))$('#stock-select').onchange=e=>{state.stock=e.target.value;render();};document.querySelectorAll('[data-compare]').forEach(b=>b.onclick=()=>{const s=b.dataset.compare;state.compare=state.compare.includes(s)?state.compare.filter(x=>x!==s):[...state.compare,s].slice(0,6);render();});for(const k of ['variable','lag','model'])if($('#'+k))$('#'+k).onchange=e=>{state[k]=k==='lag'?Number(e.target.value):e.target.value;render();};if($('#import-data'))$('#import-data').onchange=async e=>{try{const text=await e.target.files[0].text(),data=JSON.parse(text);if(!data.meta||!Array.isArray(data.rows)||!Array.isArray(data.securities)||!Array.isArray(data.indices)||data.rows.some(r=>!r.symbol||!/^\d{4}-\d{2}-\d{2}$/.test(r.trading_date)))throw Error('schema');importedData=true;real=data;setData(data);render();}catch{alert(t('Tệp JSON không hợp lệ. Dùng định dạng dist/data.json.','Invalid JSON dataset. Use the dist/data.json schema.'));}};bindChartTooltips();}
function revision(response){return response.headers.get('etag')||[response.headers.get('last-modified'),response.headers.get('content-length')].filter(Boolean).join(':')||null;}
try{const response=await fetch('./data.json',{cache:'no-store'});if(!response.ok)throw Error(response.status);snapshotRevision=revision(response);real=await response.json();setData(real);render();}catch(e){$('#app').innerHTML=`<div class="loading-error"><h1>Foreign Flow Lab</h1><p>Không tải được data.json / Could not load data.json.</p><p>Chạy website bằng start.bat hoặc python -m http.server 3000 --directory dist.</p></div>`;console.error('Dataset load failed',e);}

async function refreshData(){
    if(refreshing||importedData||!real||document.hidden||dataset.meta.mode==='demo')return;
    const requestedDataset=dataset;
    refreshing=true;
    try{
        const head=await fetch('./data.json',{method:'HEAD',cache:'no-store'});
        const currentRevision=head.ok?revision(head):null;
        if(currentRevision&&currentRevision===snapshotRevision)return;
        const response=await fetch('./data.json',{cache:'no-store'});
        if(!response.ok)throw Error(response.status);
        const next=await response.json();
        if(importedData||dataset!==requestedDataset)return;
        if(!next.meta||!Array.isArray(next.rows)||!next.rows.length||!Array.isArray(next.securities)||!Array.isArray(next.indices))throw Error('schema');
        if(next.meta.generated_at===real.meta.generated_at){snapshotRevision=revision(response);return;}
        const updated=prepare(next);
        refreshRange(state,prepared.sessions,updated.sessions);
        snapshotRevision=revision(response);
        real=dataset=next;prepared=updated;
        if(!prepared.groups[state.stock])state.stock=Object.keys(prepared.groups)[0]||'';
        state.compare=state.compare.filter(s=>prepared.groups[s]);
        render();
    }catch(error){console.warn('Dataset refresh failed; keeping current prices',error);}
    finally{refreshing=false;}
}
setInterval(refreshData,60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshData();});
window.addEventListener('online',refreshData);
