import test from 'node:test';
import assert from 'node:assert/strict';
import {bikePeakKmh,validBikePeak} from '../shared/bike-peak.js';
const p=(m,s,extra={})=>({lat:59.94+m/111195,lng:30.3,at:1700000000000+s*1000,accuracy:3,segment:1,...extra});
test('peak requires two adjacent plausible moving intervals',()=>{
 assert.equal(bikePeakKmh([p(0,0),p(20,2)]),null);
 assert.ok(Math.abs(bikePeakKmh([p(0,0),p(20,2),p(40,4)])-36)<.1);
 assert.ok(Math.abs(bikePeakKmh([p(0,0),p(10,2),p(50,4)])-18)<.1);
});
test('no stationary noise, pause gap, weak fix, impossible jump or invalid coordinates',()=>{
 for(const points of [[p(0,0),p(1,2),p(2,4)],[p(0,0),p(20,2),p(40,4,{segment:2})],[p(0,0),p(20,20),p(40,22)],[p(0,0),p(20,2,{accuracy:26}),p(40,4)],[p(0,0),p(200,2),p(220,4)],[p(0,0),p(20,2,{lat:99}),p(40,4)]])assert.equal(bikePeakKmh(points),null);
 for(const value of [null,undefined,-1,Infinity,80,'36'])assert.equal(validBikePeak(value),false);
});
