#!/usr/bin/env node
import {readFileSync,statSync,realpathSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {reviewedNewEvents} from '../shared/new-event-poster.js';
import {LEISURE_CATALOG} from '../shared/leisure-destinations.js';
import {createRussianPostgresPool} from '../server/russian-postgres.js';
import {seedRussianCityDirectory} from '../server/russian-city-directory.js';
if(process.env.SB_RUSSIAN_CATALOG_IMPORT_STAGE!=='yes')throw Error('Explicit isolated catalog import required');
const args=process.argv.slice(2),apply=args.includes('--apply'),file=args.find(x=>x.startsWith('--new-events=')),notifyNewEvents=args.includes('--notify-new-events');
if(args.some(x=>x!=='--apply'&&x!=='--notify-new-events'&&x!==file)||args.length>3||notifyNewEvents&&(!file||!apply))throw Error('Supported: --apply --new-events=/reviewed/new-catalog.json --notify-new-events (explicit new publication only)');
const events=file?reviewedNewEvents(JSON.parse(readFileSync(file.slice('--new-events='.length),'utf8'))):[];
if(events.length){const root=realpathSync(resolve('public'));for(const event of events){if(!event.coverUrl)continue;const path=realpathSync(resolve(root,'.'+event.coverUrl));if(!path.startsWith(root+sep)||!statSync(path).isFile()||statSync(path).size>2*1024*1024)throw Error('Missing or oversized new poster');}}
const entries=[...LEISURE_CATALOG.map(card=>({kind:card.category,city:'spb',card})),...events.map(card=>({kind:'event',city:'spb',card}))];
const pool=createRussianPostgresPool();
try{console.log(JSON.stringify({mode:apply?'apply':'dry-run',...await seedRussianCityDirectory(pool,entries,{apply,notifyNewEvents})}));}finally{await pool.end();}
