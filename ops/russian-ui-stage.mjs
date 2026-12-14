import {resolve} from 'node:path';
import {access} from 'node:fs/promises';
import {createRussianUiGateway} from '../server/russian-ui-gateway.js';
if(process.env.SB_RUSSIAN_UI_STAGE_ENABLED!=='yes')throw Error('STAGE_UI_EXPLICIT_ENABLE_REQUIRED');
const dist=resolve('dist-russian-stage');
await access(resolve(dist,'index.html'));
const app=createRussianUiGateway({stageKey:process.env.SB_STAGE_OPERATOR_KEY,dist});
app.listen(3013,'127.0.0.1',()=>console.log('Private stage UI on 127.0.0.1:3013'));
