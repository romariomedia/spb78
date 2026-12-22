import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
// Capacitor CLI, native-run and simple-plist consume this dependency through
// CommonJS on Node 22. Keep their XML API usable after the security override.
test('patched plist works with Capacitor CommonJS callers and simple-plist',()=>{
 const plist=require('plist'),wrapper=require('simple-plist'),{__importDefault}=require('tslib');
 const value={label:'SportBuddy78',number:38,enabled:true,array:['one','two']};
 assert.deepEqual(plist.parse(plist.build(value)),value);
 assert.deepEqual(wrapper.parse(wrapper.stringify(value)),value);
 assert.equal(typeof __importDefault(plist).default.build,'function');
});
