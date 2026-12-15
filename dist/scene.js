// The camera orbits the origin. World x,z lie in the reference plane, y points north.
'use strict';
window.createScene = function createScene({state, hosts, selectBody}) {
  const byId = id => document.getElementById(id);
  const canvas = byId('scene');
  const context = canvas.getContext('2d');
  const overlay = byId('markers');
  const tau = 2 * Math.PI;
  const clamp = (v, a, b) => Math.max(a, Math.min(b,v));
  const camera = {distance:5, zoom:1};
  const starArt = {};
  const planetArt = {};
  const markerNodes = new Map();
  const paintGlobe = window.createGlobePainter(80);
  const sky = byId('spaceSky');
  const focusStar = byId('starDetail');
  const timeline = byId('scrub');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let followAmount = 0;
  let lastDraw = 0;
  let frame = 0;
  let lastFrame = null;
  let width, height, ratio;
  let compact, originX, originY, unit, sinTilt, cosTilt, roll;
  let mapTargets = [];
  let orbitScale;
  let starRadius;
  let phaseOffsets;
  const phasePresets = {
    trappist1:[3.38, 5.78, 1.8, 4.12, .78, 2.87, 5.18],
    sun:[3.42, 5.96, 5.15, 4.33, .75, 2.65, 5.33, 3.65],
    proxima:[3.32,1.01],
    barnard:[-.14,2.38,4.01,.93],
    gj411:[3.75,.92],
    epsilon:[.9]
  };

  function schedule() {
    if (!frame && !state.hidden) frame = requestAnimationFrame(redraw);
  }

  for (const {art:type} of Object.values(hosts)) {
    const texture = document.createElement('canvas');
    texture.width = texture.height = 600;
    starArt[type] = texture;
    window.paintStar(texture,type).then(schedule);
  }
  function textureOf(key) {
    if (!planetArt[key]) {
      const image = new Image();
      image.onload = schedule;
      image.src = 'art/'+key+'-surface.webp';
      planetArt[key] = image;
    }
    return planetArt[key];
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
    camera.zoom = 1;
    camera.azimuth = state.map ? -.5 : 0;
    camera.tilt = state.map ? .70 : .54;
    schedule();
  }
  function zoom(factor) {
    camera.zoom = clamp(camera.zoom*factor,.55,5);
    schedule();
  }
  function rotate(x,y) {
    camera.azimuth += x*.006;
    camera.tilt = clamp(camera.tilt-y*.005, .12, Math.PI/2);
    schedule();
  }
  function setupViewport() {
    compact = window.matchMedia('(max-width: 820px)').matches;
    const left = compact ? 0 : Math.min(380,width*.31);
    const available = width - left;
    const top = compact ? 8 : 0;
    const bottom = compact ? 26 : 25;
    sinTilt = Math.sin(camera.tilt);
    cosTilt = Math.cos(camera.tilt);
    roll = -.23*cosTilt;
    sky.style.transform = 'translate('+(-2*Math.sin(camera.azimuth))+'%,'+(2*Math.sin(camera.tilt-.54))+'%) scale(1.08)';
    originX = left + available*.49;
    originY = top + (height-top-bottom)*.46;
    const fitHeight = (height-top-bottom)*.43 / Math.max(.64, sinTilt+.065);
    unit = Math.min(available*(compact ? .43:.437), fitHeight) * camera.zoom * (1+followAmount);
    if (state.map) {
      unit = Math.min(available*.42,(height-57)*.43)*camera.zoom;
      originY = height*(compact ? .43 : .50);
    } else if (state.host==='proxima' || state.host==='epsilon') {
      unit *= .68;
    }
    const planets = hosts[state.host].planets;
    const min = planets[0]?.a || 1;
    const max = planets.at(-1)?.a || 1;
    const linear = state.linear || min===max;
    const inner = state.host==='proxima' ? .43 : .29;
    const slope = linear ? 0 : (1-inner)/Math.log(max/min);
    const radial = a => linear ? a/max : Math.max(0,inner + slope*Math.log(a/min));
    orbitScale = {max,min,linear,slope,inner,radial};
    const clearance = linear ? radial(min) : inner;
    starRadius = planets.length ? clamp(unit*clearance*.55,5,85) : Math.min(180,unit*.40);
    if (state.host==='proxima') starRadius *= .86;
    phaseOffsets = phasePresets[state.host];
    if (followAmount && state.picked) {
      const index=planets.findIndex(p=>p.id===state.picked);
      const target=bodyPosition(planets[index],index);
      originX-=(target.x-originX)*followAmount;
      originY-=(target.y-originY)*followAmount;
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
    const vertical = unit*radius*sinTilt/c;
    context.beginPath();
    context.ellipse(0,vertical*k,unit*radius/Math.sqrt(c),vertical,0,0,tau);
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
    if (!state.band || !host.anchor) return;
    const {radial,linear,slope} = orbitScale;
    const peak = radial(host.anchor/Math.sqrt(state.target));
    const textureSize = Math.min(1700,Math.max(720,Math.round(2*extent*unit*ratio)));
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
        if (denominator<=0) continue;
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
    context.drawImage(ring,-half,-half,2*half,2*half);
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
    const hue = {sun:'255,160,51',alphaA:'255,188,71',alphaB:'255,139,40',
      late:'251,56,23',k:'253,134,33'}[type] || '255,79,26';
    context.save();
    context.globalCompositeOperation='screen';
    const glow = context.createRadialGradient(x,y,0,x,y,4*r);
    glow.addColorStop(0,'rgba('+hue+',.78)');
    glow.addColorStop(.24,'rgba('+hue+',.55)');
    glow.addColorStop(.31,'rgba('+hue+',.19)');
    glow.addColorStop(.55,'rgba('+hue+',.06)');
    glow.addColorStop(1,'rgba('+hue+',0)');
    context.fillStyle=glow;
    context.fillRect(x-4*r,y-4*r,r*8,r*8);
    context.restore();
    const half = r/.68;
    context.drawImage(starArt[type],x-half,y-half,half*2,half*2);
    if (main) {
      const light=context.createRadialGradient(x,y,0,x,y,r*1.2);
      light.addColorStop(0,'#ffe7bc47');
      light.addColorStop(.76,'#ffd38e14');
      light.addColorStop(.85,'#ff83330f');
      light.addColorStop(1,'#ff915300');
      context.save();
      context.globalCompositeOperation='screen';
      context.fillStyle=light;
      context.fillRect(x-1.2*r,y-1.2*r,2.4*r,2.4*r);
      context.restore();
      return;
    }
    context.fillStyle='#fff1d7a6';
    context.beginPath();
    context.arc(x,y,Math.min(r*.35,3),0,tau);
    context.fill();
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
    element.classList.toggle('selected',id===state.picked || (!state.map && id===state.host));
    element.hidden = p.x<5 || p.x>width-5 || p.y<2 || p.y>height-2;
  }
  function bodyPosition(body,index) {
    const angle = phaseOffsets[index]+camera.azimuth+tau*(state.days%body.period)/body.period;
    const radius = orbitScale.radial(body.a);
    const p = project(radius*Math.cos(angle),0,radius*Math.sin(angle));
    const pointSize = compact ? clamp(width/31,9,13) : clamp(width/75,13,23);
    const scale = body.id===state.picked ? 1+followAmount*2.1 : 1;
    const r = pointSize * body.size * p.perspective * clamp(Math.sqrt(camera.zoom),.72,1.6)*scale;
    const distance = Math.sqrt(camera.distance**2 + radius**2 - 2*p.depth*camera.distance);
    const cosPhase = (radius**2-camera.distance*p.depth)/(radius*distance);
    return {...p,r,body,cosPhase};
  }
  function drawPlanet(p) {
    const {body, x, y, r} = p;
    const texture = textureOf(body.art);
    const bearing = Math.atan2(originY-y,originX-x);
    paintGlobe(context,texture,body.art,x,y,r,bearing,p.cosPhase);
    if (body.id===state.picked || body.id===state.hover) {
      context.beginPath();
      context.arc(x,y,r+5,0,tau);
      context.lineWidth = 1.4;
      context.strokeStyle='#ffe0a2';
      context.stroke();
    }
    placeMarker(body.id,p,r,0,p.y>height-60 ? -r-29 : r+6);
  }
  function drawSystem() {
    const host = hosts[state.host];
    context.save();
    moveToPlane();
    drawBand(host);
    for (const body of host.planets) {
      const selected = body.id===state.picked || body.id===state.hover;
      planeCircle(orbitScale.radial(body.a));
      context.lineWidth = selected ? 1.6 : 1;
      context.strokeStyle = selected ? '#ffdd92df' : '#d8e5fa6e';
      context.stroke();
    }
    context.restore();
    const points = host.planets.map(bodyPosition).sort((a,b)=>a.depth-b.depth);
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
    for (const [id,scale] of [['alphaA',f-1],['alphaB',f]]) {
      const a=scale*1.12;
      const b=a*Math.sqrt(1-e*e);
      const point=t=>rotatePoint(a*(Math.cos(t)-e),0,b*Math.sin(t));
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
      const r=Math.min(94,unit*(p.id==='alphaA' ? .131 : .093)*p.perspective);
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
    const positions = mapTargets.map(({id,ra,dec,pc})=>{
      const d = mapScale(pc);
      const x = d*Math.cos(dec)*Math.cos(ra);
      const z = d*Math.cos(dec)*Math.sin(ra);
      const point = rotatePoint(x,d*Math.sin(dec),z);
      const floor = rotatePoint(x,0,z);
      context.beginPath();
      context.moveTo(floor.x,floor.y);
      context.lineTo(point.x,point.y);
      context.setLineDash([3,4]);
      context.strokeStyle='#b1ceed60';
      context.stroke();
      context.setLineDash([]);
      const r=(id==='sun'?16:9)*(compact ? .72:1)*point.perspective;
      return {...point,id,r};
    });
    labelMap(positions);
    for (const p of positions.sort((a,b)=>a.depth-b.depth)) {
      star(hosts[p.id].art,p.x,p.y,p.r,false);
    }
  }
  function redraw(timestamp) {
    frame=0;
    if (state.hidden || !width || !canvas.clientWidth) return;
    if (state.playing) {
      if (lastFrame!==null) state.days += Math.min(100,timestamp-lastFrame)*state.rate/1000;
      lastFrame=timestamp;
    } else lastFrame=null;
    if (!state.map) {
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
    setupViewport();
    context.setTransform(ratio,0,0,ratio,0,0);
    context.clearRect(0,0,width,height);
    if (state.map) drawMap();
    else if (hosts[state.host].binary) drawBinary();
    else drawSystem();
    byId('nearer').disabled=camera.zoom>=5;
    byId('farther').disabled=camera.zoom<=.55;
    byId('axis').setAttribute('aria-pressed',camera.tilt===Math.PI/2);
    if (state.playing || (followAmount>0 && followAmount<1)) schedule();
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
        textureOf(planet.art);
      }
    }
    reset();
  }

  const pointers = new Map();
  function separation() {
    const [a,b]=Array.from(pointers.values());
    return Math.hypot(a.x-b.x,a.y-b.y);
  }
  canvas.addEventListener('pointerdown',event=>{
    if (event.button!==0) return;
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
    canvas.classList.add('turning');
  });
  canvas.addEventListener('pointermove',event=>{
    const previous=pointers.get(event.pointerId);
    if (!previous) return;
    const before=pointers.size===2 ? separation() : 0;
    pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
    if (before>0) zoom(separation()/before);
    else if (pointers.size===1) rotate(event.clientX-previous.x,event.clientY-previous.y);
  });
  function endDrag(event) {
    pointers.delete(event.pointerId);
    if (!pointers.size) canvas.classList.remove('turning');
  }
  for (const event of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(event,endDrag);
  canvas.addEventListener('wheel',event=>{
    event.preventDefault();
    zoom(Math.exp(-event.deltaY*.0015));
  },{passive:false});
  canvas.onkeydown=event=>{
    const keys={
      ArrowLeft:()=>rotate(-20,0),ArrowRight:()=>rotate(20,0),
      ArrowUp:()=>rotate(0,-20),ArrowDown:()=>rotate(0,20),
      '+':()=>zoom(1.2),'=':()=>zoom(1.2),'-':()=>zoom(1/1.2),'0':reset
    };
    if (keys[event.key]) {event.preventDefault();keys[event.key]();}
  };
  byId('home').onclick=reset;
  byId('axis').onclick=()=>{
    camera.tilt = camera.tilt===Math.PI/2 ? .54 : Math.PI/2;
    schedule();
  };
  byId('nearer').onclick=()=>zoom(1.22);
  byId('farther').onclick=()=>zoom(1/1.22);
  new ResizeObserver(()=>{
    width=canvas.clientWidth;
    height=canvas.clientHeight;
    if (!width) return;
    ratio=Math.min(2,window.devicePixelRatio||1);
    canvas.width=Math.round(width*ratio);
    canvas.height=Math.round(height*ratio);
    schedule();
  }).observe(canvas);
  return {rebuild,schedule,reset,follow};
};
