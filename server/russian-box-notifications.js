import {randomUUID} from 'node:crypto';
const DAY=86400000,HOUR=3600000;
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const latest="LEFT JOIN LATERAL (SELECT action,actor,revision FROM sb78.box_fulfillment_events WHERE stock_id=c.stock_id ORDER BY revision DESC LIMIT 1) e ON true";
const active="u.status='active' AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND u.raw_profile->'isDemo' IS DISTINCT FROM 'true'::jsonb";
const visible="(n.kind NOT IN ('expiring','expired') OR (s.category<>'premium' AND s.redeem_until IS NOT NULL AND (n.kind='expiring' AND s.redeem_until>$2 AND (e.action IS NULL OR e.action='resolved') OR n.kind='expired' AND s.redeem_until<=$2 AND e.action IS DISTINCT FROM 'received')))";
export async function insertBoxNotice(db,{stockId,uid,kind,revision=0,at,visibleAt=at,pushUntil=null}){
 const {rows:[n]}=await db.query('INSERT INTO sb78.box_notifications(id,stock_id,kind,revision,created_at,visible_at) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(stock_id,kind,revision) DO NOTHING RETURNING id',[randomUUID(),stockId,kind,revision,at,visibleAt]);
 if(n&&pushUntil&&pushUntil>visibleAt)await db.query("INSERT INTO sb78.push_outbox(id,recipient_user_id,box_notification_id,kind,created_at,next_attempt_at,expires_at) VALUES($1,$2,$3,'box_reward',$4,$5,$6) ON CONFLICT DO NOTHING",['boxn_'+n.id,uid,n.id,at,visibleAt,pushUntil]);
}
export async function scheduleBoxNotices(db,{stockId,uid,category,validUntil,at}){
 await insertBoxNotice(db,{stockId,uid,kind:'assigned',at});
 if(category==='premium'||!validUntil)return;
 const expires=new Date(validUntil),due=new Date(Math.max(expires.getTime()-DAY,at.getTime()+HOUR));
 // Avoid immediate duplicate celebration and never send a reminder after expiry.
 if(due<expires)await insertBoxNotice(db,{stockId,uid,kind:'expiring',at,visibleAt:due,pushUntil:expires});
 if(expires>at)await insertBoxNotice(db,{stockId,uid,kind:'expired',at,visibleAt:expires});
}
export async function listBoxNotices(db,uid,now){
 const at=new Date(now);
 const {rows}=await db.query(`SELECT n.id,n.stock_id,n.kind,n.visible_at,n.read_at FROM sb78.box_notifications n
 JOIN sb78.box_claims c ON c.stock_id=n.stock_id AND c.user_id=$1 JOIN sb78.box_stock s ON s.id=c.stock_id JOIN sb78.users u ON u.id=c.user_id
 ${latest} WHERE ${active} AND n.visible_at<=$2 AND ${visible} ORDER BY n.visible_at DESC,n.id DESC LIMIT 100`,[uid,at]);
 return rows.map(r=>({id:'boxn_'+r.id,kind:'reward',rewardKind:r.kind,rewardId:r.stock_id,createdAt:r.visible_at,readAt:r.read_at}));
}
export async function readBoxNotice(db,uid,id,now){
 if(typeof id!=='string'||!id.startsWith('boxn_')||!uuid(id.slice(5)))throw fail('SOCIAL_INVALID_INPUT');
 const {rows:[r]}=await db.query(`UPDATE sb78.box_notifications n SET read_at=COALESCE(n.read_at,$3) FROM sb78.box_claims c JOIN sb78.users u ON u.id=c.user_id WHERE n.id=$1 AND n.stock_id=c.stock_id AND c.user_id=$2 AND n.visible_at<=$3 AND ${active} RETURNING n.read_at`,[id.slice(5),uid,new Date(now)]);
 if(!r)throw fail('SOCIAL_NOTIFICATION_NOT_FOUND',404);
 return {id,readAt:r.read_at};
}
export async function boxPushRecipient(db,job,now){
 const {rows:[r]}=await db.query(`SELECT u.raw_profile,n.stock_id,n.kind AS reward_kind FROM sb78.box_notifications n
 JOIN sb78.box_claims c ON c.stock_id=n.stock_id AND c.user_id=$2 JOIN sb78.box_stock s ON s.id=c.stock_id JOIN sb78.users u ON u.id=c.user_id
 ${latest} WHERE n.id=$1 AND n.read_at IS NULL AND n.visible_at<=$3 AND ${active}
 AND (n.kind='expiring' AND s.redeem_until>$3 AND (e.action IS NULL OR e.action='resolved') OR n.kind IN ('support_answered','received') AND e.actor='admin' AND e.revision=n.revision)`,[job.box_notification_id,job.recipient_user_id,new Date(now)]);
 return r??null;
}
