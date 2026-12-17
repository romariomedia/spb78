import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({stdin:{contents:"export {RussianClientError} from './src/services/russianSessionTransport';",resolveDir:process.cwd()},bundle:true,format:'esm',platform:'node',write:false});
const {RussianClientError}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
test('media failures are distinguishable without leaking raw upstream errors',()=>{
 assert.match(new RussianClientError(429,'MEDIA_UPLOAD_BUSY').message,/Другая загрузка/);
 assert.match(new RussianClientError(429,'MEDIA_QUOTA_EXCEEDED').message,/лимит загрузки/);
 assert.match(new RussianClientError(409,'MEDIA_PROFILE_STALE').message,/Обновите профиль/);
 assert.match(new RussianClientError(413,'MEDIA_TOO_LARGE').message,/слишком большой/);
 assert.match(new RussianClientError(429,'STAGE_RATE_LIMITED').message,/Слишком много запросов/);
 assert.equal(new RussianClientError(503,'secret upstream data').message,'Не удалось выполнить запрос.');
});
