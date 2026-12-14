import test from 'node:test';
import assert from 'node:assert/strict';
import {cityFromRecord,cityFromPoint,inCity,trainingDay,trainingStart,CITIES} from '../shared/cities.js';
import {eventStart} from '../shared/event-time.js';
import {guestItem} from '../server/guest-catalog.js';
test('city partition keeps historical Petersburg and oblast content, but classifies Khabarovsk independently',()=>{
 const rows=[{id:1,districtId:'lo-vyborgsky'},{id:2,locationName:'Хабаровск'},{id:3,lat:48.48,lng:135.07},{id:4,address:'Санкт-Петербург'},{id:5}];
 assert.deepEqual(rows.filter(r=>inCity(r,'khb')).map(r=>r.id),[2,3]);
 assert.deepEqual(rows.filter(r=>inCity(r,'spb')).map(r=>r.id),[1,4,5]);
 assert.equal(cityFromRecord({districtId:'khb-kirovsky',locationName:'Санкт-Петербург'}),'khb');
 assert.equal(cityFromPoint(48.48,135.07),'khb');
 assert.equal(cityFromPoint(59.9386,30.3141),null);
});
test('local dates, starts and event time differ by seven hours even on a Moscow server',()=>{
 const dateKey='2026-12-14',time='10:00';
 const east={dateKey,time,districtId:'khb-centralny'},west={dateKey,time,districtId:'spb-centralny'};
 assert.equal(trainingStart(east),Date.parse('2026-12-14T00:00:00Z'));
 assert.equal(trainingStart(west)-trainingStart(east),7*3600000);
 assert.equal(trainingDay(east,Date.parse('2026-12-13T17:00:00Z')),'2026-12-14');
 assert.equal(trainingDay(west,Date.parse('2026-12-13T17:00:00Z')),'2026-12-13');
 assert.equal(eventStart({...east,locationName:CITIES.khb.name}),trainingStart(east));
 assert.ok(Number.isNaN(trainingStart({...east,dateKey:'2026-02-30'})));
});
test('guest training exposes only a city identifier and respects local midnight',()=>{
 const now=Date.parse('2026-12-13T17:00:00Z'),training={title:'Бег',districtId:'khb-centralny',dateKey:'2026-12-14',lat:48.48,lng:135.07,createdBy:'private-user'};
 const row=guestItem('trainings','a',training,now);
 assert.equal(row.city,'khb');assert.equal(row.lat,undefined);assert.equal(row.lng,undefined);assert.equal(row.createdBy,undefined);
 assert.equal(guestItem('trainings','a',{...training,dateKey:'2026-12-13'},now),null);
});
import {isQuiet,matchesTraining} from '../server/notification-policy.js';
test('local quiet hours and nearby broadcasts are city specific',()=>{
 const now=Date.parse('2026-12-14T14:30:00Z'),prefs={quiet:true,quietStart:23,quietEnd:8};
 assert.equal(isQuiet(prefs,now,'khb'),true);
 assert.equal(isQuiet(prefs,now,'spb'),false);
 const user={id:'u',sports:['Бег'],locationName:'Санкт-Петербург',lat:48.48,lng:135.07};
 const target={createdBy:'other',sport:'Бег',districtId:'khb-centralny',dateKey:'2099-12-14',time:'10:00',lat:48.48,lng:135.07,participantsMax:10};
 assert.equal(matchesTraining(user,target),false);
 assert.equal(matchesTraining({...user,locationName:'Хабаровск'},target),true);
});
