'use strict';
window.solarAtlas = (() => {
  // Heliocentric ecliptic elements. MPC via astro.vanbuitenen.nl, epoch
  // 2026-06-09 (JD 2461200.5). Retain the published, rounded periods.
  // Pluto alone uses Standish & Williams, Table 8.10.2, J2000.0 (JD 2451545.0),
  // with its sidereal period from JPL. The current JPL web table omits Pluto.
  // For Pluto, omega = varpi - Omega and M = L - varpi, using the source
  // longitudes varpi = 224.06891629 and L = 238.92903833 degrees.
  // id, name, a (AU), e, i, Omega, omega, M (angles in degrees), epoch JD, period (yr), radius (km)
  const minorRows = [
    ['vesta', '灶神星', 2.3613660, 0.0902037, 7.14393, 103.70135, 151.46856, 81.19019, 2461200.5, 3.63, 262.7],
    ['ceres', '谷神星', 2.7655526, 0.0796923, 10.58803, 80.24863, 73.29420, 274.41935, 2461200.5, 4.60, 469.7],
    ['pluto', '冥王星', 39.48211675, 0.24882730, 17.14001206, 110.30393684, 113.76497945, 14.86012204, 2451545.0, 247.92065, 1188.3],
    ['haumea', '妊神星', 43.0605770, 0.1944357, 28.20849, 121.78627, 240.69060, 223.20953, 2461200.5, 282.57, 797.5],
    ['makemake', '鸟神星', 45.5712106, 0.1588850, 29.02785, 79.29501, 297.09336, 169.93639, 2461200.5, 307.64, 714],
    ['eris', '阋神星', 67.9348508, 0.4382370, 43.92597, 36.00470, 150.79147, 211.78208, 2461200.5, 559.94, 1163]
  ];

  // Each pair contains the orbit source followed by the radius source.
  // Haumea's radius is half the 1595 km volume-equivalent diameter of the
  // triaxial occultation solution in Müller et al., section 3.2 (arXiv:1811.09476).
  const minorReferences = {
    vesta: [
      'https://astro.vanbuitenen.nl/minorplanet/Vesta',
      'https://academic.oup.com/mnras/article/528/4/6312/7596559'
    ],
    ceres: [
      'https://astro.vanbuitenen.nl/minorplanet/Ceres',
      'https://ssd.jpl.nasa.gov/planets/phys_par.html'
    ],
    pluto: [
      'https://www.voyagepourproxima.fr/JPL-DE_LE405-Orbital%20Ephemerides%20of%20the%20Sun%2C%20Moon%2C%20and%20Planets.pdf#page=30',
      'https://ssd.jpl.nasa.gov/planets/phys_par.html'
    ],
    haumea: [
      'https://astro.vanbuitenen.nl/minorplanet/Haumea',
      'https://doi.org/10.1016/j.icarus.2018.11.011'
    ],
    makemake: [
      'https://astro.vanbuitenen.nl/minorplanet/Makemake',
      'https://ssd.jpl.nasa.gov/planets/phys_par.html'
    ],
    eris: [
      'https://astro.vanbuitenen.nl/minorplanet/Eris',
      'https://www.nature.com/articles/nature10550'
    ]
  };

  // NASA GSFC Fact Sheets (moonReferences): a [km], P [days], e, i [deg, parent equator except Moon: ecliptic]. Mean R [km]: https://ssd.jpl.nasa.gov/sats/phys_par/
  const moonRows = {
    earth: [
      ['moon', '月球', 384400, 27.3217, 1737.4, 0.0549, 5.145]
    ],
    mars: [
      ['phobos', '火卫一', 9378, 0.31891, 11.08, 0.0151, 1.08],
      ['deimos', '火卫二', 23459, 1.26244, 6.2, 0.0005, 1.79]
    ],
    jupiter: [
      ['io', '木卫一', 421800, 1.769138, 1821.49, 0.004, 0.04],
      ['europa', '木卫二', 671100, 3.551181, 1560.8, 0.009, 0.47],
      ['ganymede', '木卫三', 1070400, 7.154553, 2631.2, 0.001, 0.18],
      ['callisto', '木卫四', 1882700, 16.689017, 2410.3, 0.007, 0.19]
    ],
    saturn: [
      ['mimas', '土卫一', 185520, 0.9424218, 198.2, 0.0202, 1.53],
      ['enceladus', '土卫二', 238020, 1.370218, 252.1, 0.0045, 0],
      ['tethys', '土卫三', 294660, 1.887802, 531.1, 0, 1.86],
      ['dione', '土卫四', 377400, 2.736915, 561.4, 0.0022, 0.02],
      ['rhea', '土卫五', 527040, 4.5175, 763.5, 0.001, 0.35],
      ['titan', '土卫六', 1221870, 15.945421, 2574.76, 0.0292, 0.33],
      ['iapetus', '土卫八', 3560850, 79.330183, 734.3, 0.0283, 14.72]
    ],
    uranus: [
      ['miranda', '天卫五', 129900, 1.413479, 235.8, 0.0013, 4.34],
      ['ariel', '天卫一', 190900, 2.520379, 578.9, 0.0012, 0.04],
      ['umbriel', '天卫二', 266000, 4.144176, 584.7, 0.0039, 0.13],
      ['titania', '天卫三', 436300, 8.705867, 788.9, 0.0011, 0.08],
      ['oberon', '天卫四', 583500, 13.463234, 761.4, 0.0014, 0.07]
    ],
    neptune: [
      ['triton', '海卫一', 354760, 5.876854, 1352.6, 0.000016, 157.345]
    ],
    pluto: [
      ['charon', '冥卫一', 19596, 6.3872, 606, 0, 0.00005]
    ]
  };
  const moonReferences = {
    earth: 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html',
    mars: 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/marsfact.html',
    jupiter: 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/joviansatfact.html',
    saturn: 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/saturniansatfact.html',
    uranus: 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/uraniansatfact.html',
    neptune: 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/neptuniansatfact.html',
    pluto: 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/plutofact.html'
  };

  const AU = 149597870.7; // km, IAU 2012 Resolution B1
  const satelliteRadii = 'https://ssd.jpl.nasa.gov/sats/phys_par/';
  const descriptions = {
    ceres:'主小行星带 · 矮行星', vesta:'主小行星带 · 小行星', pluto:'海王星外 · 矮行星',
    haumea:'海王星外 · 矮行星', makemake:'海王星外 · 矮行星', eris:'离散盘 · 矮行星'
  };
  const minors = minorRows.map(([id,name,a,e,i,node,omega,M,epoch,years,radius])=>{
    const peri=node+omega;
    return {id,name,short:name,art:id,a,radius,period:years*365.25,years,kind:descriptions[id],
      elements:{e,i,node,peri,L:peri+M,epoch},refs:minorReferences[id]};
  });

  // The inclinations are measured relative to the local reference plane.
  // Orientations and initial anomalies are chosen for readability only.
  function createSystems(planets) {
    const systems={};
    for (const parent of [...planets,...minors]) {
      const rows=moonRows[parent.id];
      if (!rows) continue;
      const moons=rows.map(([id,name,a,period,radius,e,i],index)=>{
        const phase=parent.id==='earth' ? 330 : (211+index*137.508)%360;
        return {id,name,short:name,art:id,a,period,radius,moon:true,parentId:parent.id,parentName:parent.name,kind:parent.name+' · 天然卫星',
          elements:{e,i,node:0,peri:0,L:phase},refs:[moonReferences[parent.id],satelliteRadii]};
      });
      systems[parent.id]={parent,moons};
    }
    return systems;
  }
  function ranges(planets) {
    return {
      planets:{bodies:planets, limit:30.5, exponent:.38, rate:20},
      inner:{bodies:[...planets.slice(0,4),...minors.slice(0,2)], limit:3.5, exponent:.52, rate:4},
      outer:{bodies:[...planets.slice(4),...minors.slice(2)], limit:100, exponent:.46, rate:500}
    };
  }

  // Display sizes and distances are independent in overview mode. Physical
  // mode uses a single world unit for radius and distance prior to projection.
  function scaleFor(state,host) {
    const first=state.bodies[0]?.a || 1;
    const last=state.bodies.at(-1)?.a || 1;
    const solar=state.host==='sun' && !state.parent;
    const limit=solar ? state.field.limit : host.voyage ?
      Math.max(...host.planets.map(p=>p.a*(1+(p.orbitE??0)))) : last;
    let exponent=1;
    if (!state.linear && first!==last) {
      if (solar) exponent=state.field.exponent;
      else if (state.parent) exponent=.38;
      else exponent=Math.min(1,Math.log(.27)/Math.log(first/last));
    }
    if(host.voyage&&!state.linear&&first!==last) exponent=Math.max(.12,Math.min(1,Math.log(.24)/Math.log(first/limit)));
    const radial=distance=>(distance/limit)**exponent;
    const units=state.parent ? 1 : AU;
    const physical=radius=>radius/units/limit;
    const size=state.parent ? .16 : host.voyage ? .068 : .065*host.radius**.22;
    const clearance=state.parent?.id==='saturn' ? .32 : .40;
    const centralRadius=state.parent ? state.parent.radius : host.radius*695700;
    const firstEdge=host.voyage?Math.min(...host.planets.map(p=>p.a*(1-(p.orbitE??0)))):first;
    const central=state.physical ? physical(centralRadius) : Math.min(size,clearance*radial(firstEdge));
    function bodyRadius(body) {
      if (state.physical) return body.radius ? physical(body.radius) : 0;
      if (state.parent) {
        const relative=body.radius/centralRadius;
        return Math.min(relative**.65*.11,central*.52);
      }
      if (body.moon) {
        const parent=state.field.bodies.find(p=>p.id===body.parentId);
        if (parent) return body.radius*bodyRadius(parent)/parent.radius;
      }
      const relative=body.radius ? (body.radius/6371)**.66 : state.host==='epsilon'?2.6:1;
      const factor=solar && state.range==='inner' ? .008 : solar ? .0047 : host.voyage ? .014 : .009;
      return Math.min(factor,.053*radial(first))*relative;
    }
    return {radial,exponent,central,bodyRadius,limit};
  }

  // These sparsely sampled annuli depict populations. They are independent
  // of the named objects, which each have their own fixed orbital elements.
  function makeBelt(outer,count) {
    let seed=outer ? 44760 : 27371;
    const random=()=>{
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      return seed/4294967296;
    };
    const points=[];
    for (let n=0;n<count;n++) {
      const a=outer ? 30+20*random()**.70 : 2.1+1.2*(random()+random())/2;
      const inclination=(random()-random())*(outer ? .33 : .21);
      points.push({a,angle:random()*2*Math.PI,node:random()*2*Math.PI,
        speed:2*Math.PI/(365.25*a**1.5),sin:Math.sin(inclination),cos:Math.cos(inclination),
        size:.5+1.25*random()**3,alpha:.17+.68*random()**2});
    }
    return points;
  }
  const main=makeBelt(false,1740);
  const kuiper=makeBelt(true,2340);
  function dust(ctx,outer,days,scale,project,azimuth,compact) {
    const particles=outer ? kuiper : main;
    const count=compact ? Math.round(particles.length*.48) : particles.length;
    const strength=ctx.globalAlpha;
    ctx.fillStyle=outer?'#9fcedf':'#f9d7a0';
    for (let n=0;n<count;n++) {
      const p=particles[n];
      const radius=scale.radial(p.a);
      const angle=p.angle+days*p.speed;
      const u=radius*Math.cos(angle), v=radius*Math.sin(angle);
      const c=Math.cos(azimuth+p.node), s=Math.sin(azimuth+p.node);
      const pos=project(u*c-v*p.cos*s, v*p.sin, u*s+v*p.cos*c);
      if (!pos) continue;
      const size=p.size*Math.min(pos.perspective,2.4);
      ctx.globalAlpha=strength*p.alpha;
      ctx.fillRect(pos.x-size/2,pos.y-size/2,size,size);
    }
    ctx.globalAlpha=strength;
  }
  return {AU,createSystems,ranges,scaleFor,dust,minors,moonReferences,satelliteRadii};
})();
