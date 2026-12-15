// In-memory, cabinet-instance-only cache; never persisted to disk.
export function createPartnerPreviewCache({maxEntries=12,maxBytes=6*1024*1024,ttl=30000,now=Date.now}={}){
 const entries=new Map<string,{blob:Blob;expires:number}>();
 let bytes=0;
 function remove(key:string){const entry=entries.get(key);if(entry){bytes-=entry.blob.size;entries.delete(key);}}
 function prune(){for(const [key,entry] of entries)if(entry.expires<=now())remove(key);}
 return {
  get(key:string){prune();const entry=entries.get(key);if(!entry)return null;entries.delete(key);entries.set(key,entry);return entry.blob;},
  put(key:string,blob:Blob){prune();if(blob.size>524288||blob.size>maxBytes||!blob.size)return;remove(key);entries.set(key,{blob,expires:now()+ttl});bytes+=blob.size;
   while(entries.size>maxEntries||bytes>maxBytes){const oldest=entries.keys().next();if(oldest.done)break;remove(oldest.value);}
  },
  clear(){entries.clear();bytes=0;},
  size(){prune();return {entries:entries.size,bytes};}
 };
}
export type PartnerPreviewCache=ReturnType<typeof createPartnerPreviewCache>;
