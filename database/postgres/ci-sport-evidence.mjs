import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import sharp from 'sharp';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianMediaService} from '../../server/russian-media.js';
import {createRussianSportIdService} from '../../server/russian-sport-id.js';
import {createRussianSportEvidence} from '../../server/russian-sport-evidence.js';
import {createRussianSportVerificationAdmin} from '../../server/russian-sport-verification-admin.js';
if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Disposable CI only');
const pool=createRussianPostgresPool(),a=randomUUID(),b=randomUUID(),objects=new Map();
const storage={put:async(k,v)=>objects.set(k,Buffer.from(v)),get:async k=>objects.get(k),remove:async k=>objects.delete(k)};
const media=createRussianMediaService({pool,storage}),sport=createRussianSportIdService({pool});
const requireAdmin=async t=>t==='fixture-admin'?{authorized:true,email:'fixture@example.test'}:null;
const evidence=createRussianSportEvidence({pool,media,requireAdmin}),admin=createRussianSportVerificationAdmin({pool,requireAdmin});
try{
 for(const uid of [a,b])await pool.query("INSERT INTO sb78.users(id,display_name,status) VALUES($1,'Evidence fixture','active')",[uid]);
 await sport.updatePassport(a,{level:'pro',rankTitle:'Synthetic rank'});
 const png=await sharp({create:{width:40,height:30,channels:3,background:'white'}}).png().toBuffer();
 await assert.rejects(evidence.upload(a,png,'image/jpeg'),{code:'MEDIA_INVALID_FILE'});
 await assert.rejects(evidence.upload(a,png,'application/pdf'),{code:'MEDIA_UNSUPPORTED_TYPE'});
 const own=await evidence.upload(a,png,'image/png'),foreign=await evidence.upload(b,png,'image/png'),general=await media.upload(a,png,'image/png');
 assert.equal(own.mimeType,'image/jpeg');
 assert.equal(own.publicUrl,undefined);
 const metadata=(await pool.query('SELECT public_url,metadata FROM sb78.media_assets WHERE id=$1',[own.id])).rows[0];
 assert.equal(metadata.public_url,'');assert.equal(metadata.metadata.purpose,'sport-verification');
 for(const id of [foreign.id,general.id,randomUUID()]){
  await assert.rejects(sport.requestVerification(a,{claimType:'rank',evidenceIds:[id]}),{code:'SOCIAL_EVIDENCE_NOT_FOUND'});
 }
 await assert.rejects(sport.requestVerification(a,{claimType:'rank',evidenceIds:[own.id,own.id]}),{code:'SOCIAL_INVALID_INPUT'});
 const req=(await sport.requestVerification(a,{claimType:'rank',evidenceIds:[own.id]})).request;
 assert.deepEqual(req.evidenceIds,[own.id]);
 const input={userId:a,requestId:req.id,requestVersion:req.requestVersion,evidenceId:own.id};
 await assert.rejects(evidence.readForAdmin('user-token',input),{code:'ADMIN_ACCESS_DENIED'});
 await assert.rejects(evidence.readForAdmin('fixture-admin',{...input,evidenceId:general.id}),{code:'ADMIN_EVIDENCE_NOT_FOUND'});
 await assert.rejects(evidence.readForAdmin('fixture-admin',{...input,userId:b}),{code:'ADMIN_EVIDENCE_NOT_FOUND'});
 const actual=await evidence.readForAdmin('fixture-admin',input);
 assert.equal(actual.mimeType,'image/jpeg');assert.deepEqual(actual.bytes,(await media.read(a,own.id)).bytes);
 await assert.rejects(media.read(b,own.id),{code:'MEDIA_NOT_FOUND'});
 const publication=await sport.publication(a,{operation:'grant',confirmed:true,version:'SB78-SPORT-ID-PUBLIC-2026-10-26'});
 assert.equal(JSON.stringify(await sport.publicPassport(publication.publicSlug)).includes(own.id),false);
 assert.equal(JSON.stringify(await sport.state(a)).includes(own.id),false);
 await admin.review('fixture-admin',{operation:'approve',userId:a,requestId:req.id,expectedVersion:req.requestVersion});
 await assert.rejects(evidence.readForAdmin('fixture-admin',input),{code:'ADMIN_VERIFICATION_STALE'});
 const audit=await pool.query("SELECT count(*)::int AS count FROM sb78.admin_audit WHERE action='sportId.evidence.read' AND entity_id=$1",[req.id]);
 assert.equal(audit.rows[0].count,1);
 console.log('Private Sport ID image evidence integration passed');
}finally{await pool.end();}
