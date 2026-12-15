// The camera orbits the origin. World x,z lie in the reference plane, y points north.
'use strict';
window.createScene = function createScene({state, hosts, systems, selectBody, getIndex, navigate}) {
  const space=window.orbitWorld;
  const byId = id => document.getElementById(id);
  const canvas = byId('scene');
  const context = canvas.getContext('2d');
  const overlay = byId('markers');
  const tau = 2 * Math.PI;
  const clamp = (v, a, b) => Math.max(a, Math.min(b,v));
  const camera = {distance:5, zoom:1};
  const defaultTilt=()=>state.parent ? .52 : state.host==='sun' ? .46 : .48;
  let tiltTarget=null;
  const detailCamera={};
  const blend=(a,b,t)=>a+(b-a)*t;
  const smooth=t=>t*t*(3-2*t);
  const inertia=window.atlasMotion.createInertia();
  const geometric=(start,end,t)=>start*Math.exp(t*Math.log(end/start));
  let zoomTarget=1;
  let detailZoom=1,detailTarget=1;
  let previousOrigin=null;
  let slideX=0,slideY=0;
  let destination=null;
  let lastMotion=0;
  let focusTime=0;
  let focusMix=0;
  let focusTarget=0;
  let directFlight=false;
  let entryZoom=1;
  let travelSpan=1;
  let pose;
  let departing=null;
  let pendingFlight=null;
  let hostAnchor;
  const viewpoints=new Map();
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


  function schedule() {
    if (!frame && !state.hidden) frame = requestAnimationFrame(redraw);
  }

  // A sparse, distant sky rotates with the viewing direction, not with orbital time.
  const field=Array.from({length:8500},(_,i)=>{
    const north=1-2*(i+.5)/8500;
    const angle=i*2.39996323+Math.sin(i*375.36)*.06;
    const radius=Math.sqrt(1-north*north);
    const power=(.5+.5*Math.sin(i*77.188))**14;
    return {x:radius*Math.cos(angle),y:north,z:radius*Math.sin(angle),power};
  });
  const dome=document.createElement('canvas');
  const night=dome.getContext('2d');
  let previousSky;
  function drawSky(view=camera,cx=width/2,cy=height/2,fov=Math.max(width,height)*.68) {
    const key=[state.map,width,height,ratio,view.azimuth,view.tilt,roll,cx,cy,fov].join(':');
    if (key!==previousSky) {
      previousSky=key;
      sky.style.transform='translate('+(-2*Math.sin(view.azimuth))+'%,'+(2*Math.sin(view.tilt-.54))+'%) scale(1.08)';
      if (dome.width!==canvas.width || dome.height!==canvas.height) {
        dome.width=canvas.width;
        dome.height=canvas.height;
      } else {
        night.resetTransform();
        night.clearRect(0,0,dome.width,dome.height);
      }
      night.setTransform(ratio,0,0,ratio,cx*ratio,cy*ratio);
      night.rotate(roll);
      const ca=Math.cos(view.azimuth),sa=Math.sin(view.azimuth);
      const sinTilt=Math.sin(view.tilt),cosTilt=Math.cos(view.tilt);
      for (const point of field) {
        const z=point.x*sa+point.z*ca;
        const depth=-z*cosTilt-point.y*sinTilt;
        if (depth<.18) continue;
        const x=(point.x*ca-point.z*sa)*fov/depth;
        const y=(z*sinTilt-point.y*cosTilt)*fov/depth;
        if (!roll && (x < -cx-3 || x > width-cx+3 || y < -cy-3 || y > height-cy+3)) continue;
        const strength=point.power;
        night.fillStyle=point.z>.22?'#f6e7c9':'#d2dfff';
        night.globalAlpha=(state.map ? .17:.12)+.63*strength;
        night.beginPath();
        night.arc(x,y,.4+.62*strength,0,tau);
        night.fill();
        if (strength>.94) {
          night.globalAlpha=.085;
          night.beginPath();
          night.arc(x,y,2.9,0,tau);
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
  function viewKey() {
    if (state.map) return 'map';
    if (hosts[state.host].binary) return 'alpha';
    return [state.host,state.parent?.id || state.range,state.aligned].join('/');
  }
  function rememberView(fromZoom=false) {
    // A boundary crossed on the way out is not a useful return framing.
    const zoom=fromZoom ? 1 : camera.zoom;
    viewpoints.set(viewKey(),{...angles(),zoom,pan:camera.pan});
  }
  function reset() {
    inertia.stop();
    previousOrigin=null;
    slideX=slideY=0;
    tiltTarget=null;
    follow(false);
    followAmount=0;
    camera.zoom=zoomTarget=1;
    destination=null;
    focusTime=focusMix=focusTarget=0;
    directFlight=false;
    world=pose=aimTarget=null;
    byId('inspection').hidden=true;
    detailZoom=detailTarget=1;
    byId('universe').style.setProperty('--flight',0);
    byId('universe').classList.remove('flying');
    camera.azimuth=state.map ? -.5 : state.host==='sun' && !state.aligned && !state.parent ? .50 : 0;
    camera.tilt = state.map ? .70 : state.aligned ? .21 : defaultTilt();
    camera.pan=0;
    schedule();
  }
  // Wheel, pinch, keys and buttons traverse one continuous path: orbital
  // magnification → approach to the lock point → close-up magnification.
  function zoom(factor) {
    if (factor===1) return;
    inertia.stop();
    const minimum=state.map ? .5 : .38;
    const scale=window.solarAtlas.scaleFor(state,hosts[state.host]);
    if (directFlight) {
      // The first wheel event takes over a button-initiated flight in place.
      focusTarget=focusTime;
      detailTarget=detailZoom;
      directFlight=false;
    }
    const approaching=focusTime>0 || focusTarget>0;
    const base=destination ? camera.zoom : zoomTarget;
    // Changing lock can reduce the new body's limit below the current view.
    // A zoom-out must always retreat from that view, never enter a close-up.
    const maximum=approaching ? entryZoom : Math.max(base,window.atlasMotion.zoomLimit(state,scale));
    const travel=Math.log(base*factor/maximum)+focusTarget*travelSpan+Math.log(detailTarget);
    destination=null;
    if (travel>0 && !state.map) {
      if (!approaching) prepareFocus(scale,maximum,false);
      zoomTarget=maximum;
      focusTarget=Math.min(1,travel/travelSpan);
      detailTarget=clamp(Math.exp(travel-travelSpan),1,1.33);
    } else {
      zoomTarget=clamp(maximum*Math.exp(travel),minimum,maximum);
      focusTarget=0;
      detailTarget=1;
      if (state.map && factor>1 && travel>=0) destination='system';
      if (!state.map && factor<1 && zoomTarget===minimum) destination='map';
    }
    schedule();
  }
  function releaseLock(keepDistance=false) {
    inertia.stop();
    follow(false);
    destination=null;
    if (!state.inspecting) {
      focusTarget=focusTime=focusMix=0;
      directFlight=false;
      world=pose=aimTarget=null;
      detailZoom=detailTarget=1;
    }
    if (keepDistance && !state.aligned && camera.zoom>1 && !focusMix) {
      // Preserve framing when the user selects a planet inside a zoomed orbit.
      previousOrigin={x:originX,y:originY};
      zoomTarget=camera.zoom;
    } else {
      zoomTarget=1;
      previousOrigin=null;
    }
    camera.pan=0;
    schedule();
  }
  const companion=byId('companion');
  const panelToggle=byId('readPanel');
  let world, lens, aimTarget, initialAim;
  let openMix=0;
  function showPanel(open) {
    byId('bodyPanel').hidden=!open;
    panelToggle.textContent=open?'收起资料':'展开资料';
    panelToggle.setAttribute('aria-expanded',open);
    schedule();
  }
  panelToggle.onclick=()=>showPanel(byId('bodyPanel').hidden);
  function angles() {
    return {azimuth:camera.azimuth,tilt:camera.tilt};
  }
  function deltaAngle(a,b) {
    return Math.atan2(Math.sin(b-a),Math.cos(b-a));
  }
  function companionList() {
    const items=world.companions;
    companion.replaceChildren(new Option('自由环视',''));
    for (const [index,item] of items.entries()) companion.add(new Option(item.body.name,String(index)));
    companion.value='';
  }
  function setCompanion(other,animate) {
    if (!other) {
      aimTarget=null;
      companion.value='';
      return;
    }
    inertia.stop();
    const otherView=space.pairView(other,lens.distance/detailZoom,lens.focal,lens.limit*detailZoom,lens.room);
    companion.value=String(world.companions.indexOf(other));
    if (animate) aimTarget=otherView;
    else Object.assign(detailCamera,otherView);
    schedule();
  }
  companion.onchange=()=>{
    const selected=companion.value;
    setCompanion(selected===''?null:world.companions[Number(selected)],true);
  };
  function setPhase(angle) {
    if (!world?.light) return;
    inertia.stop();
    setCompanion(null);
    Object.assign(detailCamera,space.phaseView(world.light,detailCamera,angle));
    schedule();
  }
  function prepareFocus(scale,zoom,aim,switching=false) {
    pose=null;
    detailZoom=detailTarget=1;
    entryZoom=zoom;
    travelSpan=window.atlasMotion.approachSpan(state,scale,zoom);
    if (!switching) {
      showPanel(true);
      openMix=0;
      Object.assign(detailCamera,angles());
    }
    world=space.snapshot(state,hosts,systems,scale);
    companionList();
    initialAim=aim;
  }
  function focus(open,switching=false,fromZoom=false) {
    // On a wheel-driven approach this call only changes the information
    // panel. Never alter the camera path just because the panel appeared.
    if (fromZoom) return;
    destination=null;
    aimTarget=null;
    tiltTarget=null;
    inertia.stop();
    directFlight=true;
    focusTarget=open?1:0;
    if (open) {
      if (switching || !focusTime) {
        const scale=window.solarAtlas.scaleFor(state,hosts[state.host]);
        zoomTarget=camera.zoom;
        prepareFocus(scale,camera.zoom,camera.zoom<=1.01,switching);
      }
      if (switching) {
        focusTime=focusMix=1;
        if (!reducedMotion.matches) canvas.animate([{opacity:.58},{opacity:1}],{duration:230});
      }
    } else {
      zoomTarget=entryZoom;
      detailTarget=1;
    }
    schedule();
  }
  function crossfade(toMap,nextHost=state.host,fromZoom=false) {
    rememberView(fromZoom);
    const from=state.map && width ? mapPosition(mapTargets.find(p=>p.id===nextHost)).point : hostAnchor;
    pendingFlight=null;
    departing?.remove();
    for (const layer of [canvas,overlay]) {
      for (const animation of layer.getAnimations()) animation.cancel();
    }
    if (reducedMotion.matches || !width || !from) return;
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
    const timing={duration:470,easing:'cubic-bezier(.25,.72,.20,1)'};
    const fade=original.animate([
      {opacity:1,transform:'none'},
      {opacity:0,transform:'translate('+dx+'px,'+dy+'px) scale('+(toMap ? .22 : 2.1)+')'}
    ],{...timing,fill:'both'});
    fade.onfinish=()=>{
      original.remove();
      if (departing===original) departing=null;
    };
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
    if (tiltTarget!==null) {
      camera.tilt=blend(camera.tilt,tiltTarget,ease);
      if (Math.abs(tiltTarget-camera.tilt)<.002) {
        camera.tilt=tiltTarget;
        tiltTarget=null;
      }
    }
    if (inertia.moving) inertia.advance(timestamp,rotate);
    const zoomEase=reducedMotion.matches ? 1 : 1-Math.exp(-dt/90);
    camera.zoom=geometric(camera.zoom,zoomTarget,zoomEase);
    if (Math.abs(Math.log(zoomTarget/camera.zoom))<.002) camera.zoom=zoomTarget;
    detailZoom=geometric(detailZoom,detailTarget,zoomEase);
    if (Math.abs(detailTarget-detailZoom)<.001) detailZoom=detailTarget;
    slideX*=1-ease;
    slideY*=1-ease;
    if (Math.hypot(slideX,slideY)<.25) slideX=slideY=0;
    if (state.aligned && camera.zoom<=1) camera.pan=0;
    if (aimTarget) {
      const turn=deltaAngle(detailCamera.azimuth,aimTarget.azimuth);
      detailCamera.azimuth+=turn*ease;
      detailCamera.tilt=blend(detailCamera.tilt,aimTarget.tilt,ease);
      if (Math.abs(turn)<.001 && Math.abs(detailCamera.tilt-aimTarget.tilt)<.001) {
        Object.assign(detailCamera,aimTarget);
        aimTarget=null;
      }
    }
    const open=Number(byId('bodyPanel').hidden);
    openMix=blend(openMix,open,ease);
    if (Math.abs(openMix-open)<.002) openMix=open;
    if (focusTime===1 && focusTarget<1) {
      // Preserve the direction reached by a free orbit around the subject.
      Object.assign(camera,detailCamera);
      setCompanion(null);
    }
    if (directFlight) {
      const step=reducedMotion.matches?1:dt/(state.physical?920:740);
      focusTime+=clamp(focusTarget-focusTime,-step,step);
      if (focusTime===focusTarget) directFlight=false;
    } else {
      focusTime=blend(focusTime,focusTarget,zoomEase);
      if (Math.abs(focusTime-focusTarget)<.001) focusTime=focusTarget;
      // Hysteresis for the panel only. The geometry is continuous at both
      // thresholds and the user can reverse immediately at any point.
      if (!state.inspecting && focusTime>=.6) navigate('detail',true);
      if (state.inspecting && focusTime<=.5) navigate('back',true);
    }
    focusMix=smooth(focusTime);
    if (!focusTime && !state.inspecting) byId('inspection').hidden=true;
    const panelMix=directFlight?focusMix:Number(state.inspecting);
    byId('universe').style.setProperty('--flight',panelMix.toFixed(4));
    byId('universe').classList.toggle('flying',focusTime>0 && focusTime<1);
  }
  function rotate(x,y) {
    tiltTarget=null;
    if (focusTime>0 || state.inspecting) {
      if (companion.value) setCompanion(null);
      detailCamera.azimuth-=x*.006;
      detailCamera.tilt=clamp(detailCamera.tilt+y*.005,-Math.PI/2,Math.PI/2);
    }
    if (focusTime<1) {
      if (state.aligned && camera.zoom>1 && !focusTime) camera.pan+=x;
      else camera.azimuth-=x*.006;
      camera.tilt=clamp(camera.tilt+y*.005,-Math.PI/2,Math.PI/2);
    }
    schedule();
  }
  const lockStrength=()=>smooth(clamp((camera.zoom-1)/1.04,0,1));
  function setupViewport() {
    compact = window.matchMedia('(max-width: 820px)').matches;
    minimal=byId('universe').classList.contains('minimal');
    const left = compact || minimal || state.aligned ? 0 : Math.min(width*.345,345);
    const sideCard=!compact && !minimal && state.band && state.picked && !state.parent && !state.aligned;
    const right=sideCard ? Math.min(width*.32,344) : 0;
    const available = width - left - right;
    const top = compact ? 20 : 0;
    const bottom = compact ? 26 : 25;
    sinTilt = Math.sin(camera.tilt);
    cosTilt = Math.cos(camera.tilt);
    // The J2000 mean ecliptic is level. Elevation and camera roll are independent.
    roll = state.map ? -.19*cosTilt : 0;
    camera.local=!!state.parent;
    camera.distance=state.map ? 5 : 7;
    camera.roll=roll;
    camera.dpr=ratio;
    camera.fast=!!(slideX || slideY) || inertia.moving || pointers.size>0 || detailTarget!==detailZoom || tiltTarget!==null || camera.zoom!==zoomTarget || focusTime!==focusTarget;
    originX = left + available*.476;
    originY = top + (height-top-bottom)*.485;
    const fitHeight = (height-top-bottom)*.43 / Math.max(.64, Math.abs(sinTilt)+.065);
    unit = Math.min(available*(compact ? .45:.431), fitHeight) * camera.zoom * (1+followAmount);
    if (state.map) {
      const fit=compact ? available*.42 : Math.min(available*.435,(height-85)*.46/Math.max(.75,Math.abs(sinTilt)));
      unit = Math.min(fit,(height-57)*.54)*camera.zoom;
      originY = height*(compact ? .43 : .50);
    } else if (state.host==='proxima' || state.host==='epsilon') {
      unit *= state.host==='proxima' ? .82 : .72;
    }
    const planets=state.bodies;
    const host=hosts[state.host];
    const hostRadius=host.radius;
    orbitScale=window.solarAtlas.scaleFor(state,host);
    starRadius=unit*orbitScale.central;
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
    if (previousOrigin) {
      slideX=reducedMotion.matches ? 0 : previousOrigin.x-originX;
      slideY=reducedMotion.matches ? 0 : previousOrigin.y-originY;
      previousOrigin=null;
    }
    originX+=slideX;
    originY+=slideY;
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


  function drawBand(host) {
    if (state.parent || !state.band || !host.anchor || Math.abs(sinTilt)<.003) return;
    const {radial,exponent} = orbitScale;
    const peak=radial(host.anchor*Math.sqrt((getIndex() ?? 1)/state.target));
    const extent=Math.min(2.1,Math.max(peak*4,.018));
    const textureSize=camera.fast?480:Math.min(1560,Math.max(720,Math.round(2*extent*unit*ratio)));
    const nextKey = [state.host,peak,exponent,camera.tilt,camera.distance,textureSize].join(':');
    if (bandKey!==nextKey) {
      bandKey = nextKey;
      ring.width = ring.height = textureSize;
      const pixels = ringContext.createImageData(textureSize,textureSize);
      const output = new Uint32Array(pixels.data.buffer);
      const lookup = new Uint32Array(4096);
      const rgba = new Uint8ClampedArray(lookup.buffer);
      for (let i=1; i<lookup.length; i++) {
        const r = i*extent/lookup.length;
        const deviation = 2*Math.log2(r/peak)/exponent;
        const offset = Math.round(Math.abs(deviation)/3.4*1023);
        if (offset<1024) lookup[i] = colours[offset];
        // Fade only the far edge of the illustration, outside the green centre.
        if (r>extent*.72) rgba[i*4+3] *= (extent-r)/(extent*.28);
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

  function lightTint(type) {
    if (type==='late') return '255,105,69';
    if (type==='m'||type==='barnard'||type==='gj411') return '255,149,91';
    if (type==='k'||type==='alphaB') return '255,192,123';
    return '255,220,166';
  }
  function star(type,x,y,r,main) {
    if (main && type===hosts[state.host].art) hostAnchor={x,y};
    if (main && focusMix && !state.picked && type===hosts[state.host].art) {
      pose={type,x,y,r,phase:1,bearing:0};
      return;
    }
    if (focusMix) return;
    if (x+9*r<0 || x-9*r>width || y+9*r<0 || y-9*r>height) return;
    // Wide optical scatter is tied to apparent size, leaving surface data untouched.
    if (main && r>2 && r<175) {
      const extent=Math.min(r*9,width*.61);
      const colour=lightTint(type);
      context.save();
      context.globalAlpha*=smooth(clamp((175-r)/105,0,1));
      const halo=context.createRadialGradient(x,y,0,x,y,extent);
      halo.addColorStop(0,'rgba('+colour+',.23)');
      halo.addColorStop(.32,'rgba('+colour+',.064)');
      halo.addColorStop(.62,'rgba('+colour+',.021)');
      halo.addColorStop(1,'rgba('+colour+',0)');
      context.fillStyle=halo;
      context.fillRect(x-extent,y-extent,extent*2,extent*2);
      context.translate(x,y);
      context.scale(1.3,.075);
      context.translate(-x,-y);
      context.fillRect(x-extent,y-extent,extent*2,extent*2);
      context.restore();
    }
    if (main && r<1.5) positionTick(x,y,true);
    else paintGlobe(context,main && type==='sun'?state.sunLayer:type,x,y,r,camera);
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
  const solarDays=()=>state.parent ? state.days : state.days+2000;
  function positionTick(x,y,central=false) {
    // Locator glyphs are independent of each object's physical radius.
    context.beginPath();
    context.arc(x,y,central?3:1.45,0,tau);
    context.fillStyle=central?'#ffcf7b':'#f3f2e9';
    context.fill();
    if (state.physical) {
      context.strokeStyle=central?'#ffcf7b9c':'#edf7ff6e';
      context.lineWidth=.75;
      context.beginPath();
      context.moveTo(x-5,y);context.lineTo(x+5,y);
      context.moveTo(x,y-5);context.lineTo(x,y+5);
      context.stroke();
    }
  }
  function bodyPosition(body,index) {
    const position=space.position(body,index,state,orbitScale.radial);
    const p=rotatePoint(...position);
    const radius=Math.hypot(...position);
    const r=unit*orbitScale.bodyRadius(body)*p.perspective;
    const distance = Math.sqrt(camera.distance**2 + radius**2 - 2*p.depth*camera.distance);
    const cosPhase = (radius**2-camera.distance*p.depth)/(radius*distance);
    return {...p,r,body,cosPhase:body.moon ? .55 : cosPhase};
  }
  function drawPlanet(p) {
    const {body, x, y, r} = p;
    const bearing = body.moon ? -2.96 : Math.atan2(originY-y,originX-x);
    if (focusMix && body.id===state.picked) {
      pose={type:body.art,x,y,r,phase:p.cosPhase,bearing};
      return;
    }
    if (focusMix) return;
    if (x+r*2.4<0 || x-r*2.4>width || y+r*2.4<0 || y-r*2.4>height) {
      markerNodes.get(body.id).hidden=true;
      return;
    }
    if (r<1.5 && !state.aligned) {
      positionTick(x,y);
    } else {
      const view=body.id==='saturn' && !state.aligned ? space.saturnView(camera) : camera;
      paintGlobe(context,body.art,x,y,r,view,bearing,p.cosPhase,hosts[state.host].art);
      if (r<3.5 && !state.physical) {
        context.beginPath();
        context.arc(x,y,r+.45,0,tau);
        context.strokeStyle='#ede8d993';
        context.lineWidth=.7;
        context.stroke();
      }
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
    if (state.host==='sun' && !state.parent && state.belts) {
      const localProjection=(x,y,z)=>{
        const p=project(x,y,z);
        return {x:p.x-originX,y:p.y-originY,perspective:p.perspective};
      };
      window.solarAtlas.dust(context,state.range==='outer',state.days,orbitScale,
        localProjection,camera.azimuth,compact);
    }
    for (const body of state.bodies) {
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
      if (body.elements && !body.moon) {
        if (!selected) context.strokeStyle=state.range==='outer'?'#99c5d782':'#dfbd8a94';
        context.setLineDash([3,4]);
      }
      context.stroke();
      context.setLineDash([]);
    }
    context.restore();
    const points = state.bodies.map(bodyPosition).sort((a,b)=>a.depth-b.depth);
    if (!focusMix) arrangeLabels(points);
    const tracked = followAmount && !state.physical ? points.find(p=>p.body.id===state.picked) : null;
    for (const p of points) if (p!==tracked && p.depth<0) drawPlanet(p);
    if (!state.parent) star(host.art,originX,originY,starRadius,true);
    else {
      const type=state.parent.art;
      hostAnchor={x:originX,y:originY};
      if (focusMix && !state.picked) pose={type,x:originX,y:originY,r:starRadius,bearing:-2.96,phase:.55};
      else if (!focusMix) paintGlobe(context,type,originX,originY,starRadius,camera,-2.96,.55);
    }
    for (const p of points) if (p!==tracked && p.depth>=0) drawPlanet(p);
    if (tracked) drawPlanet(tracked);
  }

  // The two barycentric ellipses share an eccentric anomaly. The camera and
  // initial mean anomaly here are chosen for display, independent of epoch.
  function drawBinary() {
    const at=space.binaryOrbit(state.days);
    const positions=[];
    const component=(id,t)=>rotatePoint(...at(id,t));
    const anchor=component(state.host);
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
      positions.push({...point(),id});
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
  function mapPosition({ra,dec,pc}) {
    const d=mapScale(pc);
    const x=d*Math.cos(dec)*Math.cos(ra);
    const z=d*Math.cos(dec)*Math.sin(ra);
    return {point:rotatePoint(x,d*Math.sin(dec),z),floor:rotatePoint(x,0,z)};
  }

  // All distances are projected in the same equatorial frame as the catalogue.
  // Tick length alone is a display quantity, independent of linear/asinh radius.
  function referenceDisk() {
    const outer=mapScale(10);
    context.save();
    moveToPlane();
    planeCircle(outer);
    const mist=context.createRadialGradient(0,0,0,0,0,unit*outer*1.1);
    mist.addColorStop(0,'#395e7a30');
    mist.addColorStop(.6,'#27426220');
    mist.addColorStop(1,'#748fa611');
    context.fillStyle=mist;
    context.fill();
    for (const pc of [1,2,5,10]) {
      planeCircle(mapScale(pc));
      const outside=pc===10;
      context.strokeStyle=outside?'#efd3a684':'#a8ccf64d';
      context.lineWidth=outside?1.15:.8;
      context.stroke();
    }
    context.restore();
    const gridAlpha=smooth(clamp(Math.abs(sinTilt)*3,0,1));
    if (!gridAlpha) return;
    context.save();
    context.globalAlpha*=gridAlpha;
    context.lineWidth=.8;
    context.beginPath();
    for (let i=0;i<120;i++) {
      const angle=i*tau/120;
      const x=Math.cos(angle),z=Math.sin(angle);
      const start=i%10===0 ? outer*.10 : outer-(i%5===0?7:3)/unit;
      const a=rotatePoint(x*start,0,z*start);
      const b=rotatePoint(x*outer,0,z*outer);
      context.moveTo(a.x,a.y);
      context.lineTo(b.x,b.y);
    }
    context.strokeStyle='#a2caff2b';
    context.stroke();
    context.restore();
  }

  function labelMap(positions) {
    // Keep the markers at the catalogue positions, including the unresolved α pair.
    const used=positions.map(p=>({x:p.x,y:p.y,w:p.r+8,h:p.r+8}));
    const margin=compact || minimal?6:Math.min(width*.34,346);
    const lower=height-(compact?63:56);
    const fits=box=>used.every(other=>Math.abs(box.x-other.x)>box.w+other.w ||
      Math.abs(box.y-other.y)>box.h+other.h);
    if (!compact && !minimal) used.push({x:width-45,y:height/2,w:52,h:134});
    const split=compact?43:62;
    const preferred={sun:[0,-48],alphaA:[-split,48],alphaB:[split,48],proxima:[split,-40],
      gj411:[-split-18,-6],barnard:[-split-17,-22],trappist1:[split+21,-24]};
    context.font=(compact?'13':'14')+'px Arial, sans-serif';
    for (const p of positions) {
      const host=hosts[p.id];
      const elem=markerNodes.get(p.id);
      const bright=p.id===state.host || p.id===state.hover;
      elem.classList.toggle('lit',bright);
      const distance=host.pc ? host.pc.toFixed(2)+' pc' : '原点';
      if (!elem.querySelector('small')) {
        const detail=document.createElement('small');
        detail.textContent=host.type+'  ·  '+distance;
        elem.firstElementChild.append(detail);
        elem.setAttribute('aria-label','进入'+host.name+'，'+distance);
      }
      if (minimal || p.x<4 || p.x>width-4 || p.y<4 || p.y>height-4) {
        placeMarker(p.id,p,p.r);
        continue;
      }
      const w=Math.max(context.measureText(host.short||host.name).width/2+9,compact?28:53);
      const h=compact?14:23;
      const offsets=[preferred[p.id]||[w+29,-9],[w+26,0],[-w-26,0],[0,-h-23],[0,h+23]];
      for (const dy of [-1,1,-2,2,-3,3]) {
        for (const dx of [1,-1,0]) offsets.push([dx*(w+20),dy*(2*h+4)]);
      }
      const choices=offsets.map(([dx,dy])=>({
        x:clamp(p.x+dx,margin+w,width-w-6),y:clamp(p.y+dy,h+12,lower-h),w,h
      }));
      const label=choices.find(fits) || choices[0];
      used.push(label);
      const dx=label.x-p.x,dy=label.y-p.y;
      const length=Math.hypot(dx,dy);
      if (length>p.r+5) {
        const start=(p.r+3)/length;
        const edge=Math.max(start,1-Math.min((w-4)/Math.abs(dx),(h-3)/Math.abs(dy)));
        context.strokeStyle=bright?'#ffd49cbc':'#b7d4ec70';
        context.beginPath();
        context.moveTo(p.x+dx*start,p.y+dy*start);
        context.lineTo(p.x+dx*edge,p.y+dy*edge);
        context.stroke();
      }
      placeMarker(p.id,p,p.r,dx,dy);
    }
    // Place the scale on a clear part of each projected ring.
    if (minimal || Math.abs(sinTilt)<.14) return;
    context.textAlign='center';
    context.textBaseline='middle';
    context.font='12px ui-monospace, monospace';
    for (const pc of compact?[10]:[10,5,2,1]) {
      const r=mapScale(pc);
      for (const angle of [-.5,-1.2,.65,1.2,2,-2.35,2.91]) {
        const {x,y}=project(r*Math.cos(angle),0,r*Math.sin(angle));
        const box={x,y,w:24,h:12};
        if (x<margin+26 || x>width-32 || y<60 || y>lower || !fits(box)) continue;
        used.push(box);
        context.fillStyle='#070c13ed';
        context.fillRect(x-22,y-9,44,18);
        context.fillStyle=pc===10?'#f0c98c':'#9fb6ce';
        context.fillText(pc+' pc',x,y);
        break;
      }
    }
  }

  function drawMap() {
    context.save();
    referenceDisk();
    const positions=mapTargets.map(target=>{
      const {id}=target;
      const {point,floor}=mapPosition(target);
      if (id===state.host) hostAnchor=point;
      const active=id===state.hover||id===state.host;
      const scale=(compact ? .78 : 1)*point.perspective*Math.sqrt(camera.zoom);
      const r=(id==='sun'?7:4.4)*(active?1.3:1)*scale;
      return {...point,floor,id,r,active};
    });
    for (const p of positions) {
      if (p.id==='sun') continue;
      const {floor}=p;
      context.beginPath();
      context.moveTo(floor.x,floor.y);
      context.lineTo(p.x,p.y);
      context.setLineDash([2,4]);
      context.strokeStyle=p.active?'#ffe3ad99':'#b6d9ff68';
      context.stroke();
      context.setLineDash([]);
      context.beginPath();
      context.ellipse(floor.x,floor.y,4,Math.max(1.3,Math.abs(sinTilt)*4),roll,0,tau);
      context.stroke();
    }
    labelMap(positions);
    for (const p of positions.sort((a,b)=>Number(a.active)-Number(b.active)||a.depth-b.depth)) {
      const {x,y,r}=p;
      const colour=lightTint(hosts[p.id].art);
      const bloom=context.createRadialGradient(x,y,0,x,y,r*8);
      bloom.addColorStop(0,'#fffef5');
      bloom.addColorStop(.055,'#fff5db');
      bloom.addColorStop(.12,'rgba('+colour+',.91)');
      bloom.addColorStop(.24,'rgba('+colour+',.32)');
      bloom.addColorStop(.5,'rgba('+colour+',.09)');
      bloom.addColorStop(1,'rgba('+colour+',0)');
      context.fillStyle=bloom;
      context.fillRect(x-r*8,y-r*8,r*16,r*16);
      context.save();
      context.translate(x,y);
      context.scale(1,.035);
      const glint=context.createLinearGradient(-r*7,0,r*7,0);
      glint.addColorStop(0,'rgba('+colour+',0)');
      glint.addColorStop(.5,'rgba('+colour+',.78)');
      glint.addColorStop(1,'rgba('+colour+',0)');
      context.fillStyle=glint;
      context.fillRect(-r*7,-r*2,r*14,r*4);
      context.restore();
      if (p.active) {
        context.beginPath();
        for (let i=0;i<4;i++) {
          const angle=i*tau/4;
          context.moveTo(x+(r+7)*Math.cos(angle-.43),y+(r+7)*Math.sin(angle-.43));
          context.arc(x,y,r+7,angle-.43,angle+.43);
        }
        context.strokeStyle='#ffe3afe0';
        context.stroke();
      }
    }
    context.restore();
  }
  function frameLens() {
    const moved=world.days!==state.days;
    if (moved) world=space.snapshot(state,hosts,systems,orbitScale);
    const cx=width*(compact ? .5 : blend(width<=1110 ? .285 :.341,.5,openMix));
    const cy=height*(compact ? .556 : .523);
    const ring=world.target.body.art==='saturn';
    const limit=Math.min(width*(compact ? .23 :.184),height*(compact ? .254 :.276))*(ring ? .5 :1);
    const fieldFocal=Math.min(width*.61,height*.86);
    const lightDistance=Math.hypot(...world.star.offset);
    const starFit=lightDistance*height*.125/world.star.radius;
    const focal=world.light ? Math.min(fieldFocal,Math.max(height*.49,starFit)) : fieldFocal;
    // Unknown radii only set the inspection camera distance. Their orbital
    // markers in the common-scale overview still have zero geometric radius.
    const radius=world.target.radius || Math.min(orbitScale.radial(world.target.body.a)*.001,1/unit);
    const distance=focal*radius/limit;
    lens={cx,cy,limit,focal,distance,radius,room:Math.min(cx*1.03,(cy-46)*1.36)};
    if (moved && companion.value!=='') {
      const other=world.companions[Number(companion.value)];
      const paired=space.pairView(other,distance/detailZoom,focal,limit*detailZoom,lens.room);
      if (aimTarget) aimTarget=paired;
      else Object.assign(detailCamera,paired);
    }
    if (initialAim) {
      initialAim=false;
      const defaultAzimuth=state.host==='sun' && !state.parent && !state.aligned ? .5 : 0;
      const defaultView=camera.azimuth===defaultAzimuth && camera.tilt===defaultTilt();
      let other=world.primary;
      if (!other && hosts[state.host].binary) other=world.companions[0];
      if (!other && world.target.star) other=world.companions.find(e=>e.body.a===hosts[state.host].anchor) || world.companions[0];
      // Respect an angle chosen by dragging or by using the ecliptic controls.
      if (other && defaultView) setCompanion(other,false);
    }
    const t=focusMix;
    const view={
      azimuth:camera.azimuth+t*deltaAngle(camera.azimuth,detailCamera.azimuth),
      tilt:blend(camera.tilt,detailCamera.tilt,t), roll:0, local:!!state.parent,
      fast:camera.fast || !!aimTarget || (state.playing && (!world.target.star || companion.value!=='')) ||
        (openMix>0 && openMix<1), dpr:ratio
    };
    drawSky(view,blend(width/2,cx,t),blend(height/2,cy,t),blend(Math.max(width,height)*.68,focal,t));
    lens.view=view;
  }

  function closeup() {
    if (!pose) return;
    const {view,limit,cx,cy,focal,radius}=lens;
    const t=focusMix;
    const x=blend(pose.x,cx,t), y=blend(pose.y,cy,t);
    // Interpolate angular magnification, not pixel radius. Small objects
    // start as their locator and resolve into discs at the same position.
    const startRadius=pose.r || radius*unit;
    const endRadius=limit*detailZoom;
    const growth=1+clamp(Math.log(endRadius/startRadius)/10,0,1);
    const progress=1-(1-t)**growth;
    const r=geometric(startRadius,endRadius,progress);
    const f=geometric(camera.distance*unit,focal,t);
    const distance=f*radius/r;
    const dx=(pose.x-originX)*(1-t), dy=(pose.y-originY)*(1-t);
    const points=space.project(world,view,f,distance,x,y,dx,dy);
    const labels=[];
    const chosen=companion.value===''?null:world.companions[Number(companion.value)];
    const targetDisc={x,y,r};
    const rightEdge=!compact && !byId('bodyPanel').hidden ? width*(width<=1110 ? .55 :.603) : width;
    for (const p of points) {
      const {entry,phase}=p;
      const selected=entry===world.target;
      if (selected) {
        p.r=r;
        if (state.inspecting && world.light) {
          const angle=Math.round(Math.acos(phase)*180/Math.PI);
          byId('phase').value=angle;
          byId('phaseReadout').textContent=angle+'°';
        }
      }
      const extent=p.r*(entry.star ? 6 : entry.body.art==='saturn' ? 2.4 : 1.1)+4;
      if (p.x+extent<0 || p.x-extent>width || p.y+extent<0 || p.y-extent>height) continue;
      const art=entry.body.art==='sun'?state.sunLayer:entry.body.art;
      const extra=!entry.star && !state.bodies.includes(entry.body) && entry.body!==state.parent;
      context.globalAlpha=selected ? 1 : (extra || state.aligned ? t : 1);
      if (p.r<1.5) {
        if (entry.body.moon && entry!==chosen && entry.parent!==world.target && entry.parent!==world.target.parent) continue;
        positionTick(p.x,p.y,entry.star);
      } else {
        const bearing=selected ? pose.bearing+t*deltaAngle(pose.bearing,p.bearing) : p.bearing;
        const surface=art==='saturn' ? space.saturnView(view) : view;
        const illumination=selected ? blend(pose.phase,phase,t) : phase;
        paintGlobe(context,art,p.x,p.y,p.r,surface,bearing,illumination,hosts[state.host].art);
      }
      if (!selected && t>.95 && p.x>0 && p.x<rightEdge && p.y>0 && p.y<height) labels.push(p);
    }
    context.globalAlpha=1;
    labelNeighbours(labels,chosen,targetDisc,rightEdge,points);
  }
  function labelNeighbours(labels,chosen,target,rightEdge,points) {
    const occupied=[target];
    context.save();
    context.font=(compact?11:13)+'px sans-serif';
    context.textBaseline='middle';
    context.textAlign='center';
    context.shadowColor='#000';
    context.shadowBlur=5;
    const priority=p=>p.entry===chosen?1e6:p.r;
    for (const p of labels.sort((a,b)=>priority(b)-priority(a))) {
      if (p.entry.body.moon && !world.companions.includes(p.entry)) continue;
      if (points.some(q=>q.depth<p.depth && Math.hypot(q.x-p.x,q.y-p.y)<q.r)) continue;
      const name=p.entry.body.short || p.entry.body.name;
      const w=context.measureText(name).width/2+6;
      const gap=Math.max(p.r,2)+14;
      const fits=([x,y])=>x>w && x<rightEdge-w && y>60 && y<height-16 &&
        occupied.every(b=>Math.hypot(Math.max(0,Math.abs(x-b.x)-w),Math.max(0,Math.abs(y-b.y)-10))>b.r);
      const where=[[p.x,p.y-gap],[p.x,p.y+gap],[p.x-gap-w,p.y],[p.x+gap+w,p.y]].find(fits);
      if (!where) continue;
      const [x,y]=where;
      context.fillStyle=p.entry===chosen?'#ffdcad':'#c6ccd2';
      context.fillText(name,x,y);
      occupied.push({x,y,r:w});
    }
    context.restore();
  }
  function redraw(timestamp) {
    frame=0;
    if (state.hidden || !canvas.clientWidth) return;
    if (width!==canvas.clientWidth || height!==canvas.clientHeight) resize();
    if (state.playing) {
      if (lastFrame!==null) state.days += (timestamp-lastFrame)*state.rate/1000;
      lastFrame=timestamp;
    } else lastFrame=null;
    const time='+'+state.days.toFixed(state.days>100?1:2)+' 天';
    if (state.inspecting || state.map || state.aligned) {
      const clock=byId(state.inspecting?'detailClock':'mapClock');
      const label=(state.playing?'Ⅱ ':'▶ ')+time;
      if (clock.textContent!==label) clock.textContent=label;
    }
    if (!state.map && !state.aligned) {
      if (state.days<state.start || state.days>state.start+state.span) {
        state.start=Math.floor(state.days/state.span)*state.span;
      }
      timeline.min=state.start;
      timeline.max=state.start+state.span;
      timeline.value=state.days;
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
    if (focusMix) frameLens();
    else drawSky();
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
    if (!byId('planeTools').hidden) {
      const label=state.parent && state.parent.id!=='earth'?'赤道面':'黄道面';
      const angle=Math.round(camera.tilt*180/Math.PI);
      const caption=angle===0?'斜视':label.slice(0,-1)+'侧视';
      const elevation='视角 '+angle+'°';
      if (byId('cameraHeight').textContent!==elevation) byId('cameraHeight').textContent=elevation;
      if (byId('planeAngle').textContent!==caption) {
        byId('planeAngle').textContent=caption;
        byId('planeAngle').title=angle===0?'恢复斜视':'沿'+label+'侧视';
      }
      const vertical=Math.abs(angle)===90?'斜视':'俯视';
      if (byId('lookDown').textContent!==vertical) byId('lookDown').textContent=vertical;
    }
    const readout=byId('zoomReadout');
    const magnification=focusMix>0 ? '靠近' : camera.zoom.toFixed(camera.zoom<10?1:0)+'×';
    if (readout.textContent!==magnification) readout.textContent=magnification;
    if (destination && !focusMix && Math.abs(Math.log(camera.zoom/zoomTarget))<.05) {
      const next=destination;
      destination=null;
      navigate(next,true);
      return;
    }
    if (state.playing || inertia.moving || slideX || slideY || detailZoom!==detailTarget || aimTarget || (openMix>0 && openMix<1) || tiltTarget!==null || camera.zoom!==zoomTarget || (followAmount>0 && followAmount<1)
        || focusTime!==focusTarget) schedule();
    else lastMotion=0;
  }
  function fade() {
    if (!reducedMotion.matches) {
      canvas.animate([{opacity:.72},{opacity:1}],{duration:260});
      overlay.animate([{opacity:0},{opacity:1}],{duration:310});
    }
  }
  function rebuild(previousView) {
    state.hover = null;
    markerNodes.clear();
    overlay.replaceChildren();
    if (state.map) {
      mapTargets = Object.entries(hosts).map(([id,h])=>{
        marker(id,'进入'+h.name,h.short || h.name);
        return {id,pc:h.pc,ra:h.ra*Math.PI/180,dec:h.dec*Math.PI/180};
      });
    } else if (hosts[state.host].binary) {
      for (const id of ['alphaA','alphaB']) marker(id,'选择'+hosts[id].name,hosts[id].short);
    } else {
      for(const planet of state.bodies) {
        marker(planet.id,'查看'+planet.name,planet.short);
      }
    }
    reset();
    const saved=viewpoints.get(viewKey());
    if (saved) {
      Object.assign(camera,saved);
      const scale=window.solarAtlas.scaleFor(state,hosts[state.host]);
      camera.zoom=zoomTarget=Math.min(saved.zoom,window.atlasMotion.zoomLimit(state,scale));
    }
    if (previousView && !saved) Object.assign(camera,previousView);
    if (previousView) fade();
  }

  const pointers = new Map();
  function separation() {
    const [a,b]=Array.from(pointers.values());
    return Math.hypot(a.x-b.x,a.y-b.y);
  }
  let dragged=false;
  const isScene=target=>target===canvas || target===focusStar || !!target.closest('.marker');
  const samplePointer=event=>({x:event.clientX,y:event.clientY,time:event.timeStamp});
  viewport.addEventListener('pointerdown',event=>{
    if (event.button!==0 || !isScene(event.target)) return;
    inertia.stop();
    const handle=event.target.closest('button') || canvas;
    handle.setPointerCapture(event.pointerId);
    dragged=pointers.size>0;
    pointers.set(event.pointerId,samplePointer(event));
    viewport.classList.add('turning');
  });
  viewport.addEventListener('pointermove',event=>{
    const previous=pointers.get(event.pointerId);
    if (!previous) return;
    const dx=event.clientX-previous.x,dy=event.clientY-previous.y;
    if (!dragged && Math.hypot(dx,dy)<3) return;
    dragged=true;
    const before=pointers.size===2 ? separation() : 0;
    pointers.set(event.pointerId,samplePointer(event));
    if (before>1) zoom(separation()/before);
    else if (pointers.size===1) {
      if (!reducedMotion.matches) inertia.sample(dx,dy,event.timeStamp,previous.time);
      rotate(dx,dy);
    }
  });
  viewport.addEventListener('click',event=>{
    if (dragged && event.detail && isScene(event.target)) event.stopPropagation();
  },true);
  function endDrag(event) {
    if (!pointers.delete(event.pointerId)) return;
    if (!pointers.size) viewport.classList.remove('turning');
    if (event.type==='pointerup' && dragged && !pointers.size && !reducedMotion.matches) {
      inertia.release(event.timeStamp);
    } else inertia.stop();
    schedule();
  }
  for (const event of ['pointerup','pointercancel','lostpointercapture']) viewport.addEventListener(event,endDrag);
  window.addEventListener('blur',inertia.stop);
  reducedMotion.addEventListener('change',inertia.stop);
  function wheel(event) {
    if (event.ctrlKey && !isScene(event.target)) return;
    if (!event.deltaY || Math.abs(event.deltaX)>Math.abs(event.deltaY)) return;
    event.preventDefault();
    const multiplier=event.deltaMode===1?28:event.deltaMode===2?height:1;
    const pixels=clamp(event.deltaY*multiplier,-240,240);
    const rate=state.linear && !state.map ? .0035 : .00265;
    zoom(Math.exp(-pixels*rate));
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
      '+':()=>zoom(1.2),'=':()=>zoom(1.2),'-':()=>zoom(1/1.2),'0':()=>state.inspecting?navigate('back'):reset()
    };
    if (keys[event.key]) {event.preventDefault();inertia.stop();keys[event.key]();}
  };
  byId('home').onclick=reset;
  byId('axis').onclick=byId('lookDown').onclick=()=>{
    inertia.stop();
    tiltTarget=Math.abs(camera.tilt)>1.56 ? defaultTilt() : Math.PI/2;
    schedule();
  };
  byId('planeAngle').onclick=()=>{
    inertia.stop();
    tiltTarget=Math.abs(camera.tilt)<.01 ? defaultTilt() : 0;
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
  return {rebuild,schedule,reset,follow,focus,crossfade,releaseLock,fade,angles,setPhase,rememberView};
};
