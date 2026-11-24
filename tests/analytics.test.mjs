import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {correlation,ols,prepare,regressionRows,lagPairs} from '../dist/analytics.js';
import {makeDemo} from '../dist/demo.js';
const ref=JSON.parse(fs.readFileSync(new URL('./reference.json',import.meta.url)));
const near=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);
test('Pearson and tied-rank Spearman agree with SciPy',()=>{for(const [method,expected] of [['pearson',ref.pearson],['spearman',ref.spearman]]){const c=correlation(ref.pairs,method);near(c.r,expected[0]);near(c.p,expected[1]);}});
test('OLS, HAC SE, p values, CI and R² agree with Statsmodels',()=>{const m=ols(ref.rows,['x','z']);assert.equal(m.n,120);near(m.r2,ref.r2);m.coefficients.forEach((c,i)=>{near(c.b,ref.b[i]);near(c.se,ref.se[i]);near(c.p,ref.p[i]);near(c.lo,ref.ci[i][0]);near(c.hi,ref.ci[i][1]);});});
test('Insufficient, constant and singular samples do not invent results',()=>{assert.equal(correlation([[1,2],[1,3],[1,4]]).r,null);assert.equal(correlation([[1,2],[2,3]]).r,null);assert.equal(ols(ref.rows.slice(0,10),['x','z']).error,'insufficient');assert.equal(ols(Array.from({length:40},(_,i)=>[i,i,i]),['x','z']).error,'singular');});
test('User SSI example yields exact net values and blocks unchecked returns/intensity',()=>{const data={meta:{flow_scope_verified:false},securities:[{symbol:'SSI'}],indices:[],rows:[{symbol:'SSI',trading_date:'2026-11-13',close_price:30000,total_match:1000000,total_foreign_buy_value:6000000000,total_foreign_sell_value:178921800,total_foreign_buy:300000,total_foreign_sell:17301,actions_checked:false}]},p=prepare(data),r=p.rows[0];assert.equal(r.net,5821078200);assert.equal(r.netVolume,282699);assert.equal(r.intensity,null);assert.equal(r.return,null);});
test('Missing data, corporate events, zero trading and missing sessions are excluded',()=>{const data={meta:{flow_scope_verified:true},securities:[{symbol:'A'},{symbol:'B'}],rows:[{symbol:'A',trading_date:'2026-01-01',close_price:100,total_match:10,actions_checked:true},{symbol:'B',trading_date:'2026-01-02',close_price:100,total_match:10,actions_checked:true},{symbol:'A',trading_date:'2026-01-03',close_price:105,total_match:10,actions_checked:true},{symbol:'A',trading_date:'2026-01-04',close_price:50,total_match:10,actions_checked:true,corporate_event:true},{symbol:'A',trading_date:'2026-01-05',close_price:51,total_match:10,actions_checked:false},{symbol:'A',trading_date:'2026-01-06',close_price:52,total_match:0,actions_checked:true}]};const p=prepare(data);assert.deepEqual(p.groups.A.map(r=>r.reason),['no_previous','gap','corporate_event','actions_unchecked','no_trade']);assert.ok(p.groups.A.every(r=>r.return===null));});
test('Demo is deterministic, separate from real source and supports full controlled regression',()=>{const d=makeDemo(),p=prepare(d);assert.equal(d.meta.mode,'demo');assert.equal(d.rows.length,4192);assert.deepEqual(makeDemo().rows[100],d.rows[100]);const rr=regressionRows(p.groups.SSI,d.indices.filter(i=>i.symbol==='VNINDEX'),p.sessionIndex);assert.ok(!ols(rr,['FI0','FI1','FI3','R1','RM']).error);assert.equal(lagPairs(p.groups.SSI,3,'net',p.sessionIndex).length,259);});

test('flagged source prices block both adjacent returns without removing raw data',()=>{
    const rows=[100,110,120,130].map((price,i)=>({symbol:'A',trading_date:`2026-11-${13+i}`,
        close_price:price,total_match:10,actions_checked:true}));
    rows[1].data_quality_issues=['inconsistent_ohlc'];
    const p=prepare({meta:{},securities:[{symbol:'A'}],rows});
    assert.equal(p.rows[1].return,null);
    assert.equal(p.rows[2].return,null);
    assert.equal(p.rows[1].reason,'bad_data');
    assert.equal(p.rows[2].reason,'bad_data');
    assert.equal(p.rows[1].close_price,110);
    assert.ok(p.rows[3].return>0);
});

test('missing trading volume does not qualify a price return as valid',()=>{
    const rows=[100,110].map((price,i)=>({symbol:'A',trading_date:`2026-11-${13+i}`,
        close_price:price,actions_checked:true}));
    assert.equal(prepare({meta:{},securities:[{symbol:'A'}],rows}).rows[1].return,null);
});
