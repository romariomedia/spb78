import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeSmtp,summarizeAuthLogs} from '../ops/supabase-mail-diagnose.mjs';

test('SMTP inspection never returns credentials or mailbox',()=>{
 const result=summarizeSmtp({GOTRUE_SMTP_HOST:'supabase-mail',GOTRUE_SMTP_PORT:'2500',GOTRUE_SMTP_USER:'fake_mail_user',GOTRUE_SMTP_PASS:'private-secret',GOTRUE_SMTP_ADMIN_EMAIL:'private@example.com'});
 assert.equal(result.host,'supabase-mail');assert.equal(result.likelyPlaceholder,true);
 assert.doesNotMatch(JSON.stringify(result),/private|fake_mail_user/);
 assert.equal(summarizeSmtp({GOTRUE_SMTP_HOST:'smtp://user:pass@host'}).host,'missing-or-invalid');
});
test('auth log summary reports categories and HTTP status without raw messages or email addresses',()=>{
 const logs=[JSON.stringify({path:'/signup',status:500,error:'dial tcp lookup supabase-mail: no such host',email:'private@example.test'}),JSON.stringify({path:'/signup',status:200,msg:'request completed',token:'private-token'}),JSON.stringify({path:'/signup',status:429,error:'over_email_send_rate_limit'}),'smtp authentication failed 535 private@example.test'].join('\n');
 const result=summarizeAuthLogs(logs);
 assert.equal(result.signupEvents,3);assert.deepEqual(result.signupStatuses,{'200':1,'429':1,'500':1});
 assert.equal(result.categories.dns_resolution_failure,1);assert.equal(result.categories.smtp_authentication_failed,1);assert.equal(result.categories.email_rate_limit,1);
 assert.doesNotMatch(JSON.stringify(result),/private|example\.test|supabase-mail|535/);
});
