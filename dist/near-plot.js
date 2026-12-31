'use strict';
// Real catalogue positions are immutable. Move only the label and camera.
window.createNeighbourRenderer=function(){
  const N=window.NearbyIndex;
  const $=s=>document.getElementById(s);
  const sprites=new Map(), cache=new Map(), tau=Math.PI*2;
  let shapes=[],labels=[],scenePoints=new Map(),activeId=null,skyWidth=0,skyHeight=0;
  let moving=false;
  const priority=new Map(N.priority.map((s,i)=>[s,i]));
  for(const m of N.objects.values()){
    const c=N.position(m.id);
    const vector=[Math.cos(c.dec)*Math.cos(c.ra),Math.sin(c.dec),Math.cos(c.dec)*Math.sin(c.ra)];
    cache.set(m.id,{...c,v:vector,object:m,s:N.systems.get(m.sid),hue:N.color(m)});
  }
  function sprite(hue){
    if(!sprites.has(hue)){
      const node=document.createElement('canvas');
      node.width=node.height=54;
      const pen=node.getContext('2d'),g=pen.createRadialGradient(27,27,0,27,27,27);
      for(const [t,v] of [[0,'#fffef6'],[.055,'#fff9e4'],[.12,hue],[.2,hue+'92'],[.4,hue+'2c'],[1,hue+'00']])g.addColorStop(t,v);
      pen.fillStyle=g;pen.fillRect(0,0,54,54);sprites.set(hue,node);
    }
    return sprites.get(hue);
  }
  const widthCache=new Map();
  function measure(ctx,t){
    const key=ctx.font+t;
    if(!widthCache.has(key))widthCache.set(key,ctx.measureText(t).width);
    return widthCache.get(key);
  }
  function draw(env,view){
    const {ctx:c,width:W,height:H,compact,zoom,linear,minimal,current,point,scale,tilt,fast}=env;
    const {visible,focus,hover}=view;
    const flight=env.lens?.progress||0,inside=flight>.55;
    const remote=view.remote;
    const heading=view.solar?view.sight:null;
    skyWidth=W;skyHeight=H;moving=fast;
    const currentId=inside?null:N.hostsById[current],currentSystem=inside?null:N.objects.get(currentId).sid;
    const highlight=hover||focus||heading;
    activeId=highlight;
    const chosen=N.objects.get(highlight);
    const positions=[],primary=new Map();
    shapes=[];labels=[];scenePoints=new Map();
    const left=compact||minimal||!view.drawer?0:Math.max(Math.min(W*.345,345)+6,
      Math.min(34,Math.max(16,W*.022))+(W<=1140?284:Math.max(286,Math.min(346,W*.234)))+6);
    const usable=W-left;
    const bottom=H-(remote?(compact?146:118):view.solar?(compact?(H<330?60:122):H<465?62:102):(compact?52:64));
    const top=compact?40:remote?90:65;
    for(const it of cache.values()){
      const o=it.object, main=o.id===highlight, link=chosen&&o.sid===chosen.sid;
      const included=visible.has(o.id),background=view.context&&o.ordinary;
      const local=remote?.rays.get(o.id);
      if(remote&&!local)continue;
      if(!included&&!background&&!link&&!N.destination(o))continue;
      if(o.id==='sun'&&inside&&!remote)continue;
      const d=local||flight===1?1:scale(o.pc), v=local?local.v:it.v, p=point(v[0]*d,v[1]*d,v[2]*d);
      if(!p||!Number.isFinite(p.x+p.y))continue;
      if(N.destination(o))scenePoints.set(N.destination(o),p);
      if(!included&&!background&&!link&&!N.special(o))continue;
      if(p.x<-26||p.x>W+26||p.y<-26||p.y>H+26)continue;
      const rankIndex=priority.get(o.sid);
      const relative=local?.pc??o.pc;
      const featured=rankIndex<8||inside&&relative<3.4||o.sid===currentSystem;
      const strong=main||link||o.id===currentId;
      const sizeScale=Math.min(1.3,Math.max(.9,Math.sqrt(zoom/1.4)));
      const rad=(o.id==='sun'?4.3:strong?3.4:featured?2.65:inside?1.78:1.25)*sizeScale*p.perspective*(compact?.88:1);
      const floor=!flight&&(strong||featured&&view.poles)?point(v[0]*d,0,v[2]*d):null;
      const rank=main?-10:link?-8:o.id===currentId?-4:remote&&o.id==='sun'?-6:priority.get(o.sid)??100;
      const item={o,s:it.s,relative,p,rad,hue:it.hue,main,link,featured,strong,rank,floor,included};
      positions.push(item);
      const old=primary.get(o.sid);
      if(!old||rank<old.rank||rank===old.rank&&relative<old.relative)primary.set(o.sid,item);
    }
    c.save();
    const candidates=[...primary.values()].sort((a,b)=>a.rank-b.rank||a.relative-b.relative);
    let guideCount=0;
    for(const m of candidates){
      if(!m.floor||minimal||m.o.id==='sun')continue;
      if(!m.strong&&(!view.poles||(compact&&guideCount>=4)))continue;
      if(!m.strong)guideCount++;
      const {p,floor}=m;
      c.setLineDash([2,4]);c.strokeStyle=m.strong?'#ffcf846e':'#a6c6ea33';c.lineWidth=1;
      c.beginPath();c.moveTo(floor.x,floor.y);c.lineTo(p.x,p.y);c.stroke();c.setLineDash([]);
      c.beginPath();c.ellipse(floor.x,floor.y,3,Math.max(1,3*Math.abs(tilt)),0,0,tau);c.stroke();
    }
    const plotted=new Set();
    for(const m of positions.sort((a,b)=>Number(a.featured)-Number(b.featured)||a.p.depth-b.p.depth||Number(a.main)-Number(b.main))){
      const {o,p,main,link,rad:r}=m;
      const {x,y}=p;
      const key=[o.ra,o.dec,o.pc].join(':');
      if(plotted.has(key)&&!main)continue;
      plotted.add(key);
      const faded=highlight&&!link&&!(remote&&o.id==='sun');
      const accent=m.featured||m.strong;
      const size=accent?r*6.6:Math.max(4.5,r*4.4);
      const opacity=o.id==='sun'&&!remote?Math.max(0,1-flight/.55):accent?1:inside?.91:(compact?.72:.79);
      c.globalAlpha=opacity*(faded?(inside?.77:.43):1)*(m.included||link||o.id==='sun'?1:.36);
      c.drawImage(sprite(m.hue),x-size,y-size,size*2,size*2);
      c.fillStyle=m.hue;c.beginPath();c.arc(x,y,Math.max(.86,r*.75),0,tau);c.fill();
      if(accent){
        c.fillStyle='#fffbe9df';c.beginPath();c.arc(x,y,r*.43,0,tau);c.fill();
      }
      if(N.candidates(o)||o.flags.includes('edge')||o.flags.includes('near_boundary')||o.flags.includes('imprecise')){
        const n=r+3;c.lineWidth=.9;c.strokeStyle='#e7c88d';
        c.beginPath();c.moveTo(x,y-n);c.lineTo(x+n,y);c.lineTo(x,y+n);c.lineTo(x-n,y);c.closePath();c.stroke();
      }else if(m.s.members.length>1 && (link||!inside&&(zoom>1.85||candidates.length<14))){
        c.strokeStyle=m.hue+'a1';c.lineWidth=.9;c.beginPath();c.arc(x,y,r+2,0,tau);c.stroke();
      }
      if(m.strong||m.featured){
        const length=r*(m.strong?3.6:2.8);
        c.fillStyle=m.hue+'70';c.fillRect(x-length,y-.5,2*length,1);
        if(m.main || (!highlight&&o.id===currentId)){
          c.lineWidth=1.5;c.strokeStyle='#ffda96';
          for(let i=0;i<4;i++){let a=i*tau/4;c.beginPath();c.arc(x,y,r+7,a-.43,a+.43);c.stroke();}
        }
      }
      shapes.push({id:o.id,system:o.sid,x,y,r});
    }
    c.globalAlpha=1;
    // Selected labels, then a small set of guide stars. Never displace sky points.
    if(inside&&!minimal){
      const {cx,cy}=env.lens;
      c.strokeStyle='#b8e4ed77';c.lineWidth=.9;
      c.beginPath();for(let i=0;i<4;i++){const a=tau/4*i;c.moveTo(cx+Math.cos(a)*12,cy+Math.sin(a)*12);c.lineTo(cx+Math.cos(a)*18,cy+Math.sin(a)*18);}c.stroke();
    }
    const reserved=compact?[{x:W-109,y:H-60,w:109,h:21},{x:W-140,y:16,w:140,h:20}]:
      [{x:W-45,y:H*.5,w:51,h:H<465?112:153},{x:172,y:60,w:177,h:72}];
    if(view.solar&&!compact){
      const b=$('sunBearing').getBoundingClientRect(),a=$('viewport').getBoundingClientRect();
      reserved.push({x:b.left+b.width*.5-a.left,y:b.top+b.height*.5-a.top,w:b.width*.5+3,h:b.height*.5+3});
    }
    const padded=compact||usable<580;
    const limit=compact?(W<420?3:4):usable<660?4:usable<1050?5:6;
    const cut=inside?limit:limit+(zoom>1.82&&!compact?2:0);
    const clear=b=>b.x-b.w>=left+4&&b.x+b.w<W-3&&b.y-b.h>=top&&b.y+b.h<bottom&&
        reserved.every(t=>Math.abs(t.x-b.x)>t.w+b.w+4||Math.abs(t.y-b.y)>t.h+b.h+4);
    const topList=inside?candidates:candidates.filter(m=>m.featured||m.strong||zoom>1.82&&priority.has(m.o.sid)||candidates.length<=10);
    for(const m of topList){
      if(minimal||labels.length>=cut)break;
      const {o,s,p,main,link,rad}=m;
      if(p.x<left||p.x>W-4||p.y<8||p.y>H-6)continue;
      const headline=main||link||o.id===currentId&&!chosen;
      const full=s.members.length>1&&(!main||view.group)?N.groupName(s):o.display;
      const title=full.length>22?full.slice(0,20)+'…':full;
      const count=s.members.length>1&&(!main||view.group);
      const small=remote?(o.id==='sun'?'G2 V':count?s.members.length+' 分量':o.id==='trappist1'?'区外参照':(o.spectral||'类型待核'))+' · '+m.relative.toFixed(2)+' pc':
        count?s.members.length+' 分量 · '+N.shortPc(o):
        o.id==='sun'?'G2 V · 原点':o.id==='trappist1'?'10 pc 外参照':(o.spectral||'类型待核')+' · '+N.shortPc(o);
      const extra=inside?(!padded||headline):headline||(!padded&&o.id==='trappist1');
      const font=(headline?'600 ':'500 ')+(compact?'12.5':'14')+'px Arial, "Microsoft YaHei", sans-serif';
      c.font=font;let w=measure(c,title)/2+6;
      c.font='11px Arial, "Microsoft YaHei", sans-serif';if(extra)w=Math.max(w,measure(c,small)/2+6);
      const h=extra?20:11,dx=w+14+rad,dy=h+12+rad;
      const offsets=[[dx,0],[-dx,0],[0,-dy],[0,dy],[dx,-dy],[-dx,-dy],[dx,dy],[-dx,dy],[0,-dy*1.9],[0,dy*1.9]];
      // Keep navigation targets clear of labels where the projection permits.
      let b=null,clipped=Infinity;
      for(const [a,e] of offsets){
        const z={x:p.x+a,y:p.y+e,w,h};
        if(!clear(z)||topList.some(t=>t!==m&&Math.abs(t.p.x-z.x)<=w+3&&Math.abs(t.p.y-z.y)<=h+3))continue;
        let cost=0;
        for(const t of shapes){
          if(Math.abs(t.x-z.x)<=w+t.r+1&&Math.abs(t.y-z.y)<=h+t.r+1)cost++;
          if(cost>=clipped)break;
        }
        if(cost<clipped){clipped=cost;b=z;}
        if(!cost)break;
      }
      if(!b)continue;
      reserved.push(b);
      labels.push({...b,id:o.id});
      const t=Math.min(1,w/Math.abs(b.x-p.x),h/Math.abs(b.y-p.y));
      c.strokeStyle=headline?'#ffd6948c':'#cfddf559';c.lineWidth=.9;c.beginPath();c.moveTo(p.x,p.y);
      c.lineTo(b.x-(b.x-p.x)*t,b.y-(b.y-p.y)*t);c.stroke();
      c.save();c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';c.font=font;
      const write=(text,y,color)=>{
        c.lineWidth=4;c.strokeStyle='#050910de';c.strokeText(text,b.x,y);
        c.fillStyle=color;c.fillText(text,b.x,y);
      };
      write(title,b.y-(extra?7:0),headline?'#ffda9c':'#edf4ff');
      if(extra){c.font='11px Arial, "Microsoft YaHei", sans-serif';write(small,b.y+10,headline?'#f3d9b0':'#b0c4d8');}
      c.restore();
    }
    if(!flight&&!minimal && Math.abs(tilt)>.12){
      c.font='12px Consolas, monospace';c.textAlign='center';c.textBaseline='middle';
      for(const pc of compact?[10,5]:zoom>1.82?[10,5,2,1]:[10,5]){
        for(const a of [-.5,-1.2,.65,1.2,2,-2.35,2.91]){
          const r=scale(pc),p=point(r*Math.cos(a),0,r*Math.sin(a));
          const b={x:p.x,y:p.y,w:23,h:11};
          if(!clear(b)||shapes.some(t=>Math.abs(t.x-b.x)<24&&Math.abs(t.y-b.y)<11))continue;
          reserved.push(b);
          c.fillStyle='#070c13db';c.fillRect(b.x-21,b.y-8,42,16);c.fillStyle=pc===10?'#efca8a':'#9db3c9';c.fillText(pc+' pc',p.x,p.y);break;
        }
      }
    }
    c.restore();
    return scenePoints.get(current);
  }
  const labelAt=(x,y)=>labels.find(t=>Math.abs(x-t.x)<=t.w&&Math.abs(y-t.y)<=t.h);
  function pick(x,y,touch){
    const tag=labelAt(x,y);
    if(tag)return [tag.id];
    const near=shapes.map(p=>({id:p.id,system:p.system,d:Math.hypot(p.x-x,p.y-y),r:p.r}))
      .filter(p=>p.d<=Math.max(p.r+4,touch?16:8)).sort((a,b)=>a.d-b.d);
    if(!near.length)return [];
    const first=near[0];
    const ids=[first.id],sys=new Set([first.system]);
    for(const n of near.slice(1)){
      if(n.d>first.d+(touch?8:3)||sys.has(n.system))continue;
      sys.add(n.system);ids.push(n.id);
    }
    return ids;
  }
  return {draw,pick,labelAt,centroid:id=>N.position(id),rendered:()=>({points:shapes,labels,activeId,skyWidth,skyHeight,moving})};
};
