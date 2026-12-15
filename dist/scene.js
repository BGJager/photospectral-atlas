// The camera orbits the origin. World x,z lie in the reference plane, y points north.
'use strict';
window.createScene = function createScene({state, hosts, selectBody, getIndex, navigate}) {
  const byId = id => document.getElementById(id);
  const canvas = byId('scene');
  const context = canvas.getContext('2d');
  const overlay = byId('markers');
  const tau = 2 * Math.PI;
  const clamp = (v, a, b) => Math.max(a, Math.min(b,v));
  const camera = {distance:5, zoom:1};
  const detailCamera={};
  const blend=(a,b,t)=>a+(b-a)*t;
  const smooth=t=>t*t*(3-2*t);
  let zoomTarget=1;
  let destination=null;
  let lastMotion=0;
  let focusTime=0;
  let focusMix=0;
  let pose;
  let wheelGuard=0;
  let departing=null;
  let pendingFlight=null;
  let hostAnchor;
  let orbitalCamera;
  const viewport=byId('viewport');
  const markerNodes = new Map();
  const paintGlobe=window.spheres.painter(schedule);
  const sky = byId('spaceSky');
  const focusStar = byId('starDetail');
  const timeline = byId('scrub');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let followAmount = 0;
  let lastDraw = 0;
  let frame = 0;
  let lastFrame = null;
  let width, height, ratio;
  let compact, minimal, originX, originY, unit, sinTilt, cosTilt, roll;
  let mapTargets = [];
  let orbitScale;
  let starRadius;
  let phaseOffsets;
  const phasePresets = {
    trappist1:[3.38, 5.78, 1.8, 4.12, .78, 2.87, 5.18],
    proxima:[3.32,-.67],
    barnard:[-.14,2.38,4.01,.93],
    gj411:[3.75,.92],
    epsilon:[.9]
  };

  function schedule() {
    if (!frame && !state.hidden) frame = requestAnimationFrame(redraw);
  }

  // A sparse, distant sky rotates with the viewing direction, not with orbital time.
  const field=Array.from({length:4700},(_,i)=>{
    const north=1-2*(i+.5)/4700;
    const angle=i*2.39996323+Math.sin(i*375.36)*.06;
    const radius=Math.sqrt(1-north*north);
    const power=(.5+.5*Math.sin(i*77.188))**10;
    return {x:radius*Math.cos(angle),y:north,z:radius*Math.sin(angle),power};
  });
  const dome=document.createElement('canvas');
  const night=dome.getContext('2d');
  let previousSky;
  function drawSky() {
    const key=[width,height,ratio,camera.azimuth,camera.tilt].join(':');
    if (key!==previousSky) {
      previousSky=key;
      dome.width=canvas.width;
      dome.height=canvas.height;
      night.setTransform(ratio,0,0,ratio,width*.5*ratio,height*.5*ratio);
      night.rotate(roll);
      const fov=Math.max(width,height)*.68;
      const ca=Math.cos(camera.azimuth),sa=Math.sin(camera.azimuth);
      for (const point of field) {
        const z=point.x*sa+point.z*ca;
        const depth=-z*cosTilt-point.y*sinTilt;
        if (depth<.45) continue;
        const x=(point.x*ca-point.z*sa)*fov/depth;
        const y=(z*sinTilt-point.y*cosTilt)*fov/depth;
        const strength=point.power;
        night.fillStyle=point.z>.22?'#f6e7c9':'#d2dfff';
        night.globalAlpha=.11+.55*strength;
        night.beginPath();
        night.arc(x,y,.46+.54*strength,0,tau);
        night.fill();
        if (strength>.94) {
          night.globalAlpha=.08;
          night.beginPath();
          night.arc(x,y,2.4,0,tau);
          night.fill();
        }
      }
    }
    context.drawImage(dome,0,0,width,height);
  }
  function follow(value) {
    state.following=Boolean(value && state.picked);
    const toggle=byId('follow');
    if (toggle) {
      toggle.setAttribute('aria-pressed',state.following);
      toggle.lastChild.textContent=state.following?' 退出':' 跟随';
      toggle.title=state.following?'退出跟随':'跟随行星公转';
    }
    schedule();
  }
  function reset() {
    follow(false);
    followAmount=0;
    camera.zoom=zoomTarget=1;
    destination=null;
    focusTime=focusMix=0;
    byId('universe').classList.remove('flying');
    camera.azimuth=state.map ? -.5 : state.host==='sun' && !state.aligned ? .50 : 0;
    camera.tilt = state.map ? .70 : state.aligned ? .21 : .51;
    camera.pan=0;
    if (!state.map && orbitalCamera) {
      if (state.host===orbitalCamera.host) {
        camera.azimuth=orbitalCamera.azimuth;
        camera.tilt=orbitalCamera.tilt;
      }
      orbitalCamera=null;
    }
    schedule();
  }
  // All wheel, pinch, button and keyboard inputs share one zoom target.
  // Wait for the lens to approach a boundary before changing the scene.
  function zoom(factor) {
    if (state.inspecting) {
      if (factor<1) navigate('back');
      return;
    }
    const minimum=state.map ? .5 : .42;
    const maximum=state.map ? 2.6 : 3.35;
    zoomTarget=clamp(zoomTarget*factor,minimum,maximum);
    destination=null;
    if (zoomTarget===maximum) destination=state.map?'system':'detail';
    if (!state.map && zoomTarget===minimum) destination='map';
    schedule();
  }
  function releaseLock() {
    follow(false);
    destination=null;
    zoomTarget=1;
    camera.pan=0;
    schedule();
  }
  function focus(open,switching=false) {
    destination=null;
    zoomTarget=open ? camera.zoom : 1;
    wheelGuard=performance.now()+(reducedMotion.matches?100:440);
    if (open) {
      pose=null;
      Object.assign(detailCamera,camera);
      if (switching) {
        focusTime=focusMix=1;
        if (!reducedMotion.matches) canvas.animate([{opacity:.55},{opacity:1}],{duration:290});
      }
    }
    schedule();
  }
  function crossfade(toMap,nextHost=state.host) {
    if (toMap) orbitalCamera={host:state.host,azimuth:camera.azimuth,tilt:camera.tilt};
    const from=state.map ? mapPosition(mapTargets.find(p=>p.id===nextHost)).point : hostAnchor;
    pendingFlight=null;
    wheelGuard=performance.now()+(reducedMotion.matches?100:580);
    departing?.remove();
    if (reducedMotion.matches || !canvas.width || !from) return;
    const original=document.createElement('canvas');
    original.className='departing';
    original.width=canvas.width;
    original.height=canvas.height;
    original.style.width=width+'px';
    original.style.height=height+'px';
    original.getContext('2d').drawImage(canvas,0,0);
    canvas.after(original);
    departing=original;
    pendingFlight={original,from,toMap};
  }
  // Start both layers on the same painted frame. Align the selected star in
  // screen space even when it is offset from the Sun in the neighbourhood.
  function startFlight() {
    const {original,from,toMap}=pendingFlight;
    pendingFlight=null;
    const to=hostAnchor;
    if (!to) {
      original.remove();
      return;
    }
    const dx=to.x-from.x, dy=to.y-from.y;
    original.style.transformOrigin=from.x+'px '+from.y+'px';
    canvas.style.transformOrigin=to.x+'px '+to.y+'px';
    const timing={duration:590,easing:'cubic-bezier(.25,.72,.20,1)'};
    const fade=original.animate([
      {opacity:1,transform:'none'},
      {opacity:0,transform:'translate('+dx+'px,'+dy+'px) scale('+(toMap ? .22 : 2.1)+')'}
    ],{...timing,fill:'both'});
    fade.onfinish=()=>original.remove();
    canvas.animate([
      {opacity:0,transform:'translate('+(-dx)+'px,'+(-dy)+'px) scale('+(toMap?1.48:.52)+')'},
      {opacity:1,transform:'none'}
    ],timing);
    overlay.animate([{opacity:0},{opacity:0,offset:.48},{opacity:1}],timing);
  }
  function advance(timestamp) {
    const dt=lastMotion ? clamp(timestamp-lastMotion,1,135) : 16;
    lastMotion=timestamp;
    const ease=reducedMotion.matches ? 1 : 1-Math.exp(-dt/96);
    camera.zoom=blend(camera.zoom,zoomTarget,ease);
    if (Math.abs(zoomTarget-camera.zoom)<.004) camera.zoom=zoomTarget;
    if (state.aligned && camera.zoom<=1) camera.pan=0;
    const dtFocus=reducedMotion.matches?1:dt/530;
    focusTime=clamp(focusTime+(state.inspecting?dtFocus:-dtFocus),0,1);
    focusMix=smooth(focusTime);
    byId('universe').classList.toggle('flying',focusTime>0 && focusTime<1);
  }
  function rotate(x,y) {
    if (state.inspecting) {
      detailCamera.azimuth-=x*.007;
      detailCamera.tilt=clamp(detailCamera.tilt+y*.006,-Math.PI/2,Math.PI/2);
    } else if (state.aligned && camera.zoom>1) camera.pan+=x;
    else camera.azimuth-=x*.006;
    if (!state.inspecting) camera.tilt=clamp(camera.tilt+y*.005,-Math.PI/2,Math.PI/2);
    schedule();
  }
  const lockStrength=()=>smooth(clamp((camera.zoom-1)/1.04,0,1));
  function setupViewport() {
    compact = window.matchMedia('(max-width: 820px)').matches;
    minimal=byId('universe').classList.contains('minimal');
    const left = compact || minimal || state.aligned ? 0 : Math.min(width*.345,345);
    const available = width - left;
    const top = compact ? 8 : 0;
    const bottom = compact ? 26 : 25;
    sinTilt = Math.sin(camera.tilt);
    cosTilt = Math.cos(camera.tilt);
    roll = state.aligned ? 0 : -.19*cosTilt;
    camera.roll=roll;
    camera.dpr=ratio;
    camera.fast=pointers.size>0 || camera.zoom!==zoomTarget || (focusMix>0 && focusMix<1);
    sky.style.transform = 'translate('+(-2*Math.sin(camera.azimuth))+'%,'+(2*Math.sin(camera.tilt-.54))+'%) scale(1.08)';
    originX = left + available*.476;
    originY = top + (height-top-bottom)*.473;
    const fitHeight = (height-top-bottom)*.43 / Math.max(.64, Math.abs(sinTilt)+.065);
    unit = Math.min(available*(compact ? .442:.424), fitHeight) * camera.zoom * (1+followAmount);
    if (state.map) {
      unit = Math.min(available*.42,(height-57)*.43)*camera.zoom;
      originY = height*(compact ? .43 : .50);
    } else if (state.host==='proxima' || state.host==='epsilon') {
      unit *= state.host==='proxima' ? .82 : .72;
    }
    const planets = hosts[state.host].planets;
    const min = planets[0]?.a || 1;
    const max = planets.at(-1)?.a || 1;
    const linear = state.linear || min===max;
    const inner=state.host==='sun' ? .25 : state.host==='proxima' ? .43 : .29;
    const slope = linear ? 0 : (1-inner)/Math.log(max/min);
    const radial = a => linear ? a/max : inner + slope*Math.log(a/min);
    orbitScale = {max,min,linear,slope,inner,radial};
    // Reference framing: at equal depth, Jupiter spans about half the Sun.
    const hostRadius=hosts[state.host].radius;
    const size=unit*.114*Math.pow(hostRadius,.16);
    starRadius=linear ? Math.min(size,unit*radial(min)*.37) : size;
    phaseOffsets = phasePresets[state.host];
    const pull=lockStrength();
    if (state.aligned) {
      const margin=width*(compact ? .085 : .065);
      unit=(width-2.3*margin)*camera.zoom;
      const index=planets.findIndex(p=>p.id===state.picked);
      const fraction=index<0?0:(index+1.45)/(planets.length+.45);
      const base=margin*camera.zoom+width*(1-camera.zoom)/2;
      const offset=blend(base,width*.5-unit*fraction,pull);
      // At full zoom the first and last bodies can both reach the centre.
      const low=blend(width-unit-1.3*margin,width*.5-unit,pull);
      const high=blend(margin,width*.5,pull);
      originX=camera.zoom>1 ? clamp(offset+camera.pan,low,high) : base;
      camera.pan=originX-offset;
      originY=height*(compact ? .47 : .50);
      starRadius=unit*.046*hostRadius**.16;
    } else if (state.map && pull) {
      const active=mapTargets.find(p=>p.id===state.host);
      const {point}=mapPosition(active);
      originX-=(point.x-originX)*pull;
      originY-=(point.y-originY)*pull;
    } else if (state.picked && !state.map) {
      const index=planets.findIndex(p=>p.id===state.picked);
      const target=bodyPosition(planets[index],index);
      const pan=Math.max(pull,followAmount);
      originX-=(target.x-originX)*pan;
      originY-=(target.y-originY)*pan;
    }
    focusStar.hidden=state.map || hosts[state.host].binary;
    focusStar.style.left=originX+'px';
    focusStar.style.top=originY+'px';
    focusStar.style.width=focusStar.style.height=clamp(starRadius*1.65,10,160)+'px';
  }

  function project(x,y,z) {
    const depth = z*cosTilt + y*sinTilt;
    const perspective = camera.distance/(camera.distance-depth);
    const u = x*perspective*unit;
    const v = (z*sinTilt - y*cosTilt)*perspective*unit;
    return {
      x:originX + u*Math.cos(roll) - v*Math.sin(roll),
      y:originY + u*Math.sin(roll) + v*Math.cos(roll),
      depth, perspective
    };
  }
  function rotatePoint(x,y,z) {
    const c = Math.cos(camera.azimuth);
    const s = Math.sin(camera.azimuth);
    return project(c*x-s*z, y, s*x+c*z);
  }
  function moveToPlane() {
    context.translate(originX,originY);
    context.rotate(roll);
  }
  // The perspective projection of a circle on y=0 is an offset ellipse.
  function planeCircle(radius) {
    const k = radius*cosTilt/camera.distance;
    const c = 1-k*k;
    const vertical=unit*radius*sinTilt/c;
    context.beginPath();
    context.ellipse(0,vertical*k,unit*radius/Math.sqrt(c),Math.abs(vertical),0,0,tau);
  }

  // Cache the projected colour field. The lookup table encodes only the teaching
  // convention: one relative target, a factor of two to amber, four to red.
  const palette = document.createElement('canvas');
  palette.width = 1024;
  palette.height = 1;
  const paint = palette.getContext('2d');
  const ramp = paint.createLinearGradient(0,0,1024,0);
  [[0,'#53ffc992'],[.1,'#6ef39f88'],[.30,'#ead95069'],[.43,'#ff874348'],
    [.58,'#ff414240'],[.74,'#ff435427'],[1,'#ff333300']].forEach(([p,c])=>ramp.addColorStop(p,c));
  paint.fillStyle = ramp;
  paint.fillRect(0,0,1024,1);
  const colours = new Uint32Array(paint.getImageData(0,0,1024,1).data.buffer);
  const ring = document.createElement('canvas');
  const ringContext = ring.getContext('2d');
  let bandKey;
  const extent = 2.1;

  function drawBand(host) {
    if (!state.band || !host.anchor || Math.abs(sinTilt)<.003) return;
    const {radial,linear,slope} = orbitScale;
    const peak=radial(host.anchor*Math.sqrt((getIndex() ?? 1)/state.target));
    const textureSize=camera.fast?480:Math.min(1560,Math.max(720,Math.round(2*extent*unit*ratio)));
    const nextKey = [state.host,peak,linear,camera.tilt,textureSize].join(':');
    if (bandKey!==nextKey) {
      bandKey = nextKey;
      ring.width = ring.height = textureSize;
      const pixels = ringContext.createImageData(textureSize,textureSize);
      const output = new Uint32Array(pixels.data.buffer);
      const lookup = new Uint32Array(4096);
      const rgba = new Uint8ClampedArray(lookup.buffer);
      for (let i=1; i<lookup.length; i++) {
        const r = i*extent/lookup.length;
        const deviation = linear ? Math.log2(r/peak)*2 : 2*(r-peak)/(slope*Math.LN2);
        const offset = Math.round(Math.abs(deviation)/3.4*1023);
        if (offset<1024) lookup[i] = colours[offset];
        // Fade only the far edge of the illustration, outside the green centre.
        if (r>1.36) rgba[i*4+3] *= (extent-r)/(extent-1.36);
      }
      // Intersect each camera ray with the orbit plane. Skip points behind the camera.
      const step = 2*extent/textureSize;
      for(let row=0;row<textureSize;row++) {
        const v = (row+.5)*step-extent;
        const denominator = sinTilt+v*cosTilt/camera.distance;
        if (denominator*sinTilt<=0) continue;
        const z = v/denominator;
        const stretch = 1-z*cosTilt/camera.distance;
        for (let col=0; col<textureSize;col++) {
          const x = ((col+.5)*step-extent)*stretch;
          const r = Math.sqrt(x*x+z*z);
          if (r<extent) output[row*textureSize+col] = lookup[Math.floor(r*lookup.length/extent)];
        }
      }
      ringContext.putImageData(pixels,0,0);
    }
    const half = unit*extent;
    context.save();
    context.globalAlpha*=.65;
    context.drawImage(ring,-half,-half,2*half,2*half);
    context.restore();
    if (peak>0) {
      planeCircle(peak);
      context.setLineDash([3,5]);
      context.lineWidth=1.2;
      context.strokeStyle='#acffda9e';
      context.stroke();
      context.setLineDash([]);
    }
  }

  function star(type,x,y,r,main) {
    if (main && type===hosts[state.host].art) hostAnchor={x,y};
    if (main && focusMix && !state.picked && type===hosts[state.host].art) {
      pose={type,x,y,r,phase:1,bearing:0};
      return;
    }
    if (x+6.5*r<0 || x-6.5*r>width || y+6.5*r<0 || y-6.5*r>height) return;
    // A lens bloom belongs to the light source, independent of surface rotation.
    if (main && r>10) {
      const extent=Math.min(r*10,width);
      const light=context.createRadialGradient(x,y,0,x,y,extent);
      const colour=type==='sun'||type==='alphaA'?'255,223,183':'255,148,97';
      light.addColorStop(0,'rgba('+colour+',.19)');
      light.addColorStop(.3,'rgba('+colour+',.047)');
      light.addColorStop(1,'rgba('+colour+',0)');
      context.save();
      context.translate(x,y);
      context.scale(1,.33);
      context.translate(-x,-y);
      context.fillStyle=light;
      context.fillRect(x-extent,y-extent,extent*2,extent*2);
      context.restore();
    }
    paintGlobe(context,type,x,y,r,camera);
  }

  function marker(id,title,label) {
    const button = document.createElement('button');
    button.className = 'marker';
    button.setAttribute('aria-label',title);
    button.innerHTML = '<span>'+label+'</span>';
    button.onclick = () => selectBody(id);
    button.addEventListener('pointerenter',()=>{ state.hover=id; schedule(); });
    button.addEventListener('pointerleave',()=>{ state.hover=null; schedule(); });
    overlay.append(button);
    markerNodes.set(id,button);
  }
  function placeMarker(id,p,r,offsetX=0,offsetY=0) {
    const element = markerNodes.get(id);
    // Close components can share a projected pixel. Use their separate labels as buttons.
    const x=state.map ? p.x+offsetX : p.x;
    const y=state.map ? p.y+offsetY : p.y;
    element.style.transform = 'translate3d('+x+'px,'+y+'px,0)';
    element.style.setProperty('--diameter',Math.max(38,r*2+13)+'px');
    element.style.setProperty('--offsetY',(state.map ? offsetY : offsetY||r+8)+'px');
    element.style.setProperty('--offsetX',offsetX+'px');
    element.classList.toggle('homeStar',state.map && state.host===id);
    element.classList.toggle('selected',id===state.picked || (!state.map && id===state.host));
    element.hidden = p.x<5 || p.x>width-5 || p.y<2 || p.y>height-2;
  }
  const solarDays=()=>state.days+2000;
  function bodyPosition(body,index) {
    let p, radius;
    if (state.host==='sun') {
      const {position}=window.solarOrbit(body,solarDays(),orbitScale.radial);
      p=rotatePoint(...position);
      radius=Math.hypot(...position);
    } else {
      const angle=phaseOffsets[index]+camera.azimuth+tau*(state.days%body.period)/body.period;
      radius=orbitScale.radial(body.a);
      p=project(radius*Math.cos(angle),0,radius*Math.sin(angle));
    }
    const relative=body.radius ? (body.radius/6371)**.55 : state.host==='epsilon'?2.6:1;
    const scale=body.id===state.picked ? 1+followAmount*.8 : 1;
    // In linear distance mode Mercury's perihelion constrains the Sun.
    // Reduce the planets by the same factor, then mark subpixel centres.
    const sizeUnit=orbitScale.linear ? Math.min(unit*.0153,unit*orbitScale.radial(orbitScale.min)*.05) : unit*.0153;
    const r=sizeUnit*relative*p.perspective*scale;
    const distance = Math.sqrt(camera.distance**2 + radius**2 - 2*p.depth*camera.distance);
    const cosPhase = (radius**2-camera.distance*p.depth)/(radius*distance);
    return {...p,r,body,cosPhase};
  }
  function drawPlanet(p) {
    const {body, x, y, r} = p;
    const bearing = Math.atan2(originY-y,originX-x);
    if (focusMix && body.id===state.picked) {
      pose={type:body.art,x,y,r,phase:p.cosPhase,bearing};
      return;
    }
    if (x+r*2.4<0 || x-r*2.4>width || y+r*2.4<0 || y-r*2.4>height) {
      markerNodes.get(body.id).hidden=true;
      return;
    }
    if (r<1.5 && !state.aligned) {
      context.fillStyle='#e9e3d5';
      context.beginPath();
      context.arc(x,y,1.4,0,tau);
      context.fill();
    } else {
      paintGlobe(context,body.art,x,y,r,camera,bearing,p.cosPhase,hosts[state.host].art);
    }
    if (body.id===state.picked || body.id===state.hover) {
      context.beginPath();
      context.arc(x,y,r+5,0,tau);
      context.lineWidth = .9;
      context.strokeStyle='#ffe0a2';
      context.stroke();
    }
    const offset=body.id==='saturn'?r*1.7:r;
    const dy=p.above||p.y>height-60 ? -offset-26 : offset+5;
    placeMarker(body.id,p,r,p.labelX,p.labelY ?? dy);
    markerNodes.get(body.id).classList.toggle('concealed',Boolean(p.concealed));
  }
  function drawLineup() {
    const host=hosts[state.host];
    const count=host.planets.length;
    const gap=unit/(count+.45);
    const largest=Math.max(...host.planets.map(p=>p.radius || 0));
    const maxRadius=Math.min(gap*.21,unit*.025,height*.102*camera.zoom);
    context.beginPath();
    context.moveTo(originX,originY);
    context.lineTo(originX+unit+gap*.1,originY);
    context.lineWidth=.65;
    context.strokeStyle='#ffdbad52';
    context.stroke();
    star(host.art,originX,originY,starRadius,true);
    for (const [i,body] of host.planets.entries()) {
      const fraction=body.radius ? body.radius/largest : 1;
      const displayRatio=body.radius ? (body.radius/6371)**.55 : state.host==='epsilon'?2.6:1;
      const r=state.measured ? maxRadius*fraction : unit*.00625*displayRatio;
      const x=originX+unit-gap*(count-1-i);
      drawPlanet({body,x,y:originY,r,cosPhase:0,above:compact && i%2});
      if (!compact && !minimal && gap>78 && !focusMix) {
        context.textAlign='center';
        context.font='11px monospace';
        context.fillStyle='#bcb6aa';
        context.fillText((state.measured?body.radius+' km':Number(body.a.toPrecision(4))+' AU'),x,originY+(body.id==='saturn'?1.7:1)*r+39);
      }
    }
  }
  function arrangeLabels(points) {
    // Respect the actual projected positions, even at a conjunction.
    const occupied=points.map(p=>({x:p.x,y:p.y,w:p.r,h:p.r}));
    const reserved=compact?48:28;
    for (const p of points) {
      const gap=p.r*(p.body.id==='saturn'?1.8:1)+14;
      const w=p.body.short.length*6.6+5;
      const offsets=[[0,gap],[0,-gap],[gap+w-8,0],[-gap-w+8,0],[w+5,gap],[-w-5,-gap]];
      p.concealed=p.depth<0 && Math.hypot(p.x-originX,p.y-originY)+p.r<starRadius;
      if (p.concealed) continue;
      const fit=offsets.find(([dx,dy])=>{
        const x=p.x+dx, y=p.y+dy;
        const clearance=Math.hypot(Math.max(0,Math.abs(x-originX)-w),Math.max(0,Math.abs(y-originY)-10));
        return x>=w && x<=width-w && y>12 && y<height-reserved &&
          clearance>starRadius+2 && occupied.every(b=>Math.abs(x-b.x)>w+b.w || Math.abs(y-b.y)>10+b.h);
      });
      if (!fit && p.body.id!==state.picked && p.body.id!==state.hover) {
        p.concealed=true;
        continue;
      }
      const [dx,dy]=fit || offsets[0];
      occupied.push({x:p.x+dx,y:p.y+dy,w,h:11});
      p.labelX=dx;
      p.labelY=dy-10;
    }
  }
  function drawSystem() {
    const host = hosts[state.host];
    context.save();
    moveToPlane();
    drawBand(host);
    for (const body of host.planets) {
      const selected = body.id===state.picked || body.id===state.hover;
      if (state.host==='sun') {
        const {path}=window.solarOrbit(body,solarDays(),orbitScale.radial);
        context.beginPath();
        // The canvas is already translated and rolled into the orbital plane.
        const ca=Math.cos(camera.azimuth),sa=Math.sin(camera.azimuth);
        for (const [x,y,z] of path) {
          const depthAxis=sa*x+ca*z;
          const depth=depthAxis*cosTilt+y*sinTilt;
          const size=unit*camera.distance/(camera.distance-depth);
          context.lineTo((ca*x-sa*z)*size,(depthAxis*sinTilt-y*cosTilt)*size);
        }
      } else planeCircle(orbitScale.radial(body.a));
      const projectedHeight=unit*(sinTilt || .0001);
      const stroke=context.createLinearGradient(0,-projectedHeight,0,projectedHeight);
      stroke.addColorStop(0,'#c4c7d433');
      stroke.addColorStop(.6,'#d7d6d46e');
      stroke.addColorStop(1,'#f5e9da9b');
      context.lineWidth=selected ? 1.17 : .78;
      context.strokeStyle=selected ? '#ffdd92d9' : stroke;
      context.stroke();
    }
    context.restore();
    const points = host.planets.map(bodyPosition).sort((a,b)=>a.depth-b.depth);
    arrangeLabels(points);
    const tracked = followAmount ? points.find(p=>p.body.id===state.picked) : null;
    for (const p of points) if (p!==tracked && p.depth<0) drawPlanet(p);
    star(host.art,originX,originY,starRadius,true);
    for (const p of points) if (p!==tracked && p.depth>=0) drawPlanet(p);
    if (tracked) drawPlanet(tracked);
  }

  // The two barycentric ellipses share an eccentric anomaly. The camera and
  // initial mean anomaly here are chosen for display, independent of epoch.
  function drawBinary() {
    const {massFractionA:f,periodYears,eccentricity:e}=window.ALPHA_ORBIT;
    const mean=2.6+tau*(state.days/(periodYears*365.25)%1);
    let anomaly=mean;
    for (let i=0;i<7;i++) anomaly-=(anomaly-e*Math.sin(anomaly)-mean)/(1-e*Math.cos(anomaly));
    const positions=[];
    const minor=Math.sqrt(1-e*e);
    const component=(id,t)=>{
      const a=(id==='alphaA'?f-1:f)*1.12;
      return rotatePoint(a*(Math.cos(t)-e),0,a*minor*Math.sin(t));
    };
    const anchor=component(state.host,anomaly);
    originX-=(anchor.x-originX)*lockStrength();
    originY-=(anchor.y-originY)*lockStrength();
    for (const id of ['alphaA','alphaB']) {
      const point=t=>component(id,t);
      context.beginPath();
      for(let n=0;n<=240;n++) {
        const p=point(tau*n/240);
        context.lineTo(p.x,p.y);
      }
      context.strokeStyle=id===state.host?'#ffce83cd':'#c1ddf79e';
      context.lineWidth=id===state.host?1.5:1;
      context.stroke();
      positions.push({...point(anomaly),id});
    }
    context.fillStyle='#ffecc3';
    context.fillRect(originX-6,originY-.7,12,1.4);
    context.fillRect(originX-.7,originY-6,1.4,12);
    context.textAlign='center';
    context.font='12px sans-serif';
    context.fillText('质心',originX,originY+24);
    for(const p of positions.sort((a,b)=>a.depth-b.depth)) {
      const r=unit*.102*hosts[p.id].radius*p.perspective;
      star(hosts[p.id].art,p.x,p.y,r,true);
      placeMarker(p.id,p,r,0,p.y>height-r-64?-r-32:r+8);
    }
  }

  // Positions use catalog RA and Dec with an explicit radial compression to
  // keep the external comparison star and the nearest neighbours visible together.
  function mapScale(pc) {
    return state.linear ? pc/12.43 : Math.asinh(pc/.5)/Math.asinh(12.43/.5);
  }
  function labelMap(positions) {
    // Spread labels around close binaries while leaving the projected positions intact.
    const used = positions.map(p=>({x:p.x,y:p.y,w:12,h:12}));
    if (!compact) used.push({x:width-45,y:height/2,w:48,h:100});
    const preferred = {sun:[0,-39],alphaA:[-43,30],alphaB:[43,30],proxima:[0,-31]};
    context.font = (compact ? 13 : 14)+'px Arial, sans-serif';
    for (const p of positions) {
      const host = hosts[p.id];
      const w = context.measureText(host.short || host.name).width/2+9;
      const offsets = [
        preferred[p.id] || [0,30], [0,-32], [w+19,0], [-w-19,0], [0,32],
        [-w-12,-34], [w+12,-34], [-w-12,34], [w+12,34], [0,-61], [0,61]
      ];
      const choices = offsets.map(([dx,dy])=>({
        x:clamp(p.x+dx,w+3,width-w-3), y:clamp(p.y+dy,16,height-(compact?60:46)), w, h:13
      }));
      const label = choices.find(box=>used.every(other=>
        Math.abs(box.x-other.x)>w+other.w || Math.abs(box.y-other.y)>box.h+other.h
      )) || choices[0];
      used.push(label);
      if (p.x>5 && p.x<width-5 && p.y>2 && p.y<height-2) {
        context.beginPath();
        context.moveTo(p.x,p.y);
        context.lineTo(label.x,label.y);
        context.strokeStyle='#c4d7f87d';
        context.stroke();
      }
      placeMarker(p.id,p,p.r,label.x-p.x,label.y-p.y);
    }
  }
  function mapPosition({ra,dec,pc}) {
    const d=mapScale(pc);
    const x=d*Math.cos(dec)*Math.cos(ra);
    const z=d*Math.cos(dec)*Math.sin(ra);
    return {point:rotatePoint(x,d*Math.sin(dec),z),floor:rotatePoint(x,0,z)};
  }
  function drawMap() {
    context.save();
    moveToPlane();
    for (const pc of [1,2,5,10]) {
      const radius=mapScale(pc);
      planeCircle(radius);
      context.lineWidth=pc===10?1.3:1;
      context.strokeStyle=pc===10?'#ffd28c85':'#97b6ee47';
      context.stroke();
      context.fillStyle=pc===10?'#ffd28c':'#a2b6d6';
      context.font='12px monospace';
      if (pc===10 || (!compact && unit>300 && !state.linear)) {
        context.fillText(pc+' pc',radius*unit+4,0);
      }
    }
    context.restore();
    const positions=mapTargets.map(target=>{
      const {id}=target;
      const {point,floor}=mapPosition(target);
      if (id===state.host) hostAnchor=point;
      context.beginPath();
      context.moveTo(floor.x,floor.y);
      context.lineTo(point.x,point.y);
      context.setLineDash([3,4]);
      context.strokeStyle='#b1ceed60';
      context.stroke();
      context.setLineDash([]);
      const r=(id==='sun'?16:9)*(compact ? .72:1)*point.perspective*(id===state.host?Math.max(1,camera.zoom):1);
      return {...point,id,r};
    });
    labelMap(positions);
    for (const p of positions.sort((a,b)=>a.depth-b.depth)) {
      star(hosts[p.id].art,p.x,p.y,p.r,false);
    }
  }
  function closeup() {
    if (!pose) return;
    const t=focusMix;
    const center=compact ? .5 : width<=1110 ? .28 : .323;
    const targetX=width*center;
    const targetY=height*(compact ? .54 : .5);
    const limit=Math.min(width*(compact ? .345 : .217),height*(compact ? .354 : .375));
    const ring=pose.type==='saturn';
    const targetRadius=ring?limit*.49:limit;
    const view={
      azimuth:blend(camera.azimuth,detailCamera.azimuth,t),
      tilt:blend(camera.tilt,detailCamera.tilt,t),
      roll:blend(roll,0,t),
      fast:camera.fast,dpr:ratio
    };
    const angleDelta=Math.atan2(Math.sin(-2.96-pose.bearing),Math.cos(-2.96-pose.bearing));
    const phase=blend(pose.phase,Math.cos(state.phase*Math.PI/180),t);
    const art=state.euv && pose.type==='sun'?'euv':pose.type;
    paintGlobe(context,art,blend(pose.x,targetX,t),blend(pose.y,targetY,t),
      blend(pose.r,targetRadius,t),view,pose.bearing+angleDelta*t,phase,hosts[state.host].art);
  }
  function redraw(timestamp) {
    frame=0;
    if (state.hidden || !canvas.clientWidth) return;
    if (width!==canvas.clientWidth || height!==canvas.clientHeight) resize();
    if (state.playing) {
      if (lastFrame!==null) state.days += Math.min(100,timestamp-lastFrame)*state.rate/1000;
      lastFrame=timestamp;
    } else lastFrame=null;
    if (!state.map && !state.aligned) {
      if (state.days<state.start || state.days>state.start+state.span) {
        state.start=Math.floor(state.days/state.span)*state.span;
      }
      timeline.min=state.start;
      timeline.max=state.start+state.span;
      timeline.value=state.days;
      const time='+'+state.days.toFixed(state.days>100?1:2)+' 天';
      byId('elapsed').textContent=time;
      timeline.setAttribute('aria-valuetext',time);
    }
    const step=reducedMotion.matches?1:Math.min(36,timestamp-lastDraw)/340;
    lastDraw=timestamp;
    followAmount=clamp(followAmount+(state.following?step:-step),0,1);
    if (!state.picked) followAmount=0;
    advance(timestamp);
    setupViewport();
    context.setTransform(ratio,0,0,ratio,0,0);
    context.clearRect(0,0,width,height);
    drawSky();
    if (focusMix<1 || !pose) {
      context.save();
      context.globalAlpha=1-focusMix;
      if (state.map) drawMap();
      else if (state.aligned) drawLineup();
      else if (hosts[state.host].binary) drawBinary();
      else drawSystem();
      context.restore();
    }
    if (pendingFlight) startFlight();
    if (focusMix>0) closeup();
    else pose=null;
    byId('farther').disabled=state.map && camera.zoom<=.5;
    byId('axis').setAttribute('aria-pressed',camera.tilt===Math.PI/2);
    if (destination && Math.abs(camera.zoom-zoomTarget)<.038) {
      const next=destination;
      destination=null;
      navigate(next);
      return;
    }
    if (state.playing || camera.zoom!==zoomTarget || (followAmount>0 && followAmount<1)
        || focusTime!==(state.inspecting?1:0)) schedule();
    else lastMotion=0;
  }
  function rebuild() {
    state.hover = null;
    markerNodes.clear();
    overlay.replaceChildren();
    lastFrame=null;
    if (state.map) {
      mapTargets = Object.entries(hosts).map(([id,h])=>{
        marker(id,'进入'+h.name,h.short || h.name);
        return {id,pc:h.pc,ra:h.ra*Math.PI/180,dec:h.dec*Math.PI/180};
      });
    } else if (hosts[state.host].binary) {
      for (const id of ['alphaA','alphaB']) marker(id,'选择'+hosts[id].name,hosts[id].short);
    } else {
      for(const planet of hosts[state.host].planets) {
        marker(planet.id,'查看'+planet.name,planet.short);
      }
    }
    reset();
  }

  const pointers = new Map();
  function separation() {
    const [a,b]=Array.from(pointers.values());
    return Math.hypot(a.x-b.x,a.y-b.y);
  }
  let dragged=false;
  const isScene=target=>target===canvas || target===focusStar || !!target.closest('.marker');
  viewport.addEventListener('pointerdown',event=>{
    if (event.button!==0 || !isScene(event.target)) return;
    const handle=event.target.closest('button') || canvas;
    handle.setPointerCapture(event.pointerId);
    dragged=pointers.size>0;
    pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
    viewport.classList.add('turning');
  });
  viewport.addEventListener('pointermove',event=>{
    const previous=pointers.get(event.pointerId);
    if (!previous) return;
    const dx=event.clientX-previous.x,dy=event.clientY-previous.y;
    if (!dragged && Math.hypot(dx,dy)<3) return;
    dragged=true;
    const before=pointers.size===2 ? separation() : 0;
    pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
    if (before>1 && !state.inspecting && performance.now()>=wheelGuard) zoom(separation()/before);
    else if (pointers.size===1) rotate(dx,dy);
  });
  viewport.addEventListener('click',event=>{
    if (dragged && event.detail && isScene(event.target)) event.stopPropagation();
  },true);
  function endDrag(event) {
    if (!pointers.delete(event.pointerId)) return;
    if (!pointers.size) viewport.classList.remove('turning');
    schedule();
  }
  for (const event of ['pointerup','pointercancel','lostpointercapture']) viewport.addEventListener(event,endDrag);
  function wheel(event) {
    if (event.ctrlKey && !isScene(event.target)) return;
    if (!event.deltaY || Math.abs(event.deltaX)>Math.abs(event.deltaY)) return;
    event.preventDefault();
    if (performance.now()<wheelGuard) return;
    const multiplier=event.deltaMode===1?28:event.deltaMode===2?height:1;
    const pixels=clamp(event.deltaY*multiplier,-650,650);
    if (Math.abs(pixels)<1) return;
    zoom(Math.exp(-pixels*.0027));
  }
  viewport.addEventListener('wheel',wheel,{passive:false});
  byId('planetInfo').addEventListener('wheel',wheel,{passive:false});
  byId('inspection').addEventListener('wheel',event=>{
    const panel=byId('bodyPanel');
    if (compact || (panel.contains(event.target) && panel.scrollHeight>panel.clientHeight+1)) return;
    wheel(event);
  },{passive:false});
  canvas.onkeydown=event=>{
    const keys={
      ArrowLeft:()=>rotate(-20,0),ArrowRight:()=>rotate(20,0),
      ArrowUp:()=>rotate(0,-20),ArrowDown:()=>rotate(0,20),
      '+':()=>zoom(1.2),'=':()=>zoom(1.2),'-':()=>zoom(1/1.2),'0':()=>state.inspecting?navigate('back'):reset
    };
    if (keys[event.key]) {event.preventDefault();keys[event.key]();}
  };
  byId('home').onclick=reset;
  byId('axis').onclick=()=>{
    camera.tilt = camera.tilt===Math.PI/2 ? .50 : Math.PI/2;
    schedule();
  };
  byId('nearer').onclick=()=>zoom(1.22);
  byId('farther').onclick=()=>zoom(1/1.22);
  function resize() {
    width=canvas.clientWidth;
    height=canvas.clientHeight;
    if (!width) return;
    ratio=Math.min(2,window.devicePixelRatio||1);
    canvas.width=Math.round(width*ratio);
    canvas.height=Math.round(height*ratio);
  }
  new ResizeObserver(schedule).observe(canvas);
  return {rebuild,schedule,reset,follow,focus,crossfade,releaseLock};
};
