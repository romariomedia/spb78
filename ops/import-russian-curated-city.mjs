#!/usr/bin/env node
// New editorial collection only. Never imports legacy seeds, users, events or private media.
import {materializeCityArtwork,materializeRecoveryArtwork} from './materialize-city-artwork.mjs';
import {readFileSync,statSync,realpathSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRussianPostgresPool} from '../server/russian-postgres.js';
import {seedRussianPlaces,normalizePlaceCard} from '../server/russian-place-catalog.js';
import {seedRussianCityDirectory} from '../server/russian-city-directory.js';
import {normalizeCityDirectoryCard} from '../shared/city-directory-policy.js';
if(process.env.SB_RUSSIAN_CATALOG_IMPORT_STAGE!=='yes')throw Error('Explicit isolated catalog import required');
const args=process.argv.slice(2),apply=args.length===1&&args[0]==='--apply';
if(args.length&&!apply)throw Error('Supported option: --apply');
await materializeCityArtwork();await materializeRecoveryArtwork();
const root=realpathSync(fileURLToPath(new URL('../public/',import.meta.url)));
const collection=JSON.parse(readFileSync(new URL('../data/sb78-curated-city-2026-12.json',import.meta.url),'utf8'));
const leisure=JSON.parse(readFileSync(new URL('../data/sb78-curated-leisure-2026-12-22.json',import.meta.url),'utf8'));
const drafts=JSON.parse(readFileSync(new URL('../data/sb78-curated-leisure-drafts-2026-12-22.json',import.meta.url),'utf8'));
const credits=Object.values(JSON.parse(readFileSync(new URL('../shared/city-artwork-credits.json',import.meta.url),'utf8')));
collection.directory.push(...leisure.directory);
const keys=new Set();
for(const e of [...collection.venues,...collection.directory]){
 const id=e.id??e.card.id;
 if(keys.has(id)||!id.startsWith('sb78-'+e.city+'-')||!['spb','khb'].includes(e.city)||e.card.isVerified===true||e.card.isPublished!==true)throw Error('Unexpected collection record');
 keys.add(id);
 if(e.type==='venue')normalizePlaceCard(e.type,e.card);
 else if(['destination','rink'].includes(e.kind))normalizeCityDirectoryCard(e.kind,e.card);
 else throw Error('Unsupported collection record');
 for(const photo of e.card.photos??[e.card.photo]){
  if(!/^\/(venues|leisure)\/editorial-[a-z0-9-]+\.webp$/.test(photo)&&!(/^\/leisure\/verified\/[a-z0-9-]+\.webp$/.test(photo)&&credits.some(c=>c.path===photo&&c.source&&c.licenseUrl)))throw Error('Unreviewed cover: '+id);
  const path=realpathSync(resolve(root,'.'+photo)),info=statSync(path);
  if(!path.startsWith(root+sep)||!info.isFile()||info.size>200000)throw Error('Invalid cover: '+id);
 }
}
for(const e of drafts.directory){
 const c=e.card;
 if(keys.has(c.id)||e.city!=='khb'||!c.id.startsWith('sb78-khb-')||c.isPublished!==false||c.status!=='draft'||c.photo!==''||c.photos.length!==0||!['destination','rink'].includes(e.kind))throw Error('Unexpected leisure draft');
 normalizeCityDirectoryCard(e.kind,c,{city:e.city});
 keys.add(c.id);
}
collection.directory.push(...drafts.directory);
const recovery=JSON.parse(readFileSync(new URL('../data/sb78-curated-recovery-2026-12-22.json',import.meta.url),'utf8'));
const recoveryCredits=new Set(Object.values(JSON.parse(readFileSync(new URL('../shared/recovery-artwork-credits.json',import.meta.url),'utf8'))).map(c=>c.path));
for(const e of recovery.places){
 const c=normalizePlaceCard('massage',e.card);
 if(e.type!=='massage'||!['spb','khb'].includes(e.city)||keys.has(e.id)||!c.research||!c.photoNote||c.recoveryKinds.includes('hyperbaric')&&c.isPublished&&!c.medicalLicense?.verified||c.media.length<1)throw Error('Invalid curated recovery '+e.id);
 keys.add(e.id);
 for(const m of c.media){
  if(m.type!=='image'||!recoveryCredits.has(m.url))throw Error('Unreviewed recovery image');
  const path=realpathSync(resolve(root,'.'+m.url));if(!path.startsWith(root+sep)||!statSync(path).isFile()||statSync(path).size>200000)throw Error('Invalid recovery asset');
 }
}
collection.venues.push(...recovery.places);
const pool=createRussianPostgresPool();
try{
 const places=await seedRussianPlaces(pool,collection.venues);
 const directory=await seedRussianCityDirectory(pool,collection.directory);
 console.log(JSON.stringify({mode:'dry-run',places,directory}));
 if(apply){
  // Separate create-only transactions. Rerunning after interruption preserves all existing cards.
  const places=await seedRussianPlaces(pool,collection.venues,{apply:true});
  const directory=await seedRussianCityDirectory(pool,collection.directory,{apply:true,notifyNewEvents:false});
  console.log(JSON.stringify({mode:'apply',places,directory}));
 }
}finally{await pool.end();}
