import {createServer} from 'node:http';
import {once} from 'node:events';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {smoke} from '../../ops/russian-public-smoke.mjs';
if(process.env.SB_MIGRATION_CI!=='yes'||process.env.GITHUB_ACTIONS!=='true')throw Error('CI_ONLY');
const dir=await mkdtemp(join(tmpdir(),'candidate-'));
const server=createServer((req,res)=>{
 if(req.method!=='GET'||req.url!=='/storage/v1/bucket/sb78-fixture'){res.writeHead(404).end();return;}
 res.end(JSON.stringify({name:'sb78-fixture',public:false}));
});
server.listen(0,'127.0.0.1');await once(server,'listening');
try{
 await writeFile(join(dir,'index.html'),'<meta name="sb78-build-scope" content="migrated-production">');
 await writeFile(join(dir,'favicon.ico'),'fixture');
 await smoke({SB_POSTGRES_URL:process.env.SB_POSTGRES_URL,SB_SUPABASE_LOCAL_URL:'http://127.0.0.1:'+server.address().port,
  SB_ANALYTICS_EXCLUDE_EMAIL:'operator@example.test',SB_PUSH_ENCRYPTION_KEY:'e'.repeat(64),
  SB_SUPABASE_ANON_KEY:'sb_publishable_fixture',SB_SUPABASE_SERVICE_ROLE_KEY:'sb_secret_'+'f'.repeat(48),
  SB_RUSSIAN_PRIVATE_MEDIA_BUCKET:'sb78-fixture',SB_REGISTRATION_INTENT_SECRET:'c'.repeat(48),SB_BUSINESS_METRIC_PEPPER:'m'.repeat(48)},dir);
}finally{server.close();await rm(dir,{recursive:true,force:true});}
