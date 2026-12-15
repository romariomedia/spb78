#!/usr/bin/env node
import {readFileSync,statSync,realpathSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {createRussianPostgresPool} from '../server/russian-postgres.js';
import {patchRussianCityEvent} from '../server/russian-city-directory.js';
if(process.env.SB_RUSSIAN_CATALOG_IMPORT_STAGE!=='yes')throw Error('Explicit isolated catalog change required');
const args=process.argv.slice(2),apply=args.includes('--apply'),file=args.find(x=>x.startsWith('--reviewed-change='));
if(!file||args.some(x=>x!=='--apply'&&x!==file)||args.length>2)throw Error('Supported: --reviewed-change=/reviewed/event-change.json [--apply]');
const input=JSON.parse(readFileSync(file.slice('--reviewed-change='.length),'utf8'));
if(input.card?.coverUrl){const root=realpathSync(resolve('public')),path=realpathSync(resolve(root,'.'+input.card.coverUrl));if(!path.startsWith(root+sep)||!statSync(path).isFile()||statSync(path).size>2*1024*1024)throw Error('Missing or oversized new poster');}
const pool=createRussianPostgresPool();
try{console.log(JSON.stringify(await patchRussianCityEvent(pool,input,{apply})));}finally{await pool.end();}
