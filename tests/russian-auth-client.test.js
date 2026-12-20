import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const out=await build({entryPoints:['src/services/russianAuth.ts'],bundle:true,format:'esm',platform:'node',write:false});
const {createRussianAuthController}=await import('data:text/javascript;base64,'+Buffer.from(out.outputFiles[0].text).toString('base64'));
const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'content-type':'application/json'}});
const tokens={uid:'one',accessToken:'access',refreshToken:'refresh',expiresIn:3600};
const intentId='12345678-1234-1234-1234-123456789012';
function fixture(overrides={},options={}){
 let at=100000,seq=0;const calls=[];
 const handlers={'/auth/login':()=>json(tokens),'/auth/me':()=>json({uid:'one',name:'Synthetic user',city:'Санкт-Петербург'}),'/auth/register':()=>json({status:'confirmation_required',intentId},202),'/auth/confirm':()=>json(tokens),'/auth/refresh':()=>json({...tokens,accessToken:'new',refreshToken:'rotated'}),...overrides};
 const auth=createRussianAuthController({...options,now:()=>at,newId:()=>String(++seq),request:async(path,init)=>{calls.push({path,init});assert.equal(init.cache,'no-store');assert.equal(init.redirect,'error');return handlers[path](init);}});
 return {auth,calls,advance:n=>{at+=n;},login:()=>auth.login('fixture@example.test','password1')};
}
test('registration does not expose an account before OTP and verified profile',async()=>{
 const f=fixture();await f.auth.register({email:'fixture@example.test',password:'password1',name:'Иван',gender:'male',city:'spb',adultConfirmed:true,termsAccepted:true,personalDataAccepted:true});
 assert.equal(f.auth.getAccount(),null);assert.equal(await f.auth.session(),null);
 await f.auth.confirm('123456');assert.equal(f.auth.getAccount().uid,'one');assert.deepEqual(f.calls.map(x=>x.path),['/auth/register','/auth/confirm','/auth/me']);assert.equal(JSON.parse(f.calls[1].init.body).intentId,intentId);
});
test('refresh is single flight and preserves login generation, relogin changes it',async()=>{
 const f=fixture();await f.login();const first=await f.auth.session();f.advance(3550000);
 const results=await Promise.all([f.auth.session(),f.auth.session(),f.auth.session()]);
 assert.ok(results.every(x=>x.accessToken==='new'&&x.sessionId===first.sessionId));assert.equal(f.calls.filter(x=>x.path==='/auth/refresh').length,1);
 f.auth.logout();assert.equal(await f.auth.session(),null);await f.login();assert.notEqual((await f.auth.session()).sessionId,first.sessionId);
});
test('wrong profile or wrong refresh identity fails closed',async()=>{
 const f=fixture({'/auth/me':()=>json({uid:'other',name:'Other',city:'SPB'})});await assert.rejects(f.login());assert.equal(f.auth.getAccount(),null);
 const g=fixture({'/auth/refresh':()=>json({...tokens,uid:'other'})});await g.login();g.advance(3550000);await assert.rejects(g.auth.session());assert.equal(g.auth.getAccount(),null);
});
test('logout invalidates late login and refresh results',async()=>{
 let finish;const pending=new Promise(r=>{finish=r;});const f=fixture({'/auth/login':()=>pending});const attempt=f.login();await new Promise(r=>setImmediate(r));f.auth.logout();finish(json(tokens));await assert.rejects(attempt,/Сессия изменилась/);assert.equal(f.auth.getAccount(),null);
 let done;const refreshing=new Promise(r=>{done=r;});const g=fixture({'/auth/refresh':()=>refreshing});await g.login();g.advance(3550000);const request=g.auth.session();await new Promise(r=>setImmediate(r));g.auth.logout();done(json(tokens));await assert.rejects(request);assert.equal(g.auth.getAccount(),null);
});

test('revalidation updates canonical profile metadata without changing session generation',async()=>{
 let me={uid:'one',name:'Иван',city:'Санкт-Петербург'};
 const f=fixture({'/auth/me':()=>json(me)});
 await f.login();const prior=await f.auth.session();let notifications=0;const off=f.auth.subscribe(()=>notifications++);
 me={...me,city:'Хабаровск'};await f.auth.revalidate();assert.equal(f.auth.getAccount().city,'Хабаровск');assert.equal((await f.auth.session()).sessionId,prior.sessionId);assert.equal(notifications,1);
 await f.auth.revalidate();assert.equal(notifications,1);
 me={...me,name:'fixture@example.test'};await f.auth.revalidate();assert.equal(f.auth.getAccount().name,'Спортсмен');off();
});
test('late profile revalidation cannot overwrite a later login',async()=>{
 let finish,mode='initial';const delayed=new Promise(r=>{finish=r;});
 const f=fixture({'/auth/me':()=>mode==='delayed'?delayed:json({uid:'one',name:'Иван',city:'Санкт-Петербург'})});
 await f.login();mode='delayed';const old=f.auth.revalidate();await new Promise(r=>setImmediate(r));f.auth.logout();mode='initial';await f.login();const current=f.auth.getAccount();finish(json({uid:'one',name:'Старое имя',city:'Хабаровск'}));await assert.rejects(old,/Сессия изменилась/);assert.equal(f.auth.getAccount(),current);
});

function storage(initial){
 let value=initial;
 return {recall:async()=>value??{},remember:async next=>{value=next;},forget:async()=>{value=null;}};
}
test('verified login stores only renewal data, cold launch rotates once and requires canonical profile',async()=>{
 const vault=storage();
 const first=fixture({},{vault});await first.login();
 assert.deepEqual(await vault.recall(),{uid:'one',refreshToken:'refresh'});
 let finish;const pending=new Promise(resolve=>{finish=resolve;});
 const f=fixture({'/auth/me':()=>pending},{vault});
 const a=f.auth.restore(),b=f.auth.restore();
 await new Promise(r=>setImmediate(r));
 assert.equal(f.auth.getAccount(),null);assert.equal(await f.auth.session(),null);
 assert.deepEqual(await vault.recall(),{uid:'one',refreshToken:'rotated'});
 finish(json({uid:'one',name:'Иван',city:'Хабаровск'}));
 assert.equal((await a).uid,'one');assert.equal(await b,f.auth.getAccount());
 assert.deepEqual(f.calls.map(c=>c.path),['/auth/refresh','/auth/me']);
 assert.equal((await f.auth.session()).accessToken,'new');
});
test('cold launch rejects revoked and switched identities and erases saved credentials',async()=>{
 for(const overrides of [
  {'/auth/refresh':()=>json({error:'DENIED'},401)},
  {'/auth/refresh':()=>json({...tokens,uid:'two'})},
  {'/auth/me':()=>json({uid:'two',name:'Other',city:'spb'})}
 ]){
  const vault=storage({uid:'one',refreshToken:'saved'}),f=fixture(overrides,{vault});
  assert.equal(await f.auth.restore(),null);assert.equal(f.auth.getAccount(),null);
  assert.deepEqual(await vault.recall(),{});
 }
});
test('temporary failure after rotation retries with new credential and no stale account',async()=>{
 let offline=true;
 const vault=storage({uid:'one',refreshToken:'saved'});
 const f=fixture({'/auth/me':()=>offline?json({},503):json({uid:'one',name:'Иван',city:'spb'})},{vault});
 await assert.rejects(f.auth.restore());assert.equal(f.auth.getAccount(),null);
 offline=false;await f.auth.restore();
 assert.equal(JSON.parse(f.calls[2].init.body).refreshToken,'rotated');
 assert.equal(f.auth.getAccount().uid,'one');
});
test('logout during native write erases last, never restores stale owner',async()=>{
 let finish;const pending=new Promise(r=>{finish=r;});
 const vault=storage({uid:'one',refreshToken:'saved'}),save=vault.remember;
 vault.remember=async data=>{await pending;await save(data);};
 const f=fixture({},{vault}),attempt=f.auth.restore();
 await new Promise(r=>setImmediate(r));const done=f.auth.logout();finish();
 await done;assert.equal(await attempt,null);assert.deepEqual(await vault.recall(),{});
 assert.equal(f.auth.getAccount(),null);
});
test('logout forgets before push cleanup and attempts only current bearer revocation even offline',async()=>{
 const vault=storage(),f=fixture({'/auth/logout':()=>{throw new TypeError('offline');}},{vault,revoke:true});
 await f.login();f.auth.prepareLogout();await new Promise(r=>setImmediate(r));
 assert.deepEqual(await vault.recall(),{});assert.equal(f.auth.getAccount().uid,'one');
 await f.auth.logout();assert.equal(f.auth.getAccount(),null);
 assert.equal(f.calls.at(-1).path,'/auth/logout');assert.equal(f.calls.at(-1).init.headers.Authorization,'Bearer access');
 assert.deepEqual(await vault.recall(),{});
});

test('recovery does not establish a session or send registration or referral fields',async()=>{
 const f=fixture({'/auth/recover':()=>json({accepted:true},202),'/auth/reset':()=>json({changed:true})});
 const address='fixture@example.test';
 await f.auth.requestRecovery(' Fixture@example.test ');
 await assert.rejects(f.auth.resetPassword(address,'123','Example1'));
 await assert.rejects(f.auth.resetPassword(address,'123456','weak'));
 await f.auth.resetPassword(address,'123456','Example1');
 assert.deepEqual(f.calls.map(c=>[c.path,JSON.parse(c.init.body)]),[['/auth/recover',{email:address}],['/auth/reset',{email:address,otp:'123456',password:'Example1'}]]);
 assert.equal(f.auth.getAccount(),null);assert.equal(await f.auth.session(),null);
});
