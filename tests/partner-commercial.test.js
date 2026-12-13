import test from 'node:test';
import assert from 'node:assert/strict';
import {PLAN_DEFAULTS,publicCommercialSettings,updateCommercialSettings,plusThreeMonths,assertPilotPublication} from '../shared/partner-commercial.js';
const now=Date.parse('2026-12-13T21:30:00Z');
test('pilot begins on Moscow date, adds three calendar months, and never activates billing',()=>{
 const started=updateCommercialSettings({}, {revision:0},'startPilot',now);assert.equal(started.pilotFrom,'2026-12-14');assert.equal(started.pilotUntil,'2027-03-14');assert.equal(publicCommercialSettings(started,now).pilotActive,true);assert.equal(publicCommercialSettings(started,now).paidEnabled,false);
 assert.equal(plusThreeMonths('2026-11-30'),'2027-02-28');assert.equal(publicCommercialSettings(started,Date.parse('2027-03-13T21:00:00Z')).pilotActive,false);
 assert.throws(()=>assertPilotPublication(started,{endAt:'2027-03-14T00:00:00Z'},now),{status:409});
 assert.equal(assertPilotPublication(started,{endAt:'2027-03-13T21:00:00Z'},now).placementPriceRub,0);
 assert.throws(()=>assertPilotPublication({}, {endAt:'2027-01-01'},now),{status:409});
});
test('prices are editable and ordered, pilots can extend but cannot be shortened or restarted',()=>{
 const started=updateCommercialSettings({}, {revision:0},'startPilot',now);
 const next=updateCommercialSettings(started,{revision:1,prices:{...PLAN_DEFAULTS,start:1290},pilotUntil:'2027-04-14'},'saveCommercial',now);
 assert.equal(next.prices.start,1290);assert.equal(next.founderDiscountPercent,15);assert.equal(next.pilotUntil,'2027-04-14');
 assert.throws(()=>updateCommercialSettings(started,{revision:1,prices:PLAN_DEFAULTS,pilotUntil:'2027-01-14'},'saveCommercial',now),{status:400});
 assert.throws(()=>updateCommercialSettings(started,{revision:1,prices:{start:3000,pro:2490,elite:5490},pilotUntil:'2027-03-14'},'saveCommercial',now),{status:400});
 assert.throws(()=>updateCommercialSettings(started,{revision:1},'startPilot',now),{status:409});
 assert.throws(()=>updateCommercialSettings(started,{revision:0},'startPilot',now),{status:409});
});

test('founder discount is editable but never enables paid mode',()=>{const settings=updateCommercialSettings({}, {revision:0,prices:PLAN_DEFAULTS,pilotUntil:'',founderDiscountPercent:20},'saveCommercial',now);assert.equal(publicCommercialSettings(settings,now).founderDiscountPercent,20);assert.equal(publicCommercialSettings(settings,now).paidEnabled,false);assert.throws(()=>updateCommercialSettings(settings,{revision:1,prices:PLAN_DEFAULTS,pilotUntil:'',founderDiscountPercent:51},'saveCommercial',now),{status:400});});
