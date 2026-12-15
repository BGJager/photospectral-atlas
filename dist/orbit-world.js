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
  function position(body,index,state,radial) {
    if (state.host==='sun') {
      const days=body.moon ? state.days : state.days+2000;
      return window.solarOrbit(body,days,radial).position;
    }
    const angle=phases[state.host][index]+tau*(state.days%body.period)/body.period;
    const r=radial(body.a);
    return [r*Math.cos(angle),0,r*Math.sin(angle)];
  }
  function binaryOrbit(days) {
    const {massFractionA:f,periodYears,eccentricity:e}=window.ALPHA_ORBIT;
    const mean=2.6+tau*(days/(periodYears*365.25)%1);
    let anomaly=mean;
    for (let i=0;i<7;i++) anomaly-=(anomaly-e*Math.sin(anomaly)-mean)/(1-e*Math.cos(anomaly));
    const minor=Math.sqrt(1-e*e);
    function at(id,t=anomaly) {
      const a=(id==='alphaA'?f-1:f)*1.12;
      return [a*(Math.cos(t)-e),0,a*minor*Math.sin(t)];
    }
    return at;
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
      for (const id of ['alphaA','alphaB']) add(hosts[id],at(id),.102*hosts[id].radius,true);
      target=entries.find(e=>e.body===host);
    } else {
      const solar=state.host==='sun';
      const local=state.parent;
      const frame=local && localFrame(local.id);
      const fromAU=window.solarAtlas.AU/scale.limit;
      const radial=local ? a=>a*fromAU : scale.radial;
      const origin=local ? position(local,0,state,radial) : [0,0,0];
      const relative=p=>local ? frame.toLocal(difference(p,origin)) : p;
      const starRadius=local ? host.radius*695700/scale.limit : scale.central;
      const star=add(host,relative([0,0,0]),starRadius,true);
      const planets=solar ? host.planets.concat(window.solarAtlas.minors) : host.planets;
      for (const [index,body] of planets.entries()) {
        const center=position(body,index,state,radial);
        const radius=local ? (body===local?scale.central:body.radius/scale.limit) : scale.bodyRadius(body);
        const planet=add(body,relative(center),radius,false,star);
        if (!solar || !systems[body.id]) continue;
        const {moons}=systems[body.id];
        const axes=localFrame(body.id);
        // The local view uses its own distance scale. Elsewhere satellites
        // use a separate compressed offset in the illustrated overview.
        const km=radius/body.radius;
        const orbit=local===body ? scale.radial : d=>{
          if (local || state.physical) return d*km;
          return 2*radius*(d/body.radius)**.42;
        };
        for (const moon of moons) {
          const offset=position(moon,0,state,orbit);
          const point=local===body ? offset : relative(sum(center,axes.toWorld(offset)));
          const size=local===body ? scale.bodyRadius(moon) : moon.radius*km;
          add(moon,point,size,false,planet);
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

  function project(world,view,focal,distance,cx,cy,dx=0,dy=0) {
    const {right,down,eye}=basis(view);
    // The overview camera can initially be off the axis of the selected
    // planet. Match that same perspective exactly at the start of a flight.
    const lateral=sum(times(right,dx/focal),times(down,dy/focal));
    const camera=times(difference(eye,lateral),distance);
    const visible=[];
    for (const entry of world.entries) {
      const offsetDepth=dot(entry.offset,eye);
      const depth=distance-offsetDepth;
      if (depth<=Math.max(1e-15,entry.radius*.02)) continue;
      const k=focal/depth;
      const x=cx+k*dot(entry.offset,right)+dx*offsetDepth/depth;
      const y=cy+k*dot(entry.offset,down)+dy*offsetDepth/depth;
      let phase=1,bearing=0;
      if (!entry.star) {
        const light=normalize(difference(world.star.offset,entry.offset));
        const sight=normalize(difference(camera,entry.offset));
        phase=clamp(dot(light,sight));
        const transverse=difference(light,times(sight,phase));
        bearing=Math.atan2(dot(transverse,down),dot(transverse,right));
      }
      visible.push({entry,x,y,r:entry.radius*k,depth,bearing,phase});
    }
    return visible.sort((a,b)=>b.depth-a.depth);
  }
  return {position,binaryOrbit,snapshot,pairView,phaseView,project,saturnView};
})();
