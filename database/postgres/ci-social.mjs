import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianSocialService,FEED_PUBLICATION_CONSENT_VERSION} from '../../server/russian-social.js';
import {PUBLIC_DISSEMINATION_VERSION} from '../../server/public-consent.js';
import {createRussianStories} from '../../server/russian-stories.js';
import {createRussianStageApp} from '../../server/russian-stage-app.js';
if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Integration test must run only in synthetic CI');
const pool=createRussianPostgresPool(),a=randomUUID(),b=randomUUID(),c=randomUUID();
const now=()=>Date.parse('2027-01-03T00:00:00Z'),service=createRussianSocialService({pool,now});
const consent={operation:'grant',confirmed:true,version:PUBLIC_DISSEMINATION_VERSION,groups:['identity','profile']};
const publication={publicConsentConfirmed:true,publicConsentVersion:FEED_PUBLICATION_CONSENT_VERSION};
async function fixture(id,name,city,verified,premium){
 await pool.query(`INSERT INTO sb78.users(id,email_normalized,display_name,gender,location_name,is_verified,subscription_plan,premium_until,raw_profile)
 VALUES($1,$2,$3,'male',$4,$5,$6,$7,$8::jsonb)`,[id,id+'@example.test',name,city==='khb'?'Хабаровск':'Санкт-Петербург',verified,premium?'premium':'free',premium?'2027-02-01T00:00:00Z':null,JSON.stringify({cityId:city,bio:'',sports:[],phone:'private-fixture-phone',hiddenFixture:'never-return'})]);
 await pool.query("INSERT INTO sb78.user_identities(user_id,provider,provider_user_id) VALUES($1,'supabase',$1)",[id]);
}
try{
 await fixture(a,'Synthetic A','khb',true,true);await fixture(b,'Synthetic B','khb',false,true);await fixture(c,'Synthetic C','spb',true,false);
 const defaults=(await service.notificationSettings(a)).settings;assert.equal(defaults.messages,true);
 await Promise.all([service.updateNotificationSettings(a,{messages:false}),service.updateNotificationSettings(a,{quiet:true,quietStart:22,quietEnd:7})]);
 const prefs=(await service.notificationSettings(a)).settings;assert.equal(prefs.messages,false);assert.equal(prefs.quiet,true);assert.equal(prefs.quietStart,22);assert.equal((await service.notificationSettings(b)).settings.messages,true);
 await assert.rejects(service.updateNotificationSettings(a,{quietStart:24}),{code:'SOCIAL_INVALID_NOTIFICATION_SETTINGS'});
 await assert.rejects(service.updateNotificationSettings(a,{events:false}),{code:'SOCIAL_INVALID_NOTIFICATION_SETTINGS'});
 assert.equal((await service.profile(a)).profile.email,a+'@example.test');assert.equal((await service.profile(a)).profile.hiddenFixture,undefined);
 await assert.rejects(service.updateProfile(a,{isVerified:true}),{code:'SOCIAL_PROFILE_FIELDS_NOT_ALLOWED'});
 for(const forged of [{premiumUntil:'2099-01-01'},{subscriptionPlan:'premium'},{totalWorkouts:999},{medalProgress:{tier:'gold',cycleDays:7,cycleWorkouts:99}},{totalDailyMedals:999},{lastTrainingCredit:{dayKey:'2027-01-03'}},{isDemo:false}]){
  await assert.rejects(service.updateProfile(c,forged),{code:'SOCIAL_PROFILE_FIELDS_NOT_ALLOWED'});
 }
 assert.equal((await pool.query('SELECT premium_until FROM sb78.users WHERE id=$1',[c])).rows[0].premium_until,null);
 await assert.rejects(service.updateProfile(a,{gender:'female'}),{code:'SOCIAL_PROFILE_FIELDS_NOT_ALLOWED'});
 await assert.rejects(service.updateProfile(a,{districtId:'khb-centralny',cityId:'spb'}),{code:'SOCIAL_DISTRICT_CITY_MISMATCH'});
 const p=(await service.updateProfile(a,{bio:'Synthetic training',sports:['Бег'],cityId:'khb',districtId:'khb-centralny',themeAccent:'lime'})).profile;
 assert.equal(p.bio,'Synthetic training');assert.equal(p.locationName,'Хабаровск');assert.equal(p.districtId,'khb-centralny');
 assert.equal((await service.discover(b,'khb')).profiles.some(x=>x.id===a),false);
 await assert.rejects(service.consent(a,{...consent,confirmed:false}),{code:'SOCIAL_CONSENT_REQUIRED'});
 await service.consent(a,consent);await service.consent(c,consent);
 const nearby=(await service.discover(b,'khb')).profiles;assert.equal(nearby.some(x=>x.id===c),false);
 const found=nearby.find(x=>x.id===a);assert.equal(found.name,'Synthetic A');assert.equal(found.bio,'Synthetic training');assert.equal(found.email,undefined);assert.equal(found.phone,undefined);assert.equal(found.notificationSettings,undefined);assert.equal(found.districtId,undefined);
 await pool.query("UPDATE sb78.users SET raw_profile=raw_profile || $2::jsonb WHERE id=$1",[a,JSON.stringify({age:30,hideBirthDate:true})]);
 assert.equal((await service.discover(b,'khb')).profiles.find(x=>x.id===a).age,undefined);
 await pool.query("UPDATE sb78.users SET raw_profile=raw_profile || $2::jsonb WHERE id=$1",[a,JSON.stringify({blockedUserIds:[b]})]);
 assert.equal((await service.discover(b,'khb')).profiles.some(x=>x.id===a),false);
 await pool.query("UPDATE sb78.users SET raw_profile=raw_profile || $2::jsonb WHERE id=$1",[a,JSON.stringify({blockedUserIds:[]})]);
 await pool.query("UPDATE sb78.users SET raw_profile=raw_profile || $2::jsonb WHERE id=$1",[b,JSON.stringify({blockedUserIds:[a]})]);
 assert.equal((await service.discover(b,'khb')).profiles.some(x=>x.id===a),false);
 await pool.query("UPDATE sb78.users SET raw_profile=raw_profile || $2::jsonb WHERE id=$1",[b,JSON.stringify({blockedUserIds:[]})]);
 // Nearby is district-based and never uses caller-supplied coordinates.
 assert.deepEqual(await service.nearby(b),{districtId:null,profiles:[],hasMore:false});
 await service.updateProfile(b,{districtId:'khb-centralny'});
 assert.equal((await service.nearby(b)).profiles.length,0);
 await service.consent(a,{...consent,groups:['identity','profile','location']});
 const sameDistrict=await service.nearby(b);
 assert.equal(sameDistrict.districtId,'khb-centralny');assert.equal(sameDistrict.hasMore,false);
 assert.deepEqual(sameDistrict.profiles.map(x=>x.id),[a]);
 assert.equal(sameDistrict.profiles[0].lat,undefined);assert.equal(sameDistrict.profiles[0].lng,undefined);assert.equal(sameDistrict.profiles[0].email,undefined);
 await pool.query("UPDATE sb78.users SET raw_profile=raw_profile || $2::jsonb WHERE id=$1",[a,JSON.stringify({blockedUserIds:[b]})]);
 assert.equal((await service.nearby(b)).profiles.length,0);
 await pool.query("UPDATE sb78.users SET raw_profile=raw_profile - 'blockedUserIds' WHERE id=$1",[a]);
 await service.updateProfile(b,{districtId:'khb-kirovsky'});assert.equal((await service.nearby(b)).profiles.length,0);
 // Related profiles must not depend on city or the discovery page.
 assert.deepEqual((await service.relatedProfiles(b,[a,c])).profiles,[]);
 await pool.query("INSERT INTO sb78.friendships(user_id,friend_user_id) VALUES($1,$2),($2,$1)",[b,c]);
 const relation=(await service.relatedProfiles(b,[a,c])).profiles;
 assert.deepEqual(relation.map(x=>x.id),[c]);assert.equal(relation[0].email,undefined);assert.equal(relation[0].phone,undefined);
 await pool.query("UPDATE sb78.users SET raw_profile=raw_profile || $2::jsonb WHERE id=$1",[c,JSON.stringify({blockedUserIds:[b]})]);
 assert.deepEqual((await service.relatedProfiles(b,[c])).profiles,[]);
 await pool.query("UPDATE sb78.users SET raw_profile=raw_profile - 'blockedUserIds' WHERE id=$1",[c]);
 await pool.query("INSERT INTO sb78.friend_requests(id,from_user_id,to_user_id,status) VALUES($1,$2,$3,'pending')",[randomUUID(),a,b]);
 assert.equal((await service.relatedProfiles(b,[a])).profiles[0].id,a);
 await assert.rejects(service.relatedProfiles(b,[b]),{code:'SOCIAL_INVALID_INPUT'});
 await assert.rejects(service.relatedProfiles(b,[a,a]),{code:'SOCIAL_INVALID_INPUT'});
 await service.consent(a,{operation:'revoke'});assert.deepEqual((await service.relatedProfiles(b,[a])).profiles,[]);assert.equal((await service.discover(b,'khb')).profiles.some(x=>x.id===a),false);
 assert.equal((await pool.query('SELECT count(*)::int n FROM sb78.public_consent_events WHERE user_id=$1',[a])).rows[0].n,3);
 await assert.rejects(pool.query('UPDATE sb78.public_consent_events SET action=\'revoke\' WHERE user_id=$1',[a]),{code:'42501'});
 await assert.rejects(service.createPost(b,{...publication,content:'test'}),{code:'SOCIAL_VERIFICATION_REQUIRED'});
 // A normal new member may publish without a manual badge only after the
 // current validated uploads are actually attached to a complete account.
 const avatar=randomUUID(),portfolio=randomUUID(),foreign=randomUUID(),storyImage=randomUUID();
 await pool.query("UPDATE sb78.user_identities SET email_normalized=$2 WHERE user_id=$1",[b,b+'@example.test']);
 await pool.query("UPDATE sb78.users SET bio='Synthetic ordinary member',raw_profile=raw_profile||$2::jsonb WHERE id=$1",[b,JSON.stringify({adultConfirmed:true,genderSet:true,sports:['Бег'],avatarAssetId:avatar,portfolioAssetIds:[foreign]})]);
 for(const [id,owner,purpose] of [[avatar,b,'avatar'],[portfolio,b,'portfolio'],[foreign,a,'portfolio'],[storyImage,b,'story-image']])await pool.query("INSERT INTO sb78.media_assets(id,owner_user_id,provider,provider_key,public_url,media_type,mime_type,bytes,created_at,metadata) VALUES($1,$2,'supabase_storage',$3,'','image','image/jpeg',1000,$4,$5::jsonb)",[id,owner,'private/'+owner+'/'+id+'.jpg',new Date(now()),JSON.stringify({visibility:'private',purpose})]);
 assert.equal((await service.profile(b)).profile.publicationEligible,false);
 await assert.rejects(service.createPost(b,{...publication,content:'foreign image'}),{code:'SOCIAL_VERIFICATION_REQUIRED'});
 await pool.query("UPDATE sb78.users SET raw_profile=raw_profile||$2::jsonb WHERE id=$1",[b,JSON.stringify({portfolioAssetIds:[portfolio]})]);
 await pool.query("UPDATE sb78.users SET premium_until=NULL,subscription_plan='free' WHERE id=$1",[b]);
 const ordinaryProfile=(await service.profile(b)).profile;assert.equal(ordinaryProfile.publicationEligible,true);assert.equal(ordinaryProfile.isVerified,false);
 const ordinary=await service.createPost(b,{...publication,content:'Ordinary profile post'});await service.mutateFeed(b,{operation:'remove',postId:ordinary.post.id});
 const stories=createRussianStories({pool,now});const storyRequest={mediaAssetId:storyImage,requestId:randomUUID(),caption:'Ordinary profile story',confirmed:true};
 const story=await stories.create(b,storyRequest);await stories.remove(b,{id:story.id});
 await pool.query("UPDATE sb78.users SET raw_profile=raw_profile||$2::jsonb WHERE id=$1",[b,JSON.stringify({portfolioAssetIds:[]})]);
 assert.equal((await service.profile(b)).profile.publicationEligible,false);
 await assert.rejects(service.createPost(b,{...publication,content:'detached portfolio'}),{code:'SOCIAL_VERIFICATION_REQUIRED'});
 await assert.rejects(stories.create(b,{...storyRequest,requestId:randomUUID()}),{code:'STORY_PROFILE_REQUIRED'});

 // Free manually verified account also retains access; removal does not reset anti-spam quota.
 for(let i=0;i<10;i++){const free=await service.createPost(c,{...publication,content:'Free publication '+i});await service.mutateFeed(c,{operation:'remove',postId:free.post.id});}
 await assert.rejects(service.createPost(c,{...publication,content:'Quota'}),{code:'SOCIAL_PUBLICATION_LIMIT'});
 await assert.rejects(service.createPost(a,{content:'test'}),{code:'SOCIAL_PUBLICATION_CONSENT_REQUIRED'});
 await assert.rejects(service.createPost(a,{...publication,content:'test',mediaUrl:'https://example.test/image.jpg'}),{code:'SOCIAL_MEDIA_NOT_READY'});
 const {post}=await service.createPost(a,{...publication,content:'A new synthetic post',sportTag:'Бег',authorId:b,authorName:'forged'});
 assert.equal(post.authorId,a);assert.equal(post.authorName,'Synthetic A');assert.equal(post.content,'A new synthetic post');
 assert.ok((await service.listFeed(b)).posts.some(x=>x.id===post.id));
 assert.equal((await service.mutateFeed(b,{operation:'like',postId:post.id})).liked,true);
 assert.equal((await service.mutateFeed(b,{operation:'like',postId:post.id})).liked,false);
 await assert.rejects(service.mutateFeed(b,{operation:'comment',postId:post.id,content:'comment'}),{code:'SOCIAL_PUBLICATION_CONSENT_REQUIRED'});
 const result=await service.mutateFeed(b,{...publication,operation:'comment',postId:post.id,content:'Synthetic comment'});assert.equal(result.post.commentsCount,1);assert.equal(result.comment.authorId,b);
 await assert.rejects(service.mutateFeed(b,{operation:'remove',postId:post.id}),{code:'SOCIAL_POST_OWNER_REQUIRED'});
 // Exercise the real HTTP adapter and ensure it ignores a forged subject.
 const key='c'.repeat(64),app=createRussianStageApp({pool,auth:{verifyUserToken:async token=>{assert.equal(token,'local-fixture');return {provider:'supabase',providerUserId:b,email:b+'@example.test'};}},registration:{},social:service,stageKey:key,allowedEmail:b+'@example.test'});
 const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
 try{
  const base=`http://127.0.0.1:${server.address().port}`,headers={'X-SB78-Stage-Key':key,Authorization:'Bearer local-fixture','Content-Type':'application/json'};
  const self=await fetch(base+'/profile/me',{headers});assert.equal((await self.json()).profile.id,b);
  const update=await fetch(base+'/profile/update',{method:'POST',headers,body:JSON.stringify({uid:a,updates:{bio:'B own edit'}})});assert.equal((await update.json()).profile.id,b);
  assert.equal((await service.profile(a)).profile.bio,'Synthetic training');
  const feed=await fetch(base+'/feed/list',{method:'POST',headers,body:'{}'});assert.equal(feed.status,200);assert.ok((await feed.json()).posts.some(x=>x.id===post.id));
 }finally{await new Promise(resolve=>server.close(resolve));}
 await service.mutateFeed(a,{operation:'remove',postId:post.id});assert.equal((await service.listFeed(b)).posts.some(x=>x.id===post.id),false);
 console.log('Russian social PostgreSQL: own profile, city filtering, separate consent/revocation, text feed, like/comment, owner removal, HTTP identity boundaries verified.');
}finally{await pool.end();}
