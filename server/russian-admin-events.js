import {normalizeCityDirectoryCard} from '../shared/city-directory-policy.js';
import {newEventPoster} from '../shared/new-event-poster.js';
import {assertAdminEventPoster,auditAdminEvent,patchRussianCityEvent} from './russian-city-directory.js';
import {enqueueCityEventPush} from './russian-city-event-push.js';
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const idOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,180}$/.test(v);
const view=r=>({id:r.id,city:r.city,revision:r.revision,published:r.published,archived:r.archived,card:r.card});
const known={CITY_DIRECTORY_INVALID:['ADMIN_INVALID_INPUT',400],CITY_DIRECTORY_NOT_FOUND:['ADMIN_EVENT_NOT_FOUND',404],CITY_DIRECTORY_STALE:['ADMIN_EVENT_STALE',409],CITY_DIRECTORY_CLOSED:['ADMIN_EVENT_CLOSED',409],CITY_DIRECTORY_NO_CHANGE:['ADMIN_EVENT_NO_CHANGE',409]};
function mapped(e){if(Object.hasOwn(known,e?.code))return fail(...known[e.code]);return e;}
function reviewedDate(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))throw fail('ADMIN_INVALID_INPUT');const n=Date.parse(v+'T00:00:00Z');if(!Number.isFinite(n)||new Date(n).toISOString().slice(0,10)!==v)throw fail('ADMIN_INVALID_INPUT');return v;}
function normalize(id,card,city){
 if(!card||card.id!==id||card.coverUrl&&!newEventPoster(card.coverUrl))throw fail('ADMIN_INVALID_INPUT');
 reviewedDate(card.checkedAt);
 try{return normalizeCityDirectoryCard('event',card,{city});}catch(e){throw mapped(e);}
}
export function createRussianAdminEvents({pool,requireAdmin,now=Date.now}={}){
 async function auth(token){const s=await requireAdmin(token);if(!s?.authorized||!s.email)throw fail('ADMIN_ACCESS_DENIED',403);return s.email;}
 return Object.freeze({
  async list(token,input={}){
   await auth(token);const {after=null,status='all',city='spb'}=input;
   if(!['spb','khb'].includes(city)||after!==null&&!idOk(after)||!['all','draft','published','archived'].includes(status)||Object.keys(input).some(k=>!['after','status','city'].includes(k)))throw fail('ADMIN_INVALID_INPUT');
   const {rows}=await pool.query("SELECT id,city,revision,published,archived,card FROM sb78.city_public_catalog WHERE kind='event' AND city=$3 AND ($1::varchar IS NULL OR id>$1) AND ($2='all' OR ($2='draft' AND NOT published AND NOT archived) OR ($2='published' AND published AND NOT archived) OR ($2='archived' AND archived)) ORDER BY id LIMIT 31",[after,status,city]);
   return {items:rows.slice(0,30).map(view),nextCursor:rows.length>30?rows[29].id:null};
  },
  async mutate(token,input={}){
   const email=await auth(token),{id,revision,operation,card,notify,officialSourceUrl,checkedAt,city='spb'}=input;
   if(!['spb','khb'].includes(city)||!idOk(id)||!Number.isSafeInteger(revision)||revision<0||!['save','publish','content','reschedule','cancel'].includes(operation)||Object.keys(input).some(k=>!['id','revision','operation','card','notify','officialSourceUrl','checkedAt','city'].includes(k)))throw fail('ADMIN_INVALID_INPUT');
   if(operation==='reschedule'||operation==='cancel'){
    if(revision<1||notify!==undefined||operation==='cancel'&&card!==undefined)throw fail('ADMIN_INVALID_INPUT');
    reviewedDate(checkedAt);
    if(operation==='reschedule')normalize(id,card,city);
    try{const x=await patchRussianCityEvent(pool,{id,revision,operation,city,...(operation==='reschedule'?{card}:{}) ,officialSourceUrl,checkedAt},{apply:true,now:now(),adminEmail:email});return {id,city,revision:x.revision,published:x.published,archived:x.archived,card:x.card};}catch(e){throw mapped(e);}
   }
   if(operation==='publish'&&(revision<1||typeof notify!=='boolean'||card!==undefined)||(operation==='save'||operation==='content')&&(notify!==undefined||!card)||officialSourceUrl!==undefined||checkedAt!==undefined)throw fail('ADMIN_INVALID_INPUT');
   const next=operation==='save'||operation==='content'?normalize(id,card,city):null;
   const db=await pool.connect();try{
    await db.query('BEGIN');await auth(token);
    const {rows:[old]}=await db.query("SELECT * FROM sb78.city_public_catalog WHERE kind='event' AND id=$1 FOR UPDATE",[id]);
    if((old?.revision??0)!==revision)throw fail('ADMIN_EVENT_STALE',409);
    if(operation==='content'){
     if(!old||old.city!==city||old.archived||!old.published||Date.parse(old.starts_at)<=now())throw fail('ADMIN_EVENT_CLOSED',409);
    }else if(old&&(old.city!==city||old.archived||old.published))throw fail('ADMIN_EVENT_CLOSED',409);
    let row;
    if(operation==='content'){
     // A presentation edit cannot change the event identity or its schedule.
     const fixed=['id','kind','title','sport','league','isMediaLeague','startsAt','dateKey','time','locationName','address'];
     if(fixed.some(k=>next[k]!==old.card[k])||next.startsAt!==Date.parse(old.starts_at)||!next.photo)throw fail('ADMIN_INVALID_INPUT');
     await assertAdminEventPoster(db,next.photo,old.card.photo);
     const fields=['description','photo','source','checkedAt','ticketUrl','organizerUrl'];
     if(fields.every(k=>next[k]===old.card[k]))throw fail('ADMIN_EVENT_NO_CHANGE',409);
     const updated={...old.card,...Object.fromEntries(fields.map(k=>[k,next[k]]))};
     row=(await db.query("UPDATE sb78.city_public_catalog SET card=$2::jsonb,event_schedule_revision=COALESCE(event_schedule_revision,revision),revision=revision+1,updated_at=now() WHERE kind='event' AND id=$1 RETURNING *",[id,JSON.stringify(updated)])).rows[0];
    }else if(operation==='save'){
     await assertAdminEventPoster(db,next.photo,old?.card?.photo);
     if(next.startsAt<=now())throw fail('ADMIN_INVALID_INPUT');
     if(old){row=(await db.query("UPDATE sb78.city_public_catalog SET card=$2::jsonb,starts_at=$3,revision=revision+1,updated_at=now() WHERE kind='event' AND id=$1 RETURNING *",[id,JSON.stringify(next),new Date(next.startsAt)])).rows[0];}
     else{row=(await db.query("INSERT INTO sb78.city_public_catalog(kind,id,city,card,starts_at,published) VALUES('event',$1,$4,$2::jsonb,$3,false) ON CONFLICT DO NOTHING RETURNING *",[id,JSON.stringify(next),new Date(next.startsAt),city])).rows[0];if(!row)throw fail('ADMIN_EVENT_STALE',409);}
    }else{
     if(!old||Date.parse(old.starts_at)<=now()||!newEventPoster(old.card.photo))throw fail('ADMIN_INVALID_INPUT');
     reviewedDate(old.card.checkedAt);await assertAdminEventPoster(db,old.card.photo,old.card.photo);
     row=(await db.query("UPDATE sb78.city_public_catalog SET published=true,revision=revision+1,updated_at=now() WHERE kind='event' AND id=$1 RETURNING *",[id])).rows[0];
     if(notify)await enqueueCityEventPush(db,id,now());
    }
    await auditAdminEvent(db,email,operation,id,old?{revision:old.revision,published:old.published}:null,{revision:row.revision,published:row.published,notify:notify===true});
    await db.query('COMMIT');return view(row);
   }catch(e){await db.query('ROLLBACK').catch(()=>{});throw mapped(e);}finally{db.release();}
  }
 });
}
