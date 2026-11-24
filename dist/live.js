import {fetchLiveSnapshot} from './live-connection.js';
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const numberFormats=Object.fromEntries([0,2,3].map(d=>[d,new Intl.NumberFormat('vi-VN',{maximumFractionDigits:d})]));
const timeFormat=new Intl.DateTimeFormat('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit',second:'2-digit'});
const fmt=(v,d=0)=>Number.isFinite(v)?numberFormats[d].format(v):'—';
const money=v=>typeof v==='number'?fmt(v/1e9,3):'—';
const clock=v=>{const ms=Date.parse(v);return Number.isFinite(ms)?timeFormat.format(ms):'—';};
let snapshot=null,page=0,timer,controller,pollSequence=0,selectedSymbol='';
const size=50;
document.body.classList.toggle('dark',localStorage.getItem('ff-dark')==='true');
$('#live-theme').onclick=()=>{document.body.classList.toggle('dark');localStorage.setItem('ff-dark',document.body.classList.contains('dark'));};
function updateMarkup(selector, html){
  const container=$(selector);
  if(container.renderedMarkup===html)return;
  const focused=document.activeElement;
  const restore=focused?.dataset?.symbol&&container.contains(focused)?focused.dataset.symbol:null;
  container.innerHTML=html;
  container.renderedMarkup=html;
  if(restore){
    [...container.querySelectorAll('[data-symbol]')].find(button=>button.dataset.symbol===restore)?.focus({preventScroll:true});
  }
}

function renderRows(){
  if(!snapshot)return;
  const query=$('#live-query').value.trim().toUpperCase(),board=$('#live-board').value;
  const rows=snapshot.rows.filter(r=>(board==='ALL'||r.board===board)&&(!query||`${r.symbol} ${r.name}`.toUpperCase().includes(query)));
  const pages=Math.max(1,Math.ceil(rows.length/size));page=Math.min(page,pages-1);
  const stale=v=>v&&Date.now()-Date.parse(v)>60000?'stale':'';
  updateMarkup('#live-rows',rows.slice(page*size,(page+1)*size).map(r=>`<tr><td><button type="button" class="live-symbol" data-symbol="${esc(r.symbol)}" aria-pressed="${r.symbol===selectedSymbol}">${esc(r.symbol)}</button></td><td>${esc(r.board)}</td><td class="${stale(r.trade_received_at)}">${fmt(r.price)}</td><td>${fmt(r.total_volume)}</td><td>${money(r.buy_value)}</td><td>${money(r.sell_value)}</td><td class="${r.net_value>0?'positive':r.net_value<0?'negative':''}">${money(r.net_value)}</td><td class="${stale(r.trade_received_at)}" title="${esc(r.trade_source_time)}">${clock(r.trade_received_at)}</td><td class="${stale(r.room_received_at)}" title="${esc(r.room_source_time)}">${clock(r.room_received_at)}</td></tr>`).join('')||'<tr><td colspan="9">Chưa có bản tin phù hợp.</td></tr>');
  $('#match-count').textContent=`${rows.length} mã đã nhận dữ liệu phù hợp`;
  $('#live-page').textContent=`${page+1} / ${pages}`;$('#live-prev').disabled=page===0;$('#live-next').disabled=page>=pages-1;
}
function renderActivity(){
  const active=snapshot.active??[];
  const max=active[0]?.total_volume||1;
  $('#active-empty').hidden=active.length>0;
  updateMarkup('#live-active',active.map(row=>`<li><button type="button" class="activity-bar" data-symbol="${esc(row.symbol)}" aria-pressed="${row.symbol===selectedSymbol}"><span class="activity-symbol"><b>${esc(row.symbol)}</b><small>${esc(row.board)}</small></span><span class="activity-track" aria-hidden="true"><span style="width:${Math.min(100,row.total_volume/max*100)}%"></span></span><span class="activity-value" title="${fmt(row.total_volume)} cổ phiếu">${fmt(row.total_volume)}<small>${fmt(row.price,2)} ₫</small></span></button></li>`).join(''));
}

function renderDetail(){
  const sameSelection=(snapshot?.trade_symbol??'')===selectedSymbol;
  const book=sameSelection?snapshot?.book:null;
  const symbol=selectedSymbol||snapshot?.active?.[0]?.symbol||'';
  $('#book-symbol').textContent=symbol;
  $('#book-time').textContent=book?`Nhận lúc ${clock(book.received_at)} · Giá (₫), khối lượng (CP)`:symbol?'Chờ bản tin sổ lệnh từ SSI.':'Chọn mã từ biểu đồ hoặc bảng giá.';
  $('#live-reset').hidden=!selectedSymbol;
  $('#tape-scope').textContent=selectedSymbol||'Toàn thị trường';
  const levels=book?Math.max(book.bids.length,book.asks.length):0;
  updateMarkup('#live-book',Array.from({length:levels},(_,i)=>{
    const [bid,bidVolume]=book.bids[i]??[],[ask,askVolume]=book.asks[i]??[];
    return `<tr><td>${fmt(bidVolume)}</td><td class="positive">${fmt(bid,2)}</td><td class="negative">${fmt(ask,2)}</td><td>${fmt(askVolume)}</td></tr>`;
  }).join('')||`<tr><td colspan="4" class="live-empty">${book?'Chưa có mức giá chờ khớp.':'Chờ bản tin sổ lệnh.'}</td></tr>`);
  const trades=sameSelection?snapshot?.trades??[]:[];
  updateMarkup('#live-trades',trades.map(trade=>{
    const side=trade.side==='B'?'Mua chủ động':trade.side==='S'?'Bán chủ động':'—';
    return `<tr><td>${esc(trade.symbol)}</td><td>${clock(trade.traded_at)}</td><td>${fmt(trade.price,2)}</td><td>${fmt(trade.quantity)}</td><td class="${trade.side==='B'?'positive':trade.side==='S'?'negative':''}">${side}</td></tr>`;
  }).join('')||'<tr><td colspan="5" class="live-empty">Chờ bản tin khớp lệnh.</td></tr>');
}

function render(){
  const states={waiting:'Ch\u1edd phi\u00ean giao d\u1ecbch',waiting_session:'Ch\u1edd phi\u00ean SSI kh\u1ea3 d\u1ee5ng',starting:'Đang kết nối',connected:'Đã kết nối SSI',reconnected:'Đã kết nối lại',disconnected:'Đã ngắt kết nối',reconnecting:'Đang kết nối lại',failed:'Kết nối gián đoạn',offline:'Chế độ kiểm tra ngoại tuyến'};
  const connected=['connected','reconnected'].includes(snapshot.state);
  $('#connection').textContent=states[snapshot.state]||'Đang chờ kết nối';$('#connection').classList.toggle('connected',connected);
  const age=snapshot.last_event_at?Date.now()-Date.parse(snapshot.last_event_at):null;
  $('#live-notice').textContent=snapshot.state==='waiting'?'Ngo\u00e0i khung gi\u1edd k\u1ebft n\u1ed1i. Live s\u1ebd t\u1ef1 m\u1edf l\u1ea1i v\u00e0o phi\u00ean giao d\u1ecbch; b\u1ea3ng gi\u1eef d\u1eef li\u1ec7u g\u1ea7n nh\u1ea5t.':snapshot.rejected_subscriptions?'SSI đã từ chối một số đăng ký dữ liệu. Chưa thể xác nhận độ phủ luồng.':!connected?'Chưa có kết nối SSI hoạt động. Dữ liệu đã nhận, nếu có, có thể đã cũ.':!snapshot.typical_trading_hours?'Ngoài khung giờ giao dịch thông thường. Đang hiển thị bản tin gần nhất đã nhận, nếu có.':age===null?'Đã kết nối, đang chờ bản tin đầu tiên từ SSI.':age>60000?'Đã hơn 60 giây chưa nhận bản tin mới. Hãy kiểm tra thời điểm nhận trước khi sử dụng.':'Đang nhận dữ liệu SSI. Các mã và trường chưa có bản tin được để trống.';
  $('#coverage').textContent=`${snapshot.rows.length} / ${snapshot.universe}`;$('#received').textContent=clock(snapshot.last_event_at);$('#events').textContent=fmt(snapshot.events);renderRows();
  renderActivity();renderDetail();
}
async function poll(){
  clearTimeout(timer);if(document.hidden)return;
  const sequence=++pollSequence;
  controller?.abort();
  const requestController=new AbortController();controller=requestController;
  const timeout=setTimeout(()=>requestController.abort(),8000);
  try{
    const data=await fetchLiveSnapshot(fetch,location,requestController.signal,selectedSymbol);
    if(sequence!==pollSequence||document.hidden)return;
    if(requestController.signal.aborted)throw Error('timeout');
    $('#live-setup').hidden=!['MissingCredentials','MissingDependencies'].includes(data.error_type);
    snapshot=data;render();
  }catch{
    if(sequence!==pollSequence||document.hidden)return;
    $('#live-setup').hidden=false;
    $('#live-local-help').hidden=!['127.0.0.1','localhost','[::1]'].includes(location.hostname);
    $('#live-remote-help').hidden=['127.0.0.1','localhost','[::1]'].includes(location.hostname);
    $('#connection').textContent='Mất kết nối dịch vụ cập nhật';$('#connection').classList.remove('connected');
    $('#live-notice').textContent='Chưa kết nối được dịch vụ trực tiếp. Xem hướng dẫn bên dưới; trang sẽ tự thử lại. Dữ liệu đã nhận, nếu có, được giữ nguyên.';
  }finally{
    clearTimeout(timeout);
    if(sequence===pollSequence&&!document.hidden)timer=setTimeout(poll,2000);
  }
}
for(const id of ['live-query','live-board'])$('#'+id).addEventListener(id==='live-query'?'input':'change',()=>{page=0;renderRows();});
$('#live-prev').onclick=()=>{page=Math.max(0,page-1);renderRows();};$('#live-next').onclick=()=>{page++;renderRows();};
function selectSymbol(symbol){
  if(symbol===selectedSymbol)return;
  selectedSymbol=symbol;
  if(snapshot){renderRows();renderActivity();renderDetail();}
  return poll();
}
for(const selector of ['#live-active','#live-rows'])$(selector).addEventListener('click',event=>{
  const button=event.target.closest('[data-symbol]');
  if(!button)return;
  selectSymbol(button.dataset.symbol);
  $('#detail-title').scrollIntoView({block:'nearest'});
});
$('#live-reset').onclick=()=>selectSymbol('');
document.addEventListener('visibilitychange',()=>{if(document.hidden){clearTimeout(timer);controller?.abort();}else poll();});
poll();
