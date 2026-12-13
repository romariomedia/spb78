import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeManualReport,validateReportMonth} from '../server/partner-ad-reporting.js';
const publication={id:'campaign-2',campaignId:'campaign',approvedAt:'2026-12-14T09:00:00Z',startAt:'2026-12-15T09:00:00Z',endAt:'2027-01-08T12:00:00Z',stoppedAt:''};
const now=Date.parse('2027-01-15T12:00:00Z');
test('manual report accepts only overlapping months and requires receipt for claimed submission',()=>{
 assert.equal(validateReportMonth(publication,'2026-12',now),'2026-12');
 assert.equal(validateReportMonth(publication,'2027-01',now),'2027-01');
 for(const month of ['2026-11','2027-02','bad'])assert.throws(()=>validateReportMonth(publication,month,now),{status:400});
 assert.throws(()=>validateReportMonth({...publication,stoppedAt:'2026-12-16T10:00:00Z'},'2027-01',now),{status:400});
 assert.throws(()=>normalizeManualReport(publication,{month:'2026-12',status:'submitted',reference:''},now),{status:400});
 const entry=normalizeManualReport(publication,{month:'2026-12',status:'submitted',reference:'test receipt'},now);
 assert.equal(entry.source,'manual');assert.equal(entry.id,'campaign-2-2026-12');assert.equal(entry.reference,'test receipt');
});
