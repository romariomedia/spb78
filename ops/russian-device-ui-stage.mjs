import {createRussianUiGateway} from '../server/russian-ui-gateway.js';
import {DEVICE_TEST_PROXY_PORT} from '../shared/russian-device-test.js';
if(process.env.SB_RUSSIAN_DEVICE_UI_STAGE_ENABLED!=='yes'||process.env.SB_DEVICE_VPN_INGRESS_CONFIRMED!=='yes'||!process.env.SB_DEVICE_TEST_PROXY_KEY)throw Error('DEVICE_TEST_EXPLICIT_ENABLE_REQUIRED');
const app=createRussianUiGateway({stageKey:process.env.SB_STAGE_OPERATOR_KEY,deviceProxyKey:process.env.SB_DEVICE_TEST_PROXY_KEY});
const server=app.listen(DEVICE_TEST_PROXY_PORT,'127.0.0.1',()=>console.log('Private device API gateway on loopback; VPN ingress must be independently verified'));
server.requestTimeout=150000;server.headersTimeout=10000;
