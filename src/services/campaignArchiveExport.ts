import type {CampaignArchiveState,CampaignVideoArchiveState,RussianAdminClient} from './russianAdmin';
const encoder=new TextEncoder();
const table=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
export function crc32(bytes:Uint8Array){let c=0xffffffff;for(const byte of bytes)c=table[(c^byte)&255]!^(c>>>8);return (c^0xffffffff)>>>0;}
export function storedZip(files:{name:string;bytes:Uint8Array}[],kind:'images'|'videos'='images'):Blob{
 const video=kind==='videos',max=video?8*1024*1024:524288;
 if(!files.length||files.length>(video?3:9)||new Set(files.map(x=>x.name)).size!==files.length||files.some(x=>!(video?/^(manifest\.json|[a-f0-9]{64}\.mp4)$/:/^(manifest\.json|[a-f0-9]{64}\.webp)$/).test(x.name)||!x.bytes.length||x.bytes.length>(x.name==='manifest.json'?524288:max))||files.reduce((n,x)=>n+x.bytes.length,0)>(video?17:5)*1024*1024)throw Error('ARCHIVE_LIMIT');
 const chunks:BlobPart[]=[],directory:Uint8Array<ArrayBuffer>[]=[];let offset=0,centralSize=0;
 for(const file of files){
  const name=encoder.encode(file.name),crc=crc32(file.bytes),n=file.bytes.length;
  const local=new Uint8Array(30+name.length),l=new DataView(local.buffer);
  l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(12,33,true);l.setUint32(14,crc,true);l.setUint32(18,n,true);l.setUint32(22,n,true);l.setUint16(26,name.length,true);local.set(name,30);
  const central=new Uint8Array(46+name.length),c=new DataView(central.buffer);
  c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(14,33,true);c.setUint32(16,crc,true);c.setUint32(20,n,true);c.setUint32(24,n,true);c.setUint16(28,name.length,true);c.setUint32(42,offset,true);central.set(name,46);
  chunks.push(local,new Uint8Array(file.bytes));directory.push(central);offset+=local.length+n;centralSize+=central.length;
 }
 const end=new Uint8Array(22),e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
 return new Blob([...chunks,...directory,end],{type:'application/zip'});
}
const snapshot=(s:CampaignArchiveState)=>JSON.stringify([s.campaignId,s.endsAt,s.manifest.map(x=>[x.id,x.sha256,x.bytes,x.isCover])]);
export async function exportCampaignArchive(source:Pick<RussianAdminClient,'campaignArchiveStatus'|'campaignImagePreview'>,state:CampaignArchiveState,signal:AbortSignal,onProgress:(done:number,total:number)=>void=()=>{}){
 if(!state.eligible||state.manifest.length<1||state.manifest.length>8)throw Error('ARCHIVE_NOT_READY');
 if(signal.aborted)throw new DOMException('Запрос отменён','AbortError');
 if(!globalThis.crypto?.subtle)throw Error('ARCHIVE_CRYPTO_UNAVAILABLE');
 const before=await source.campaignArchiveStatus(state.campaignId,signal);
 if(!before.eligible||snapshot(before)!==snapshot(state))throw Error('ARCHIVE_STALE');
 const files:{name:string;bytes:Uint8Array}[]=[];
 for(const item of before.manifest){
  if(signal.aborted)throw new DOMException('Запрос отменён','AbortError');
  const bytes=new Uint8Array(await (await source.campaignImagePreview(state.campaignId,item.id,signal)).arrayBuffer());
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  if(bytes.length!==item.bytes||digest!==item.sha256||bytes.length<12||String.fromCharCode(...bytes.slice(0,4))!=='RIFF'||String.fromCharCode(...bytes.slice(8,12))!=='WEBP')throw Error('ARCHIVE_INTEGRITY');
  files.push({name:item.id+'.webp',bytes});onProgress(files.length,before.manifest.length);
 }
 const after=await source.campaignArchiveStatus(state.campaignId,signal);
 if(signal.aborted)throw new DOMException('Запрос отменён','AbortError');
 if(!after.eligible||snapshot(after)!==snapshot(before))throw Error('ARCHIVE_STALE');
 files.push({name:'manifest.json',bytes:encoder.encode(JSON.stringify({version:1,campaignId:before.campaignId,endsAt:before.endsAt,exportedAt:new Date().toISOString(),images:before.manifest.map(x=>({...x,file:x.id+'.webp'}))},null,2))});
 return storedZip(files);
}

const videoSnapshot=(s:CampaignVideoArchiveState)=>JSON.stringify([s.campaignId,s.endsAt,s.manifest.map(x=>[x.id,x.sha256,x.bytes,x.isSelected])]);
export async function exportCampaignVideoArchive(source:Pick<RussianAdminClient,'campaignVideoArchiveStatus'|'campaignVideoPreview'>,state:CampaignVideoArchiveState,signal:AbortSignal,onProgress:(done:number,total:number)=>void=()=>{}){
 if(!state.eligible||state.manifest.length<1||state.manifest.length>2)throw Error('ARCHIVE_NOT_READY');
 if(!globalThis.crypto?.subtle)throw Error('ARCHIVE_CRYPTO_UNAVAILABLE');
 const check=()=>{if(signal.aborted)throw new DOMException('Запрос отменён','AbortError');};check();
 const before=await source.campaignVideoArchiveStatus(state.campaignId,signal);
 if(!before.eligible||videoSnapshot(before)!==videoSnapshot(state))throw Error('ARCHIVE_STALE');
 const files:{name:string;bytes:Uint8Array}[]=[];
 for(const item of before.manifest){
  check();const bytes=new Uint8Array(await (await source.campaignVideoPreview(state.campaignId,item.id,signal)).arrayBuffer());check();
  if(bytes.length!==item.bytes||bytes.length<16||bytes.length>8388608||String.fromCharCode(...bytes.slice(4,8))!=='ftyp')throw Error('ARCHIVE_INTEGRITY');
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');check();
  if(digest!==item.sha256)throw Error('ARCHIVE_INTEGRITY');
  files.push({name:item.id+'.mp4',bytes});onProgress(files.length,before.manifest.length);
 }
 const after=await source.campaignVideoArchiveStatus(state.campaignId,signal);check();
 if(!after.eligible||videoSnapshot(after)!==videoSnapshot(before))throw Error('ARCHIVE_STALE');
 files.push({name:'manifest.json',bytes:encoder.encode(JSON.stringify({version:1,campaignId:before.campaignId,endsAt:before.endsAt,exportedAt:new Date().toISOString(),videos:before.manifest.map(x=>({...x,file:x.id+'.mp4'}))},null,2))});
 return storedZip(files,'videos');
}
