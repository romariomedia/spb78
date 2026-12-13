import {createHash} from 'node:crypto';
import {compileVerifiedCourse} from './run-course-policy.js';
import {findRunCourse} from '../shared/run-courses.js';
import {FieldPath} from 'firebase-admin/firestore';
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const key=(id,revision)=>digest([id,revision]);
const participant=(uid,id,revision)=>digest([uid,id,revision]);
export const leaderboardRef=(db,uid,id,revision)=>db.collection('runCourseRankings').doc(key(id,revision)).collection('courseRankParticipants').doc(participant(uid,id,revision));
const best=attempts=>[...attempts].sort((a,b)=>a.elapsedMs-b.elapsedMs||a.id.localeCompare(b.id))[0];
function entry(uid,id,revision,attempts){return {alias:'Атлет '+participant(uid,id,revision).slice(0,10).toUpperCase(),bestElapsedMs:best(attempts).elapsedMs,attempts};}
export function addRankingAttempt(previous,{uid,courseId,courseRevision,id,elapsedMs,traceHash}){
 const attempts=Array.isArray(previous?.attempts)?previous.attempts:[];
 if(attempts.some(a=>a.traceHash===traceHash))return {duplicate:true};
 if(attempts.length>=200)throw Object.assign(new Error('Лимит результатов маршрута'),{status:409,code:'RUN_RANK_LIMIT'});
 return {duplicate:false,entry:entry(uid,courseId,courseRevision,[...attempts,{id,elapsedMs,traceHash}])};
}
export function removeRankingAttempt(previous,{uid,courseId,courseRevision,id}){
 const attempts=(Array.isArray(previous?.attempts)?previous.attempts:[]).filter(a=>a.id!==id);
 return attempts.length?entry(uid,courseId,courseRevision,attempts):null;
}
export async function readCourseLeaderboard(db,uid,courseId,revision,lookup=findRunCourse){
 const course=lookup(courseId);if(course?.revision!==revision||!compileVerifiedCourse(course))return {available:false,entries:[]};
 const mine=participant(uid,courseId,revision),root=db.collection('runCourseRankings').doc(key(courseId,revision));
 const snap=await root.collection('courseRankParticipants').orderBy('bestElapsedMs','asc').orderBy(FieldPath.documentId(),'asc').limit(50).get();
 return {available:true,entries:snap.docs.map((d,i)=>({rank:i+1,alias:d.data().alias,elapsedMs:d.data().bestElapsedMs,isMine:d.id===mine}))};
}
