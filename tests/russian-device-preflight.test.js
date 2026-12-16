import test from 'node:test';
import assert from 'node:assert/strict';
import {privateIpv4,vpnSelection,listenerSummary,verifyWireguard} from '../ops/russian-device-vps-preflight.mjs';
import {devicePeerSmoke} from '../ops/russian-device-peer-smoke.mjs';
test('private VPN selection and loopback port inventory',()=>{
 for(const ip of ['10.0.0.1','172.16.0.1','192.168.1.1'])assert.equal(privateIpv4(ip),true);
 for(const ip of ['127.0.0.1','8.8.8.8','172.32.0.1','::1','10.01.0.1'])assert.equal(privateIpv4(ip),false);
 assert.throws(()=>vpnSelection({iface:'wg0;id',address:'10.0.0.1',peer:'10.0.0.2'}));
 assert.throws(()=>vpnSelection({iface:'wg0',address:'10.0.0.1',peer:'10.0.0.1'}));
 assert.deepEqual(listenerSummary('LISTEN 0 128 127.0.0.1:3011 0.0.0.0:*\nLISTEN 0 128 0.0.0.0:3012 0.0.0.0:*\nLISTEN 0 128 [::]:3014 [::]:*'),{3011:'loopback',3012:'unsafe',3013:'absent',3014:'unsafe',3015:'absent'});
});
test('WireGuard preflight requires exact authorized peer and no overlapping route',()=>{
 const sel={iface:'wg0',address:'10.77.0.1',peer:'10.77.0.2'},state={links:[{ifname:'wg0',linkinfo:{info_kind:'wireguard'},flags:['UP']}],addresses:[{ifname:'wg0',addr_info:[{family:'inet',local:'10.77.0.1'}]}],allowed:'key1 10.77.0.2/32'};
 assert.deepEqual(verifyWireguard(state,sel),{wireguardInterface:true,peerExact:true});
 assert.equal(verifyWireguard({...state,allowed:state.allowed+'\nkey2 10.77.0.0/24'},sel).peerExact,false);
 assert.equal(verifyWireguard({...state,allowed:'key1 10.77.0.0/24'},sel).peerExact,false);
 assert.equal(verifyWireguard({...state,links:[]},sel).wireguardInterface,false);
});
test('peer smoke does not send actual auth or claim public isolation',async()=>{
 const statuses=[204,401,403,404,404,404,401,404];let i=0;
 const r=await devicePeerSmoke(async(url,init)=>{assert.ok(url.startsWith('https://device-test.sportbuddy78.pro/'));assert.equal(init.redirect,'error');assert.equal(init.headers.Authorization,undefined);const status=statuses[i++];return new Response(null,{status,headers:[403,8].includes(status)||url.endsWith('/')?{}:{'Access-Control-Allow-Origin':'https://localhost'}});});
 assert.equal(r.passed,true);assert.equal(r.publicIsolationVerified,false);assert.equal(r.deviceLoginVerified,false);
 const bad=await devicePeerSmoke(async()=>new Response(null,{status:200}));assert.equal(bad.passed,false);
});
