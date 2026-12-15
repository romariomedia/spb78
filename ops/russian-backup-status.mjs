#!/usr/bin/env node
import {recordBackupSuccess} from '../server/russian-backup-status.js';
const [kind,bytes,...extra]=process.argv.slice(2);
if(extra.length||!/^\d+$/.test(bytes??''))throw Error('BACKUP_STATUS_INVALID');
await recordBackupSuccess(kind,Number(bytes));
