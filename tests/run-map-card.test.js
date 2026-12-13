import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const b=await build({entryPoints:['src/lib/runMapGeometry.ts'],bundle:true,write:false,format:'esm',platform:'node'});const {planRunMap,hasDrawableRunTrack,tileUrl,DEFAULT_RUN_TILE_URL,DEFAULT_RUN_ATTRIBUTION}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const p=(lat,lng,at,segment=1,accuracy=5)=>({lat,lng,at,segment,accuracy});
const track=[p(59.940,30.3,1000),p(59.941,30.301,5000),p(59.942,30.302,9000),p(59.945,30.305,80000,2),p(59.946,30.306,84000,2)];
test('route map fits the real start and finish in all three card formats and requests only the displayed viewport',()=>{
 for(const [w,h] of [[952,529],[952,1075],[880,765]]){const plan=planRunMap(track,w,h);assert.ok(plan.tiles.length>0&&plan.tiles.length<=16);assert.ok(plan.width<=640&&plan.height<=640);assert.ok(plan.zoom>=0&&plan.zoom<=19);assert.equal(plan.paths.length,2);assert.deepEqual(plan.paths.map(s=>s.length),[3,2]);assert.deepEqual(plan.start,plan.paths[0][0]);assert.deepEqual(plan.finish,plan.paths[1][1]);
  for(const v of plan.paths.flat()){assert.ok(v.x>=0&&v.x<=plan.width&&v.y>=0&&v.y<=plan.height);}
  for(const tile of plan.tiles){assert.ok(tile.x>=0&&tile.x<2**plan.zoom&&tile.y>=0&&tile.y<2**plan.zoom);assert.equal(tile.z,plan.zoom);assert.equal(tileUrl(DEFAULT_RUN_TILE_URL,tile),`https://tile.openstreetmap.org/${tile.z}/${tile.x}/${tile.y}.png`);}
 }
 assert.match(DEFAULT_RUN_ATTRIBUTION,/OpenStreetMap contributors.*openstreetmap\.org\/copyright/);
});
test('time gaps, bad fixes and reversed timestamps never draw a fictitious connecting line',()=>{
 const plan=planRunMap([p(59.94,30.3,1000),p(59.941,30.301,5000),p(59.942,30.302,90000),p(59.943,30.303,94000),p(59.943,30.304,95000,1,99),p(59.944,30.305,100000),p(59.945,30.306,104000),p(59.946,30.307,103000)],950,650);
 assert.deepEqual(plan.paths.map(p=>p.length),[2,2,2]);assert.equal(hasDrawableRunTrack([p(59.94,30.3,1000),p(59.94,30.3,5000)]),false);assert.throws(()=>planRunMap([p(59.94,30.3,1000)],950,650),/GPS/);
});
test('antimeridian crossing remains local and tiles wrap without a world-spanning connecting line',()=>{
 const plan=planRunMap([p(10,179.999,1000),p(10,-179.999,5000),p(10.001,-179.998,9000)],950,650);assert.ok(plan.zoom>10);assert.ok(plan.tiles.some(t=>t.x===0));assert.ok(plan.tiles.some(t=>t.x===2**plan.zoom-1));assert.ok(plan.tiles.length<=16);assert.equal(plan.paths.length,1);
});
test('map provider template is HTTPS and contains only the tile indices as location parameters',()=>{
 assert.throws(()=>tileUrl('http://example.com/{z}/{x}/{y}',{z:1,x:0,y:0}));assert.throws(()=>tileUrl('https://example.com/{z}/{x}',{z:1,x:0,y:0}));assert.equal(tileUrl('https://example.com/{z}/{x}/{y}.png',{z:5,x:3,y:1}),'https://example.com/5/3/1.png');
});
