import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';

const bundle=await build({entryPoints:['src/services/russianNativePush.ts'],bundle:true,format:'esm',platform:'node',write:false,
 plugins:[{name:'native-fixture',setup(api){
  api.onResolve({filter:/^@capacitor\//},args=>({path:args.path,namespace:'fixture'}));
  api.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:'export const Capacitor={}, PushNotifications={};'}));
 }}]});
const {createRussianNativePush}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));

for(const available of [true,false]){
 test('restored session logout clears Android notifications without requesting permission, available='+available,async()=>{
  const calls=[];
  const auth={getAccount:()=>({uid:'u',sessionId:'restored'}),subscribe:()=>()=>{}};
  const driver={addListener:async()=>({remove:async()=>{}}),
   removeAllDeliveredNotifications:async()=>calls.push('clear'),unregister:async()=>calls.push('unregister'),
   register:async()=>calls.push('register'),requestPermissions:async()=>calls.push('permission')};
  const native=createRussianNativePush({auth,available,driver});
  const m={scopeKey:'supabase:u:restored',push:{revokeBeforeLogout:async()=>{calls.push('revoke');throw Error('offline');}}};
  await native.logout(m,()=>calls.push('logout'));
  assert.deepEqual(calls,available?['revoke','clear','unregister','logout']:['revoke','logout']);
 });
}
