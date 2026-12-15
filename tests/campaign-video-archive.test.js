import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createHash} from 'node:crypto';
const out=await build({entryPoints:['src/services/campaignArchiveExport.ts'],bundle:true,format:'esm',platform:'node',write:false});
const {exportCampaignVideoArchive,storedZip}=await import('data:text/javascript;base64,'+Buffer.from(out.outputFiles[0].text).toString('base64'));
test('video ZIP validates checksums and snapshots',async()=>{
 const b=Buffer.from('0000ftyp123456789'),id='a'.repeat(64),sha256=createHash('sha256').update(b).digest('hex');
 const state={campaignId:'fixture',endsAt:'2027-01-01T00:00:00.000Z',eligible:true,manifest:[{id,sha256,bytes:b.length,isSelected:true}],confirmation:null};
 const source={campaignVideoArchiveStatus:async()=>state,campaignVideoPreview:async()=>new Blob([b])};
 const zip=await exportCampaignVideoArchive(source,state,new AbortController().signal);assert.equal(zip.type,'application/zip');assert.ok(zip.size>b.length);
 await assert.rejects(exportCampaignVideoArchive({...source,campaignVideoPreview:async()=>new Blob(['corrupt'])},state,new AbortController().signal),/ARCHIVE_INTEGRITY/);
 let calls=0;await assert.rejects(exportCampaignVideoArchive({...source,campaignVideoArchiveStatus:async()=>++calls===1?state:{...state,eligible:false}},state,new AbortController().signal),/ARCHIVE_STALE/);
 assert.throws(()=>storedZip([{name:id+'.mp4',bytes:new Uint8Array(16)}]),/ARCHIVE_LIMIT/);
});
