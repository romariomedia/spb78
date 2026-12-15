import test from 'node:test';import assert from 'node:assert/strict';
import {compileVerifiedCourse,validateOfficialRun,checkRequestedCourse} from '../server/run-course-policy.js';
import {RUN_COURSES} from '../shared/run-courses.js';
const now=Date.UTC(2026,11,13,6),start=now-3600000;
const p=(x,y)=>({lat:59.94+y/111195,lng:30.3+x/(111195*Math.cos(59.94*Math.PI/180))});
const geometry=[];for(let x=0;x<=100;x+=10)geometry.push(p(x,0));for(let y=10;y<=100;y+=10)geometry.push(p(100,y));for(let x=90;x>=0;x-=10)geometry.push(p(x,100));for(let y=90;y>=0;y-=10)geometry.push(p(0,y));
const course={id:'test-course',revision:'v1',status:'verified',meters:400,geometry,images:[1,2,3].map(i=>({src:`/elite/test-${i}.webp`,alt:'synthetic fixture',kind:'illustration'})),measurement:{method:'field_survey',measuredAt:'2026-12-01',evidence:'synthetic test fixture only',pedestrianAccessConfirmed:true}};
const trace=geometry.map((point,i)=>({...point,accuracy:3,at:start+i*4000,segment:1}));
test('catalog restores Peterhof and opens three mapped courses without claiming field survey',()=>{
 assert.equal(RUN_COURSES.length,4);
 const open=RUN_COURSES.find(r=>r.id==='primorsky-victory');assert.equal(open.status,'survey_required');assert.equal(compileVerifiedCourse(open),null);
 for(const [id,meters] of [['park-300',2474],['alexandriysky',4929],['neva-embankments',3175]]){
  const item=RUN_COURSES.find(r=>r.id===id);assert.equal(item.status,'mapped');assert.equal(item.measurement.method,'catalog_geometry');assert.equal(item.meters,meters);assert.ok(compileVerifiedCourse(item),id);
  const pts=item.geometry.map((point,i)=>({...point,accuracy:3,at:start+i*6000,segment:1}));
  assert.equal(validateOfficialRun(item,pts,false,now).ok,true,id);
  assert.equal(validateOfficialRun(item,pts,true,now).ok,false,id);
  assert.equal(validateOfficialRun(item,pts.slice(0,Math.floor(pts.length/2)),false,now).ok,false,id);
  assert.equal(checkRequestedCourse(id,'old',pts,false,now).reason,'course_unavailable');
 }
});
test('only evidence-backed, densely sampled pedestrian course geometry of a matching measured length can compile',()=>{
 assert.ok(compileVerifiedCourse(course));for(const bad of [{...course,status:'draft'},{...course,meters:600},{...course,geometry:[p(0,0),p(100,0),p(100,100),p(0,0)]},{...course,measurement:{...course.measurement,pedestrianAccessConfirmed:false}},{...course,measurement:{...course.measurement,evidence:''}}])assert.equal(compileVerifiedCourse(bad),null);
});
test('complete ordered loop is checked against the canonical geometry, with server elapsed time',()=>{
 const result=validateOfficialRun(course,trace,false,now);assert.equal(result.ok,true,JSON.stringify(result));assert.equal(result.elapsedMs,160000);assert.equal(result.meters,400);
 assert.equal(checkRequestedCourse(course.id,'old',trace,false,now,()=>course).reason,'course_unavailable');
});
test('pause without movement is allowed, counted in elapsed time; a gap cannot cross a checkpoint',()=>{
 const paused=trace.map((value,i)=>i>=15?{...value,at:value.at+120000,segment:2}:value);paused.splice(15,0,{...paused[14],at:paused[14].at+120000,segment:2});
 const checked=validateOfficialRun(course,paused,false,now);assert.equal(checked.ok,true,JSON.stringify(checked));assert.equal(checked.elapsedMs,280000);
 const jump=trace.filter((_,i)=>i<10||i>14).map((v,i)=>i>=10?{...v,segment:2}:v);assert.equal(validateOfficialRun(course,jump,false,now).reason,'gap');
});
test('wrong start or finish, reverse direction, shortcut, poor GPS, early completion and fake speed fail',()=>{
 const run=points=>validateOfficialRun(course,points,false,now);assert.equal(run(trace.slice(3)).reason,'start');assert.equal(run(trace.slice(0,-3)).reason,'finish');
 const reversed=[...trace].reverse().map((v,i)=>({...v,at:start+i*4000}));assert.equal(run(reversed).ok,false);
 const shortcut=[...trace.slice(0,11),...Array.from({length:10},(_,i)=>({...p(100-(i+1)*10,(i+1)*10),at:start+(11+i)*4000,accuracy:3,segment:1})),...trace.slice(31).map(v=>({...v,at:v.at-40000}))];assert.equal(run(shortcut).ok,false);
 assert.equal(run(trace.map((v,i)=>i===20?{...v,accuracy:30}:v)).reason,'accuracy');assert.equal(validateOfficialRun(course,trace,true,now).reason,'early');
 assert.equal(run(trace.map((v,i)=>({...v,at:start+i*500}))).reason,'speed');
});
