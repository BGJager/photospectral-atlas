'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {test}=require('node:test'),assert=require('node:assert/strict');
const w=vm.createContext({window:{}});
for(const file of ['light-data','candidate-data','neighborhood-data','voyage','near-index','catalog']){
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/'+file+'.js'),'utf8'),w,{filename:file+'.js'});
}
const N=w.window.NearbyIndex;
const Q=(q='',patch={})=>N.query({...N.initial(),q,...patch});
const core=[...N.objects.values()].filter(k=>k.obj&&k.obj<1000);
const oldIds=w.window.POSITIONS;
test('336 host groups, catalogue aliases, duplicated positions and explicit external rows',()=>{
 assert.equal(N.objects.size,479);assert.equal(N.systems.size,356);assert.equal(core.length,456);
 assert.equal(new Set(core.map(o=>o.sid)).size,336);
 assert.equal([...N.systems.values()].filter(s=>s.members.length>1 && Number(s.id.slice(1))<1000).length,89);
 assert.equal(Q().visible.size,338);assert.equal(Q().rows.length,266);
 assert.equal(new Set(core.filter(t=>t.ordinary).map(o=>[o.ra,o.dec,o.pc].join('|'))).size,313);
 assert.equal(core.filter(c=>c.flags.includes('shared_position')).length,110);
 assert.equal(Q('',{area:'candidates'}).visible.size,21);assert.equal(Q('',{area:'main'}).visible.size,458);
 const ids=new Set();
 for(const s of N.systems.values())for(const m of N.getMembers(s)){
  assert.equal(m.sid,s.id);assert(!ids.has(m.id));ids.add(m.id);
  if(m.obj){
    assert(m.ra>=0&&m.ra<360&&Math.abs(m.dec)<=90&&m.epoch>=2000&&m.epoch<=2019);
    assert.equal(m.pc,1000/m.plx);
    if(m.ordinary)assert(m.plx-m.error>100 && m.error/m.plx<=.1 && !m.category.includes('?')&&!m.category.includes('BD'));
  }
 }
 assert.equal(ids.size,479);
});
test('Gaia source numbers preserved as strings, exact lookup across all identifiers',()=>{
 let found=0,planets=0;
 for(const m of N.objects.values()){
   assert.equal(Q(m.name).rows[0].id,m.sid,m.name);
   if(m.gaia){
     assert.equal(typeof m.gaia,'string');
     assert(/^\d+$/.test(m.gaia));
     const h=Q('Gaia DR3 '+m.gaia).rows[0];
     assert.equal(h.direct,m.id,m.name);
     found++;
   }
   for(const p of m.planets){
      const r=Q(p.name).rows[0];assert.equal(r.direct,m.id,p.name);
      assert.equal(r.planet,p.name,p.name);planets++;
   }
 }
 assert.equal(planets,123);assert(found>=342);
});
test('System-first discovery, star case and planet case, Chinese, compact and component query',()=>{
 for(const [text,s]of [['半人马座 α','s1'],['α Cen','s1'],['Alpha Centauri','s1'],['南门二','s1'],['天狼星','s7'],['Sirius','s7'],['61 Cyg','s15'],['GJ667','s140'],['GJ 229','s75']]){
   const t=Q(text).rows[0];assert.equal(t.id,s,text);assert(!t.direct,text);
 }
 for(const [query,id] of [['GJ 229 B','c141'],['GJ 229 b','c138'],['GJ 229 Ba/Bb','c141'],['Gl 725 B','c34'],['天狼星 B','c14'],['GJ667C','c249'],['GJ 667 C b','c249'],['HIP 71681','c4'],['HD 95735 c','c10'],['R10PC-CMP-0001','c1'],['Ｒ１０ＰＣ２－００５３','c53'],['TRAPPIST-1 e','trappist1'],['织女星','c274'],['比邻星 b','c1'],['Gaia EDR3 2603090003484152064','c91']]){
   assert.equal(Q(query).rows[0]?.direct,id,query);
 }
 assert.equal(Q('ZZZ-invalid-ø').rows.length,0);
});
test('Credentials of physical inputs are separate from catalogue membership',()=>{
 assert.equal(N.scene.size,8);assert.equal(N.stops.size,65);assert.equal(Q('',{feature:'scene',area:'all'}).rows.length,62);assert.equal(Q('',{feature:'spectra'}).visible.size,6);
 assert.equal(Q('',{feature:'one'}).visible.size,2);
 for(const [id,host]of Object.entries(oldIds)){
   const m=N.scene.get(id);
   assert(m,id);
   assert(Math.abs(m.ra-host.ra)<1e-7&&Math.abs(m.dec-host.dec)<1e-7&&Math.abs(m.pc-host.pc)<1e-6);
 }
 const c=N.objects.get('c249');assert.equal(c.planets.length,5);
 assert(!N.hasPlanet(N.objects.get('c247')));
 assert.equal(N.objects.get('c10').flags.includes('distance_conflict'),true);
 assert.equal(N.objects.get('c539').flags.includes('near_boundary'),true);
 assert.equal(N.objects.get('c539').ordinary,false);
 assert.equal(core.filter(m=>m.planets.length>0).length,62);
 assert.equal(core.flatMap(m=>m.planets).filter(p=>p.a==null).length,6);
 assert.equal(N.scene.get('trappist1').pc,12.43);
 assert.equal(N.scene.get('sun').pc,0);
});
test('Combinations of distance, class and host filter stay component-local',()=>{
 for(const area of ['stars','3','5','main','candidates','all'])for(const type of ['any','A','F','G','K','M','D','BD','U']){
   for(const feature of ['multi','single','planet','scene','any','spectra','one']){
     const {rows,visible}=Q('',{area,type,feature});
     const found=new Set();
     for(const s of rows){
        assert(s.hits.length>0);
        for(const m of s.hits){
          assert(!found.has(m.id));found.add(m.id);
          if(type!=='any')assert.equal(N.shade(m),type);
          if(area==='3'||area==='5')assert(m.pc<=Number(area));
          if(area==='candidates')assert(N.candidates(m));
          if(feature==='planet')assert(N.hasPlanet(m));
          if(feature==='multi')assert(N.systems.get(m.sid).members.length>1);
          if(feature==='one')assert(m.refOnly);
          if(feature==='spectra')assert(N.optical(m));
        }
     }
     assert.deepEqual([...found].sort(),[...visible].sort());
   }
 }
});
