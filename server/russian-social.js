import {readAppLimits} from './russian-presentation.js';
import {publicationProfileEligible} from './russian-publication-eligibility.js';
import {cleanSettings} from './notification-policy.js';
import {randomUUID} from 'node:crypto';
import {CITIES} from '../shared/cities.js';
import {getDistrict,validateDistrictId} from '../shared/districts.js';
import {validateProfileInput} from './profile-input.js';
import {PUBLIC_CONSENT_GROUP_IDS,PUBLIC_DISSEMINATION_VERSION,publicConsentDocument,revokedPublicConsentDocument,publicConsentState,consentedPublicProfile} from './public-consent.js';

import {feedCutoff,FEED_RETENTION_DAYS} from '../shared/feed-retention.js';
import {FEED_PUBLICATION_CONSENT_VERSION} from '../shared/feed-publication.js';
export {FEED_PUBLICATION_CONSENT_VERSION};
const err=(code,status=400)=>Object.assign(new Error(code),{code,status});
const pick=(data,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(data,k)).map(k=>[k,data[k]]));
const iso=value=>value?new Date(value).toISOString():undefined;
const editable=['bio','sports','trainingLevel','trainingTimes','activeLooking','themeAccent','themeSurface','cityId','districtId','birthDate','hideBirthDate','phone','hidePhone'];
const ownFields=[...editable,'age','genderSet','adultConfirmed','avatar','photoPortfolio','hasRealPhoto','hasUsedGeolocation','rating','ratingCount','totalWorkouts','totalDailyMedals','dailyMedalStreak','medalTier','friendIds','likedUserIds','matchIds','trialPremiumEndsAt','welcomeTrialGrantedAt','registeredAt','provider','avatarAssetId','portfolioAssetIds'];
const record=row=>({
 ...pick(row.raw_profile||{},ownFields),id:row.id,name:row.display_name||'Спортсмен',email:row.email_normalized,
 gender:row.gender,bio:row.bio??row.raw_profile?.bio??'',districtId:row.district_id??row.raw_profile?.districtId??'',
 locationName:row.location_name,subscriptionPlan:row.subscription_plan,premiumUntil:iso(row.premium_until),isVerified:row.is_verified===true
});
const projectPublic=row=>{const p=consentedPublicProfile(row.id,{...record(row),...(row.raw_profile?.hideBirthDate===true?{age:undefined}:{}),publicDissemination:{active:row.consent_active,version:row.consent_version,groups:row.consent_groups,grantedAt:iso(row.consent_granted)}});if(!p)return null;if(row.consent_groups.includes('identity')&&row.raw_profile?.avatarAssetId)p.avatarAssetId=row.raw_profile.avatarAssetId;if(row.consent_groups.includes('portfolio')&&Array.isArray(row.raw_profile?.portfolioAssetIds))p.portfolioAssetIds=row.raw_profile.portfolioAssetIds;return p;};
const consentRaw=row=>row?{active:row.active,version:row.version,groups:row.groups,grantedAt:iso(row.granted_at),revokedAt:iso(row.revoked_at),purpose:row.purpose,recipients:row.recipients,conditions:row.conditions,prohibitions:row.prohibitions}:{};

async function active(db,uid,lock=false){
 const {rows}=await db.query(`SELECT * FROM sb78.users WHERE id=$1 AND status='active'${lock?' FOR UPDATE':''}`,[uid]);
 if(rows.length!==1||rows[0].raw_profile?.isSuspended===true)throw err('SOCIAL_ACCOUNT_UNAVAILABLE',403);
 return rows[0];
}
async function tx(pool,work){
 const client=await pool.connect();
 try{await client.query('BEGIN');const result=await work(client);await client.query('COMMIT');return result;}
 catch(e){await client.query('ROLLBACK').catch(()=>{});throw e;}finally{client.release();}
}
function checkedPatch(input,current){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!editable.includes(k)))throw err('SOCIAL_PROFILE_FIELDS_NOT_ALLOWED');
 let patch;try{patch=validateProfileInput(input);}catch{throw err('SOCIAL_INVALID_PROFILE');}
 if('cityId' in patch&&!Object.hasOwn(CITIES,patch.cityId))throw err('SOCIAL_INVALID_CITY');
 if('districtId' in patch){try{patch.districtId=validateDistrictId(patch.districtId);}catch{throw err('SOCIAL_INVALID_DISTRICT');}}
 const targetCity=patch.cityId??current.cityId;
 if(!Object.hasOwn(CITIES,targetCity))throw err('SOCIAL_INVALID_CITY');
 if(patch.districtId){const d=getDistrict(patch.districtId);if((d.region==='khb'?'khb':'spb')!==targetCity)throw err('SOCIAL_DISTRICT_CITY_MISMATCH');}
 if('cityId' in patch){patch.locationName=CITIES[targetCity].name;if(!('districtId' in patch)&&targetCity!==current.cityId)patch.districtId='';}
 if('birthDate' in patch&&patch.birthDate==='')patch.age=null;
 return patch;
}
const text=(value,max)=>typeof value==='string'&&value.trim().length<=max?value.trim():null;
const publicationConfirmed=body=>body?.publicConsentConfirmed===true&&body.publicConsentVersion===FEED_PUBLICATION_CONSENT_VERSION;
const checkId=id=>{if(typeof id!=='string'||!/^post_[a-f0-9-]{36}$/.test(id))throw err('SOCIAL_INVALID_POST');return id;};
const commentView=c=>({id:c.id,postId:c.post_id,authorId:c.author_user_id,authorName:c.display_name||'Спортсмен',authorAvatar:c.avatar_url||'',content:c.content,createdAt:iso(c.created_at)});
const postView=row=>({id:row.id,authorId:row.author_user_id,authorName:row.display_name||'Спортсмен',authorAvatar:row.avatar_url||'',authorPlan:row.subscription_plan,sportTag:row.sport_tag||'',content:row.content||'',...(row.media_asset_id?{mediaAssetId:row.media_asset_id,mediaType:row.media_type}:{}),createdAt:iso(row.created_at)});
const commentCursor=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,180}$/.test(v);
async function loadPosts(db,rows,uid,summary=false){
 if(summary){
  if(!rows.length)return [];
  const ids=rows.map(row=>row.id);
  const {rows:stats}=await db.query(`WITH ids AS (SELECT unnest($1::varchar[]) AS id),
    likes AS (SELECT l.post_id,count(*)::int AS count,COALESCE(bool_or(l.user_id=$3),false) AS liked FROM sb78.feed_likes l JOIN sb78.users u ON u.id=l.user_id AND u.status='active' WHERE l.post_id=ANY($1::varchar[]) GROUP BY l.post_id),
    comments AS (SELECT c.post_id,count(*)::int AS count FROM sb78.feed_comments c JOIN sb78.users u ON u.id=c.author_user_id AND u.status='active' WHERE c.status='active' AND c.publication_consent_version=$2 AND c.post_id=ANY($1::varchar[]) GROUP BY c.post_id)
    SELECT ids.id,COALESCE(likes.count,0) AS likes_count,COALESCE(likes.liked,false) AS liked,COALESCE(comments.count,0) AS comments_count FROM ids LEFT JOIN likes ON likes.post_id=ids.id LEFT JOIN comments ON comments.post_id=ids.id`,[ids,FEED_PUBLICATION_CONSENT_VERSION,uid]);
  const byId=new Map(stats.map(s=>[s.id,s]));
  return rows.map(row=>{const s=byId.get(row.id);return {...postView(row),format:'summary',likesCount:s.likes_count,likedByViewer:s.liked,commentsCount:s.comments_count};});
 }
 if(!rows.length)return [];
 const ids=rows.map(row=>row.id);
 const likes=(await db.query(`SELECT l.post_id,l.user_id FROM sb78.feed_likes l JOIN sb78.users u ON u.id=l.user_id AND u.status='active' WHERE l.post_id=ANY($1::varchar[]) ORDER BY l.created_at,l.user_id`,[ids])).rows;
 const comments=(await db.query(`SELECT c.id,c.post_id,c.author_user_id,c.content,c.created_at,u.display_name,u.avatar_url FROM sb78.feed_comments c
 JOIN sb78.users u ON u.id=c.author_user_id AND u.status='active'
 WHERE c.status='active' AND c.publication_consent_version=$2 AND c.post_id=ANY($1::varchar[]) ORDER BY c.created_at,c.id`,[ids,FEED_PUBLICATION_CONSENT_VERSION])).rows;
 const liked=new Map(ids.map(id=>[id,[]])),discussions=new Map(ids.map(id=>[id,[]]));
 for(const l of likes)liked.get(l.post_id).push(l.user_id);
 for(const c of comments)discussions.get(c.post_id).push(commentView(c));
 return rows.map(row=>{const ownComments=discussions.get(row.id);return {...postView(row),likes:liked.get(row.id),commentsCount:ownComments.length,comments:ownComments};});
}
const postSelect=`SELECT p.id,p.author_user_id,p.sport_tag,p.content,p.created_at,p.media_asset_id,p.media_type,u.display_name,u.avatar_url,u.subscription_plan
 FROM sb78.feed_posts p JOIN sb78.users u ON u.id=p.author_user_id AND u.status='active'
 WHERE p.status='active' AND p.publication_consent_version=$1 AND p.legacy_media_url IS NULL AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND (p.media_asset_id IS NULL OR EXISTS (SELECT 1 FROM sb78.media_assets a WHERE a.id=p.media_asset_id AND a.owner_user_id=p.author_user_id AND a.provider='supabase_storage' AND a.public_url='' AND a.metadata->>'visibility'='private' AND a.cleanup_state='live' AND ((p.media_type='image' AND a.media_type='image' AND a.mime_type='image/jpeg' AND a.metadata->>'purpose'='feed-image') OR (p.media_type='video' AND a.media_type='video' AND a.mime_type='video/mp4' AND a.metadata->>'purpose'='feed-video' AND a.bytes<=8388608))))`;
async function onePost(db,id,at,lock=false){
 const {rows}=await db.query(postSelect+' AND p.id=$2 AND p.created_at>$3 AND p.created_at<=$4'+(lock?' FOR UPDATE OF p':''),[FEED_PUBLICATION_CONSENT_VERSION,id,feedCutoff(at),new Date(at)]);
 if(rows.length!==1)throw err('SOCIAL_POST_NOT_FOUND',404);return rows[0];
}

/** Stage-only profile, discovery and text feed service. All methods take a uid
 * established by verified local Auth, never a client-provided subject. */
export function createRussianSocialService({pool,now=Date.now,allowImages=false,allowVideos=false}={}){
 if(!pool)throw err('SOCIAL_NOT_CONFIGURED',503);
 return Object.freeze({
  async profile(uid){const row=await active(pool,uid);return {profile:{...record(row),publicationEligible:await publicationProfileEligible(pool,row)}};},
  async updateProfile(uid,updates){return tx(pool,async db=>{
   const row=await active(db,uid,true),patch=checkedPatch(updates,record(row));
   const next={...row.raw_profile,...patch};
   const birthDate=Object.hasOwn(patch,'birthDate')?(patch.birthDate||null):row.birth_date;
   const {rows}=await db.query(`UPDATE sb78.users SET raw_profile=$2::jsonb,bio=$3,district_id=$4,location_name=$5,birth_date=$6,updated_at=now() WHERE id=$1 RETURNING *`,[uid,JSON.stringify(next),next.bio??row.bio,next.districtId??row.district_id,next.locationName??row.location_name,birthDate]);
   return {profile:{...record(rows[0]),publicationEligible:await publicationProfileEligible(db,rows[0],true)}};
  });},
  async notificationSettings(uid){
   const row=await active(pool,uid);return {settings:cleanSettings(row.raw_profile?.notificationSettings)};
  },
  async updateNotificationSettings(uid,patch){
   const keys=['messages','friends','trainings','rewards','quiet','quietStart','quietEnd'];
   if(!patch||typeof patch!=='object'||Array.isArray(patch)||!Object.keys(patch).length||Object.entries(patch).some(([k,v])=>!keys.includes(k)||(['quietStart','quietEnd'].includes(k)?!Number.isInteger(v)||v<0||v>23:typeof v!=='boolean')))throw err('SOCIAL_INVALID_NOTIFICATION_SETTINGS');
   return tx(pool,async db=>{
    const row=await active(db,uid,true),settings=cleanSettings({...cleanSettings(row.raw_profile?.notificationSettings),...patch});
    await db.query("UPDATE sb78.users SET raw_profile=COALESCE(raw_profile,'{}'::jsonb)||jsonb_build_object('notificationSettings',$2::jsonb),updated_at=now() WHERE id=$1",[uid,JSON.stringify(settings)]);
    return {settings};
   });
  },
  async consent(uid,body={}){
   const op=body.operation||'get';
   if(op==='get'){await active(pool,uid);const {rows}=await pool.query('SELECT * FROM sb78.public_dissemination_consents WHERE user_id=$1',[uid]);return {version:PUBLIC_DISSEMINATION_VERSION,availableGroups:PUBLIC_CONSENT_GROUP_IDS,consent:publicConsentState({publicDissemination:consentRaw(rows[0])})};}
   if(!['grant','revoke'].includes(op))throw err('SOCIAL_INVALID_CONSENT_OPERATION');
   if(op==='grant'&&(body.confirmed!==true||body.version!==PUBLIC_DISSEMINATION_VERSION))throw err('SOCIAL_CONSENT_REQUIRED',409);
   return tx(pool,async db=>{
    await active(db,uid,true);
    const prior=(await db.query('SELECT * FROM sb78.public_dissemination_consents WHERE user_id=$1',[uid])).rows[0];
    let doc;try{doc=op==='grant'?publicConsentDocument(uid,body.groups,new Date(now())):revokedPublicConsentDocument(uid,consentRaw(prior),new Date(now()));}catch{throw err('SOCIAL_INVALID_CONSENT_GROUPS');}
    await db.query(`INSERT INTO sb78.public_dissemination_consents(user_id,active,version,groups,granted_at,revoked_at,purpose,recipients,conditions,prohibitions)
     VALUES($1,$2,$3,$4::jsonb,$5,$6,$7,$8,$9,$10) ON CONFLICT(user_id) DO UPDATE SET active=excluded.active,version=excluded.version,groups=excluded.groups,granted_at=excluded.granted_at,revoked_at=excluded.revoked_at,purpose=excluded.purpose,recipients=excluded.recipients,conditions=excluded.conditions,prohibitions=excluded.prohibitions,updated_at=now()`,
     [uid,doc.active,doc.version,JSON.stringify(doc.groups),doc.grantedAt||null,doc.revokedAt||null,doc.purpose,doc.recipients,doc.conditions,doc.prohibitions]);
    await db.query('INSERT INTO sb78.public_consent_events(id,user_id,action,version,groups,evidence,occurred_at) VALUES($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7)',[randomUUID(),uid,op,doc.version,JSON.stringify(doc.groups),JSON.stringify(doc),new Date(now()).toISOString()]);
    return {ok:true,consent:publicConsentState({publicDissemination:doc})};
   });
  },
  async discover(uid,city){
   const viewer=await active(pool,uid);if(!Object.hasOwn(CITIES,city))throw err('SOCIAL_INVALID_CITY');
   const {rows}=await pool.query(`SELECT u.*,c.active AS consent_active,c.version AS consent_version,c.groups AS consent_groups,c.granted_at AS consent_granted FROM sb78.users u JOIN sb78.public_dissemination_consents c ON c.user_id=u.id
    WHERE u.status='active' AND u.id<>$1 AND u.raw_profile->>'cityId'=$2 AND c.active AND c.version=$3 AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND NOT (COALESCE(u.raw_profile->'blockedUserIds','[]'::jsonb) ? $1) AND NOT (u.id=ANY($4::varchar[])) ORDER BY u.id LIMIT 100`,[uid,city,PUBLIC_DISSEMINATION_VERSION,Array.isArray(viewer.raw_profile?.blockedUserIds)?viewer.raw_profile.blockedUserIds.filter(v=>typeof v==='string'):[]]);
   return {profiles:rows.map(projectPublic).filter(Boolean)};
  },
  async nearby(uid){
   const viewer=await active(pool,uid),city=viewer.raw_profile?.cityId,district=viewer.district_id??viewer.raw_profile?.districtId??'',d=getDistrict(district);
   if(!d||!Object.hasOwn(CITIES,city)||(d.region==='khb'?'khb':'spb')!==city)return {districtId:null,profiles:[],hasMore:false};
   const {rows}=await pool.query(`SELECT u.*,c.active AS consent_active,c.version AS consent_version,c.groups AS consent_groups,c.granted_at AS consent_granted
    FROM sb78.users viewer JOIN sb78.users u ON u.id<>viewer.id JOIN sb78.public_dissemination_consents c ON c.user_id=u.id
    WHERE viewer.id=$1 AND viewer.status='active' AND viewer.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb
    AND viewer.raw_profile->>'cityId'=$2 AND COALESCE(viewer.district_id,viewer.raw_profile->>'districtId')=$3
    AND u.status='active' AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb
    AND u.raw_profile->>'cityId'=$2 AND COALESCE(u.district_id,u.raw_profile->>'districtId')=$3
    AND c.active AND c.version=$4 AND c.groups ? 'location' AND c.groups ? 'identity'
    AND NOT COALESCE(viewer.raw_profile->'blockedUserIds' ? u.id,false) AND NOT COALESCE(u.raw_profile->'blockedUserIds' ? viewer.id,false)
    ORDER BY u.id LIMIT 101`,[uid,city,district,PUBLIC_DISSEMINATION_VERSION]);
   return {districtId:district,profiles:rows.slice(0,100).map(projectPublic).filter(Boolean).map(({lat,lng,lastGeoAt,hasUsedGeolocation,...p})=>p),hasMore:rows.length>100};
  },
  async relatedProfiles(uid,ids){
   if(!Array.isArray(ids)||ids.length>100||new Set(ids).size!==ids.length||ids.some(id=>typeof id!=='string'||! /^[A-Za-z0-9_-]{1,128}$/.test(id)||id===uid))throw err('SOCIAL_INVALID_INPUT');
   await active(pool,uid);
   if(!ids.length)return {profiles:[]};
   const {rows}=await pool.query(`SELECT u.*,c.active AS consent_active,c.version AS consent_version,c.groups AS consent_groups,c.granted_at AS consent_granted
    FROM sb78.users viewer JOIN sb78.users u ON u.id=ANY($2::varchar[])
    JOIN sb78.public_dissemination_consents c ON c.user_id=u.id
    WHERE viewer.id=$1 AND viewer.status='active' AND viewer.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb
    AND u.status='active' AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND c.active AND c.version=$3
    AND NOT (COALESCE(viewer.raw_profile->'blockedUserIds','[]'::jsonb) ? u.id)
    AND NOT (COALESCE(u.raw_profile->'blockedUserIds','[]'::jsonb) ? viewer.id)
    AND (EXISTS (SELECT 1 FROM sb78.friendships f WHERE f.user_id=viewer.id AND f.friend_user_id=u.id)
     OR EXISTS (SELECT 1 FROM sb78.friend_requests f WHERE f.status='pending' AND ((f.from_user_id=viewer.id AND f.to_user_id=u.id) OR (f.to_user_id=viewer.id AND f.from_user_id=u.id)))
     OR EXISTS (SELECT 1 FROM sb78.match_pairs m WHERE m.active AND ((m.first_user_id=viewer.id AND m.second_user_id=u.id) OR (m.second_user_id=viewer.id AND m.first_user_id=u.id)))
     OR EXISTS (SELECT 1 FROM sb78.trainer_bookings b WHERE b.status='accepted' AND ((b.trainer_user_id=viewer.id AND b.client_user_id=u.id) OR (b.client_user_id=viewer.id AND b.trainer_user_id=u.id))) 
     OR EXISTS (SELECT 1 FROM sb78.city_meetings m JOIN sb78.city_public_catalog c2 ON c2.kind=m.kind AND c2.id=m.catalog_id JOIN sb78.city_meeting_members a ON a.meeting_id=m.id AND a.user_id=viewer.id AND a.joined JOIN sb78.city_meeting_members b ON b.meeting_id=m.id AND b.user_id=u.id AND b.joined WHERE m.kind='event' AND m.status='open' AND c2.city='spb' AND c2.published AND NOT c2.archived AND c2.starts_at=m.starts_at AND m.starts_at + interval '6 hours' > now()))
    ORDER BY u.id`,[uid,ids,PUBLIC_DISSEMINATION_VERSION]);
   return {profiles:rows.map(projectPublic).filter(Boolean)};
  },
  async listFeed(uid,cursor,summary=false){
   if(typeof summary!=='boolean')throw err('SOCIAL_INVALID_FEED_OPERATION');
   await active(pool,uid);if(cursor!==undefined&&cursor!==null)checkId(cursor);
   const at=now();
   const {rows}=await pool.query(postSelect+' AND p.created_at>$3 AND p.created_at<=$4 AND ($2::varchar IS NULL OR p.id>$2) ORDER BY p.id LIMIT 50',[FEED_PUBLICATION_CONSENT_VERSION,cursor??null,feedCutoff(at),new Date(at)]);
   return {posts:await loadPosts(pool,rows,uid,summary),nextCursor:rows.length===50?rows.at(-1).id:null,retentionDays:FEED_RETENTION_DAYS};
  },
  async listComments(uid,{postId,cursor=null}={}){
   await active(pool,uid);const id=checkId(postId);
   if(cursor!==null&&!commentCursor(cursor))throw err('SOCIAL_INVALID_COMMENT');
   await onePost(pool,id,now());
   if(cursor!==null&&!(await pool.query('SELECT 1 FROM sb78.feed_comments WHERE post_id=$1 AND id=$2',[id,cursor])).rowCount)throw err('SOCIAL_INVALID_COMMENT');
   const {rows}=await pool.query(`SELECT c.id,c.post_id,c.author_user_id,c.content,c.created_at,u.display_name,u.avatar_url FROM sb78.feed_comments c
    JOIN sb78.users u ON u.id=c.author_user_id AND u.status='active'
    WHERE c.post_id=$1 AND c.status='active' AND c.publication_consent_version=$2 AND ($3::varchar IS NULL OR (c.created_at,c.id)<(SELECT created_at,id FROM sb78.feed_comments WHERE post_id=$1 AND id=$3))
    ORDER BY c.created_at DESC,c.id DESC LIMIT 51`,[id,FEED_PUBLICATION_CONSENT_VERSION,cursor]);
   const page=rows.slice(0,50);return {postId:id,comments:page.map(commentView),nextCursor:rows.length>50?page.at(-1).id:null};
  },
  async createPost(uid,body={}){return tx(pool,async db=>{
   if(body.summary!==undefined&&typeof body.summary!=='boolean')throw err('SOCIAL_INVALID_FEED_OPERATION');
   const user=await active(db,uid,true);if(!await publicationProfileEligible(db,user,true))throw err('SOCIAL_VERIFICATION_REQUIRED',403);
   if(!publicationConfirmed(body))throw err('SOCIAL_PUBLICATION_CONSENT_REQUIRED',409);
   if(body.mediaUrl||body.mediaType||body.mediaAssetId&&!allowImages&&!allowVideos)throw err('SOCIAL_MEDIA_NOT_READY',409);
   const asset=body.mediaAssetId??null;let assetType=null;
   if(asset!==null){if(typeof asset!=='string'||! /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(asset))throw err('SOCIAL_INVALID_POST');
    const found=await db.query("SELECT media_type FROM sb78.media_assets WHERE id=$1 AND owner_user_id=$2 AND provider='supabase_storage' AND public_url='' AND metadata->>'visibility'='private' AND cleanup_state='live' AND (($3 AND media_type='image' AND mime_type='image/jpeg' AND metadata->>'purpose'='feed-image') OR ($4 AND media_type='video' AND mime_type='video/mp4' AND metadata->>'purpose'='feed-video' AND bytes<=8388608)) FOR SHARE",[asset,uid,allowImages,allowVideos]);if(!found.rowCount)throw err('MEDIA_NOT_FOUND',404);assetType=found.rows[0].media_type;
   }
   const content=text(body.content,2000),sportTag=text(body.sportTag??'',120);if(content===null||(!content&&!asset)||sportTag===null)throw err('SOCIAL_INVALID_POST');
   const at=now();
   const {rows:[quota]}=await db.query('SELECT count(*)::int AS n FROM sb78.feed_posts WHERE author_user_id=$1 AND created_at>$2',[uid,new Date(at-86400000)]);
   if(quota.n>=(await readAppLimits(db)).feed)throw err('SOCIAL_PUBLICATION_LIMIT',429);
   const id='post_'+randomUUID(),date=new Date(at).toISOString();
   await db.query('INSERT INTO sb78.feed_posts(id,author_user_id,sport_tag,content,publication_consent_version,publication_consent_at,created_at,media_asset_id,media_type) VALUES($1,$2,$3,$4,$5,$6,$6,$7,$8)',[id,uid,sportTag,content,FEED_PUBLICATION_CONSENT_VERSION,date,asset,assetType]);
   return {ok:true,post:(await loadPosts(db,[await onePost(db,id,at)],uid,body.summary===true))[0]};
  });},
  async mutateFeed(uid,body={}){return tx(pool,async db=>{
   if(body.summary!==undefined&&typeof body.summary!=='boolean')throw err('SOCIAL_INVALID_FEED_OPERATION');
   const user=await active(db,uid,true),id=checkId(body.postId);
   if(body.operation==='remove'){
    const {rows:[p]}=await db.query("SELECT author_user_id,status FROM sb78.feed_posts WHERE id=$1 FOR UPDATE",[id]);
    if(!p)throw err('SOCIAL_POST_NOT_FOUND',404);
    if(p.author_user_id!==uid)throw err('SOCIAL_POST_OWNER_REQUIRED',403);
    if(p.status==='removed')return {ok:true};
    if(!['active','hidden'].includes(p.status))throw err('SOCIAL_POST_NOT_FOUND',404);
    await db.query("UPDATE sb78.feed_posts SET status='removed',moderation_revision=moderation_revision+1,updated_at=now() WHERE id=$1",[id]);return {ok:true};
   }
   const post=await onePost(db,id,now(),true);
   if(body.operation==='like'){
    const removed=await db.query('DELETE FROM sb78.feed_likes WHERE post_id=$1 AND user_id=$2',[id,uid]);
    if(!removed.rowCount)await db.query('INSERT INTO sb78.feed_likes(post_id,user_id) VALUES($1,$2)',[id,uid]);
    return {liked:!removed.rowCount,post:(await loadPosts(db,[post],uid,body.summary===true))[0]};
   }
   if(body.operation==='comment'){
    if(!publicationConfirmed(body))throw err('SOCIAL_PUBLICATION_CONSENT_REQUIRED',409);
    const content=text(body.content,500);if(!content)throw err('SOCIAL_INVALID_COMMENT');
    const commentId='c_'+randomUUID(),createdAt=new Date(now()).toISOString();
    await db.query('INSERT INTO sb78.feed_comments(id,post_id,author_user_id,content,created_at,publication_consent_version,publication_consent_at) VALUES($1,$2,$3,$4,$5,$6,$5)',[commentId,id,uid,content,createdAt,FEED_PUBLICATION_CONSENT_VERSION]);
    return {comment:{id:commentId,postId:id,authorId:uid,authorName:user.display_name||'Спортсмен',authorAvatar:user.avatar_url||'',content,createdAt},post:(await loadPosts(db,[post],uid,body.summary===true))[0]};
   }
   throw err('SOCIAL_INVALID_FEED_OPERATION');
  });}
 });
}
