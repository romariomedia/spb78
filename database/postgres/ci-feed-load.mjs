import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianSocialService,FEED_PUBLICATION_CONSENT_VERSION as consent} from '../../server/russian-social.js';
if(process.env.SB_MIGRATION_CI!=='yes'||process.env.CI!=='true'||process.env.GITHUB_ACTIONS!=='true'||process.env.SB_POSTGRES_URL!=='postgres://sb78_api:fixture-ci-db-password-123@127.0.0.1:5432/postgres')throw Error('Disposable GitHub CI only');
const pool=createRussianPostgresPool(),prefix=randomUUID().slice(0,24),uid=randomUUID(),author=randomUUID(),people=Array.from({length:125},()=>randomUUID()),at=Date.parse('2033-03-01T00:00:00Z');
const id=i=>'post_'+prefix+String(i).padStart(12,'0'),posts=Array.from({length:52},(_,i)=>id(i+1));
const commentPrefix='c_'+randomUUID()+'_',hot=posts[0],service=p=>createRussianSocialService({pool:p,now:()=>at});
const paths={summary:[],comments:[]};
async function measured(kind,work,check,record=true){
 let count=0;const p={query(...args){count++;return pool.query(...args);}};
 const start=performance.now(),value=await work(service(p)),ms=performance.now()-start;
 check(value);const bytes=Buffer.byteLength(JSON.stringify(value));
 if(record)paths[kind].push({ms,bytes,count});return {value,bytes,count};
}
const summaryCheck=r=>{assert.equal(r.posts.length,50);assert.equal(r.nextCursor,posts[49]);assert.deepEqual(r.posts.map(x=>x.id),posts.slice(0,50));assert.ok(r.posts.every(x=>x.format==='summary'&&!Object.hasOwn(x,'likes')&&!Object.hasOwn(x,'comments')&&x.likesCount===125&&!x.likedByViewer));assert.equal(r.posts[0].commentsCount,10050);assert.equal(r.posts[1].commentsCount,200);};
const commentCheck=r=>{assert.equal(r.postId,hot);assert.equal(r.comments.length,50);assert.equal(r.nextCursor,r.comments.at(-1).id);assert.equal(new Set(r.comments.map(x=>x.id)).size,50);};
try{
 await pool.query("INSERT INTO sb78.users(id,display_name,status) SELECT id,'Synthetic load user','active' FROM unnest($1::varchar[]) id",[[uid,author,...people]]);
 await pool.query("INSERT INTO sb78.feed_posts(id,author_user_id,content,publication_consent_version,publication_consent_at,created_at) SELECT id,$2,'Synthetic feed load',$3,$4,$4 FROM unnest($1::varchar[]) id",[posts,author,consent,new Date(at-60000)]);
 await pool.query("INSERT INTO sb78.feed_likes(post_id,user_id) SELECT p,u FROM unnest($1::varchar[]) p CROSS JOIN unnest($2::varchar[]) u",[posts,people]);
 await pool.query(`INSERT INTO sb78.feed_comments(id,post_id,author_user_id,content,created_at,publication_consent_version,publication_consent_at)
 SELECT $1||p||'_'||lpad(i::text,6,'0'),p,$2,'Synthetic discussion for scale testing',$3::timestamptz,$4,$3::timestamptz
 FROM unnest($5::varchar[]) p CROSS JOIN LATERAL generate_series(1,CASE WHEN p=$6 THEN 10050 ELSE 200 END) i`,[commentPrefix,author,new Date(at-30000),consent,posts,hot]);
 await pool.query("INSERT INTO sb78.feed_comments(id,post_id,author_user_id,content,created_at,status,publication_consent_version) VALUES($1,$2,$3,'Hidden',$4,'hidden',$5),($6,$2,$3,'Old consent',$4,'active','obsolete')",[commentPrefix+'hidden',hot,author,new Date(at-1000),consent,commentPrefix+'obsolete']);
 const oldStart=performance.now(),old=await service(pool).listFeed(uid,null),legacyMs=performance.now()-oldStart,legacyBytes=Buffer.byteLength(JSON.stringify(old));
 assert.equal(old.posts[0].commentsCount,10050);
 const first=await measured('summary',s=>s.listFeed(uid,null,true),summaryCheck,false);
 assert.equal(first.count,3);assert.ok(first.bytes<legacyBytes/10,'Summary wire size must be <10% of legacy hot feed');
 const second=await service(pool).listFeed(uid,posts[49],true);assert.deepEqual(second.posts.map(x=>x.id),posts.slice(50));
 const c1=await measured('comments',s=>s.listComments(uid,{postId:hot}),commentCheck,false);assert.equal(c1.count,3);
 const c2=await measured('comments',s=>s.listComments(uid,{postId:hot,cursor:c1.value.nextCursor}),commentCheck,false);assert.equal(c2.count,4);
 assert.equal(new Set([...c1.value.comments,...c2.value.comments].map(c=>c.id)).size,100);
 assert.ok(c2.value.comments[0].id<c1.value.nextCursor);
 await assert.rejects(service(pool).listComments(uid,{postId:posts[1],cursor:c1.value.nextCursor}),{code:'SOCIAL_INVALID_COMMENT'});
 for(let round=0;round<3;round++)await Promise.all(Array.from({length:8},(_,i)=>i%2===0?measured('summary',s=>s.listFeed(uid,null,true),summaryCheck):measured('comments',s=>s.listComments(uid,{postId:hot}),commentCheck)));
 for(const k of Object.keys(paths))assert.ok(paths[k].every(x=>x.count===3));
 const liked=await service(pool).mutateFeed(uid,{operation:'like',postId:hot,summary:true});
 assert.equal(liked.liked,true);assert.equal(liked.post.likesCount,126);assert.equal(liked.post.likedByViewer,true);assert.ok(!Object.hasOwn(liked.post,'likes'));
 const unlike=await service(pool).mutateFeed(uid,{operation:'like',postId:hot,summary:true});assert.equal(unlike.post.likesCount,125);assert.equal(unlike.post.likedByViewer,false);
 const added=await service(pool).mutateFeed(uid,{operation:'comment',postId:hot,content:'Newest comment',publicConsentConfirmed:true,publicConsentVersion:consent,summary:true});
 assert.equal(added.post.commentsCount,10051);assert.ok(!Object.hasOwn(added.post,'comments'));assert.equal((await service(pool).listComments(uid,{postId:hot})).comments[0].id,added.comment.id);
 const expired=createRussianSocialService({pool,now:()=>at+31*86400000});await assert.rejects(expired.listComments(uid,{postId:hot}),{code:'SOCIAL_POST_NOT_FOUND'});
 function report(list){const times=list.map(x=>x.ms).sort((a,b)=>a-b);return {requests:list.length,p50Ms:Math.round(times[Math.floor(times.length/2)]),p95Ms:Math.round(times[Math.ceil(times.length*.95)-1]),maxSqlQueries:Math.max(...list.map(x=>x.count)),maxResponseBytes:Math.max(...list.map(x=>x.bytes))};}
 console.log('Feed benchmark '+JSON.stringify({fixture:{posts:52,likes:6500,comments:20250,parallelClients:8,requests:24},legacy:{responseBytes:legacyBytes,ms:Math.round(legacyMs)},summary:report(paths.summary),comments:report(paths.comments),responseReductionPercent:Math.round(100*(1-first.bytes/legacyBytes))}));
}finally{await pool.end();}
