import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const bundle=await build({entryPoints:['src/services/russianPlaces.ts'],bundle:true,write:false,format:'esm',platform:'node'});
const {createRussianPlaceClient}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json'}});
const venue=(id,isPromoted=false)=>({id,name:'Synthetic venue',address:'Synthetic address',sports:['Футбол'],status:'curated',isPublished:true,isPromoted,photos:['https://example.test/venue.jpg'],priceText:'1000',ownerUserId:'must-not-expose'});
const page=(items,nextCursor=null)=>json({items,nextCursor,authoritative:true});
const setup=request=>{let current={uid:'one',sessionId:'login',accessToken:'token'};return {client:createRussianPlaceClient({uid:'one',sessionId:'login',session:async()=>current,request}),change:s=>{current=s;}};};
test('authoritative catalogue pages and metrics use the same session, never legacy fallback',async()=>{
 const calls=[];const a=venue('a',true),b=venue('b');
 const {client}=setup(async(path,init)=>{const body=JSON.parse(init.body);calls.push({path,body});assert.equal(init.headers.Authorization,'Bearer token');assert.equal(init.cache,'no-store');if(path==='/business/event')return json({ok:true,counted:true});return body.cursor?page([b]):page([a],{type:'venue',city:'spb',id:'a',promoted:true});});
 const rows=await client.loadVenues('spb');assert.deepEqual(rows.map(x=>x.id),['a','b']);assert.equal(rows[0].catalogAuthoritative,true);assert.equal('ownerUserId' in rows[0],false);
 await client.track('venue','a','view','profile');assert.deepEqual(calls.map(x=>x.path),['/places/list','/places/list','/business/event']);
 const empty=setup(async()=>page([]));assert.deepEqual(await empty.client.loadVenues('khb'),[]);
});
test('failed later page, invalid cursor, unpublished record or non-authoritative response never return partial data',async()=>{
 const a=venue('a',true);
 for(const request of [async(_p,i)=>JSON.parse(i.body).cursor?json({error:'SOCIAL_NOT_CONFIGURED'},503):page([a],{type:'venue',city:'spb',id:'a',promoted:true}),async()=>page([a],{type:'venue',city:'khb',id:'a',promoted:true}),async()=>page([{...a,isPublished:false}]),async()=>json({items:[a],nextCursor:null,authoritative:false})]){
  await assert.rejects(setup(request).client.loadVenues('spb'));
 }
});
test('account switch and cancellation discard stale responses',async()=>{
 let finish;const pending=new Promise(r=>{finish=r;});
 const s=setup(async()=>pending);const load=s.client.loadVenues('spb');await new Promise(r=>setImmediate(r));s.change({uid:'one',sessionId:'new',accessToken:'new'});finish(page([venue('a')]));await assert.rejects(load,/Аккаунт изменился/);
 const controller=new AbortController();controller.abort();await assert.rejects(setup(async()=>page([])).client.loadVenues('spb',controller.signal),{name:'AbortError'});
});
test('Wellness keeps safe booking/media fields and rejects unsafe URLs',async()=>{
 const card={id:'spa',providerType:'salon',name:'Synthetic SPA',description:'Synthetic description',services:'Massage',priceText:'1000',address:'Synthetic address',district:'Center',hours:'',phone:'',bookingUrl:'https://example.test/book',media:[{type:'image',url:'https://example.test/photo'}],isPublished:true,isPromoted:false};
 assert.equal((await setup(async()=>page([card])).client.loadMassage('spb'))[0].bookingUrl,card.bookingUrl);
 await assert.rejects(setup(async()=>page([{...card,bookingUrl:'javascript:alert(1)'}])).client.loadMassage('spb'));
});

test('partner catalogue video is lazy, session-bound, bounded and validates MP4',async()=>{
 const id='12345678-1234-1234-1234-123456789012',calls=[],bytes=new TextEncoder().encode('0000ftyp123456789');
 const f=setup(async(path,init)=>{calls.push(path);assert.equal(init.headers.Authorization,'Bearer token');return path==='/places/list'?page([{...venue('a'),partnerVideoIds:[id]}]):new Response(bytes,{headers:{'content-type':'video/mp4'}});});
 const rows=await f.client.loadVenues('spb');assert.deepEqual(rows[0].partnerVideoIds,[id]);assert.deepEqual(calls,['/places/list']);
 assert.equal((await f.client.readPartnerVideo('venue','a',id)).size,bytes.length);assert.equal(calls[1],'/places/videos/read/venue/a/'+id);
 await assert.rejects(f.client.readPartnerVideo('venue','a','invalid'));
 for(const response of [()=>new Response('invalid content!',{headers:{'content-type':'video/mp4'}}),()=>new Response(bytes,{headers:{'content-type':'video/mp4','content-length':'8388609'}}),()=>new Response(new Uint8Array(8388609),{headers:{'content-type':'video/mp4'}}),()=>json({error:'MEDIA_NOT_FOUND'},404)])await assert.rejects(setup(async()=>response()).client.readPartnerVideo('venue','a',id));
 await assert.rejects(setup(async()=>page([{...venue('a'),partnerVideoIds:[id,id]}])).client.loadVenues('spb'));
 let finish;const pending=new Promise(r=>{finish=r;});const s=setup(async()=>pending),run=s.client.readPartnerVideo('venue','a',id);
 await new Promise(r=>setImmediate(r));s.change({uid:'one',sessionId:'new',accessToken:'new'});finish(new Response(bytes,{headers:{'content-type':'video/mp4'}}));await assert.rejects(run,/Аккаунт изменился/);
});
