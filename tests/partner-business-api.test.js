import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
async function load(file){const b=await build({entryPoints:[file],bundle:true,format:'esm',platform:'node',write:false,plugins:[{name:'fake',setup(b){b.onResolve({filter:/^firebase-admin\//},a=>({path:a.path,namespace:'fake'}));b.onLoad({filter:/.*/,namespace:'fake'},a=>({contents:{'firebase-admin/app':'export const getApps=()=>[{}],initializeApp=()=>{},cert=x=>x;', 'firebase-admin/auth':`export const getAuth=()=>({verifyIdToken:async(t,revoked)=>{if(!revoked||!['club','visitor'].includes(t))throw {code:'auth/invalid-token'};return {uid:t}},getUserByEmail:async(e)=>{if(e!=='club@example.test')throw {code:'auth/user-not-found'};return {uid:'club',email:e}}});`, 'firebase-admin/firestore':'export const getFirestore=()=>globalThis.__partnerBusinessDb;'}[a.path],loader:'js'}));}}]});return(await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'))).default;}
const owner=await load('api/partner-business.js'),admin=await load('api/admin-partner-business.js'),legacy=await load('api/admin-partners.js'),feed=await load('api/partners.js');
function fixture(){const rows=new Map(Object.entries({'users/club':{},'users/visitor':{},'adminSessions/valid':{email:'admin@example.test',expiresAt:{toMillis:()=>Date.now()+60000}},'partnerConfig/main':{visible:true}}));
 const ref=path=>({id:path.split('/').at(-1),get:async()=>({id:path.split('/').at(-1),exists:rows.has(path),ref:ref(path),data:()=>rows.get(path)}),set:async v=>rows.set(path,v),create:async v=>{if(rows.has(path))throw Error('exists');rows.set(path,v)},delete:async()=>rows.delete(path)});
 const db={doc:ref,collection(name){const query=(filters=[],limit=Infinity,order=null)=>({doc:id=>ref(name+'/'+id),where:(k,op,v)=>{assert.equal(op,'==');return query([...filters,[k,v]],limit,order)},limit:n=>query(filters,n,order),orderBy:(k,d)=>query(filters,limit,[k,d]),async get(){let items=[...rows].filter(([p,v])=>p.startsWith(name+'/')&&filters.every(([k,x])=>v[k]===x));if(order)items.sort((a,b)=>(b[1][order[0]]||0)-(a[1][order[0]]||0));return {docs:await Promise.all(items.slice(0,limit).map(([p])=>ref(p).get()))};}});return query();},async runTransaction(fn){const changes=[];const result=await fn({get:r=>r.get(),set:(r,v)=>changes.push(()=>r.set(v)),create:(r,v)=>changes.push(()=>r.create(v)),delete:r=>changes.push(()=>r.delete())});for(const change of changes)await change();return result;}};
 globalThis.__partnerBusinessDb=db;
 const request=async(handler,body={},token='club')=>{const res={code:200,status(n){this.code=n;return this},json(v){this.body=v;return this},setHeader(){}};await handler({method:handler===feed?'GET':'POST',body,headers:{authorization:token?'Bearer '+token:''}},res);return res;};
 return {rows,request};
}
const input={offerTitle:'Акция',description:'Условия для спортсменов',advertiserName:'ООО Фитнес',advertiserInn:'7801234567',coverUrl:'https://example.com/banner.jpg',ctaUrl:'https://example.com/action',endAt:'2099-01-01T00:00:00Z',isActive:true,erid:'fake'};
test('partner API lifecycle: grant, submit, moderate, publish, metric, revoke',async()=>{
 const {rows,request}=fixture();const command=(operation,payload={})=>request(admin,{operation,sessionId:'valid',...payload});
 assert.equal((await request(admin,{operation:'grant',email:'club@example.test',name:'Клуб'})).code,401);
 assert.equal((await request(owner,{operation:'list'})).body.enabled,false);
 assert.equal((await request(owner,{operation:'submit',createId:'client-create-1',partner:input})).code,403);
 assert.equal((await command('grant',{email:'club@example.test',name:'Клуб'})).code,200);
 let result=await request(owner,{operation:'submit',createId:'client-create-1',partner:input});assert.equal(result.code,200);const {id,revision}=result.body.campaign;
 assert.equal(rows.get('partners/'+id).isActive,false);assert.equal((await request(feed)).body.partners.length,0);
 assert.equal((await request(owner,{operation:'submit',createId:'client-create-1',partner:input})).body.campaign.id,id);assert.equal(rows.get('partnerBusinessAccounts/club').campaignCount,1);
 assert.equal((await request(owner,{operation:'save',id,revision,partner:input},'visitor')).code,403);
 assert.equal((await request(legacy,{operation:'update',sessionId:'valid',id,partner:{isActive:true}})).code,409);
 assert.equal((await command('approve',{id,revision,erid:'',ordName:'ORD'})).code,400);
 assert.equal((await command('approve',{id,revision,erid:'valid-erid',ordName:'ORD'})).code,200);
 const published=(await request(feed)).body.partners;assert.equal(published.length,1);assert.equal(published[0].isBusinessCampaign,true);assert.equal(published[0].businessOwnerId,undefined);
 assert.equal((await request(owner,{operation:'metric',id,event:'view'},'club')).body.counted,false);
 assert.equal((await request(owner,{operation:'metric',id,event:'view'},'visitor')).body.counted,true);
 assert.equal((await request(owner,{operation:'metric',id,event:'view'},'visitor')).body.counted,false);
 assert.equal((await request(owner,{operation:'list'})).body.campaigns[0].metrics.views,1);
 assert.equal((await command('setAccess',{uid:'club',enabled:false})).code,200);
 assert.equal(rows.get('partners/'+id).isActive,false);assert.equal((await request(feed)).body.partners.length,0);
 assert.equal((await request(owner,{operation:'submit',createId:'client-create-1',partner:input})).code,403);assert.equal(rows.get('partnerBusinessAccounts/club').campaignCount,1);assert.equal((await request(owner,{operation:'list'})).body.enabled,false);
 assert.equal((await command('setAccess',{uid:'club',enabled:true})).code,200);assert.equal((await request(feed)).body.partners.length,0);
 assert.equal((await request(owner,{operation:'withdraw',id,revision})).code,409);
 assert.equal((await request(owner,{operation:'withdraw',id,revision:rows.get('partners/'+id).revision})).code,200);
});
