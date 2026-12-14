import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
test('public entry uses distinct new local assets and region-neutral positioning',()=>{
 const auth=read('src/components/AuthScreen.tsx'),guest=read('src/components/GuestApp.tsx');
 assert.match(auth,/entry-auth-team\.webp/);assert.match(guest,/entry-guest-motion\.webp/);
 for(const source of [auth,guest])assert.doesNotMatch(source,/sportbuddy78-hero\.png\.png|Твой Петербург|Санкт-Петербург|Крестовский|Новая Голландия/);
 const hash=name=>createHash('sha256').update(readFileSync(new URL('../public/elite/'+name,import.meta.url))).digest('hex');
 assert.notEqual(hash('entry-auth-team.webp'),hash('entry-guest-motion.webp'));
 for(const image of ['entry-auth-team.webp','entry-guest-motion.webp'])assert.ok(statSync(new URL('../public/elite/'+image,import.meta.url)).size<250000);
 assert.match(guest,/BottomNav activeTab=\{tab\} onChangeTab=\{changeTab\} elite/);
});
test('entry intent is explicit and logout returns to guest overview without changing OAuth callbacks',()=>{
 const app=read('src/App.tsx'),auth=read('src/components/AuthScreen.tsx'),guest=read('src/components/GuestApp.tsx');
 assert.match(app,/setGuestTab\('feed'\);setAuthMode\('login'\)/);
 assert.match(app,/initialMode=\{authMode\}/);
 assert.match(auth,/useState\(initialMode==='register'\)/);
 assert.match(auth,/registrationModeRef = useRef\(initialMode==='register'\)/);
 assert.match(guest,/onSignIn\(tab,'login',homeMode\)/);assert.match(guest,/onSignIn\(tab,'register',homeMode\)/);
 assert.match(auth,/recordRegistrationLegalAcceptance\('email'\)/);assert.match(auth,/recordRegistrationLegalAcceptance\('vk'\)/);
 assert.match(auth,/termsAcceptedRef.current = e.target.checked/);assert.match(auth,/personalDataAcceptedRef.current = e.target.checked/);
 assert.match(auth,/consumeVkRedirect\(sessionStorage, callbackUrl\)/);assert.match(auth,/exchangeNativeVkCallback\(localStorage, callbackUrl \|\| ''\)/);
});

test('entry metadata and first launch have no city-specific marketing and do not force install prompt',()=>{for(const file of ['index.html','public/manifest.webmanifest','src/components/EliteSplash.tsx','src/components/EntryBrand.tsx'])assert.doesNotMatch(read(file),/Санкт-Петербург|Петербург/);for(const file of ['src/components/GuestApp.tsx','src/components/AuthScreen.tsx'])assert.match(read(file),/InstallApp entryMode autoPromptEnabled=\{false\}/);});
test('guest, registration and login share the wordmark-only national ecosystem header',()=>{
 const entry=read('src/components/EntryBrand.tsx');
 assert.match(entry,/SPORTBUDDY<span>78<\/span>/);
 assert.match(entry,/Спортивная экосистема РФ/);
 assert.doesNotMatch(entry,/<img|sportbuddy78-logo|Экосистема · Гость/);
 for(const page of ['src/components/GuestApp.tsx','src/components/AuthScreen.tsx'])assert.match(read(page),/<EntryBrand\s*\/>/);
});
