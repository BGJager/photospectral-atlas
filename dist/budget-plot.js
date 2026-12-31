'use strict';
window.makeBudgetPlots=function(B){
  const $=id=>document.getElementById(id), probe=$('pbProbe');
  const color=['#82e0cd','#ffc27e'], text='#b9cbde', grid='#8aacbf32';
  let view=null,cursor=680,prev='';
  const fill=(id,str)=>{const el=$(id);if(el.textContent!==str)el.textContent=str;};
  const num=(v,n=4)=>window.OrbitLight.format(v,n);
  const isOpen=()=>$('budgetStage').open;
  function canvas(id) {
    const el=$(id),w=el.clientWidth,h=el.clientHeight;
    if(!w||!h)return null;
    const dpr=Math.min(devicePixelRatio||1,2);
    if(el.width!==Math.round(w*dpr)||el.height!==Math.round(h*dpr)){
      el.width=Math.round(w*dpr);el.height=Math.round(h*dpr);
    }
    const c=el.getContext('2d');
    c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h);
    c.font='12px "Segoe UI", "Microsoft YaHei", sans-serif';c.textBaseline='middle';c.textAlign='center';
    return {w,h,c};
  }
  function line(c,x1,y1,x2,y2,stroke=grid,size=1){
    c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.strokeStyle=stroke;c.lineWidth=size;c.stroke();
  }
  function print(c,s,x,y,align='center',ink=text){
    c.fillStyle=ink;c.textAlign=align;c.fillText(s,x,y);
  }
  function dot(c,x,y,ink){
    c.beginPath();c.arc(x,y,4.2,0,2*Math.PI);c.fillStyle=ink;c.fill();c.lineWidth=1.75;c.strokeStyle='#0e1925';c.stroke();
  }
  function tickLabels(c,ticks,fx,y,a,b){
    let last=-1e9;
    const seen=ticks.map(n=>({v:n,s:num(n,4)}));
    for(let i=0;i<seen.length;i++){
      const {s,v}=seen[i],w=c.measureText(s).width;
      const x=fx(v);
      if(i>0 && i<seen.length-1 && (x-w/2<last+12 || x+w/2>b-c.measureText(seen.at(-1).s).width/2-12))continue;
      print(c,s,x,y);last=x+w/2;
    }
  }
  function distance(){
    if(!view||!isOpen())return;
    const g=canvas('pbAuChart');
    if(!g)return;
    const {w,h,c}=g;
    const logs=$('pbLog').checked, water=$('pbWater').checked, light=$('pbLight').checked;
    const {rows,band}=view;
    const ranges=rows.map(r=>{
      const p=r.entry.p,e=p.e;
      const phase=r.mode==='now'?r.pos.au:p.a;
      return {p,a:p.a,lo:e===null?p.a:p.a*(1-e),hi:e===null?p.a:p.a*(1+e),phase,hz:window.AtlasClimate.zone(r.entry.host)};
    });
    const points=ranges.flatMap(m=>[m.lo,m.hi,m.phase,...(water&&m.hz.inner?[m.hz.inner,m.hz.outer]:[])])
      .filter(v=>Number.isFinite(v)&&v>0);
    const min=Math.min(...points),max=Math.max(...points);
    let start=logs?Math.log10(min)-.12:0;
    let end=logs?Math.log10(max)+.12:max*1.1;
    const left=31,right=w-25;
    const pos=d=>left+(right-left)*((logs?Math.log10(d):d)-start)/(end-start);
    const levels=logs?[.001,.002,.005,.01,.02,.05,.1,.2,.5,1,2,5,10,20,50,100].filter(v=>v>10**start&&v<10**end):[];
    let ticks=logs?[10**start,...levels,10**end]:[0,max*.25,max*.5,max*.75,max];
    const bottom=h-22;
    if(!logs && max>10)ticks=[0,max*.2,max*.4,max*.6,max*.8,max];
    for(const n of ticks)line(c,pos(n),21,pos(n),bottom);
    tickLabels(c,ticks,pos,bottom+12,left,right);
    const desc=[];
    for(let i=0;i<2;i++){
      const {p,a,lo,hi,phase,hz}=ranges[i],row=rows[i];
      const y=i===0?32:80;
      const tag=i===0?'A':'B';
      print(c,tag,6,y,'left',color[i]);
      line(c,left,y,right,y,'#88a9bb71',1);
      const hp=water&&Number.isFinite(hz.inner)&&Number.isFinite(hz.outer);
      if(hp){
        c.fillStyle='#436e95a8';c.fillRect(pos(hz.inner),y-7,Math.max(1,pos(hz.outer)-pos(hz.inner)),14);
        for(const d of [hz.inner,hz.outer])line(c,pos(d),y-8,pos(d),y+8,'#94cffe',1);
      }
      if(p.e!==null){
        line(c,pos(lo),y,pos(hi),y,color[i],3);
        for(const d of [lo,hi])line(c,pos(d),y-4,pos(d),y+4,color[i],1.2);
      }
      if(row.mode==='now' && phase!==null)line(c,pos(a),y-7,pos(a),y+7,text,1.3);
      if(phase!==null)dot(c,pos(phase),y,color[i]);
      const label=(row.mode==='now'?'r '+num(phase,6):'a '+a)+' au';
      print(c,label,left,y-18,'left',text);
      const pfd=light?'PFD '+num(row.values[band].incident,4):'';
      if(light)print(c,pfd,right,y-18,'right',color[i]);
      let note=tag+' '+(hp?num(hz.inner)+'–'+num(hz.outer)+' au':water?'超出模型温度范围，未画带':'');
      if(hp && row.star.teff<4000)note+='（自转与云未核）';
      if(water)desc.push(note);
    }
    const where=rows[0].mode==='now'?'圆点为模拟位置，竖线为半长轴。':'圆点为半长轴。';
    const optical=light?B.span(band)+' nm 入射 PFD，单位 µmol m⁻² s⁻¹。':'';
    fill('pbAuDesc',where+'有偏心率时线段为远近星点范围。'+optical+
      (water?'蓝色为一地球质量水带参考 · '+window.AtlasClimate.meta().label+'。'+desc.join(' · '):''));
  }

  function cursorRead(n) {
    if(!view ||!view.scale)return;
    const {lo,hi,lines,scale,axis}=view;
    cursor=Math.min(hi-1,Math.max(lo,Math.round(n)));
    probe.value=cursor;
    const x=scale.x(cursor+.5),idx=cursor-lo;
    const values=lines.map(l=>l?l[idx]:null);
    const show=(v)=>v==null?'—':num(v,5);
    const label=cursor+'–'+(cursor+1)+' nm';
    fill('pbNm',label);
    const identities=view.rows.map(r=>view.rows[0].entry.key===view.rows[1].entry.key?r.leaf.code:r.entry.name);
    fill('pbValueA','A · '+identities[0]+'  '+show(values[0]));fill('pbValueB','B · '+identities[1]+'  '+show(values[1]));
    const lineEl=$('pbCursor');
    lineEl.style.left=x+'px';lineEl.style.top=scale.top+'px';lineEl.style.height=(scale.bottom-scale.top)+'px';
    [...lineEl.children].forEach((el,i)=>{
      el.hidden=values[i]===null;
      if(!el.hidden)el.style.top=(scale.y(values[i])-scale.top)+'px';
    });
    probe.setAttribute('aria-valuetext',label+'，A '+show(values[0])+'，B '+show(values[1])+(axis==='equal'?'，每百个入射光子':'，微摩尔每平方米每秒'));
  }
  $('pbCursor').innerHTML='<i></i><i></i>';
  probe.oninput=()=>cursorRead(Number(probe.value));
  probe.onpointermove=e=>{
    if(e.pointerType!=='mouse'||e.buttons||!view?.scale)return;
    const r=probe.getBoundingClientRect();
    cursorRead(view.lo+Math.floor((e.clientX-r.left)/r.width*(view.hi-view.lo)));
  };

  function spectrum(){
    if(!view||!isOpen())return;
    const g=canvas('pbGraph');if(!g)return;
    const {w,h,c}=g;
    const {lines,lo,hi,axis,band,rows}=view;
    const top=17,bottom=h-31;
    const notes=[];
    const active=lines.some(l=>l!==null);
    const warnings=rows.map((r,i)=>{
      const val=r.values[band],tag=i===0?'A':'B';
      if(!val.allowed)return tag+' · '+val.reason;
      if(band==='LONG_WAVE')return tag+' · '+B.sourceLabel(r.entry.host,band)+'，估算吸收 '+B.numeric(val.absorbed)+'，比例 '+B.pct(val.fraction);
      return '';
    });
    for(const note of warnings)if(note)notes.push(note);
    fill('pbSpectrumNote',notes.join('　'));$('pbSpectrumNote').hidden=!notes.length;
    fill('pbPlotLabel',B.span(band)+' nm  ·  '+(axis==='equal'?'每 100 个窗内入射光子，各 1 nm 区间的吸收数':'每 1 nm 区间的吸收量 · µmol 光子 m⁻² s⁻¹'));
    $('pbNoSpectrum').hidden=active;
    probe.hidden=$('pbCursor').hidden=$('pbNm').parentNode.hidden=!active;
    if(!active){
      fill('pbNoSpectrum','该窗口暂无可比较的吸收光谱');view.scale=null;return;
    }
    const peak=Math.max(...lines.map(l=>l?Math.max(...l):0));
    const raw=peak*1.06||1, quantum=Math.pow(10,Math.floor(Math.log10(raw))-1);
    const max=Math.ceil(raw/quantum)*quantum;
    const hTicks=[0,.25,.5,.75,1].map(n=>n*max);
    const left=Math.max(40,Math.ceil(Math.max(...hTicks.map(n=>c.measureText(num(n,3)).width)))+10);
    const right=w-22;
    const x=v=>left+(right-left)*(v-lo)/(hi-lo),y=v=>bottom-(bottom-top)*v/max;
    view.scale={x,y,top,bottom};
    if(hi>700){
      c.fillStyle='#d1796919';c.fillRect(x(700),top,x(750)-x(700),bottom-top);
      c.setLineDash([3,4]);line(c,x(700),top,x(700),bottom,'#e4a287bb');c.setLineDash([]);
    }
    for(const n of hTicks){
      const ly=y(n);
      line(c,left,ly,right,ly);
      print(c,num(n,3),left-8,ly,'right');
    }
    const ticks=band==='LONG_WAVE'?[350,450,550,650,700,750,850,950,1050,1100]:
      Array.from({length:(hi-lo)/50+1},(_,i)=>lo+i*50);
    for(const n of ticks)if(n!==700)line(c,x(n),top,x(n),bottom);
    tickLabels(c,ticks,x,bottom+18,left,right);
    c.save();
    c.beginPath();c.rect(left,top,right-left,bottom-top+1);c.clip();
    for(let i=0;i<2;i++){
      const l=lines[i];if(!l)continue;
      c.lineJoin='round';c.lineWidth=w<420?1.5:1.9;c.strokeStyle=color[i];
      if(i)c.setLineDash([5,3]);
      c.beginPath();c.moveTo(left,y(l[0]));
      for(let j=0;j<l.length;j++)c.lineTo(x(lo+j+.5),y(l[j]));
      c.lineTo(right,y(l.at(-1)));c.stroke();
    }
    c.restore();
    Object.assign(probe.style,{top:top+'px',left:left+'px',width:(right-left)+'px',height:(bottom-top)+'px'});
    probe.min=lo;probe.max=hi-1;
    cursorRead(cursor);
  }
  function render(a,b,band,axis){
    const rows=[a,b],key=JSON.stringify([band,axis,...rows.map(r=>[r.entry.key,r.leaf.code,r.mode,r.pos.factor])]);
    const [lo,hi]=B.leaves.bands[band];
    if(key!==prev){
      const lines=rows.map(row=>{
        const z=B.distribution(row,band);
        if(!z?.abs)return null;
        if(axis==='actual')return z.abs;
        const denom=row.values[band].incident;
        return z.abs.map(v=>100*v/denom);
      });
      view={lines,rows,band,axis,lo,hi};
      prev=key;spectrum();
    }else if(!view?.scale&&view?.lines.some(Boolean))spectrum();
    distance();
  }
  new ResizeObserver(()=>spectrum()).observe($('pbSpectrum'));
  new ResizeObserver(()=>distance()).observe($('pbTracks'));
  return {render};
};
