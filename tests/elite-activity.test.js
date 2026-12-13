import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const out=await build({entryPoints:['src/lib/eliteActivity.ts'],bundle:true,write:false,format:'esm',platform:'node'});
const {trainingStatus,selectActivityTrainings,trainingRegistration,trainingStartMs,myTraining}=await import('data:text/javascript;base64,'+Buffer.from(out.outputFiles[0].text).toString('base64'));
const training=(id,extra={})=>({id,title:id,sport:'Бег',dateKey:'2027-01-02',time:'10:30',participantIds:['other'],participantsMax:5,createdBy:'organizer',...extra});
const now=new Date(2027,0,1,12).getTime();
test('activity filters preserve legacy records in all, identify strictly valid upcoming dates, exclude drafts from public catalog',()=>{
 const list=[training('future'),training('official',{isOfficial:true,officialStatus:'published'}),training('draft',{isOfficial:true,officialStatus:'draft'}),training('done',{isCompleted:true}),training('official-done',{isOfficial:true,officialStatus:'completed'}),training('cancelled',{cancelledAt:'2026-12-29'}),training('past',{dateKey:'2026-12-29'}),training('legacy',{dateKey:undefined}),training('invalid',{dateKey:'2027-02-30'})];
 assert.equal(trainingStartMs(list.at(-1)),null);
 assert.deepEqual(selectActivityTrainings(list,'upcoming','all',undefined,now).map(t=>t.id),['future','official']);
 assert.deepEqual(selectActivityTrainings(list,'history','all',undefined,now).map(t=>t.id),['done','official-done']);
 assert.deepEqual(selectActivityTrainings(list,'all','official',undefined,now).map(t=>t.id),['official','official-done']);
 assert.equal(selectActivityTrainings(list,'all').length,8);
 assert.equal(trainingStatus(list[5],now),'cancelled');
});
test('personal history uses real participant and organizer ids without treating official administration as participation',()=>{
 const list=[training('own',{createdBy:'me'}),training('joined',{participantIds:['me']}),training('foreign'),training('official-admin',{isOfficial:true,createdBy:'me',officialStatus:'published'}),training('official-attended',{isOfficial:true,officialStatus:'published',participantIds:['me'],isCompleted:true})];
 assert.deepEqual(selectActivityTrainings(list,'all','all','me',now).map(t=>t.id),['own','joined','official-attended']);
 assert.deepEqual(selectActivityTrainings(list,'history','all','me',now).map(t=>t.id),['official-attended']);
 assert.equal(myTraining(list[3],'me'),false);
});
test('registration keeps capacity, membership, gender, organizer, cancelled/completed and pending restrictions',()=>{
 const male={gender:'male',genderSet:true};
 assert.equal(trainingRegistration(training('open'),'me',male).disabled,false);
 assert.equal(trainingRegistration(training('full',{participantsMax:1}),'me',male).disabled,true);
 assert.equal(trainingRegistration(training('joined',{participantIds:['me'],participantsMax:1}),'me',male).disabled,false);
 assert.equal(trainingRegistration(training('gender',{participantGender:'female'}),'me',male).disabled,true);
 assert.equal(trainingRegistration(training('gender-joined',{participantGender:'female',participantIds:['me']}),'me',male).disabled,false);
 assert.equal(trainingRegistration(training('own',{createdBy:'me'}),'me',male).disabled,true);
 assert.equal(trainingRegistration(training('draft',{isOfficial:true,officialStatus:'draft'}),'me',male).disabled,true);
 assert.equal(trainingRegistration(training('cancelled',{officialStatus:'cancelled'}),'me',male).disabled,true);
 assert.equal(trainingRegistration(training('completed',{officialStatus:'completed'}),'me',male).disabled,true);
 assert.equal(trainingRegistration(training('busy'),'me',male,true).disabled,true);
});
