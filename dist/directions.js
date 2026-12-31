'use strict';
// Catalogue directions at infinity. The neighbourhood map's compressed
// radii would give the wrong bearings when observed from another system.
window.atlasDirections = (() => {
  const rad=Math.PI/180;
  const eps=23.43928*rad; // inverse of JPL Approximate Positions, step 6
  const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi));

  function position({ra,dec,pc}) {
    const r=pc*Math.cos(dec*rad), y=r*Math.sin(ra*rad), z=pc*Math.sin(dec*rad);
    // Scene axes [ecliptic X, north, ecliptic Y].
    return [r*Math.cos(ra*rad), z*Math.cos(eps)-y*Math.sin(eps), y*Math.cos(eps)+z*Math.sin(eps)];
  }

  function neighbours(host,hosts) {
    const origin=position(hosts[host]);
    const targets=[];
    for (const [id,h] of Object.entries(hosts)) {
      // The two components share one orbital view. Use A for the joint marker.
      if (h.voyage || id===host || id==='alphaB' || (host==='alphaB' && id==='alphaA')) continue;
      const vector=position(h).map((x,i)=>x-origin[i]);
      const pc=Math.hypot(...vector);
      if (!(pc>0 && Number.isFinite(pc))) continue;
      targets.push({id,pc,vector,name:id==='alphaA'?'半人马座 α A/B':h.name});
    }
    return targets.sort((a,b)=>a.pc-b.pc);
  }

  // Same view axes, optical centre and focal length as scene.drawSky.
  // A ray behind the eye has a bearing but no forward image.
  function project([x,y,z],{azimuth,tilt},width,height,focal) {
    const across=x*Math.cos(azimuth)-z*Math.sin(azimuth);
    const along=x*Math.sin(azimuth)+z*Math.cos(azimuth);
    const down=along*Math.sin(tilt)-y*Math.cos(tilt);
    const depth=-along*Math.cos(tilt)-y*Math.sin(tilt);
    const angle=Math.atan2(down,across);
    if (depth<=0) return {angle,behind:true};
    const k=focal/depth;
    return {angle,behind:false,x:width/2+across*k,y:height/2+down*k};
  }

  // Move labels only. A point inside the view stays at the catalogue pixel.
  // When outside it, a chevron on the margin indicates the direction to turn.
  function layout(targets,{width,height,view,host,compact,center,unit,card,focal}) {
    const small=compact || width<1080;
    const left=compact?8:Math.min(width*.345,345)+12;
    const right=width-(compact?8:Math.max(94,Math.min(width*.32,344)*card));
    const top=compact?(host==='sun'?86:45):(host==='sun' && width<=1090?118:85);
    const bottom=height-(compact?(host==='sun'?80:57):70);
    const used=[];
    const output=[];
    // Reserve the footprint of the compact system, including planet names.
    const rx=unit*(host.startsWith('alpha')?1.12:1)+17;
    const ry=rx*(.19+.89*Math.abs(Math.sin(view.tilt)))+22;
    const projected=targets.map(t=>({...t,...project(t.vector,view,width,height,focal)}));
    for (const p of projected) {
      p.inside=!p.behind && p.x>left && p.x<right && p.y>top && p.y<bottom;
      if (p.inside) used.push({x:p.x,y:p.y,w:7,h:7});
    }
    for (const p of projected) {
      const w=small ? (p.id==='trappist1'?52:44) : (p.id==='alphaA'?62:58);
      const h=small?15:22;
      const L=left+w,R=right-w,T=top+h,B=bottom-h;
      const dx=Math.cos(p.angle),dy=Math.sin(p.angle);
      const t=Math.min((R-L)/2/Math.abs(dx),(B-T)/2/Math.abs(dy));
      const ax=p.inside?p.x:(L+R)/2+t*dx;
      const ay=p.inside?p.y:(T+B)/2+t*dy;
      const positions=p.inside?[[w+18,0],[-w-18,0],[0,-h-21],[0,h+21]]:[[0,0]];
      for (let j=1;j<=4;j++) {
        for (const sign of [-1,1]) {
          positions.push([sign*j*(w*2+5),0]);
          for (const ix of [0,1,-1]) positions.push([ix*(w+17),sign*j*(2*h+4)]);
        }
      }
      // Corners and the remaining edge slots are fallbacks on a narrow phone.
      for (let x=L;x<=R;x+=2*w+4) positions.push([x-ax,T-ay],[x-ax,B-ay]);
      let box,score=Infinity;
      for (const [ox,oy] of positions) {
        const x=clamp(ax+ox,L,R),y=clamp(ay+oy,T,B);
        if (used.some(q=>Math.abs(x-q.x)<w+q.w+2 && Math.abs(y-q.y)<h+q.h+2)) continue;
        const inOrbit=(Math.max(0,Math.abs(x-center.x)-w)/rx)**2+
          (Math.max(0,Math.abs(y-center.y)-h)/ry)**2;
        const cost=Math.hypot(x-ax,y-ay)+Math.max(0,1-inOrbit)*230;
        if (cost<score) {box={x,y,w,h};score=cost;}
      }
      if (box) used.push(box);
      output.push({...p,box});
    }
    return output;
  }

  function create(viewport,hosts,enter) {
    const layer=document.createElement('div');
    layer.id='skyDirections';
    layer.setAttribute('role','group');
    layer.setAttribute('aria-label','从当前恒星系看邻星方向，选择名称进入该系统');
    layer.hidden=true;
    viewport.querySelector('#markers').before(layer);
    let current,targets;
    const buttons=new Map();
    function rebuild(host) {
      current=host;
      targets=neighbours(host,hosts);
      layer.replaceChildren();
      buttons.clear();
      for (const t of targets) {
        const button=document.createElement('button');
        const arrow=document.createElement('i');
        const name=document.createElement('span');
        const distance=document.createElement('small');
        button.type='button';
        button.dataset.destination=t.id;
        arrow.setAttribute('aria-hidden','true');
        button.append(arrow,name,distance);
        button.onclick=()=>enter(t.id);
        layer.append(button);
        buttons.set(t.id,{button,name,arrow,distance});
      }
    }
    const hide=()=>{layer.hidden=true;};
    function draw(ctx,options) {
      const {host,opacity,width,height,minimal}=options;
      if (current!==host) rebuild(host);
      layer.hidden=minimal;
      layer.style.opacity=opacity;
      layer.inert=opacity<.3;
      ctx.save();
      ctx.globalAlpha=opacity;
      ctx.lineWidth=.85;
      for (const p of layout(targets,options)) {
        const {button,arrow,name,distance}=buttons.get(p.id);
        const {box,x,y,pc,behind,inside}=p;
        if (inside || (minimal && !behind && x>=0 && x<=width && y>=0 && y<=height)) {
          const halo=ctx.createRadialGradient(x,y,0,x,y,16);
          halo.addColorStop(0,'#fff');
          halo.addColorStop(.12,'#daedff');
          halo.addColorStop(.28,'#84c8ff55');
          halo.addColorStop(1,'#6caff000');
          ctx.fillStyle=halo;
          ctx.fillRect(x-16,y-16,32,32);
          ctx.beginPath();
          ctx.arc(x,y,6,0,2*Math.PI);
          ctx.strokeStyle='#a4d8ff88';
          if (!minimal) ctx.stroke();
        }
        button.hidden=!box;
        if (!box || minimal) continue;
        if (inside) {
          const dx=box.x-x,dy=box.y-y;
          const start=8/Math.hypot(dx,dy);
          const end=1-Math.min((box.w-4)/Math.abs(dx),(box.h-2)/Math.abs(dy));
          ctx.strokeStyle='#acd9ff88';
          ctx.beginPath();
          ctx.moveTo(x+dx*start,y+dy*start);
          ctx.lineTo(x+dx*end,y+dy*end);
          ctx.stroke();
        }
        button.style.transform='translate('+box.x+'px,'+box.y+'px) translate(-50%,-50%)';
        button.classList.toggle('rear',behind);
        arrow.hidden=inside;
        arrow.style.transform='rotate('+p.angle+'rad)';
        const short=width<1080 && p.id==='alphaA'?'α Cen AB':p.name;
        const label=pc.toFixed(2)+' pc';
        if (name.textContent!==short) name.textContent=short;
        const note=(behind?'背向 · ':'')+label;
        if (distance.textContent!==note) distance.textContent=note;
        const title='进入'+p.name+' · 相距 '+label+(behind?' · 镜头后方':inside?'':' · 视野边缘方向');
        if (button.title!==title) {
          button.title=title;
          button.setAttribute('aria-label',title);
        }
      }
      ctx.restore();
    }
    return {draw,hide};
  }
  return {create,position,neighbours,project,layout};
})();
