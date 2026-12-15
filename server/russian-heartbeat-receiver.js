import {createServer} from 'node:http';
import {HEARTBEAT_PATH,verifyHeartbeat} from './russian-external-monitor.js';
// Reverse proxy is expected to terminate TLS. Bind to loopback only in the
// operator entrypoint. No public read endpoint and no DB/SMTP dependency.
export function createHeartbeatReceiver({key,readReceipt,writeReceipt,now=Date.now}={}){
 if(typeof key!=='string'||! /^[a-f0-9]{64}$/i.test(key)||typeof readReceipt!=='function'||typeof writeReceipt!=='function')throw Error('HEARTBEAT_CONFIG_INVALID');
 let busy=false;
 const server=createServer({requestTimeout:5000,headersTimeout:3000,maxHeaderSize:4096},async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
  const end=status=>{if(!res.destroyed&&!res.writableEnded){res.statusCode=status;res.end();}};
  if(req.method!=='POST'||req.url!==HEARTBEAT_PATH){req.resume();return end(404);}
  const sig=req.headers['x-sb78-heartbeat-signature'];
  if(req.headers['content-type']!=='text/plain'||req.headers['content-length']!=='13'||req.headers['transfer-encoding']||typeof sig!=='string'||! /^[a-f0-9]{64}$/i.test(sig)){req.resume();return end(400);}
  if(busy){req.resume();return end(503);}busy=true;
  const timer=setTimeout(()=>req.destroy(),5000);
  try{
   let body='';for await(const chunk of req){body+=chunk.toString('utf8');if(body.length>13){end(400);return;}}
   const at=now();
   // Verify authenticity before reading any state, then enforce monotonicity.
   if(!verifyHeartbeat({body,signature:sig,key,now:at}))return end(403);
   const previous=await readReceipt();
   const next=verifyHeartbeat({body,signature:sig,key,now:at,previous});
   if(!next)return end(409);
   await writeReceipt(next);end(204);
  }catch{end(503);}finally{clearTimeout(timer);busy=false;}
 });
 server.maxConnections=16;server.keepAliveTimeout=1000;
 return server;
}
