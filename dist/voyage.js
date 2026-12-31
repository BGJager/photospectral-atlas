'use strict';
// Navigation never changes a catalogue record or registers an absolute spectrum.
// The sky uses Cartesian pc in ICRS order [X, north, Y], matching AtlasSunView.
window.AtlasVoyage=(()=>{
  const rad=Math.PI/180, tau=2*Math.PI, mas=rad/3600000;
  const objects=new Map(window.ATLAS_NEAR.members.map(o=>[o.id,o]));
  const extras=new Map(), origin='sun', epoch=2016;
  const main=o=>!!o&&Number.isInteger(o.obj)&&o.obj>0&&o.obj<1000;
  const good=o=>!!o&&Number.isFinite(o.ra)&&Number.isFinite(o.dec)&&Math.abs(o.dec)<=90&&Number.isFinite(o.pc)&&o.pc>0;
  const eligible=o=>(main(o)||o?.id==='trappist1')&&good(o);
  const orbit=p=>!!p&&Number.isFinite(p.a)&&p.a>0&&Number.isFinite(p.days)&&p.days>0;
  const ecc=p=>p.limit==='0'&&Number.isFinite(p.e)&&p.e>=0&&p.e<1?p.e:null;
  const uid=o=>'v-'+o.id;
  const destination=o=>o?.scene||(o&&extras.has(uid(o))?uid(o):null);
  const named=id=>extras.get(id);
  const standards=['c56','c91','c203'];
  const label=o=>o.display===o.name&&o.planets[0]?.host&&o.planets[0].host!==o.name&&!/ [ABCD]$/.test(o.name)?o.planets[0].host:o.display;
  const shade=o=>/^M[5-9]/.test(o.spectral)?'late':/M/.test(o.spectral)?'m':/^K/.test(o.spectral)?'k':'sun';
  function position(o){
    if(o?.id===origin)return [0,0,0];
    if(!good(o))return null;
    const a=o.ra*rad,b=o.dec*rad,sa=Math.sin(a),ca=Math.cos(a),sb=Math.sin(b),cb=Math.cos(b);
    const base=[ca*cb,sb,sa*cb], east=[-sa,0,ca],north=[-ca*sb,cb,-sa*sb];
    // PMRA is mu_alpha* (includes cos(dec)). First-order tangential transport.
    // No radial velocity, binary extrapolation or fictitious subcomponent offset.
    const dt=Number.isFinite(o.epoch)?epoch-o.epoch:0;
    if(dt && !(Number.isFinite(o.pmra)&&Number.isFinite(o.pmdec)))return null;
    const u=dt?base.map((x,i)=>x+dt*mas*(o.pmra*east[i]+o.pmdec*north[i])):base;
    const d=o.pc/Math.hypot(...u);
    return u.map(x=>x*d);
  }
  function ray(from,to){
    if(!from||!to)return null;
    const delta=to.map((x,i)=>x-from[i]),pc=Math.hypot(...delta);
    if(!Number.isFinite(pc)||pc<1e-8)return null;
    const v=delta.map(x=>x/pc);
    return {pc,v,ra:(Math.atan2(v[2],v[0])+tau)%tau,dec:Math.atan2(v[1],Math.hypot(v[0],v[2]))};
  }
  // Chord of the nominal Sun-centred 10 pc sphere along a unit sight line.
  function coverage(at,ra,dec){
    const x=at[0]*Math.cos(dec)*Math.cos(ra)+at[1]*Math.sin(dec)+at[2]*Math.cos(dec)*Math.sin(ra);
    const discr=x*x+100-at.reduce((s,q)=>s+q*q,0);
    if(discr<=0)return 0;
    const y=Math.sqrt(discr);
    return Math.max(0,-x+y)-Math.max(0,-x-y);
  }
  const coordinates=new Map();
  for(const o of objects.values()){
    if(eligible(o)||o.id===origin)coordinates.set(o.id,position(o));
    if(o.scene||!main(o))continue;
    const source=o.planets.filter(orbit).sort((a,b)=>a.a-b.a);
    if(!source.length)continue;
    const planets=source.map((p,i)=>{
      const id=p.name.split(' ').at(-1);
      const orbitE=ecc(p);
      // Offset is a reproducible illustrative mean anomaly, never an ephemeris.
      const start=((o.obj%23)*.293+i*2.3999632297+.41)%tau;
      return {id,name:p.name,short:id,a:p.a,period:p.days,orbitE,start,source:p,
        art:'survey-'+((o.obj+3*i)%8),radius:null,kind:'目录行星 · 外观示意'};
    });
    if(new Set(planets.map(p=>p.id)).size!==planets.length)throw new Error('Ambiguous planet suffix on '+o.id);
    extras.set(uid(o),{id:uid(o),voyage:o.id,sid:o.sid,name:label(o),short:label(o),pc:o.pc,ra:o.ra,dec:o.dec,
      type:o.spectral||'光谱型待核',category:'目录宿主',art:shade(o),radius:null,planets,
      omitted:o.planets.filter(p=>!orbit(p)).map(p=>p.name),
      source:'https://exoplanetarchive.ipac.caltech.edu/overview/'+encodeURIComponent(source[0].host),
      citation:'NASA PS · '+window.ATLAS_NEAR.nasaUTC,note:'按目录半长轴和周期绘制。轨道朝向、初始相位与外观为示意。'});
  }
  function viewpoint(id){
    const here=objects.get(id),at=coordinates.get(id);
    if(!eligible(here)||!at)return null;
    const rays=new Map(),nearest=[],seen=new Set();
    for(const [key,point] of coordinates){
      const o=objects.get(key);
      // Keep the local system in the membership sheet. The independent
      // parallaxes do not constitute a resolved companion orbit.
      if(o.sid===here.sid)continue;
      const v=ray(at,point);
      if(!v)continue;
      rays.set(key,{...v,id:key});
      if(o.ordinary&&main(o))nearest.push(o);
    }
    const stops=[];
    nearest.sort((a,b)=>rays.get(a.id).pc-rays.get(b.id).pc||a.obj-b.obj);
    for(const o of nearest){
      if(seen.has(o.sid))continue;
      stops.push(o);seen.add(o.sid);
      if(stops.length===3)break;
    }
    return {here,at,rays,stops,home:rays.get(origin),span:(ra,dec)=>coverage(at,ra,dec)};
  }
  function rate(host){
    const days=host.planets[0].period;
    return [.02,.1,.2,.5,1,4,5,20,100,500,1000,2000,5000].reduce((a,b)=>Math.abs(Math.log(days/(b*16)))<Math.abs(Math.log(days/(a*16)))?b:a);
  }
  const waterInput=id=>window.ATLAS_VOYAGE_DATA?.hosts?.[id]||null;
  const zone=(id,k=window.AtlasClimate.key)=>waterInput(id)?.models?.[k]||null;
  return {objects,main,eligible,position,ray,coverage,viewpoint,epoch,orbit,ecc,extras,standards,named,destination,label,rate,waterInput,zone};
})();
