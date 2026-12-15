import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createHash} from 'node:crypto';
const out=await build({entryPoints:['src/services/campaignArchiveExport.ts'],bundle:true,format:'esm',platform:'node',write:false});
const {storedZip,crc32,exportCampaignArchive}=await import('data:text/javascript;base64,'+Buffer.from(out.outputFiles[0].text).toString('base64'));
test('ZIP stores entries with correct CRC and directory offsets',async()=>{
 const content=new TextEncoder().encode('123456789');
 assert.equal(crc32(content),0xcbf43926);
 const zip=Buffer.from(await storedZip([{name:'manifest.json',bytes:content}]).arrayBuffer());
 assert.equal(zip.readUInt32LE(0),0x04034b50);assert.equal(zip.readUInt32LE(14),0xcbf43926);
 const end=zip.length-22,offset=zip.readUInt32LE(end+16);
 assert.equal(zip.readUInt32LE(end),0x06054b50);assert.equal(zip.readUInt32LE(offset),0x02014b50);
 assert.equal(zip.readUInt32LE(offset+42),0);assert.equal(zip.subarray(43,52).toString(),'123456789');
 assert.throws(()=>storedZip([{name:'../secret',bytes:content}]),/ARCHIVE_LIMIT/);
});
test('archive verifies content and rejects stale manifest',async()=>{
 const bytes=Buffer.from('RIFF0000WEBP1234'),id='a'.repeat(64),sha256=createHash('sha256').update(bytes).digest('hex');
 const state={campaignId:'fixture',endsAt:'2027-01-01T00:00:00.000Z',eligible:true,manifest:[{id,sha256,bytes:bytes.length,isCover:true}],confirmation:null};
 const source={campaignArchiveStatus:async()=>state,campaignImagePreview:async()=>new Blob([bytes])};
 const zip=await exportCampaignArchive(source,state,new AbortController().signal);assert.equal(zip.type,'application/zip');assert.ok(zip.size>bytes.length);
 await assert.rejects(exportCampaignArchive({...source,campaignImagePreview:async()=>new Blob(['wrong'])},state,new AbortController().signal),/ARCHIVE_INTEGRITY/);
 let calls=0;await assert.rejects(exportCampaignArchive({...source,campaignArchiveStatus:async()=>++calls===1?state:{...state,eligible:false}},state,new AbortController().signal),/ARCHIVE_STALE/);
});
