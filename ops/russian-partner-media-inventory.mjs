#!/usr/bin/env node
import {createRussianPostgresPool} from '../server/russian-postgres.js';
import {createRussianPartnerMediaInventory} from '../server/russian-partner-media-inventory.js';
if(process.argv.length!==2)throw Error('PARTNER_MEDIA_INVENTORY_READ_ONLY');
const pool=createRussianPostgresPool();
try{console.log(JSON.stringify(await createRussianPartnerMediaInventory({pool}).preview(),null,2));}
catch{console.error('PARTNER_MEDIA_INVENTORY_FAILED');process.exitCode=1;}
finally{await pool.end();}
