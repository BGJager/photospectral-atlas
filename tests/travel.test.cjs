'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
global.window=global;
for(const file of ['light-data','light','candidate-data','neighborhood-data','voyage','near-index','travel'])require('../dist/'+file+'.js');
const N=window.NearbyIndex, pool=window.AtlasTravel;
function draw(seed){
  return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
}
test('Each system is equally represented irrespective of how many components have scenes',()=>{
  const choices=pool.stops(N,'orbits');
  assert.equal(choices.length,62);
  assert.equal(new Set(choices.map(x=>x.sid)).size,62);
  assert.deepEqual(choices.find(x=>x.sid==='s1').members.map(m=>m.scene).sort(),['alphaA','alphaB','proxima']);
  const first=Array.from({length:62},(_,i)=>pool.deck(choices,()=>(i+.5)/62).next(null).sid);
  assert.deepEqual(first.sort(),choices.map(x=>x.sid).sort());
  assert.throws(()=>pool.stops(N,'typo'));
});
test('All-map mode retains full catalogue, both references, and candidate status',()=>{
  const all=pool.stops(N,'map');
  assert.equal(all.length,356);assert.equal(all.filter(x=>x.members.every(m=>N.candidates(m))).length,18);
  assert.equal(all.flatMap(x=>x.members).length,479);
  for(const id of ['trappist1','sun','s1','s2'])assert(all.some(x=>x.sid===id));
  assert.deepEqual(all.map(x=>x.sid).sort(),[...N.systems.keys()].sort());
});
test('Each round visits each system once, excluding the current system at departure and every transition',()=>{
 for(const mode of ['orbits','map'])for(const seed of [0,1,7,19,20261230]){
  const choices=pool.stops(N,mode),deck=pool.deck(choices,draw(seed));
  let current='sun';
  for(let r=0;r<5;r++){
   const seen=new Set();
   for(let i=0;i<choices.length;i++){
     const m=deck.next(current);
     assert(m&&m.sid!==current);assert(!seen.has(m.sid));
     if(mode==='orbits')assert.equal(N.stops.get(N.destination(m)),m);
     seen.add(m.sid);current=m.sid;
   }
   assert.equal(seen.size,choices.length);
  }
 }
});
test('Empty, singleton, and constant random generators are bounded',()=>{
 assert.equal(pool.deck([],()=>0).next('sun'),null);
 const one=pool.stops(N,'orbits').filter(t=>t.sid==='sun');
 const d=pool.deck(one,()=>0);
 assert.equal(d.next('sun'),null);assert.equal(d.next('s2').id,'sun');
 const c=pool.deck(pool.stops(N,'orbits'),()=>0);
 let prior='s1';
 for(let i=0;i<24;i++){const m=c.next(prior);assert(m.sid!==prior);prior=m.sid;}
});
