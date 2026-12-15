#!/usr/bin/env node
import {createHeartbeatReceiver} from '../server/russian-heartbeat-receiver.js';
import {EXTERNAL_STATE_DIR} from '../server/russian-external-monitor.js';
import {readPrivateState,writePrivateState} from '../server/russian-monitor-private-state.js';
if(process.argv.length!==2||process.env.SB_EXTERNAL_HEARTBEAT_RECEIVER_ENABLED!=='yes')throw Error('HEARTBEAT_EXPLICIT_ENABLE_REQUIRED');
const key=process.env.SB_MONITOR_HEARTBEAT_KEY;
const server=createHeartbeatReceiver({key,readReceipt:()=>readPrivateState(EXTERNAL_STATE_DIR,'heartbeat.json'),writeReceipt:r=>writePrivateState(EXTERNAL_STATE_DIR,'heartbeat.json',r)});
server.listen(3021,'127.0.0.1',()=>console.log('External heartbeat receiver ready on loopback'));
