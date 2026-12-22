import express from 'express';
import {timingSafeEqual} from 'node:crypto';
const fail=(code,status)=>Object.assign(Error(code),{code,status});
export const ROBO_TEST_PORT=3025;
export function createRobokassaTestApp({orders,operatorKey}={}){
 if(!orders||typeof operatorKey!=='string'||!/^[a-f0-9]{64}$/.test(operatorKey))throw fail('ROBO_TEST_CONFIG_REQUIRED',503);
 const app=express();app.disable('x-powered-by');app.disable('etag');app.set('trust proxy',false);
 app.use((req,res,next)=>{
  res.set({'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
  if(req.socket.remoteAddress!=='127.0.0.1'||req.get('host')!=='127.0.0.1:'+ROBO_TEST_PORT||req.get('forwarded')||req.get('x-forwarded-for')||req.originalUrl!==req.path)return res.status(404).end();
  next();
 });
 function authenticate(req,res,next){
  const value=req.get('authorization')??'';
  if(!/^Bearer [a-f0-9]{64}$/.test(value)||!timingSafeEqual(Buffer.from(value.slice(7)),Buffer.from(operatorKey)))return res.status(404).end();
  next();
 }
 // Only this exact path may be forwarded from public Nginx. Operator paths
 // remain loopback-only even when the ResultURL is enabled.
 app.post('/result',express.text({type:'application/x-www-form-urlencoded',limit:'8kb',inflate:false}),async(req,res)=>{
  if(typeof req.body!=='string')throw fail('ROBO_INPUT_INVALID',400);
  const ack=await orders.result(new URLSearchParams(req.body));
  res.type('text/plain').send(ack);
 });
 const json=express.json({limit:'4kb',strict:true,inflate:false});
 app.post('/operator/checkout',authenticate,json,async(req,res)=>res.json(await orders.create(req.body)));
 app.post('/operator/status',authenticate,json,async(req,res)=>res.json(await orders.status(req.body?.orderId)));
 app.get('/operator/health',authenticate,(_req,res)=>res.json({status:'ok',test:true,live:false}));
 app.use((_req,res)=>res.status(404).end());
 app.use((e,_req,res,_next)=>{const status=[400,403,404,409,413,415,503].includes(e?.status)?e.status:503;res.status(status).json({error:typeof e?.code==='string'&&/^ROBO_[A-Z_]+$/.test(e.code)?e.code:'ROBO_REQUEST_FAILED'});});
 return app;
}
