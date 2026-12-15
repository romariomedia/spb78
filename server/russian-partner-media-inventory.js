// Read-only retirement inventory. Static catalogue paths are not owned by this
// service and must never be treated as permission to remove a file.
export const PARTNER_MEDIA_GRACE_DAYS=7;
const DAY=86400000;
const pathOk=v=>typeof v==='string'&&/^\/catalog-photos\/partners\/[a-z0-9_-]+\.(?:webp|jpe?g|png|mp4)$/.test(v);
function pathsOf(value){
 const found=new Set(),pending=[value];
 while(pending.length){
  const v=pending.pop();
  if(pathOk(v))found.add(v);
  else if(Array.isArray(v))pending.push(...v);
  else if(v&&typeof v==='object')for(const x of Object.values(v))pending.push(x);
 }
 return found;
}
function campaignState(row,at){
 const end=Date.parse(row.ends_at);
 if(!Number.isFinite(end))return 'invalid_schedule';
 if(row.card?.retentionHold===true)return 'retention_hold';
 // Unpublished offers can be future drafts or temporarily paused.
 if(row.published!==true)return 'unpublished';
 if(end>at)return 'current_or_scheduled';
 if(end>at-PARTNER_MEDIA_GRACE_DAYS*DAY)return 'grace_period';
 return 'expired';
}
export function planPartnerMediaRetirement(campaigns,otherCards=[],at=Date.now()){
 if(!Array.isArray(campaigns)||!Array.isArray(otherCards)||!Number.isFinite(at))throw Error('PARTNER_MEDIA_INVENTORY_INVALID');
 const refs=new Map(),external=new Set();
 for(const card of otherCards)for(const path of pathsOf(card))external.add(path);
 for(const row of campaigns){
  const state=campaignState(row,at);
  for(const path of pathsOf(row.card)){
   const entries=refs.get(path)??[];entries.push({id:String(row.id),state,archiveConfirmed:row.card?.mediaArchiveConfirmed===true});refs.set(path,entries);
  }
 }
 const items=[...refs].sort(([a],[b])=>a.localeCompare(b)).map(([path,campaignRefs])=>{
  const reasons=new Set(campaignRefs.filter(x=>x.state!=='expired').map(x=>x.state));
  if(external.has(path))reasons.add('catalogue_reference');
  const eligible=reasons.size===0;
  if(eligible&&campaignRefs.some(x=>!x.archiveConfirmed))reasons.add('archive_not_confirmed');
  return {path,campaignIds:[...new Set(campaignRefs.map(x=>x.id))].sort(),state:!eligible?'protected':reasons.size?'awaiting_archive':'review_candidate',reasons:[...reasons].sort(),automaticDeletion:false};
 });
 const count=state=>items.filter(x=>x.state===state).length;
 return {asOf:new Date(at).toISOString(),graceDays:PARTNER_MEDIA_GRACE_DAYS,mode:'read_only',total:items.length,protected:count('protected'),awaitingArchive:count('awaiting_archive'),reviewCandidates:count('review_candidate'),items};
}
export function createRussianPartnerMediaInventory({pool,now=Date.now}={}){
 return Object.freeze({async preview(){
  // A single SQL statement supplies a consistent snapshot of known catalogues.
  // Include archived cards and drafts: their media may be restored later.
  const {rows:[data]}=await pool.query("SELECT COALESCE((SELECT jsonb_agg(jsonb_build_object('id',id,'card',card,'published',published,'ends_at',ends_at)) FROM sb78.feed_partner_offers),'[]'::jsonb) AS campaigns, COALESCE((SELECT jsonb_agg(card) FROM (SELECT card FROM sb78.place_catalog UNION ALL SELECT card FROM sb78.city_public_catalog) all_cards),'[]'::jsonb) AS other_cards");
  if(!data)throw Error('PARTNER_MEDIA_INVENTORY_UNAVAILABLE');
  return planPartnerMediaRetirement(data.campaigns,data.other_cards,now());
 }});
}

/** Authenticated paginated inventory: no storage operations. */
export function createRussianPartnerMediaAdmin({inventory,requireAdmin}={}){
 const fail=(code,status)=>Object.assign(Error(code),{code,status});
 return Object.freeze({async list(token,input={}){
  const session=await requireAdmin(token);
  if(session?.authorized!==true||!session.email)throw fail('ADMIN_ACCESS_DENIED',403);
  const {state='all',after=null,limit=20}=input??{};
  if(!['all','protected','awaiting_archive','review_candidate'].includes(state)||after!==null&&(!pathOk(after)||after.length>512)||!Number.isInteger(limit)||limit<1||limit>50)throw fail('ADMIN_INVALID_INPUT',400);
  const report=await inventory.preview();
  const matches=report.items.filter(x=>(state==='all'||x.state===state)&&(after===null||x.path.localeCompare(after)>0));
  const items=matches.slice(0,limit).map(x=>({...x,campaignIds:x.campaignIds.slice(0,20),campaignCount:x.campaignIds.length}));
  const {items:all,...summary}=report;
  return {...summary,items,nextCursor:matches.length>limit?items.at(-1).path:null};
 }});
}
