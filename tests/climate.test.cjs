'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
global.window=global;
for(const file of ['light-data','climate-data','climate','light'])require('../dist/'+file+'.js');
const L=OrbitLight,C=AtlasClimate;
const near=(x,y,tol=1e-12)=>assert(Number.isFinite(x)&&Number.isFinite(y)&&Math.abs(x-y)<tol,[x,y].join(' / '));
const paper=[
 [1.0684,9.1544e-5,1.6309e-8,1.7962e-12,1.2497e-16],
 [.3851,7.1906e-5,3.2723e-9,-3.2530e-12,-5.4811e-16]
];
test('ExoColumn is selected at launch; the rounded paper reproduces the source table to its published precision',()=>{
 assert.equal(C.key,'EXO');assert.equal(C.meta().version,'v1.1.0');
 for(const [id,h]of Object.entries(L.stars)){
  const x=h.teff-5780;
  for(const [j,branch]of ['inner','outer'].entries()){
   const flux=paper[j].reduce((s,a,i)=>s+a*x**i,0);
   const actual=C.zone(id);
   near(actual[branch+'Flux'],flux,0.00006);
   near(actual[branch],Math.sqrt(h.lum/actual[branch+'Flux']));
   assert(actual[branch]>=actual.span[branch][0]&&actual[branch]<=actual.span[branch][1]);
  }
 }
});
test('Switching, source IDs and invalid models cannot mutate the historical climate fields',()=>{
 const old=JSON.stringify(L.stars);
 const got=[];const stop=C.watch(k=>got.push(k));C.select('K14');C.select('K14');
 assert.throws(()=>C.select('bad'));assert.equal(C.key,'K14');
 for(const [id,h]of Object.entries(L.stars)){
  const z=C.zone(id);assert.equal(z.status,h.hz.status);
  if(h.hz.inner){near(z.inner,h.hz.inner);near(z.outer,h.hz.outer);}
  for(const [key,p]of Object.entries(h.orbits))assert.equal(z.tracks[key].time,p.stay?.fraction??null);
 }
 C.select('EXO');stop();assert.deepEqual(got,['K14','EXO']);assert.equal(JSON.stringify(L.stars),old);
});
test('TRAPPIST-1 is inside the ExoColumn temperature range only; T_eff is independent of the model node',()=>{
 const h=L.stars.trappist1,z=C.zone('trappist1','EXO');
 assert.equal(h.teff,2566);assert.equal(h.teffError,26);near(h.lum,.000553);
 near(z.inner,.024838403017807);near(z.outer,.048269590554909);
 const zones=Object.values(z.tracks).map(t=>t.zone);
 assert.deepEqual(zones,['HOT_SIDE','HOT_SIDE','HOT_SIDE','IN_BAND','IN_BAND','IN_BAND','COLD_SIDE']);
 assert.equal(C.zone('trappist1','K14').inner,undefined);
 for(const [key,t]of Object.entries(z.tracks)){
   assert.equal(t.time,null);assert.equal(t.zone,t.endpointZone);
   assert.equal(C.track('trappist1',key,'K14').zone,null);
   near(t.Seff,h.lum/h.orbits[key].a**2);
 }
 near(z.tracks.e.aPlus,.00025);near(h.orbits.e.aPlus,.0025);assert(z.tracks.e.errorConflict);
 near(z.tracks.g.worstMargin,.00014381045849964);
});
test('Time-weighted Mars transit, not an on-axis classification or orbital path-length fraction',()=>{
 const a=C.track('sun','mars','EXO'),b=C.track('sun','mars','K14');
 assert.equal(a.zone,b.zone);assert.equal(a.zone,'IN_BAND');near(a.time,.691453759149733);
 near(b.time,1);near(C.track('sun','earth','EXO').time,1);
 assert.equal(Object.values(L.stars).filter(h=>h.isolated).length,2);
});
test('Every export row gives model and limits, with explicit nulls for unresolved orbits and unsupported temperatures',()=>{
 let n=0;
 for(const [id,h]of Object.entries(L.stars))for(const mode of C.models){
  const keys=Object.keys(h.orbits);
  for(const k of keys.length?keys:[null]){
    const f=C.fields(id,k,mode);assert.equal(f.length,C.headings.length);
    const x=Object.fromEntries(C.headings.map((key,i)=>[key,f[i]]));
    assert.equal(x.active_hz_model,C.meta(mode).label);
    if(id==='trappist1'&&mode==='K14')assert.equal(x.fraction_status,'OUTSIDE_DOMAIN');
    if(!k)assert.equal(x.fraction_status,'NO_PLANET');
    if(x.active_orbit_time_fraction!=null)assert(x.active_orbit_time_fraction>=0&&x.active_orbit_time_fraction<=1);
    n++;
  }
 }
 assert.equal(n,52);
});
