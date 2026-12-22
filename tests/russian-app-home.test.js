import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultAppHome,parseAppHome,parseHomeNotice,activeHomeNotice} from '../shared/app-home.js';
import {createRussianAppHomeAdmin,presentation,presentationEdit} from '../server/russian-presentation.js';
const at=1797850000000,n={title:'Важное',body:'Тестовое сообщение',kind:'important',startsAt:at,endsAt:at+86400000};
test('layout is a full permutation, notice text and schedule are bounded',()=>{
 const value=structuredClone(defaultAppHome);value.layout.spb.reverse();value.notices.spb=n;
 assert.deepEqual(parseAppHome(value).layout.khb,defaultAppHome.layout.khb);
 assert.throws(()=>parseAppHome({...value,layout:{...value.layout,spb:['actions','actions','activity','upcoming']}}));
 assert.throws(()=>parseHomeNotice({...n,body:'<script>test</script>'}));
 assert.throws(()=>parseHomeNotice({...n,endsAt:at+91*86400000}));
 assert.equal(activeHomeNotice(n,at-1),null);assert.deepEqual(activeHomeNotice(n,at),n);assert.equal(activeHomeNotice(n,n.endsAt),null);
 assert.throws(()=>presentationEdit({slot:'guide.appNoticeSpbV1',revision:0,confirmed:true,title:'Fake',body:'{}'}));
});
test('public home presentation returns coherent revisions only',async()=>{
 const rows=[{slot:'guide.appHomeV1',revision:1,title:'SB78_APP_HOME_V1',body:JSON.stringify(defaultAppHome.layout),tag:null,photoId:null},
 {slot:'guide.appNoticeSpbV1',revision:1,title:n.title,body:n.body,tag:'w:'+n.startsAt+':'+n.endsAt,photoId:null},
 {slot:'guide.appNoticeKhbV1',revision:1,title:null,body:null,tag:null,photoId:null}];
 assert.deepEqual(await presentation({query:async()=>({rows})}),{items:[],appHome:{revision:1,layout:defaultAppHome.layout,notices:{spb:n,khb:null}}});
 assert.deepEqual((await presentation({query:async()=>({rows:rows.slice(0,2)})})).appHome,defaultAppHome);
});
test('authorization precedes any read or publication',async()=>{
 const s=createRussianAppHomeAdmin({pool:{query:()=>assert.fail('read before auth'),connect:()=>assert.fail('write before auth')},requireAdmin:async()=>null});
 await assert.rejects(s.get('bad'),{code:'ADMIN_ACCESS_DENIED'});
 await assert.rejects(s.save('bad',{}),{code:'ADMIN_ACCESS_DENIED'});
});
