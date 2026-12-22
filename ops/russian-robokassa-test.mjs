#!/usr/bin/env node
import {once} from 'node:events';
import {createRussianPostgresPool} from '../server/russian-postgres.js';
import {createRobokassaTestProvider,createRobokassaTestOrders} from '../server/russian-robokassa-test.js';
import {createRobokassaTestApp,ROBO_TEST_PORT} from '../server/russian-robokassa-test-app.js';
const env=process.env;
if(env.SB_ROBOKASSA_TEST_ENABLED!=='yes')throw Error('ROBO_TEST_EXPLICIT_ENABLE_REQUIRED');
// Refuse a normal production database name even if a test flag was set.
if(!/^\/sb78_robo_test_[A-Za-z0-9_-]{1,40}$/.test(new URL(env.SB_POSTGRES_URL).pathname))throw Error('ROBO_DISPOSABLE_DATABASE_REQUIRED');
const provider=createRobokassaTestProvider({merchantLogin:env.SB_ROBOKASSA_MERCHANT_LOGIN,testPassword1:env.SB_ROBOKASSA_TEST_PASSWORD_1,testPassword2:env.SB_ROBOKASSA_TEST_PASSWORD_2});
const pool=createRussianPostgresPool();
try{
 await pool.query("SELECT revision FROM sb78.premium_settings WHERE id='main'");
 const orders=createRobokassaTestOrders({pool,provider});
 const server=createRobokassaTestApp({orders,operatorKey:env.SB_ROBOKASSA_TEST_OPERATOR_KEY}).listen(ROBO_TEST_PORT,'127.0.0.1');
 await once(server,'listening');
 server.requestTimeout=15000;server.headersTimeout=10000;
 console.log('ROBO_TEST_LOOPBACK_READY');
 const close=()=>server.close(()=>void pool.end());
 process.once('SIGINT',close);process.once('SIGTERM',close);
}catch{await pool.end();console.error('ROBO_TEST_START_FAILED');process.exitCode=1;}
