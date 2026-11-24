import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as analytics from '../dist/analytics.js';
import {makeDemo} from '../dist/demo.js';
import {refreshRange} from '../dist/refresh.js';

const source=fs.readFileSync(new URL('../dist/app.js',import.meta.url),'utf8');
function dashboard(data) {
    const context={...analytics,makeDemo,refreshRange,Intl,URL,Blob,
        localStorage:{getItem:()=>null},location:{hostname:'localhost'}};
    vm.createContext(context);
    vm.runInContext(source.slice(source.indexOf('const $='),source.indexOf('try{const response=await fetch')),context);
    context.data=data;
    vm.runInContext('setData(data)',context);
    return {context,run:code=>vm.runInContext(code,context)};
}

test('all seven dashboard views render in both languages for saved and demo data',()=>{
    const saved=JSON.parse(fs.readFileSync(new URL('../dist/data.json',import.meta.url),'utf8'));
    for(const data of [saved,makeDemo(),{meta:{mode:'ssi'},securities:[],rows:[],indices:[]}]) {
        const {run}=dashboard(data);
        for(const lang of ['vi','en']) {
            run(`state.lang='${lang}'`);
            for(const view of ['overview','ranking','stock','compare','research','quality','methodology']) {
                const html=run(`${view}()`);
                assert.equal(typeof html,'string',`${lang}/${view}`);
                assert.ok(!html.includes('NaN')&&!html.includes('Infinity'),`${lang}/${view}`);
            }
        }
    }
});

test('missing foreign amounts remain missing in daily charts and aggregate intensity',()=>{
    const {run}=dashboard({meta:{flow_scope_verified:true},securities:[{symbol:'A'}],indices:[],
        rows:[{symbol:'A',trading_date:'2026-11-16',total_match_value:100}]});
    assert.equal(run('daily(filtered())[0].net'),null);
    assert.equal(run('daily(filtered())[0].buy'),null);
    assert.equal(run('totals(filtered())[0].intensity'),null);
    assert.ok(!run('overview()').includes('data-tip="2026-11-16'));
});

test('quality view exposes flagged source prices and collection status',()=>{
    const {run}=dashboard({meta:{mode:'ssi',run:{collection_status:'source_rechecked'}},
        securities:[{symbol:'BNW'}],indices:[],rows:[{symbol:'BNW',trading_date:'2026-04-14',
            open_price:120,high_price:110,low_price:90,close_price:100,total_match:200,
            data_quality_issues:['inconsistent_ohlc']}]});
    run("state.lang='en'");
    const html=run('quality()');
    assert.ok(html.includes('Open/close outside low–high range'));
    assert.ok(html.includes('Rechecked against SSI'));
    assert.ok(html.includes('BNW'));
});

test('quality coverage retains sessions missing from the selected stock',()=>{
    const {run}=dashboard({meta:{},securities:[{symbol:'A'},{symbol:'B'}],indices:[],rows:[
        {symbol:'A',trading_date:'2026-11-13'},
        {symbol:'B',trading_date:'2026-11-16'}]});
    run("state.query='A'");
    assert.equal(run('prepared.sessions.filter(d=>d>=state.from&&d<=state.to).length*universe().length-filtered().length'),1);
});

test('aggregate intensity stays unavailable when a session lacks matching flow amounts',()=>{
    const {run}=dashboard({meta:{flow_scope_verified:true},securities:[{symbol:'A'}],indices:[],rows:[
        {symbol:'A',trading_date:'2026-11-13',total_match_value:100,total_foreign_buy_value:20,total_foreign_sell_value:10},
        {symbol:'A',trading_date:'2026-11-16',total_match_value:100}]});
    assert.equal(run('totals(filtered())[0].intensity'),null);
});

test('sector analysis uses both exchanges and keeps incomplete sessions out of the full sector',()=>{
    const first='2026-11-17', next='2026-11-18', last='2026-11-19';
    const row=(symbol,trading_date,close_price,net)=>({symbol,trading_date,close_price,total_match:100,
        total_match_value:1000,actions_checked:true,total_foreign_buy_value:net,total_foreign_sell_value:0});
    const {run}=dashboard({meta:{flow_scope_verified:true}, indices:[], securities:[
        {symbol:'A',board:'HOSE',icb_name:'Ngân hàng'}, {symbol:'B',board:'HNX',icb_name:'Ngân hàng'},
        {symbol:'C',board:'HOSE',icb_name:'Xây dựng'},
    ], rows:[row('A',first,100,10),row('B',first,100,10),row('C',first,100,1000),
        row('A',next,110,12),row('B',next,120,24),row('C',next,130,1000),row('A',last,121,15)]});
    run("state.researchScope='sector'; state.board='HOSE'; state.query='A'");
    const complete=run('sectorSelection()');
    assert.equal(complete.members.length,2);
    assert.equal(complete.rows[0].eligible_count,0);
    assert.equal(complete.rows[1].net,36);
    assert.ok(Math.abs(complete.rows[1].return-.15)<1e-12);
    assert.equal(complete.rows[1].intensity,.018);
    assert.equal(complete.rows[2].coverage,.5);
    assert.equal(complete.rows[2].net,null);
    assert.match(run('research()'),/Độ phủ dữ liệu ngành/);
    assert.doesNotMatch(run('research()'),/id="stock-select"/);
    run('state.sectorCoverage=.5');
    const partial=run('sectorSelection().rows[2]');
    assert.equal(partial.net,15);
    assert.equal(partial.intensity,.015);
    assert.match(run('research()'),/Thành phần rổ có thể thay đổi theo phiên/);
    assert.match(run('research()'),/Nhận xét tự động/);
    assert.match(run('research()'),/Có 2 cặp hợp lệ/);
    assert.match(run('research()'),/Kết quả ngành mô tả rổ quan sát/);
    run("state.researchScope='stock'");
    assert.match(run('research()'),/id="stock-select"/);
});

test('results commentary follows the selected lag, correlation direction and regression sample',()=>{
    const {run}=dashboard({meta:{flow_scope_verified:true},securities:[],rows:[],indices:[]});
    run("state.stock='FPT'; state.lag=3");
    const result=run('researchCommentary({n:40,r:-.4,p:.012},{n:40,r:.2},{n:40,coefficients:[{}, {b:-.0002}]},null,[{lag:3,pearson:{r:-.4,p:.012}}])');
    assert.match(result,/trước 3 phiên và lợi suất FPT tương quan nghịch/);
    assert.match(result,/p-value = 0,0120, Pearson = -0,400/);
    assert.match(result,/Pearson và Spearman trái dấu/);
    assert.match(result,/giảm lợi suất trung bình <strong>0,020 điểm phần trăm/);
    assert.match(result,/cần được kiểm định ngoài mẫu/);
    run("state.lang='en'");
    const small=run('research()');
    assert.match(small,/Correlation requires at least 3/);
    assert.match(small,/requires at least 30/);
});

test('SSI commentary shows the selected date range and converts the net-flow coefficient into return changes',()=>{
    const {run}=dashboard({meta:{flow_scope_verified:true},securities:[],rows:[],indices:[]});
    run("state.stock='SSI'; state.from='2025-11-13'; state.to='2026-11-19'");
    const result=run(`researchCommentary({n:249,r:.364,p:3e-9},{r:.35},{n:249,coefficients:[{}, {b:.000120}]},null,[
        {lag:1,pearson:{r:-.03,p:.60}}, {lag:3,pearson:{r:-.04,p:.56}}
    ])`);
    assert.match(result,/Trong giai đoạn <strong>13\/11\/2025 – 19\/11\/2026<\/strong> \(N = 249 phiên\)/);
    assert.match(result,/Pearson = 0,364/);
    assert.match(result,/β = 0,000120/);
    assert.match(result,/0,012 điểm phần trăm/);
    assert.match(result,/\+1,2 điểm phần trăm/);
    assert.match(result,/Tương quan trễ 1 và 3 phiên đều xấp xỉ 0/);
    assert.match(result,/chưa có cơ sở cho chiến lược mua đuổi/);
    assert.match(result,/chưa chứng minh quan hệ nhân quả/);
});
