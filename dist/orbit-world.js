'use strict';
// Positions share the same display coordinates as the orbit overview. Lengths
// are divided by the active field radius before the perspective projection.
window.orbitWorld = (() => {
  const tau = Math.PI * 2;
  const sum = (a,b)=>a.map((v,i)=>v+b[i]);
  const difference = (a,b)=>a.map((v,i)=>v-b[i]);
  const times = (a,k)=>a.map(v=>v*k);
  const dot = (a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const normalize = a=>times(a,1/Math.hypot(...a));
  const clamp = v=>Math.max(-1,Math.min(1,v));

  function basis({azimuth,tilt}) {
    const c=Math.cos(azimuth), s=Math.sin(azimuth);
    const ct=Math.cos(tilt), st=Math.sin(tilt);
    return {right:[c,0,-s], down:[s*st,-ct,c*st], eye:[s*ct,st,c*ct]};
  }
  function orientation(eye) {
    return {azimuth:Math.atan2(eye[0],eye[2]),tilt:Math.asin(clamp(eye[1]))};
  }
  // J2000 positive spin axes from NAIF pck00011, evaluated at T=0,
  // converted to the scene's [ecliptic X, north, ecliptic Y] with ε=23.43928°.
  // https://naif.jpl.nasa.gov/pub/naif/generic_kernels/pck/pck00011.tpc
  // Uranus uses the opposite of the IAU north pole (negative spin).
  // The lunar inclination already refers to the ecliptic.
  const poles={
    earth:[0,1,0], mars:[.44615527,.89323198,-.05551666],
    jupiter:[-.01459729,.99925220,-.03580459], saturn:[.08547883,.88251981,.46244151],
    uranus:[.21199958,-.13436301,.96798903], neptune:[.35857651,.87895926,-.31440976],
    pluto:[-.67796791,-.38776571,.62449761]
  };
  function localFrame(id) {
    const n=normalize(poles[id]);
    const u=normalize(difference([1,0,0],times(n,n[0])));
    const v=[u[1]*n[2]-u[2]*n[1],u[2]*n[0]-u[0]*n[2],u[0]*n[1]-u[1]*n[0]];
    return {
      toLocal:p=>[dot(p,u),dot(p,n),dot(p,v)],
      toWorld:p=>sum(sum(times(u,p[0]),times(n,p[1])),times(v,p[2]))
    };
  }
  // Align the projected Saturn ring with the equator used for its moons.
  function saturnView(view) {
    if (view.local) return view;
    const {right,down,eye}=basis(view);
    const localEye=localFrame('saturn').toLocal(eye);
    const roll=Math.atan2(dot(poles.saturn,right),-dot(poles.saturn,down));
    return {...view,...orientation(localEye),roll,local:true};
  }
  const phases = {
    trappist1:[3.38,5.78,1.8,4.12,.78,2.87,5.18], proxima:[3.32,-.67],
    barnard:[-.14,2.38,4.01,.93], gj411:[3.75,.92], epsilon:[.9]
  };
  function orbitFor(body,index,state,radial) {
    if (state.host==='sun') {
      const days=body.moon ? state.days : state.days+2000;
      return window.solarOrbit(body,days,radial);
    }
    const M=(body.start??phases[state.host][index])+tau*(state.days%body.period)/body.period;
    const e=Object.hasOwn(body,'orbitE')?body.orbitE:window.ATLAS_LIGHT?.stars[state.host]?.orbits[body.id]?.e;
    // Unknown or censored e uses a circular sketch for display only.
    if (e==null || e===0) {
      const r=radial(body.a);
      const at=delta=>[r*Math.cos(M+delta),0,r*Math.sin(M+delta)];
      return {position:at(0),at,au:e===0?body.a:null};
    }
    const E=anomaly(M,e), b=body.a*Math.sqrt(1-e*e);
    const at=delta=>{
      const co=Math.cos(E+delta);
      const r=body.a*(1-e*co);
      const f=radial(r)/r;
      return [body.a*(co-e)*f,0,b*Math.sin(E+delta)*f];
    };
    return {position:at(0),at,au:body.a*(1-e*Math.cos(E))};
  }
  function anomaly(M,e) {
    let E=M+e*Math.sin(M);
    for (let i=0;i<12;i++) {
      const step=(E-e*Math.sin(E)-M)/(1-e*Math.cos(E));
      E-=step;
      if(Math.abs(step)<1e-13) break;
    }
    return E;
  }
  // Use the same initial phases and JPL epoch as the renderer. Never infer
  // physical distance from pixels or use the illustrative TRAPPIST-1 circles.
  function distanceAt(host,id,days) {
    const planets=window.ORBIT_CATALOG[host]?.planets;
    const index=planets?.findIndex(b=>b.id===id)??-1;
    if(index<0 || !Number.isFinite(days) ||
       window.ATLAS_LIGHT.stars[host]?.orbits[id]?.e==null) return null;
    const body=planets[index];
    if(host==='sun') return window.solarPosition(body,days+2000).au;
    return orbitFor(body,index,{host,days},x=>x).au;
  }
  function binaryOrbit(days) {
    const {massFractionA:f,periodYears,eccentricity:e}=window.ALPHA_ORBIT;
    const mean=2.6+tau*(days/(periodYears*365.25)%1);
    let anomaly=mean;
    for (let i=0;i<7;i++) anomaly-=(anomaly-e*Math.sin(anomaly)-mean)/(1-e*Math.cos(anomaly));
    const minor=Math.sqrt(1-e*e);
    function at(id,delta=0) {
      const t=anomaly+delta;
      const a=(id==='alphaA'?f-1:f)*1.12;
      return [a*(Math.cos(t)-e),0,a*minor*Math.sin(t)];
    }
    return at;
  }

  // A static bound on the separation of two complete tracks whose radial
  // ranges overlap (e.g. Pluto and Neptune). For eccentric anomaly E,
  // |dp/dE| <= a before the radial map. The map's maximum stretch for
  // exponent <= 1 is radial(q)/q at perihelion q. Subtract BOTH arcs'
  // possible motion from their midpoint distance, including at the last
  // subdivision. A minimum over samples alone would overestimate the gap.
  function inclinedGap(a,b,radial) {
    const first=window.solarOrbit(a.body,0,radial).at;
    const second=window.solarOrbit(b.body,0,radial).at;
    const speed=a.near/(1-a.e)+b.near/(1-b.e);
    let bound=Infinity;
    function visit(u,v,half,depth) {
      const x=first(u),y=second(v);
      const lower=Math.hypot(x[0]-y[0],x[1]-y[1],x[2]-y[2])-half*speed;
      if (lower>=bound) return;
      if (!depth) {
        bound=lower;
        return;
      }
      half*=.5;
      visit(u-half,v-half,half,depth-1);
      visit(u-half,v+half,half,depth-1);
      visit(u+half,v-half,half,depth-1);
      visit(u+half,v+half,half,depth-1);
    }
    visit(0,0,Math.PI,12);
    return bound;
  }

  function fitSatellites(bodies,systems,scale) {
    const minFraction=.16;
    const original=(body,d)=>2*(d/body.radius)**.42;
    const tracks=bodies.filter(body=>!body.moon).map(body=>{
      const {e}=body.elements || window.JPL_ELEMENTS[body.id];
      const radius=scale.bodyRadius(body),moons=systems[body.id]?.moons;
      const track={body,e,near:scale.radial(body.a*(1-e)),far:scale.radial(body.a*(1+e)),
        moons,radius,size:radius,fraction:1,base:0,span:0};
      if (moons) {
        // In parent radii, allow for the largest satellite on BOTH sides
        // of its orbit and keep clear of Saturn's 2.3 R ring.
        const moonSize=Math.max(...moons.map(m=>m.radius/body.radius));
        track.floor=(body.id==='saturn'?2.55:1.4)+moonSize;
        track.base=track.floor+moonSize;
        track.span=Math.max(...moons.map(m=>original(body,m.a*(1+m.elements.e))))-track.floor;
      }
      return track;
    });
    // Give each pair a shared allowance. If even the minimum satellite
    // spacing is too large, shrink both systems by the SAME factor.
    const pairs=[];
    const minimum=t=>t.radius*(t.base+minFraction*t.span);
    for (let i=0;i<tracks.length;i++) {
      const a=tracks[i];
      for (let j=0;j<i;j++) {
        const b=tracks[j];
        if (!a.moons && !b.moons) continue;
        const gap=Math.max(a.near-b.far,b.near-a.far);
        const distance=gap>0 ? gap : inclinedGap(a,b,scale.radial);
        const room=.90*(distance-(a.moons?0:a.radius)-(b.moons?0:b.radius));
        // Truly intersecting parent tracks have no positive 3D corridor.
        // They require screen-space handling.
        if (room<=0) continue;
        const factor=room/(minimum(a)+minimum(b));
        if (a.moons) a.size=Math.min(a.size,a.radius*factor);
        if (b.moons) b.size=Math.min(b.size,b.radius*factor);
        pairs.push({a,b,room});
      }
    }
    // Preserve the ordering of the illustrated discs. Keep the original
    // ratio for near-equal neighbours without propagating one crowded
    // system's reduction through the entire field.
    tracks.sort((a,b)=>b.radius-a.radius);
    for (let i=1;i<tracks.length;i++) {
      const upper=tracks[i-1],lower=tracks[i];
      lower.size=Math.min(lower.size,upper.size*Math.max(.85,lower.radius/upper.radius));
    }
    // Return spare room to the satellites after any change of parent size.
    for (const {a,b,room} of pairs) {
      const free=room-a.size*a.base-b.size*b.base;
      const fraction=free/(a.size*a.span+b.size*b.span);
      a.fraction=Math.min(a.fraction,fraction);
      b.fraction=Math.min(b.fraction,fraction);
    }
    const radii=new Map(),orbits=new Map();
    for (const {body,moons,size,floor,fraction} of tracks) {
      radii.set(body,size);
      if (!moons) continue;
      for (const moon of moons) radii.set(moon,moon.radius*(size/body.radius));
      orbits.set(body,d=>size*(floor+fraction*(original(body,d)-floor)));
    }
    return {radii,orbits};
  }

  // The catalogue and named tracks are fixed per field. Neither playback
  // nor moving/locking the camera should change the fit or repeat the search.
  const layouts=new WeakMap();
  function scaleFor(state,host,systems) {
    const scale=window.solarAtlas.scaleFor(state,host);
    if (state.host!=='sun' || state.physical || state.parent || state.map || state.aligned) return scale;
    if (!layouts.has(state.field)) layouts.set(state.field,new Map());
    const modes=layouts.get(state.field);
    if (!modes.has(state.linear)) modes.set(state.linear,fitSatellites(state.sceneBodies,systems,scale));
    const {radii,orbits}=modes.get(state.linear);
    return {...scale,orbits,bodyRadius:body=>radii.get(body) ?? scale.bodyRadius(body)};
  }

  // One instant of the shared clock. Reproject from this same instant in
  // both views, including bodies outside the current overview selection.
  function snapshot(state,hosts,systems,scale) {
    const host=hosts[state.host];
    const entries=[];
    function add(body,point,radius,star=false,parent=null) {
      const entry={body,point,radius,star,parent};
      entries.push(entry);
      return entry;
    }
    let target;
    if (host.binary) {
      const at=binaryOrbit(state.days);
      for (const id of ['alphaA','alphaB']) {
        const component=add(hosts[id],at(id),.102*hosts[id].radius,true);
        component.at=delta=>at(id,delta);
      }
      target=entries.find(e=>e.body===host);
    } else {
      const solar=state.host==='sun';
      const local=state.parent;
      const frame=local && localFrame(local.id);
      const fromAU=window.solarAtlas.AU/scale.limit;
      const radial=local ? a=>a*fromAU : scale.radial;
      const origin=local ? orbitFor(local,0,state,radial).position : [0,0,0];
      const relative=p=>local ? frame.toLocal(difference(p,origin)) : p;
      const starRadius=local ? host.radius*695700/scale.limit : scale.central;
      const star=add(host,relative([0,0,0]),starRadius,true);
      const planets=solar ? host.planets.concat(window.solarAtlas.minors) : host.planets;
      for (const [index,body] of planets.entries()) {
        const path=orbitFor(body,index,state,radial);
        const center=path.position;
        const radius=local ? (body===local?scale.central:body.radius/scale.limit) : scale.bodyRadius(body);
        const planet=add(body,relative(center),radius,false,star);
        if (!local) planet.at=path.at;
        if (!solar || !systems[body.id]) continue;
        const {moons}=systems[body.id];
        const axes=localFrame(body.id);
        // The local view uses its own distance scale. Elsewhere satellites
        // use a separate compressed offset in the illustrated overview.
        const km=radius/body.radius;
        const orbit=local===body ? scale.radial : scale.orbits?.get(body) || (d=>{
          if (local || state.physical) return d*km;
          return 2*radius*(d/body.radius)**.42;
        });
        for (const moon of moons) {
          const path=orbitFor(moon,0,state,orbit);
          const toScene=offset=>local===body ? offset : relative(sum(center,axes.toWorld(offset)));
          const size=local===body ? scale.bodyRadius(moon) : moon.radius*km;
          const satellite=add(moon,toScene(path.position),size,false,planet);
          satellite.at=delta=>toScene(path.at(delta));
          satellite.orbitRadius=orbit(moon.a);
        }
      }
      target=state.picked ? entries.find(e=>e.body.id===state.picked && !e.star) :
        entries.find(e=>e.body===(local || host));
    }
    for (const e of entries) e.offset=difference(e.point,target.point);
    const star=entries.find(e=>e.star);
    const light=target.star ? null : normalize(star.offset);
    const companions=entries.filter(e=>e!==target &&
      (!e.body.moon || e.parent===target || e.parent===target.parent));
    const preferred={sun:'earth',earth:'moon',jupiter:'ganymede',saturn:'titan',
      uranus:'titania',neptune:'triton',mars:'deimos',pluto:'charon'};
    const neighbour=preferred[target.body.art];
    const primary=target.body.moon ? target.parent : neighbour && companions.find(e=>e.body.id===neighbour);
    return {days:state.days,entries,target,star,light,companions,primary};
  }

  // Turn the camera, never the light source. At full or new phase the previous
  // tangent is degenerate, so pick a perpendicular direction for the next drag.
  function phaseView(light,view,degrees) {
    const {eye,right}=basis(view);
    const plane=difference(eye,times(light,dot(eye,light)));
    const tangent=Math.hypot(...plane)<1e-7 ? right : normalize(plane);
    const a=degrees*Math.PI/180;
    return orientation(sum(times(light,Math.cos(a)),times(tangent,Math.sin(a))));
  }
  // Place a chosen neighbour off-axis with clearance for both projected discs.
  // The target stays on the optical axis. Close conjunctions can still occult it.
  function pairView(other,distance,focal,radius,room) {
    const length=Math.hypot(...other.offset);
    const axis=times(other.offset,-1/length);
    const {right,down}=basis(orientation(axis));
    const otherSize=other.radius*focal/(distance+length);
    const gap=Math.min(room,radius+Math.max(62,otherSize*1.4+28));
    const angle=Math.atan(gap/focal);
    const turn=angle+Math.asin(clamp(distance*Math.sin(angle)/length));
    const across=sum(times(right,-.82),times(down,-Math.sqrt(1-.82**2)));
    return orientation(sum(times(axis,Math.cos(turn)),times(across,Math.sin(turn))));
  }

  // Offset the optical axis for the information panel. Translating the
  // camera changes parallax, while the principal point shifts every ray.
  function projection(view,focal,distance,cx,cy,target=[0,0,0],dx=0,dy=0) {
    const {right,down,eye}=basis(view);
    const a=dot(target,right)-distance*dx/focal;
    const b=dot(target,down)-distance*dy/focal;
    const h=dot(target,eye)+distance;
    const near=Math.max(distance*1e-5,1e-15);
    const camera=sum(sum(times(right,a),times(down,b)),times(eye,h));
    const sin=Math.sin(view.tilt),cos=Math.cos(view.tilt);

    function screen(u,v,w) {
      const depth=h-w;
      if (depth<=near) return null;
      const scale=focal/depth;
      return {x:cx+(u-a)*scale,y:cy+(v-b)*scale,depth,scale,perspective:distance/depth};
    }
    const point=p=>screen(dot(p,right),dot(p,down),dot(p,eye));
    // Dust and the light band already include the azimuth rotation.
    const rotated=(x,y,z)=>screen(x,z*sin-y*cos,z*cos+y*sin);

    // Inverse projection to the orbital plane, factored by scan line.
    function planeRow(y) {
      const v=(y-cy)/focal;
      const denominator=sin+v*cos;
      if (Math.abs(denominator)<1e-12) return null;
      const z=(b+v*h)/denominator;
      const depth=h-z*cos;
      if (depth<=near) return null;
      return {z,step:depth/focal,x0:a-cx*depth/focal};
    }

    function bodies(world) {
      const visible=[];
      for (const entry of world.entries) {
        const p=point(entry.point);
        if (!p || p.depth<=entry.radius*.02) continue;
        let phase=1,bearing=0;
        if (!entry.star) {
          const light=normalize(difference(world.star.point,entry.point));
          const sight=normalize(difference(camera,entry.point));
          phase=clamp(dot(light,sight));
          const transverse=difference(light,times(sight,phase));
          bearing=Math.atan2(dot(transverse,down),dot(transverse,right));
        }
        visible.push({...p,entry,r:entry.radius*p.scale,bearing,phase});
      }
      return visible.sort((p,q)=>q.depth-p.depth);
    }
    return {view,focal,cx,cy,a,b,h,near,point,rotated,planeRow,bodies};
  }
  return {scaleFor,snapshot,pairView,phaseView,projection,saturnView,distanceAt};
})();
