#!/usr/bin/env node
import {readFileSync,statSync,realpathSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {createRussianPostgresPool} from '../server/russian-postgres.js';
import {patchRussianLeisureContent} from '../server/russian-city-directory.js';
import {catalogPhotos} from '../shared/catalog-photos.js';
if(process.env.SB_RUSSIAN_CATALOG_IMPORT_STAGE!=='yes')throw Error('Explicit isolated catalog update required');
const args=process.argv.slice(2),file=args.find(x=>x.startsWith('--file='));
if(!file||args.some(a=>a!==file&&a!=='--apply')||args.length>2)throw Error('Supported: --file=/reviewed/content.json [--apply]');
const input=JSON.parse(readFileSync(file.slice(7),'utf8')),root=realpathSync(resolve('public'));
if(!Array.isArray(input.photos))throw Error('Photo list required');
for(const photo of catalogPhotos(input.photos)){
 if(!photo.startsWith('/'))throw Error('Only reviewed local images are allowed');
 const path=realpathSync(resolve(root,'.'+photo));if(!path.startsWith(root+sep)||!statSync(path).isFile()||statSync(path).size>2*1024*1024)throw Error('Missing or oversized local image: '+photo);
}
const pool=createRussianPostgresPool();
try{console.log(JSON.stringify(await patchRussianLeisureContent(pool,input,{apply:args.includes('--apply')})));}finally{await pool.end();}
