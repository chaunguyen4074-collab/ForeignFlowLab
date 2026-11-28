import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fetchLiveSnapshot} from '../dist/live-connection.js';

const snapshot={state:'waiting',rows:[],universe:10};
test('unified server uses its own live API without another port',async()=>{
    const calls=[];
    const data=await fetchLiveSnapshot(async url=>{calls.push(url);return {ok:true,json:async()=>snapshot};},
        {hostname:'127.0.0.1',port:'3000'});
    assert.equal(data,snapshot);
    assert.deepEqual(calls,['/api/live']);
});
test('legacy static server can connect to the local live service',async()=>{
    const calls=[];
    const data=await fetchLiveSnapshot(async url=>{calls.push(url);return url==='/api/live'?{ok:false}:
        {ok:true,json:async()=>snapshot};},{hostname:'localhost',port:'3000'});
    assert.equal(data,snapshot);
    assert.deepEqual(calls,['/api/live','http://127.0.0.1:3001/api/live']);
});
test('public website never probes the visitors local backend',async()=>{
    const calls=[];
    await assert.rejects(fetchLiveSnapshot(async url=>{calls.push(url);throw Error('offline');},
        {hostname:'example.com',port:''}),/unavailable/);
    assert.deepEqual(calls,['/api/live']);
});
test('a second local server reuses the live service already holding the SSI session',async()=>{
    const connected={state:'connected',rows:[{symbol:'FPT'}]};
    const data=await fetchLiveSnapshot(async url=>({ok:true,json:async()=>
        url==='/api/live'?{state:'waiting_session',rows:[]}:connected}),{hostname:'localhost',port:'3000'});
    assert.equal(data,connected);
});
test('missing service and invalid responses do not fabricate live data',async()=>{
    await assert.rejects(fetchLiveSnapshot(async()=>({ok:true,json:async()=>({error:'not found'})}),
        {hostname:'127.0.0.1',port:'3000'}),/unavailable/);
});
test('dashboard live link remains on the reachable current website',()=>{
    const source=fs.readFileSync(new URL('../dist/app.js',import.meta.url),'utf8');
    assert.ok(source.includes('href="live.html"'));
    assert.ok(!source.includes('3001/live.html'));
    const page=fs.readFileSync(new URL('../dist/live.html',import.meta.url),'utf8');
    assert.ok(page.includes('id="live-setup"'));
    assert.ok(page.includes('start.bat'));
    assert.ok(page.includes('href="index.html#/live-tape"'));
});
