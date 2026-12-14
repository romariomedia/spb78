#!/usr/bin/env node
import {build} from 'esbuild';
import {readFileSync} from 'node:fs';
import {createRussianPostgresPool} from '../server/russian-postgres.js';
import {seedRussianPlaces} from '../server/russian-place-catalog.js';
if(process.env.SB_RUSSIAN_CATALOG_IMPORT_STAGE!=='yes')throw Error('Explicit isolated catalog import required');
if(process.argv.slice(2).some(a=>a!=='--apply'))throw Error('Supported option: --apply');
const apply=process.argv.includes('--apply');
const bundle=await build({entryPoints:['src/lib/venues.ts'],bundle:true,write:false,format:'esm',platform:'node'});
const {SPB_VENUES,KHB_VENUES}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const massage=JSON.parse(readFileSync(new URL('../data/massage-spb.json',import.meta.url),'utf8'));
const entries=[...SPB_VENUES.map(({id,...card})=>({type:'venue',id,city:'spb',card})),...KHB_VENUES.map(({id,...card})=>({type:'venue',id,city:'khb',card})),...massage.map(({id,...card})=>({type:'massage',id,city:'spb',card}))];
const pool=createRussianPostgresPool();
try{console.log(JSON.stringify({mode:apply?'apply':'dry-run',submitted:entries.length,...await seedRussianPlaces(pool,entries,{apply})}));}finally{await pool.end();}
