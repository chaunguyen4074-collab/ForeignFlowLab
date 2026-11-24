import test from 'node:test';
import assert from 'node:assert/strict';
import {refreshRange} from '../dist/refresh.js';
import fs from 'node:fs';
import vm from 'node:vm';

test('new trading day extends the active range and preserves stock filters', () => {
    const state = {from:'2026-11-12', to:'2026-11-13', board:'HOSE', stock:'FPT', tablePage:4};
    refreshRange(state, ['2026-11-12','2026-11-13'], ['2026-11-12','2026-11-13','2026-11-16']);
    assert.deepEqual(state, {from:'2026-11-12', to:'2026-11-16', board:'HOSE', stock:'FPT', tablePage:0});
});

test('refresh preserves a historical range chosen by the viewer', () => {
    const state = {from:'2026-11-12', to:'2026-11-12'};
    refreshRange(state, ['2026-11-11','2026-11-13'], ['2026-11-11','2026-11-16']);
    assert.equal(state.from, '2026-11-12');
    assert.equal(state.to, '2026-11-12');
});

function dashboard(fetch) {
    const old={meta:{mode:'ssi',generated_at:'old'},rows:[{}]};
    const context={
        refreshing:false, importedData:false, real:old, dataset:old,
        snapshotRevision:'old', prepared:{sessions:['2026-11-13'],groups:{FPT:[]}},
        state:{from:'2026-11-13',to:'2026-11-13',stock:'FPT',board:'HOSE',compare:['FPT']},
        document:{hidden:false,activeElement:null,addEventListener(){}},
        window:{addEventListener(){}},setInterval(){},console:{warn(){}},fetch,
        revision:response=>response.headers.get('etag'),refreshRange,
        prepare:()=>({sessions:['2026-11-13','2026-11-16'],groups:{FPT:[]}}),
        renders:0,render(){context.renders++;},
    };
    const source=fs.readFileSync(new URL('../dist/app.js',import.meta.url),'utf8');
    vm.createContext(context);
    vm.runInContext(source.slice(source.indexOf('async function refreshData()')),context);
    return context;
}

test('unchanged snapshot checks headers without downloading the full history',async()=>{
    const calls=[];
    const ctx=dashboard(async(url,options)=>{calls.push(options.method);return {ok:true,headers:new Headers({etag:'old'})};});
    await ctx.refreshData();
    assert.deepEqual(calls,['HEAD']);
    assert.equal(ctx.renders,0);
    assert.equal(ctx.refreshing,false);
});

test('new snapshot updates prices and dates while retaining the selected board',async()=>{
    const next={meta:{mode:'ssi',generated_at:'new'},rows:[{symbol:'FPT',close_price:110}],securities:[],indices:[]};
    const ctx=dashboard(async()=>({ok:true,headers:new Headers({etag:'new'}),json:async()=>next}));
    await ctx.refreshData();
    assert.equal(ctx.dataset,next);
    assert.equal(ctx.state.to,'2026-11-16');
    assert.equal(ctx.state.board,'HOSE');
    assert.equal(ctx.renders,1);
});

test('a focused date picker does not block newly published prices and dates',async()=>{
    const next={meta:{mode:'ssi',generated_at:'new'},rows:[{symbol:'FPT',close_price:110}],securities:[],indices:[]};
    const ctx=dashboard(async()=>({ok:true,headers:new Headers({etag:'new'}),json:async()=>next}));
    ctx.document.activeElement={matches:()=>true};
    await ctx.refreshData();
    assert.equal(ctx.dataset,next);
    assert.equal(ctx.state.to,'2026-11-16');
    assert.equal(ctx.renders,1);
});

test('network failure keeps the last prices and allows a later retry',async()=>{
    const ctx=dashboard(async()=>{throw Error('offline');});
    const old=ctx.dataset;
    await ctx.refreshData();
    assert.equal(ctx.dataset,old);
    assert.equal(ctx.refreshing,false);
    assert.equal(ctx.renders,0);
});

test('manual imports and demo data are not replaced by the background refresh',async()=>{
    let calls=0;
    const ctx=dashboard(async()=>{calls++;});
    ctx.importedData=true;
    await ctx.refreshData();
    ctx.importedData=false;
    ctx.dataset={meta:{mode:'demo'}};
    await ctx.refreshData();
    assert.equal(calls,0);
});

for(const mode of ['demo','import'])test(`switching to ${mode} while a download is pending preserves the chosen dataset`,async()=>{
    const next={meta:{mode:'ssi',generated_at:'new'},rows:[{}],securities:[],indices:[]};
    let finish;
    const pending=new Promise(resolve=>{finish=resolve;});
    const ctx=dashboard(async()=>({ok:true,headers:new Headers({etag:'new'}),json:()=>pending}));
    const request=ctx.refreshData();
    await Promise.resolve();await Promise.resolve();
    const chosen={meta:{mode:mode==='demo'?'demo':'ssi',generated_at:'chosen'},rows:[]};
    ctx.dataset=chosen;
    if(mode==='import'){ctx.real=chosen;ctx.importedData=true;}
    finish(next);
    await request;
    assert.equal(ctx.dataset,chosen);
    assert.equal(ctx.renders,0);
    assert.equal(ctx.refreshing,false);
});
