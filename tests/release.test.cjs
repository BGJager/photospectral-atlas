'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
global.window=global;
for (const n of ['catalog','light-data','climate-data','light','leaf-data','budget-data','candidate-data','budget-core','neighborhood-data','voyage-data','voyage','near-index','travel','profiles']) require('../dist/'+n+'.js');
const N=NearbyIndex,V=AtlasVoyage,B=AtlasBudget;
test('The public article matches the selectable systems and the calibrated subset',()=>{
 const hosts=[...V.extras.values()],ps=hosts.flatMap(h=>h.planets);
 assert.equal(AtlasTravel.stops(N,'orbits').length,62);
 assert.equal(new Set(hosts.map(h=>h.sid)).size,56);
 assert.equal(N.stops.size,65);assert.equal(ps.length,108);
 assert.equal(ps.filter(p=>p.orbitE==null).length,16);
 assert.equal(B.catalog.size,24);assert.equal(B.table.size,57);
 assert.equal(OrbitLight.ids.length,6);assert.equal(PROFILES.pcc6803_sol.overlap.sun,1);
 for(const h of hosts)assert(!ATLAS_LIGHT.stars[h.id]);
 assert.equal(V.destination(N.objects.get('c459')),null);
 assert.equal(V.named('v-c249').omitted.length,1);
 assert.equal(V.named('v-c501').omitted.length,2);
});
test('A local observer sees the Sun along the opposite ray, with correct coverage and no self-members',()=>{
 let n=0;
 for(const o of N.objects.values()){
  const view=V.viewpoint(o.id);
  if(!view){assert(o.id==='sun'||N.candidates(o));continue}
  n++;assert(Math.abs(view.home.pc-o.pc)<1e-9);
  assert(!view.rays.has(o.id));assert(view.stops.every(m=>m.sid!==o.sid));
  const {ra,dec}=view.home;
  assert(Math.abs(view.span(ra,dec)-Math.min(o.pc+10,20))<1e-7);
  assert(Math.abs(view.span(ra+Math.PI,-dec)-Math.max(10-o.pc,0))<1e-7);
 }
 assert.equal(n,457);
});
test('Key teaching examples reproduce independently of page state',()=>{
 for(const [host,band,amount,percentage] of [['sun/earth','STANDARD',2113.9,74.3],['sun/earth','PAR',1993.1,81.8],['proxima/b','STANDARD',68.5,51.3],['proxima/b','PAR',53.3,80.9]]){
  const r=B.evaluate(host,'CORN1','a').values[band];
  assert.equal(+r.absorbed.toFixed(1),amount);assert.equal(+(r.fraction*100).toFixed(1),percentage);
 }
 assert.equal(B.evaluate('gj411/b','CORN1').values.LONG_WAVE.allowed,false);
 assert.equal(B.evaluate('sun/earth','C_01_01').values.STANDARD.allowed,false);
 assert.equal(ATLAS_CLIMATE.stars.trappist1.K14.status,'OUTSIDE_DOMAIN');
 assert.equal(V.zone('v-c91','EXO').tracks.c.fraction.toFixed(3),'0.691');
 assert.deepEqual(V.zone('v-c56','EXO').sensitivity[0].inside,['c']);
 assert.equal(V.zone('v-c203','EXO').sensitivity[0].inside.length,0);
});
test('Release links, data attribution and limitations are present',()=>{
 const get=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
 for(const n of ['credits.html','whats-new.html']){
  assert(get('voyage-ui.js').includes(n));assert(get(n).includes('index.html'));
  assert(get(n).includes('自适应'));assert(get(n).includes('数字化'));
 }
 assert(get('credits.html').includes('CC BY-NC 3.0 IGO'));
 assert(get('credits.html').includes('ExoColumn-LICENSE.txt'));
});
