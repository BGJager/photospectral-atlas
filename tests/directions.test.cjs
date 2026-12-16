'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
global.window={};
for (const name of ['catalog','directions','orbit-world']) require('../dist/'+name+'.js');
const {POSITIONS:catalog,atlasDirections:g,orbitWorld:world}=window;
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-9,x+' != '+y);
const defaultView={azimuth:.5,tilt:.46};
const sun=g.neighbours('sun',catalog);
const get=(targets,id)=>targets.find(t=>t.id===id);
const focal=(w,h)=>Math.min(Math.max(w,h)*.68,h*.86);

test('equinox and ecliptic pole agree with the scene basis',()=>{
  const X=g.position({pc:1,ra:0,dec:0});
  const Y=g.position({pc:1,ra:90,dec:23.43928});
  const N=g.position({pc:1,ra:270,dec:90-23.43928});
  for (const [v,axis] of [[X,0],[Y,2],[N,1]]) {
    v.forEach((value,i)=>near(value,Number(i===axis)));
  }
});

test('current system is excluded, Alpha components share one destination, no zero rays',()=>{
  for (const id in catalog) {
    const list=g.neighbours(id,catalog);
    assert.equal(list.length,6);
    assert.ok(!get(list,id) && !get(list,'alphaB'));
    if(id==='alphaB') assert.ok(!get(list,'alphaA'));
    for(const p of list) assert.ok(p.pc>0 && p.vector.every(Number.isFinite));
  }
  assert.deepEqual(g.neighbours('sun',{sun:catalog.sun,duplicate:catalog.sun,missing:{}}),[]);
});

test('true relative distances and opposite rays between systems',()=>{
  for (const p of sun) {
    near(p.pc,catalog[p.id].pc);
    const back=get(g.neighbours(p.id,catalog),'sun');
    near(p.pc,back.pc);
    p.vector.forEach((x,i)=>near(x,-back.vector[i]));
  }
  const a=catalog.alphaA,b=catalog.proxima,k=Math.PI/180;
  const cos=Math.sin(a.dec*k)*Math.sin(b.dec*k)+Math.cos(a.dec*k)*Math.cos(b.dec*k)*Math.cos((a.ra-b.ra)*k);
  near(get(g.neighbours('proxima',catalog),'alphaA').pc,Math.sqrt(a.pc**2+b.pc**2-2*a.pc*b.pc*cos));
});

test('guide stars use the same screen axes as the orbit camera and never mirror rear targets',()=>{
  const w=1440,h=754,f=focal(w,h);
  for (const azimuth of [-2.2,0,.5,2.3]) for (const tilt of [-Math.PI/2,-.3,.46,Math.PI/2]) {
    const view={azimuth,tilt};
    const ortho=world.projection(view,f,7,w/2,h/2);
    for (const t of sun) {
      // The finite-distance reference camera is seven units away.
      // Put every direction on the unit sphere so even the far reference
      // star cannot cross that camera's near plane.
      const v=t.vector.map(x=>x/t.pc);
      const p=g.project(v,view,w,h,f);
      const q=ortho.point(v);
      const depth=q.depth-7;
      assert.equal(p.behind,depth<=0);
      if (p.behind) assert.equal(p.x,undefined);
      else {
        near((p.x-w/2)*depth,(q.x-w/2)*q.depth);
        near((p.y-h/2)*depth,(q.y-h/2)*q.depth);
      }
    }
  }
});

function layout(host,width,height,view,card=0) {
  return g.layout(g.neighbours(host,catalog),{
    width,height,view,host,compact:width<=820,focal:focal(width,height),card,
    center:{x:width*.6,y:height*.48},unit:width*.18
  });
}
test('Sun default: Alpha and Proxima are separate points and Barnard points up and right',()=>{
  for(const [w,h] of [[1440,754],[1920,878],[390,392]]) {
    const list=layout('sun',w,h,defaultView);
    const a=get(list,'alphaA'),b=get(list,'proxima'),c=get(list,'barnard');
    assert.ok(a.inside && b.inside && a.y<b.y);
    assert.ok(!c.inside && !c.behind && c.angle<0 && c.angle>-Math.PI/2);
  }
});

test('all six labels fit without mutual overlap in sampled orientations and sizes',()=>{
  for (const [w,h] of [[1440,754],[1080,570],[822,570],[390,392],[320,392]]) {
    for (const host in catalog) for(const card of [0,1]) {
      for(let i=0;i<24;i++) for (let j=-3;j<=3;j++) {
        const list=layout(host,w,h,{azimuth:i*Math.PI/12,tilt:j*Math.PI/6},card);
        for (const [n,p] of list.entries()) {
          const a=p.box;
          assert.ok(a && a.x>=a.w && a.x<=w-a.w && a.y>=a.h && a.y<=h-a.h,
            [host,w,h,card,i,j,p.id].join('/'));
          for(const prior of list.slice(0,n)) {
            const b=prior.box;
            assert.ok(Math.abs(a.x-b.x)>=a.w+b.w || Math.abs(a.y-b.y)>=a.h+b.h);
          }
        }
      }
    }
  }
});
