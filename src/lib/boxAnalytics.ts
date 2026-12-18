export const boxAnalyticsDays=[7,30,90] as const;
export type BoxAnalyticsDays=typeof boxAnalyticsDays[number];
const categories=['ticket','gear','coupon','certificate'] as const;
const reasons=['partner_refused','cannot_contact','terms_mismatch','other'] as const;
export type BoxAnalyticsCategory=typeof categories[number];
export type BoxAnalyticsGroup={category:BoxAnalyticsCategory;available:number;issued:number;received:number;usageConfirmed:number|null;needsHelp:number;awaiting:number;expiredPending:number;unlinkedIssued:number;receiptSeconds:number;reasons:Record<typeof reasons[number],number>};
export type BoxAnalytics={days:BoxAnalyticsDays;asOf:string;groups:BoxAnalyticsGroup[];usageConfirmed:number|null;audience:{recipients:number;trainedAfterClaim:number}|null};
const invalid=()=>new Error('Не удалось проверить статистику BOX.');
function record(v:unknown){if(!v||typeof v!=='object'||Array.isArray(v))throw invalid();return v as Record<string,unknown>;}
function count(v:unknown){if(typeof v!=='number'||!Number.isSafeInteger(v)||v<0)throw invalid();return v;}
export function parseBoxAnalytics(value:unknown,days:BoxAnalyticsDays,partner=false):BoxAnalytics{
 const r=record(value);if(!boxAnalyticsDays.includes(days)||r.days!==days||typeof r.asOf!=='string'||!Number.isFinite(Date.parse(r.asOf))||new Date(r.asOf).toISOString()!==r.asOf||!Array.isArray(r.groups)||r.groups.length!==categories.length)throw invalid();
 const items=r.groups.map(record);
 const groups=categories.map(category=>{
  const matches=items.filter(x=>x.category===category);if(matches.length!==1)throw invalid();
  const g=matches[0];if(!g)throw invalid();
  const rs=record(g.reasons),receiptSeconds=g.receiptSeconds;
  if(typeof receiptSeconds!=='number'||!Number.isFinite(receiptSeconds)||receiptSeconds<0)throw invalid();
  const group={category,available:count(g.available),issued:count(g.issued),received:count(g.received),usageConfirmed:g.usageConfirmed===null?null:count(g.usageConfirmed),needsHelp:count(g.needsHelp),awaiting:count(g.awaiting),expiredPending:count(g.expiredPending),unlinkedIssued:count(g.unlinkedIssued),receiptSeconds,reasons:{partner_refused:count(rs.partner_refused),cannot_contact:count(rs.cannot_contact),terms_mismatch:count(rs.terms_mismatch),other:count(rs.other)}};
  if((partner?group.usageConfirmed!==null:group.usageConfirmed===null||group.usageConfirmed>group.received)||group.issued!==group.received+group.needsHelp+group.awaiting||group.expiredPending>group.issued-group.received||group.unlinkedIssued>group.issued||partner&&group.unlinkedIssued!==0||Object.values(group.reasons).reduce((a,b)=>a+b,0)!==group.needsHelp||(!group.received&&receiptSeconds!==0))throw invalid();
  return group;
 });
 const usageConfirmed=r.usageConfirmed===null?null:count(r.usageConfirmed);
 const issued=groups.reduce((a,g)=>a+g.issued,0),received=groups.reduce((a,g)=>a+g.received,0);
 if(usageConfirmed!==null&&(usageConfirmed>received||partner&&issued<10)||!partner&&usageConfirmed!==groups.reduce((a,g)=>a+(g.usageConfirmed??0),0))throw invalid();
 const audience=r.audience===null?null:(()=>{const a=record(r.audience);return {recipients:count(a.recipients),trainedAfterClaim:count(a.trainedAfterClaim)};})();
 if(partner?audience!==null:!audience||audience.recipients>issued||audience.trainedAfterClaim>audience.recipients||(issued>0&&audience.recipients===0))throw invalid();
 return {days,asOf:r.asOf,groups,usageConfirmed,audience};
}
