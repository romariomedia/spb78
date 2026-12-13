import {AD_RULES_VERSION} from '../shared/partner-ad-rules.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {activeAccount,assertRevision,ownCampaign,ownerTransition,reviewCampaign,canCountCampaign,campaignMetricKey,publicCampaign} from '../server/partner-business.js';
import {partnerIsPublished} from '../server/partners.js';
import {guestItem} from '../server/guest-catalog.js';
const now=Date.parse('2026-12-13T12:00:00Z'),account={name:'Фитнес клуб',enabled:true},draft={businessOwnerId:'club',reviewStatus:'draft',revision:1};
const input={rulesAccepted:true,rulesVersion:AD_RULES_VERSION,offerTitle:'Скидка 20%',description:'Абонемент на первый месяц',advertiserName:'ООО Фитнес',advertiserInn:'7801234567',endAt:'2027-01-01T12:00:00Z',coverUrl:'https://example.com/banner.jpg',ctaUrl:'https://example.com/action',promoCode:'SB78'};
const snap=(data)=>({exists:!!data,data:()=>data});
test('partner ownership, disabled access and revisions fail closed',()=>{
 assert.throws(()=>activeAccount(snap()),{status:403});assert.throws(()=>activeAccount(snap({enabled:false})),{status:403});assert.equal(activeAccount(snap(account)),account);
 assert.throws(()=>ownCampaign(snap(draft),'another'),{status:404});assert.equal(ownCampaign(snap(draft),'club'),draft);assert.throws(()=>assertRevision(draft,0),{status:409});
});
test('partner cannot set publication, priority, identity or compliance metadata',()=>{
 const pending={...draft,revision:draft.revision+1,...ownerTransition(draft,'submit',{...input,isActive:true,isAdvertising:false,priority:100,name:'spoof',businessOwnerId:'victim',reviewStatus:'approved',erid:'fake',ordName:'fake'},account,now)};
 assert.equal(pending.businessOwnerId,'club');assert.equal(pending.isActive,false);assert.equal(pending.isAdvertising,true);assert.equal(pending.reviewStatus,'pending');assert.equal(pending.name,account.name);assert.equal(pending.priority,50);assert.equal(pending.erid,'');assert.equal(partnerIsPublished(pending,now),false);
 assert.throws(()=>ownerTransition(pending,'save',input,account,now),{status:409});
 assert.throws(()=>reviewCampaign(pending,'approve',{},now),{status:400});
 const approved={...pending,...reviewCampaign(pending,'approve',{erid:'exampleErid',ordName:'ORD',adContractNumber:'PILOT-1',adContractDate:'2026-12-13',moderationConfirmed:true,reportingConfirmed:true},now)};
 assert.equal(partnerIsPublished(approved,now),true);assert.equal(partnerIsPublished({...approved,rulesAcceptedAt:''},now),false);assert.equal(partnerIsPublished({...approved,reviewStatus:'pending'},now),false);assert.equal(partnerIsPublished(approved,Date.parse('2027-01-01T12:00:00Z')),false);
 assert.equal(guestItem('partners','id',approved,now),null);assert.equal(publicCampaign(approved,'id').businessOwnerId,undefined);
 const withdrawn={...approved,...ownerTransition(approved,'withdraw',{},account,now)};assert.equal(withdrawn.reviewStatus,'draft');assert.equal(withdrawn.erid,'');assert.equal(partnerIsPublished(withdrawn,now),false);
});
test('submission validates content and rejection / pause are non-public',()=>{
 for(const patch of [{endAt:''},{coverUrl:''},{advertiserInn:'x'},{ctaUrl:'javascript:alert(1)'}])assert.throws(()=>ownerTransition(draft,'submit',{...input,...patch},account,now),{status:400});
 const pending={...draft,revision:draft.revision+1,...ownerTransition(draft,'submit',input,account,now)};assert.throws(()=>reviewCampaign(pending,'reject',{reviewNote:''},now),{status:400});
 const rejected={...pending,...reviewCampaign(pending,'reject',{reviewNote:'Уточнить условия'},now)};assert.equal(rejected.reviewStatus,'rejected');assert.equal(rejected.isActive,false);assert.equal(ownerTransition(rejected,'submit',input,account,now).reviewStatus,'pending');
 const approved={...pending,...reviewCampaign(pending,'approve',{erid:'exampleErid',ordName:'ORD',adContractNumber:'PILOT-1',adContractDate:'2026-12-13',moderationConfirmed:true,reportingConfirmed:true},now)};const paused={...approved,...reviewCampaign(approved,'pause',{reviewNote:'Приостановить'},now)};assert.equal(partnerIsPublished(paused,now),false);assert.throws(()=>reviewCampaign(paused,'approve',{},now),{status:409});
});
test('metrics count only eligible published campaigns, not self traffic, deduplicate per Moscow day',()=>{
 const pending={...draft,revision:draft.revision+1,...ownerTransition(draft,'submit',input,account,now)};const approved={...pending,...reviewCampaign(pending,'approve',{erid:'exampleErid',ordName:'ORD',adContractNumber:'PILOT-1',adContractDate:'2026-12-13',moderationConfirmed:true,reportingConfirmed:true},now)};
 assert.equal(canCountCampaign(approved,'club','view',now),false);assert.equal(canCountCampaign(pending,'visitor','view',now),false);assert.equal(canCountCampaign(approved,'visitor','view',now),true);assert.equal(canCountCampaign({...approved,ctaUrl:''},'visitor','click',now),false);
 const k=campaignMetricKey('visitor','id','view',now);assert.equal(k,campaignMetricKey('visitor','id','view',now+3600000));assert.notEqual(k,campaignMetricKey('visitor','id','view',now+86400000));assert.notEqual(k,campaignMetricKey('visitor','id','click',now));
});

test('policy confirmation is explicit, versioned and followed by documented review',()=>{
 assert.throws(()=>ownerTransition(draft,'submit',{...input,rulesAccepted:false},account,now),{status:400});
 assert.throws(()=>ownerTransition(draft,'submit',{...input,rulesVersion:'old'},account,now),{status:400});
 assert.equal(ownerTransition(draft,'save',{...input,rulesAccepted:false},account,now).rulesVersion,'');
 const pending={...draft,revision:draft.revision+1,...ownerTransition(draft,'submit',{...input,rulesAcceptedAt:'fake'},account,now)};
 assert.equal(pending.rulesAcceptedAt,new Date(now).toISOString());assert.equal(pending.rulesAcceptedRevision,pending.revision);
 const review={erid:'exampleErid',ordName:'ORD',adContractNumber:'PILOT-1',adContractDate:'2026-12-13',moderationConfirmed:true,reportingConfirmed:true};
 assert.throws(()=>reviewCampaign({...pending,rulesVersion:'old'},'approve',review,now),{status:409});
 assert.throws(()=>reviewCampaign(pending,'approve',{...review,moderationConfirmed:false},now),{status:400});
 assert.throws(()=>reviewCampaign(pending,'approve',{...review,adContractNumber:''},now),{status:400});
 assert.throws(()=>reviewCampaign(pending,'approve',{...review,reportingConfirmed:false},now),{status:400});
 assert.throws(()=>reviewCampaign(pending,'approve',{...review,adContractDate:'2026-12-15'},now),{status:400});
 assert.throws(()=>reviewCampaign(pending,'approve',{...review,placements:['bad']},now),{status:400});
 assert.deepEqual(reviewCampaign(pending,'approve',{...review,placements:['city','feed','city']},now).placements,['feed','city']);
 assert.equal(reviewCampaign(pending,'approve',review,now).moderationConfirmedAt,new Date(now).toISOString());
});

test('downloadable rules are identical to the versioned text used in the cabinet',async()=>{
 const {readFile}=await import('node:fs/promises');
 const {AD_RULES_DATE,AD_RULES_TITLE,AD_RULES_SECTIONS,AD_RULES_SOURCES}=await import('../shared/partner-ad-rules.js');
 const expected='\uFEFF'+[AD_RULES_TITLE,'Редакция: '+AD_RULES_DATE+' / '+AD_RULES_VERSION,...AD_RULES_SECTIONS.flatMap(s=>['',s.heading,...s.body]),'','Нормативные источники',...AD_RULES_SOURCES.map(s=>s.label+': '+s.url)].join('\n\n')+'\n';
 assert.equal(await readFile(new URL('../public/legal/'+AD_RULES_VERSION.toLowerCase()+'.txt',import.meta.url),'utf8'),expected);
});
