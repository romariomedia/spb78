import {createServer} from 'node:http';
import {resolve} from 'node:path';
import {once} from 'node:events';
import {PRODUCTION_API_PORT,PRODUCTION_GATEWAY_PORT,requireProductionKey,separateProductionKeys} from '../server/russian-production-policy.js';
import {createRussianProductionGateway} from '../server/russian-production-gateway.js';

export async function bind(app,role){
 const port=role==='api'?PRODUCTION_API_PORT:role==='gateway'?PRODUCTION_GATEWAY_PORT:null;
 if(!port)throw Error('ROLE_REQUIRED');
 const server=createServer({requestTimeout:150000,headersTimeout:12000,keepAliveTimeout:5000},app);
 server.listen(port,'127.0.0.1');
 await once(server,'listening');
 return async()=>{
  const closed=once(server,'close');
  server.close();
  const timer=setTimeout(()=>server.closeAllConnections(),12000);
  try{await closed;}finally{clearTimeout(timer);}
 };
}
export function gateway(productionKey,ingressKey,dist=resolve('dist-migrated-production')){
 separateProductionKeys(productionKey,ingressKey);
 return createRussianProductionGateway({productionCandidate:true,productionKey,ingressKey,dist});
}
export function validateRole(role,env){
 if(!['api','gateway'].includes(role)||env.SB_PUBLIC_ROLE!==role)throw Error('PUBLIC_ROLE_REQUIRED');
 const allowed=role==='gateway'?['SB_PUBLIC_ROLE','SB_PUBLIC_API_KEY','SB_PUBLIC_INGRESS_KEY']:null;
 for(const k of Object.keys(env)){
  if(!k.startsWith('SB_'))continue;
  if((allowed&&!allowed.includes(k))||/_(STAGE|TEST|LEGACY|DEVICE_PROXY|ADMIN)(_|$)/.test(k))throw Error('PUBLIC_SCOPE_INVALID');
 }
 requireProductionKey(env.SB_PUBLIC_API_KEY);
 if(role==='gateway')separateProductionKeys(env.SB_PUBLIC_API_KEY,env.SB_PUBLIC_INGRESS_KEY);
 else if(env.SB_PUBLIC_INGRESS_KEY!==undefined)throw Error('API_SCOPE_INVALID');
}
async function run(role,env){
 validateRole(role,env);
 const service=role==='api'?await (await import('../server/russian-public-services.js')).publicServices(env,env.SB_PUBLIC_API_KEY):null;
 try{
  const stop=await bind(service?.app??gateway(env.SB_PUBLIC_API_KEY,env.SB_PUBLIC_INGRESS_KEY),role);
  let closing=false;
  async function close(){
   if(closing)return;
   closing=true;
   try{await stop();await service?.close();}catch{process.exitCode=1;}
  }
  process.once('SIGINT',close);process.once('SIGTERM',close);
  console.log('PUBLIC_LOOPBACK_READY',role);
 }catch(e){await service?.close();throw e;}
}
if(process.argv[1]&&resolve(process.argv[1])===import.meta.filename){
 run(process.argv[2],process.env).catch(()=>{console.error('PUBLIC_RUNTIME_START_FAILED');process.exitCode=1;});
}
