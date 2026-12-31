'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
global.window=global;
for(const f of ['directions','light-data','light','candidate-data','neighborhood-data','near-index','sun-view'])require('../dist/'+f+'.js');
const N=NearbyIndex,S=AtlasSunView;
const eq=(a,b,tol=1e-7)=>assert(Math.abs(a-b)<=tol,String(a)+' != '+b);
const xyz=(r,d,k=1)=>[Math.cos(r)*Math.cos(d)*k,Math.sin(d)*k,Math.sin(r)*Math.cos(d)*k];
const frame=(view,t=1,z=1)=>S.frame({view,cx:720,cy:417,width:1440,height:834,unit:420,roll:0,progress:t,zoom:z});
test('Solar bearings include every non-solar record, use no invented Sun direction',()=>{
 const ok=new Set();
 for(const m of N.objects.values()){
   const {ra,dec,pc}=N.position(m.id);
   if(!pc){assert.equal(m.id,'sun');continue;}
   const view=S.pose(ra,dec),f=frame(view),p=f.point(...xyz(ra,dec));
   eq(p.x,720);eq(p.y,417);
   eq(S.wrap(f.direction.ra-ra),0);eq(f.direction.dec,dec);
   assert.equal(f.point(...xyz(ra,dec,-1)),null);
   assert.equal(f.point(0,0,0),null);
   ok.add(m.id);
 }
 assert.equal(ok.size,478);
});
test('All directions agree with the previous perspective model at arbitrary radius and aspect',()=>{
 const views=[S.pose(0,0),S.pose(359.9*S.deg,30*S.deg),S.pose(.003,Math.PI/2),S.pose(2,-Math.PI/2),S.pose(4.91,-.71)];
 for(const view of views)for(const m of N.objects.values()){
   const {ra,dec,pc}=N.position(m.id);
   if(!pc)continue;
   const f=frame(view),p=xyz(ra,dec);
   const expected=atlasDirections.project(p,view,1440,834,f.focal);
   for(const radius of [pc,pc/12.43,Math.asinh(2*pc)/Math.asinh(24.86)]){
     const pt=f.point(...xyz(ra,dec,radius));
     if(expected.behind){assert.equal(pt,null);continue;}
     if(Math.abs(expected.x)>4000||Math.abs(expected.y)>4000)continue;
     eq(pt.x,expected.x);eq(pt.y,expected.y);
   }
 }
});
test('True perspective and field of view, including the horizon and opposite hemisphere',()=>{
 const f=frame(S.pose(0,0));
 eq(f.point(...xyz(52*S.deg,0)).x,1440);
 eq(f.point(...xyz(-52*S.deg,0)).x,0);
 eq(f.point(...xyz(0,10*S.deg)).y,417-f.focal*Math.tan(10*S.deg));
 eq(S.fov(1),104);
 assert.equal(f.point(...xyz(Math.PI/2,0)),null);
 assert.equal(f.point(...xyz(Math.PI,0)),null);
 assert(S.fov(4)<S.fov(1));
});
test('Moving from external observer to origin is reversible at every sample and stable on clipping',()=>{
 const v=S.pose(3.4,-.5),star=xyz(3.2,-.4,.74);
 const init=frame(v,0).point(...star),q=atlasDirections.project(star,v,1440,834,1);
 const front=-Math.sin(v.azimuth)*Math.cos(v.tilt)*star[0]-Math.sin(v.tilt)*star[1]-Math.cos(v.azimuth)*Math.cos(v.tilt)*star[2];
 eq(init.x,720+(q.x-720)*front*420*5/(5+front));
 for(let i=0;i<=250;i++){
   const t=i/250,f=frame(v,t);
   for(const xyz1 of [star,star.map(x=>-x),[0,0,0],xyz(1,-1,.6)]){
      const p=f.point(...xyz1);if(p)assert([p.x,p.y,p.depth,p.perspective].every(Number.isFinite));
   }
 }
 const a=S.create();a.enter(v);a.step(53,false);a.step(41,false);const s=a.progress;
 assert(s>0&&s<1);a.leave();a.step(13,false);assert(a.progress<s);a.enter(v);a.step(13,false);eq(a.progress,s);
 a.leave();a.step(0,true);eq(a.progress,0);assert(!a.moving);
});
test('Facing a selected target, limited zoom, keyboard poles and shortest rotation through zero',()=>{
 const c=S.create();c.enter(S.pose(359*S.deg,0));c.step(3,true);
 assert(!c.turn(N.position('sun')));assert(c.turn({pc:1,ra:S.deg,dec:0}));
 c.step(35,false);assert(Math.abs(S.wrap(S.direction(c.look).ra))<S.deg);
 c.step(35,true);eq(S.direction(c.look).ra,S.deg);
 c.spin(100*Math.PI,46);eq(c.look.tilt,-Math.PI/2);
 c.spin(-199*Math.PI,-100);eq(c.look.tilt,Math.PI/2);
 c.magnify(1e7);c.step(1,true);assert(c.maxed);eq(c.mag,4);
 c.magnify(.001);c.step(1,true);assert(c.wide);eq(c.mag,1);
 c.leave();c.step(2,true);assert(!c.active&&!c.moving);
});
