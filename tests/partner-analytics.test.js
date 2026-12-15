import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const out=await build({entryPoints:['src/services/partnerAnalytics.ts'],bundle:true,format:'esm',platform:'node',write:false});
const {partnerPeriod,partnerChart}=await import('data:text/javascript;base64,'+Buffer.from(out.outputFiles[0].text).toString('base64'));
const rows=Array.from({length:30},(_,i)=>({day:'2026-12-'+String(i+1).padStart(2,'0'),views:i>=23?10:1,clicks:i>=23?2:0,leads:i>=23?1:0}));
test('partner analytics windows use existing daily series and weighted ratios',()=>{
 const week=partnerPeriod(rows,7),month=partnerPeriod(rows,30);
 assert.deepEqual(week.totals,{views:70,clicks:14,leads:7});assert.equal(week.ctr,20);assert.equal(week.conversion,10);
 assert.equal(month.totals.views,93);assert.equal(month.ctr,15.05);assert.equal(rows.length,30);
});
test('zero denominator is not a fabricated percentage and charts have finite scale',()=>{
 const p=partnerPeriod([{day:'2026-12-01',views:0,clicks:1,leads:0}],7);
 assert.equal(p.ctr,null);assert.equal(p.conversion,null);
 assert.equal(partnerChart(p.rows,'views').bars[0].ratio,0);assert.equal(partnerChart(p.rows,'clicks').bars[0].ratio,1);
});
