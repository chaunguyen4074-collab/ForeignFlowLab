import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {fetchLiveSnapshot} from '../dist/live-connection.js';

function livePage(fetch,hostname='127.0.0.1') {
    const nodes=new Map(),timers=[];
    const node=selector=>{
        if(!nodes.has(selector))nodes.set(selector,{value:selector==='#live-board'?'ALL':'',
            textContent:'',innerHTML:'',hidden:true,classList:{toggle(){},remove(){}},addEventListener(){}});
        return nodes.get(selector);
    };
    const context={fetchLiveSnapshot,fetch,location:{hostname,port:'3000'},AbortController,
        document:{hidden:false,body:{classList:{toggle(){}}},querySelector:node,addEventListener(){}},
        localStorage:{getItem:()=>null},setTimeout:(callback,delay)=>{timers.push({callback,delay});return timers.length;},clearTimeout(){}};
    vm.createContext(context);
    let source=fs.readFileSync(new URL('../dist/live.js',import.meta.url),'utf8').replace(/^import .*\r?\n/,'');
    source=source.slice(0,source.lastIndexOf('\npoll();'));
    vm.runInContext(source,context);
    return {context,node,timers};
}
const response=data=>({ok:true,json:async()=>data});

test('waiting status and notice display readable Vietnamese',async()=>{
    const {context,node}=livePage(async()=>response({state:'waiting',rows:[],universe:10,events:0}));
    await context.poll();
    assert.equal(node('#connection').textContent,'Chờ phiên giao dịch');
    assert.ok(node('#live-notice').textContent.includes('Ngoài khung giờ'));
    assert.equal(node('#live-setup').hidden,true);
});

test('missing backend shows startup instructions without fabricating rows',async()=>{
    const {context,node}=livePage(async()=>{throw Error('offline');});
    await context.poll();
    assert.equal(node('#live-setup').hidden,false);
    assert.equal(node('#live-local-help').hidden,false);
    assert.equal(node('#live-remote-help').hidden,true);
    assert.equal(node('#live-rows').innerHTML,'');
});

test('a selected ticker refreshes its quote levels and recent trades',async()=>{
    const timestamp='2026-11-20T09:05:00+07:00';
    const requested=[];
    const {context,node}=livePage(async url=>{
        requested.push(url);
        return response({state:'connected',rows:[],active:[{symbol:'FPT',board:'HOSE',total_volume:300,price:45000}],
            trade_symbol:url.includes('?')?'FPT':null,
            book:{symbol:'FPT',received_at:timestamp,bids:[[44950,300]],asks:[[45000,100]]},
            trades:[{symbol:'FPT',traded_at:timestamp,price:45000,quantity:200,side:'B'}]});
    });
    await context.poll();
    assert.match(node('#live-active').innerHTML,/FPT/);
    assert.match(node('#live-book').innerHTML,/44\.950/);
    assert.match(node('#live-trades').innerHTML,/Mua chủ động/);
    await context.selectSymbol('FPT');
    assert.equal(requested.at(-1),'/api/live?symbol=FPT');
    assert.equal(node('#tape-scope').textContent,'FPT');
    assert.match(node('#live-book').innerHTML,/44\.950/);
});

test('a stale polling timeout cannot abort a newer request',async()=>{
    const pending=[],signals=[];
    const {context,timers}=livePage((url,options)=>{
        signals.push(options.signal);
        return new Promise(resolve=>pending.push(resolve));
    });
    const first=context.poll();
    const second=context.poll();
    timers[0].callback();
    const valid=signals[0].aborted&&!signals[1].aborted;
    for(const resolve of pending)resolve(response({state:'waiting',rows:[],universe:10}));
    await Promise.all([first,second]);
    assert.ok(valid,'old request timeout must not abort the current request');
});

test('late response cannot overwrite newer live data or schedule a second poll',async()=>{
    const pending=[];
    const {context,node,timers}=livePage(()=>new Promise(resolve=>pending.push(resolve)));
    const first=context.poll();const second=context.poll();
    pending[1](response({state:'connected',rows:[],universe:10,events:22}));
    await second;
    pending[0](response({state:'waiting',rows:[],universe:10,events:1}));
    await first;
    assert.equal(node('#events').textContent,'22');
    assert.equal(node('#connection').textContent,'Đã kết nối SSI');
    assert.equal(timers.filter(t=>t.delay===2000).length,1);
});
