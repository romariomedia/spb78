import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/stage/stageChatPresentation.ts'],bundle:true,format:'esm',platform:'node',write:false});const {directThread,conversationThread}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const m=(id,extra={})=>({id,senderId:'b',text:'Hi',createdAt:'2026-12-15T00:00:00Z',deletedAt:null,readAt:null,replyToId:null,...extra});
test('direct list preserves server unread count and accepted trainer booking',()=>{const t=directThread({chatId:'chat',targetUserId:'b',updatedAt:'2026-12-15T00:00:00Z',unreadCount:7,isTrainer:true,lastMessage:m('a')},'a');assert.equal(t.unreadCount.a,7);assert.equal(t.trainerBookingApproved,true);assert.equal(t.lastMessage.read,false);assert.equal(t.messages.length,0);});
test('conversation renders confirmed read receipts and never exposes deleted quote text',()=>{const t=conversationThread('chat','a','b',[m('b',{senderId:'a',readAt:'2026-12-15T01:00:00Z',replyToId:'a'}),m('a',{deletedAt:'2026-12-15T01:00:00Z',text:null})]);assert.deepEqual(t.messages.map(x=>x.id),['a','b']);assert.equal(t.messages[1].read,true);assert.equal(t.messages[1].replyTo,undefined);assert.equal(t.messages[0].text,'');});
