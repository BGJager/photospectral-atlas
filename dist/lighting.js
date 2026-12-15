// Orthographic ray/sphere intersection in each body's local image plane.
// Body centres and apparent angular sizes come from the perspective camera.
'use strict';
window.spheres = (() => {
  const tau = Math.PI * 2;
  const materials = new Map();
  const aliases = {alphaA:'sun',alphaB:'k',barnard:'m',gj411:'m'};
  const offsets = {earth:-1.1,jupiter:-1.17,alphaA:2.3,alphaB:-1.8,barnard:-1.69,gj411:3.15};
  const lights = {halpha:'255,105,43',euv:'255,97,28',sun:'255,211,139',k:'255,173,97',m:'255,117,63',late:'255,87,45'};
  // Polar / equatorial axis ratios from the eight NASA model meshes.
  const flattening={earth:.996647,mars:.994111,jupiter:.935126,saturn:.902038,
    uranus:.977073,neptune:.982919};
  const atmospheres = {
    earth:[60,149,255],venus:[255,203,110],mars:[220,103,52],
    neptune:[55,132,255],uranus:[134,224,255],jupiter:[230,199,164],
    saturn:[248,219,150], 'trappist1-e':[108,176,231]
  };

  // Neutral, low-contrast relief for bodies without an observational map.
  function illustrativeSurface(tint) {
    const width=512, height=256;
    const data=new Uint8ClampedArray(width*height*4);
    for (let j=0;j<height;j++) {
      const lat=Math.PI*(.5-j/height);
      for (let i=0;i<width;i++) {
        const angle=tau*i/width;
        const x=Math.cos(lat)*Math.cos(angle);
        const z=Math.cos(lat)*Math.sin(angle);
        const y=Math.sin(lat);
        let signal=1;
        for (const frequency of [6,16,38,89,190]) {
          signal+=.074*Math.sin(frequency*x+3*Math.sin(frequency*y))*Math.cos(frequency*z-2*y);
        }
        const index=(j*width+i)*4;
        for (let c=0;c<3;c++) data[index+c]=tint[c]*signal;
        data[index+3]=255;
      }
    }
    return {width,height,data};
  }

  function material(key, redraw) {
    const tint=window.atlasAssets[key]?.tint;
    if (tint && !materials.has(key)) materials.set(key,{levels:[illustrativeSurface(tint)]});
    if (!materials.has(key)) {
      const entry = {waiting:new Set()};
      materials.set(key,entry);
      const img = new Image();
      img.onload = () => {
        const source = document.createElement('canvas');
        source.width=img.width;
        source.height=img.width/2;
        const ctx=source.getContext('2d');
        ctx.drawImage(img,0,0,source.width,source.height);
        // Pre-filter the maps so distant globes stay stable while the camera moves.
        entry.levels=[];
        ctx.imageSmoothingQuality='high';
        for (let w=img.width;w>=64;w/=2) {
          if (w<img.width) ctx.drawImage(img,0,0,w,w/2);
          entry.levels.push(ctx.getImageData(0,0,w,w/2));
        }
        for (const fn of entry.waiting) fn();
        entry.waiting.clear();
      };
      img.onerror = () => {
        entry.failed=true;
        entry.waiting.clear();
        console.warn('Unable to load globe material',key);
      };
      img.src=window.ATLAS_MAPS?.[key] || 'materials/'+(window.atlasAssets[key]?.file || key+'.webp');
    }
    const entry=materials.get(key);
    if (!entry.levels && !entry.failed) entry.waiting.add(redraw);
    return entry.levels;
  }

  // Each corona filament is anchored at a fixed stellar latitude and longitude.
  const filaments = Array.from({length:1150},(_,i)=>{
    const y = 1-(2*i+1)/1150;
    const phi=i*2.39996323;
    const length=Math.sqrt(1-y*y);
    const irregular=.5+.5*Math.sin(13*phi+y*26)*Math.cos(phi*7-y*11);
    return {y,x:length*Math.cos(phi),z:length*Math.sin(phi),size:.03+.24*irregular**3};
  });
  // Zooming does not change the projected longitudes. Cache the radial glow
  // separately from the rotating filaments so each frame composites two layers.
  const glows=new Map();
  function glow(key) {
    if (glows.has(key)) return glows.get(key);
    const disk=document.createElement('canvas');
    disk.width=disk.height=640;
    const ctx=disk.getContext('2d');
    const colour=lights[key];
    const gradient=ctx.createRadialGradient(320,320,0,320,320,320);
    for(const [d,alpha] of [[0,.9],[.975,.86],[1,.82],[1.045,.52],[1.15,.3],[1.44,.14],[2.05,.066],[3.6,.021],[6.5,0]]) {
      gradient.addColorStop(d/6.5,'rgba('+colour+','+alpha+')');
    }
    ctx.fillStyle=gradient;
    ctx.fillRect(0,0,640,640);
    glows.set(key,disk);
    return disk;
  }

  function corona(target,key,r,azimuth,tilt,roll,frame) {
    target.drawImage(glow(key),-6.5*r,-6.5*r,13*r,13*r);
    if (r<=17) return;
    const signature=[azimuth,tilt,roll].join('|');
    if (frame.coronaView!==signature) {
      frame.coronaView=signature;
      if (!frame.arcs) {
        frame.arcs=document.createElement('canvas');
        frame.arcs.width=frame.arcs.height=640;
      }
      const colour=lights[key];
      const ctx=frame.arcs.getContext('2d');
      ctx.clearRect(0,0,640,640);
      ctx.save();
      ctx.translate(320,320);
      ctx.rotate(roll);
      ctx.scale(250,250);
      const ca=Math.cos(azimuth), sa=Math.sin(azimuth), ct=Math.cos(tilt), st=Math.sin(tilt);
      ctx.lineCap='round';
      for (const tip of filaments) {
        const z=tip.x*sa+tip.z*ca;
        const depth=z*ct+tip.y*st;
        if (Math.abs(depth)>.48) continue;
        const x=tip.x*ca-tip.z*sa;
        const y=z*st-tip.y*ct;
        const h=tip.size;
        ctx.strokeStyle='rgba('+colour+','+(.15*(1-Math.abs(depth)*2))+')';
        ctx.lineWidth=.004+Math.abs(tip.y)*.012;
        ctx.beginPath();
        ctx.moveTo(x*.975,y*.975);
        ctx.quadraticCurveTo(x*(1+h)-.038*y,y*(1+h)+.038*x,x-.071*y,y+.071*x);
        ctx.stroke();
      }
      ctx.restore();
    }
    const edge=1.28*r;
    target.drawImage(frame.arcs,-edge,-edge,edge*2,edge*2);
  }

  // One tilted plane for both the rings and their shadow. Intersecting it in
  // camera coordinates also handles occlusion in front of and behind Saturn.
  function ringOpacity(distance) {
    if (distance<1.22 || distance>2.3) return 0;
    if (distance>1.94 && distance<2.025) return .09;
    const lines=.08*Math.sin(distance*231)+.055*Math.sin(distance*95);
    if (distance<1.53) return .23+lines;
    if (distance>2.025) return .59+lines;
    return .83+lines;
  }
  // The NSO/GONG Carrington grid samples sin(latitude), with south at row 0.
  // Interpolate intensity across the meridian, never across a masked polar bin.
  let gong;
  function gongMap() {
    if (!gong) {
      const packed=atob(window.gongIntensity);
      gong=new Uint16Array(720*360);
      for (let i=0;i<gong.length;i++) {
        gong[i]=packed.charCodeAt(2*i)+256*packed.charCodeAt(2*i+1);
      }
    }
    return gong;
  }
  function haIntensity(data,fraction,north) {
    const x=fraction*720-.5;
    const y=Math.max(0,Math.min(359,(north+1)*180-.5));
    const left=Math.floor(x), low=Math.floor(y);
    const x0=(left+720)%720, x1=(left+1)%720;
    const j0=low*720, j1=Math.min(359,low+1)*720;
    const a=data[j0+x0], b=data[j0+x1], c=data[j1+x0], d=data[j1+x1];
    if (!a || !b || !c || !d) return data[Math.round(y)*720+(Math.round(x)%720)];
    const first=a+(b-a)*(x-left);
    return first+(c+(d-c)*(x-left)-first)*(y-low);
  }
  function drawHydrogen(pixels,idx,value,mu) {
    if (!value) {
      pixels[idx]=59;
      pixels[idx+1]=59;
      pixels[idx+2]=62;
      return;
    }
    // Display stretch around the quiet Sun. The map was limb-corrected at
    // source. This gentle edge falloff only conveys the shape of the sphere.
    const v=Math.asinh((value-14980)/310);
    const limb=.73+.27*Math.sqrt(mu);
    pixels[idx]=Math.max(28,Math.min(255,240+52*v))*limb;
    pixels[idx+1]=Math.max(6,99+57*v+11*Math.max(0,v)**2)*limb;
    pixels[idx+2]=Math.max(3,33+21*v+23*Math.max(0,v)**2)*limb;
  }

  function shade(buffer, map, view, star, ring, atmosphere, extent) {
    const n=buffer.width, pixels=buffer.data;
    const {azimuth,tilt,roll,bearing,phase,host}=view;
    const cr=Math.cos(roll),sr=Math.sin(roll),st=Math.sin(tilt),ct=Math.cos(tilt);
    const transverse=Math.sqrt(Math.max(0,1-phase*phase));
    const lx=Math.cos(bearing)*transverse, ly=Math.sin(bearing)*transverse;
    const scale=n/(2*extent);
    const warm=host==='late' ? .22 : host==='m' ? .15 : host==='k' ? .06 : 0;
    const sine=Math.sin(azimuth),cosine=Math.cos(azimuth);
    const q=flattening[view.key] || 1;
    const k=1/(q*q)-1;
    const A=1+k*st*st;
    const ringSun=ly*(-ct*cr)+lx*(ct*sr)+phase*st;
    const width=map?.width || 0, height=map?.height || 0;
    const surface=map?.data;
    const measured=view.key==='halpha' ? gongMap() : null;
    for (let row=0;row<n;row++) {
      const y=(row+.5-n/2)/scale;
      for (let col=0;col<n;col++) {
        const x=(col+.5-n/2)/scale;
        const d2=x*x+y*y;
        if (d2>1.08 && !ring) continue;
        const u=x*cr+y*sr, v=y*cr-x*sr;
        const idx=4*(row*n+col);
        // Solve |p|² + k (p · polarAxis)² = 1 along the viewing ray.
        const B=-k*v*ct*st;
        const discriminant=A*(1-d2)-k*v*v*ct*ct;
        const nz=(Math.sqrt(Math.max(0,discriminant))-B)/A;
        const edgeDistance=discriminant/A;
        const planarLight=x*lx+y*ly;
        let red=0,green=0,blue=0,alpha=0;
        if (edgeDistance>=0) {
          // Invert the scene's roll and tilt. A wrap in longitude reveals the
          // opposite hemisphere, and the poles are continuous under rotation.
          const north=nz*st-v*ct, z=v*st+nz*ct;
          const longitude=Math.atan2(z*cosine-u*sine,u*cosine+z*sine);
          alpha=Math.min(1,edgeDistance*.5*scale+.35);
          if (measured) {
            const value=haIntensity(measured,(.75-longitude/tau)%1,north);
            drawHydrogen(pixels,idx,value,nz);
            pixels[idx+3]=alpha*255;
            continue;
          }
          const latitude=Math.asin(Math.min(1,Math.max(-1,north/q)));
          const tx=Math.floor(((.75-longitude/tau)%1)*width);
          const ty=Math.min(height-1,Math.floor((.5-latitude/Math.PI)*height));
          const i=4*(ty*width+tx);
          red=surface ? surface[i] : star ? 255 : 162;
          green=surface ? surface[i+1] : star ? 160 : 148;
          blue=surface ? surface[i+2] : star ? 74 : 137;
          if (star && view.key!=='euv') {
            const limb=.72+.34*nz;
            const edge=Math.pow(1-nz,5);
            red=red*limb+12+65*edge;
            green=green*limb+7+69*edge;
            blue=blue*limb+4+46*edge;
          } else if (!star) {
            const normalLength=Math.sqrt(1+k*(1+k)*north*north);
            const pointLight=planarLight+nz*phase;
            const dot=(pointLight+k*north*ringSun)/normalLength;
            let light=.018+.012*nz+1.16*Math.sqrt(Math.max(0,dot));
            if (ring && Math.abs(ringSun)>.001) {
              const t=-north/ringSun;
              if (t>0) light*=1-.82*ringOpacity(Math.sqrt(Math.max(0,d2+nz*nz+2*t*pointLight+t*t)));
            }
            const haze=Math.pow(1-(nz+k*st*north)/normalLength,3)*Math.min(1,Math.max(0,dot+.13)*2.6);
            red=red*light*(1+warm*.35)+haze*(atmosphere?.[0] || 31);
            green=green*light*(1-warm*.46)+haze*(atmosphere?.[1] || 26);
            blue=blue*light*(1-warm)+haze*(atmosphere?.[2] || 23);
          }
        } else if (atmosphere && edgeDistance>-.08 && planarLight>0) {
          [red,green,blue]=atmosphere;
          alpha=.53*Math.exp(75*edgeDistance)*planarLight;
        }
        if (ring && Math.abs(st)>.002) {
          const rz=v*ct/st;
          const radius=Math.sqrt(d2+rz*rz);
          const density=ringOpacity(radius);
          if (density && (edgeDistance<0 || rz>nz)) {
            const along=planarLight+rz*phase;
            const shadowed=along<0 && radius*radius-along*along<1;
            const strength=shadowed ? .085 : .75+.28*Math.abs(ringSun);
            const remaining=alpha*(1-density);
            alpha=remaining+density;
            red=(red*remaining+213*strength*density)/alpha;
            green=(green*remaining+188*strength*density)/alpha;
            blue=(blue*remaining+152*strength*density)/alpha;
          }
        }
        pixels[idx]=red;
        pixels[idx+1]=green;
        pixels[idx+2]=blue;
        pixels[idx+3]=alpha*255;
      }
    }
  }

  function clampResolution(ideal) {
    if (ideal<=48) return 48;
    if (ideal<=96) return 96;
    if (ideal<=192) return 192;
    return 320;
  }

  function painter(redraw) {
    const frames=new Map();
    return function draw(ctx,type,x,y,r,camera,bearing=0,phase=1,host='sun') {
      const key=aliases[type] || type;
      const star=Boolean(lights[key]);
      const ring=key==='saturn';
      const extent=ring?2.33:1.045;
      const azimuth=camera.azimuth+(offsets[type]||0);
      const tilt=camera.tilt+(ring && !camera.local ? .36 : 0);
      const roll=(camera.roll||0)+(ring && !camera.local ? -.25 : 0);
      const ideal=2*r*extent*(camera.dpr||1)*1.28;
      const size=camera.fast ? clampResolution(ideal) : Math.min(780,Math.max(38,2*Math.ceil(ideal/2)));
      const levels=key==='halpha' ? null : material(key,redraw);
      const map=levels?.find(level=>level.width<=size*3/extent) || levels?.at(-1);
      const signature=[size,!!map,azimuth,tilt,roll,bearing,phase,host].join('|');
      if (!frames.has(type)) frames.set(type,{canvas:document.createElement('canvas')});
      const frame=frames.get(type);
      if (frame.signature!==signature) {
        frame.signature=signature;
        if (size!==frame.canvas.width || !frame.buffer) {
          frame.canvas.width=frame.canvas.height=size;
          frame.ctx=frame.canvas.getContext('2d');
          frame.buffer=frame.ctx.createImageData(size,size);
        } else frame.buffer.data.fill(0);
        shade(frame.buffer,map,{key,azimuth,tilt,roll,bearing,phase,host},star,ring,atmospheres[key],extent);
        frame.ctx.putImageData(frame.buffer,0,0);
      }
      ctx.save();
      ctx.translate(x,y);
      if (key==='halpha') {
        const glow=ctx.createRadialGradient(0,0,r*.96,0,0,2.75*r);
        glow.addColorStop(0,'#ff713e60');
        glow.addColorStop(.12,'#ff542327');
        glow.addColorStop(.42,'#ff421410');
        glow.addColorStop(1,'#fa381300');
        ctx.fillStyle=glow;
        ctx.fillRect(-3*r,-3*r,r*6,r*6);
      } else if (star && key!=='euv') corona(ctx,key,r,azimuth,tilt,roll,frame);
      const edge=r*extent;
      ctx.drawImage(frame.canvas,-edge,-edge,2*edge,2*edge);
      ctx.restore();
    };
  }

  function inspect(canvas, type, host, slider, handle=canvas) {
    const camera={azimuth:0,tilt:.22,dpr:1};
    const context=canvas.getContext('2d');
    const center=canvas.width/2;
    canvas.classList.toggle('photosphere',!slider);
    const paint=painter(schedule);
    let request=0, pointer=null, moved=false;
    function draw() {
      request=0;
      if (!canvas.isConnected || handle.onpointerdown!==start) return;
      const angle=slider?Number(slider.value):0;
      if (slider) document.getElementById('phaseReadout').textContent=angle+'°';
      camera.fast=!!pointer;
      const radius=type==='saturn' ? .415 : slider ? .84 : .68;
      context.clearRect(0,0,canvas.width,canvas.height);
      paint(context,type,center,center,radius*center,camera,-2.96,Math.cos(angle*Math.PI/180),host);
    }
    function schedule() {
      if (!request) request=requestAnimationFrame(draw);
    }
    function start(event) {
      if (event.button!==0) return;
      moved=false;
      pointer={x:event.clientX,y:event.clientY,id:event.pointerId,az:camera.azimuth,tilt:camera.tilt};
      handle.setPointerCapture(event.pointerId);
    }
    handle.onpointerdown=start;
    handle.onpointermove=event=>{
      if (!pointer || event.pointerId!==pointer.id) return;
      const dx=event.clientX-pointer.x,dy=event.clientY-pointer.y;
      if (!moved && Math.hypot(dx,dy)<3) return;
      moved=true;
      camera.azimuth=pointer.az-dx*5/handle.clientWidth;
      camera.tilt=Math.min(1.57,Math.max(-1.57,pointer.tilt+dy*4/handle.clientWidth));
      schedule();
    };
    handle.onlostpointercapture=()=>{ pointer=null; schedule(); };
    handle.onkeydown=event=>{
      const axis={ArrowLeft:[-.15,0],ArrowRight:[.15,0],ArrowUp:[0,-.12],ArrowDown:[0,.12]}[event.key];
      if (!axis) return;
      event.preventDefault();
      camera.azimuth-=axis[0];
      camera.tilt+=axis[1];
      schedule();
    };
    if (slider) slider.oninput=schedule;
    schedule();
    return ()=>moved;
  }
  return {painter,inspect};
})();
