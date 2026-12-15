import {createRussianAdminUiGateway} from '../server/russian-admin-ui-gateway.js';
if(process.env.SB_RUSSIAN_ADMIN_UI_STAGE_ENABLED!=='yes')throw Error('ADMIN_UI_EXPLICIT_ENABLE_REQUIRED');
const key=process.env.SB_ADMIN_STAGE_KEY;
if(!key||key===process.env.SB_STAGE_OPERATOR_KEY)throw Error('ADMIN_UI_KEY_INVALID');
const app=createRussianAdminUiGateway({stageKey:key});
app.listen(3014,'127.0.0.1',()=>console.log('Private admin UI transport on 127.0.0.1:3014'));
