import test from 'node:test';
import assert from 'node:assert/strict';
import {parseEnv} from 'node:util';
import {smtpFromSportBuddy,updateSmtpDotenv,verifyOnlyAuthSmtpDiff} from '../ops/supabase-use-existing-smtp.mjs';

const values=smtpFromSportBuddy({SMTP_HOST:'smtp.yandex.ru',SMTP_PORT:'587',SMTP_USER:'owner@yandex.ru',SMTP_PASS:'syntheticAppPassword123'});
test('SMTP reuse validates supported existing settings and selects sender mailbox',()=>{
 assert.equal(values.SMTP_ADMIN_EMAIL,'owner@yandex.ru');assert.equal(values.SMTP_SENDER_NAME,'SportBuddy78');
 for(const change of [{SMTP_HOST:'supabase-mail'},{SMTP_PORT:'25'},{SMTP_USER:'your-email@yandex.ru'},{SMTP_PASS:'fake_mail_password'}]){
  assert.throws(()=>smtpFromSportBuddy({...values,...change}),/SMTP_EXISTING_CONFIGURATION_UNSUITABLE/);
 }
});
test('dotenv patch only changes the six SMTP fields, preserving other secrets and quoting literal values',()=>{
 const original='UNRELATED_KEY="one two"\nSMTP_HOST=supabase-mail\nSMTP_PORT=2500\nSMTP_USER=fake_mail_user\nSMTP_PASS=fake_mail_password\n# keep comments\nSMTP_ADMIN_EMAIL=admin@example.com\nSMTP_SENDER_NAME=demo\n';
 const patched=updateSmtpDotenv(original,{...values,SMTP_PASS:'literal$with#symbols'});
 assert.deepEqual(parseEnv(patched),{...parseEnv(original),...values,SMTP_PASS:'literal$with#symbols'});
 assert.match(patched,/# keep comments/);assert.throws(()=>updateSmtpDotenv(original+'SMTP_HOST=other\n',values),/SMTP_DUPLICATE/);
});
test('compose change permits exact auth SMTP environment only',()=>{
 const before={name:'supabase',services:{auth:{container_name:'supabase-auth',environment:{GOTRUE_MAILER_AUTOCONFIRM:'false',GOTRUE_EXTERNAL_EMAIL_ENABLED:'true',GOTRUE_DISABLE_SIGNUP:'false'}},db:{image:'db:fixture'},'api-gw':{ports:[{host_ip:'127.0.0.1',published:'8000'}]}}};
 const after=structuredClone(before);for(const [k,v] of Object.entries(values))after.services.auth.environment['GOTRUE_'+k]=v;
 assert.ok(verifyOnlyAuthSmtpDiff(before,after,values));
 const exposed=structuredClone(after);exposed.services['api-gw'].ports[0].host_ip='0.0.0.0';assert.throws(()=>verifyOnlyAuthSmtpDiff(before,exposed,values),/SMTP_COMPOSE_DIFF_NOT_LIMITED/);
 const bypass=structuredClone(after);bypass.services.auth.environment.GOTRUE_MAILER_AUTOCONFIRM='true';assert.throws(()=>verifyOnlyAuthSmtpDiff(before,bypass,values),/SMTP_COMPOSE_DIFF_NOT_LIMITED/);
});
