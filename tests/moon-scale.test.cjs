'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
global.window={};
for (const module of ['catalog','solar','jpl','orbit-world']) require('../dist/'+module+'.js');
const {solarAtlas:solar,orbitWorld:space,ORBIT_CATALOG,JPL_ELEMENTS}=window;
// The radius estimates supplied by createAtlas() in dist/space.js, in km.
const radii=[2439.4,6051.8,6371.0084,3389.50,69911,58232,25362,24622];
const planets=ORBIT_CATALOG.sun.planets.map((p,i)=>({...p,radius:radii[i],art:p.id}));
const sun={radius:1,planets,art:'sun'};
const systems=solar.createSystems(planets),fields=solar.ranges(planets);
const elements=body=>body.elements || JPL_ELEMENTS[body.id];
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-12, a+' != '+b);
const length=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const tau=Math.PI*2;

function view(range,linear,physical=false) {
  const field=fields[range],bodies=field.bodies;
  const extra=range==='planets' ? solar.minors.slice(0,2) : [];
  const moons=bodies.flatMap(p=>systems[p.id]?.moons || []);
  return {host:'sun',range,field,bodies,linear,physical,days:0,sceneBodies:[...bodies,...extra,...moons]};
}

// Independent uniform scan for inclined orbits that share heliocentric
// radii. Bound the unsampled part on both tracks by half a step times the
// maximum mapped arc speed. No assumptions about simultaneous epochs.
function scanInclined(a,b,scale) {
  const n=4096;
  const sample=p=>{
    const path=window.solarOrbit(p,377.253,scale.radial);
    return Array.from({length:n},(_,i)=>path.at(tau*i/n));
  };
  const first=sample(a),second=sample(b);
  let min=Infinity;
  for (const p of first) for (const q of second) {
    const d=(p[0]-q[0])**2+(p[1]-q[1])**2+(p[2]-q[2])**2;
    if (d<min) min=d;
  }
  const speed=p=>scale.radial(p.a*(1-elements(p).e))/(1-elements(p).e);
  return Math.sqrt(min)-Math.PI/n*(speed(a)+speed(b));
}

for (const range of Object.keys(fields)) for (const linear of [false,true]) {
  const mode=range+(linear?' linear':' stretched');
  test(mode+' | planet sizes stay ordered without shrinking the whole field',()=>{
    const state=view(range,linear);
    const base=solar.scaleFor(state,sun),fitted=space.scaleFor(state,sun,systems);
    const discs=state.sceneBodies.filter(p=>!p.moon).sort((a,b)=>b.radius-a.radius);
    for (const [i,body] of discs.entries()) {
      const radius=fitted.bodyRadius(body);
      if (i>0) assert.ok(radius<fitted.bodyRadius(discs[i-1]),body.id+' exceeds '+discs[i-1].id);
      if (range==='inner' || (range==='planets' && body.radius<=planets[6].radius)) {
        close(radius,base.bodyRadius(body));
      }
    }
    if (range!=='inner') {
      const [jupiter,saturn]=discs;
      close(fitted.bodyRadius(jupiter)/base.bodyRadius(jupiter),
            fitted.bodyRadius(saturn)/base.bodyRadius(saturn));
    }
  });
  test(mode+' | whole tracks, parent discs and Saturn ring have positive clearance',()=>{
    const state=view(range,linear);
    const scale=space.scaleFor(state,sun,systems);
    const base=solar.scaleFor(state,sun);
    const tracks=state.sceneBodies.filter(p=>!p.moon).map(p=>{
      const radius=scale.bodyRadius(p);
      let edge=radius*(p.id==='saturn'?2.3:1);
      assert.ok(radius>0 && radius<=base.bodyRadius(p));
      for (const moon of systems[p.id]?.moons || []) {
        const orbit=scale.orbits.get(p),size=scale.bodyRadius(moon);
        const inner=orbit(moon.a*(1-moon.elements.e))-size;
        assert.ok(inner>edge,moon.id+' overlaps the preceding object');
        edge=orbit(moon.a*(1+moon.elements.e))+size;
        close(size/radius,moon.radius/p.radius);
        assert.ok(orbit(moon.a)<=2*radius*(moon.a/p.radius)**.42+1e-14);
      }
      const e=elements(p).e;
      const near=scale.radial(p.a*(1-e)),far=scale.radial(p.a*(1+e));
      close(near,base.radial(p.a*(1-e)));
      close(far,base.radial(p.a*(1+e)));
      return {p,near,far,edge};
    });
    for (const [i,a] of tracks.entries()) for (const b of tracks.slice(0,i)) {
      if (!systems[a.p.id] && !systems[b.p.id]) continue;
      let gap=Math.max(a.near-b.far,b.near-a.far);
      if (gap<=0) gap=scanInclined(a.p,b.p,scale);
      assert.ok(gap>a.edge+b.edge,a.p.id+' vs '+b.p.id);
    }
  });
  test(mode+' | locked targets stay on the fitted track during playback',()=>{
    const state=view(range,linear);
    const original=space.scaleFor(state,sun,systems);
    for (const moon of state.sceneBodies.filter(p=>p.moon)) {
      state.picked=moon.id;
      for (const days of [0,moon.period/3,18262.5]) {
        state.days=days;
        const scale=space.scaleFor(state,sun,systems);
        assert.equal(scale.orbits,original.orbits);
        const {target}=space.snapshot(state,{sun},systems,scale);
        assert.equal(target.body,moon);
        close(target.radius,scale.bodyRadius(moon));
        close(target.parent.radius,scale.bodyRadius(target.parent.body));
        close(length(target.at(0),target.point),0);
        const orbit=scale.orbits.get(target.parent.body);
        close(target.orbitRadius,orbit(moon.a));
        const inner=orbit(moon.a*(1-moon.elements.e)),outer=orbit(moon.a*(1+moon.elements.e));
        for (let i=0;i<32;i++) {
          const d=length(target.at(tau*i/32),target.parent.point);
          assert.ok(d>=inner-1e-12 && d<=outer+1e-12);
        }
      }
    }
  });
}

test('physical overview uses one scale for AU, moon distances and sizes',()=>{
  for (const range of Object.keys(fields)) {
    const state=view(range,true,true);
    const scale=space.scaleFor(state,sun,systems);
    const {entries}=space.snapshot(state,{sun},systems,scale);
    const km=1/(solar.AU*state.field.limit);
    for (const entry of entries.filter(e=>e.body.moon)) {
      close(entry.orbitRadius,entry.body.a*km);
      close(entry.radius,entry.body.radius*km);
    }
  }
});

test('local moon views keep their original distance and radius maps',()=>{
  for (const {parent,moons} of Object.values(systems)) for (const mode of [0,1,2]) {
    const state={...view('planets',mode>0,mode===2),parent,bodies:moons,sceneBodies:moons};
    const base=solar.scaleFor(state,sun);
    const scale=space.scaleFor(state,sun,systems);
    const world=space.snapshot(state,{sun},systems,scale);
    close(world.target.radius,base.central);
    for (const moon of moons) {
      const entry=world.entries.find(e=>e.body===moon);
      close(entry.orbitRadius,base.radial(moon.a));
      close(entry.radius,base.bodyRadius(moon));
    }
  }
});
