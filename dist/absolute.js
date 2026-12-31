'use strict';
window.createAbsolute=function({modal,link,refresh,pick}){
  const L=window.OrbitLight,$=id=>document.getElementById(id), canvas=$('absGraph');
  const root=$('absChart'),tip=$('absRead'),loc=$('absPosition'),which=$('absTrack');
  let axis='photon', log=false, lastIds=[], traces=[], focusId=null, cursor=null, pinned=false;
  let plot=null, isCompare=false, selectId=null, requested=null, animation=0;
  const unit=()=>axis==='photon'?'µmol m⁻² s⁻¹ nm⁻¹':'W m⁻² nm⁻¹';
  const fmt=L.format, colour=id=>L.colors[id];
  const position=id=>loc.value==='one'?1:L.track(id).a;
  const total=id=>L.scaled(L.stars[id].sp?.bands[L.band]?.[axis==='photon'?'p':'w'],position(id));
  const totalUnit=()=>axis==='photon'?'µmol m⁻² s⁻¹':'W m⁻²';
  const label=id=>loc.value==='one'?'1 au':L.track(id).name;
  function point(row,nm) {
    return Math.max(0,Math.min(row.y.length-1,Math.floor((nm-row.lo)/row.step)));
  }
  function records(ids) {
    const [lo,hi]=L.data.windows[L.band];
    return ids.flatMap(id=>{
      const s=L.stars[id].sp,d=position(id);
      if(!s?.bands[L.band]?.p||!d) return [];
      const start=(lo-s.start)/s.step, stop=(hi-s.start)/s.step;
      return [{id,name:L.stars[id].name,d,lo,hi,step:s.step,start,
        y:s[axis].slice(start,stop).map(x=>L.scaled(x,d))}];
    });
  }
  function schedule(){
    if(!animation)animation=requestAnimationFrame(()=>{animation=0;paint()});
  }
  function drawTip(row,nm){
    const el=document.createElement('div'), i=point(row,nm),v=row.y[i],from=row.lo+i*row.step;
    el.style.setProperty('--series',colour(row.id));
    const n=document.createElement('span');
    n.textContent=(loc.value==='one'?row.name:label(row.id))+(row.step>1?' ('+from+'–'+(from+row.step)+')':'');
    const value=document.createElement('strong');
    value.textContent=fmt(v,5);
    el.append(n,value);tip.append(el);
    return n.textContent+' '+value.textContent;
  }
  function paint() {
    if($('absolute').hidden||root.hidden||$('spectral').hidden||!traces.length)return;
    const W=canvas.clientWidth,H=canvas.clientHeight;
    if(W<80||H<80)return;
    const ratio=Math.min(devicePixelRatio||1,2.5),d=canvas.getContext('2d');
    if(canvas.width!==Math.round(W*ratio)||canvas.height!==Math.round(H*ratio)){
      canvas.width=Math.round(W*ratio);canvas.height=Math.round(H*ratio);
    }
    d.setTransform(ratio,0,0,ratio,0,0);d.clearRect(0,0,W,H);
    const [lo,hi]=L.data.windows[L.band], n=hi-lo;
    const small=W<560, Lx=small?51:64,Rx=W-(small?12:23),base=H-34,top=18,wi=Rx-Lx,he=base-top;
    const all=traces.flatMap(t=>t.y);
    const max=Math.max(...all),min=Math.min(...all);
    const steps=he>=225?5:4;
    const power=Math.pow(10,Math.floor(Math.log10(max/steps)));
    const step=([1,1.5,2,2.5,3,4,5,6,8,10].find(v=>v*steps*power>=max)||10)*power;
    const low=log?Math.floor(Math.log10(min)):0, high=log?Math.ceil(Math.log10(max)):steps*step;
    const X=nm=>Lx+(nm-lo)/n*wi, Y=v=>base-(log?Math.log10(v)-low:v)/(high-low)*he;
    plot={X,Y,Lx,Rx,top,base,lo,hi};
    const ticks=log?Array.from({length:high-low+1},(_,i)=>10**(low+i))
      .filter((_,i)=>i%Math.ceil((high-low)/steps)===0||i===high-low)
      :Array.from({length:steps+1},(_,i)=>i*step);
    d.font=small?'11px system-ui':'12px system-ui';
    d.textAlign='right'; d.textBaseline='middle';
    for(const tick of ticks){
      const y=Y(tick);
      d.beginPath();d.moveTo(Lx,y);d.lineTo(Rx,y);
      d.strokeStyle='#b9d7eb24';d.lineWidth=1;d.stroke();
      d.fillStyle='#a6b6c7';
      d.fillText(tick>0&&(tick<.001||tick>=1e4)?tick.toExponential(1).replace('.0e','e').replace('e+','e'):fmt(tick,4),Lx-8,y);
    }
    const ticksX=n===750?[350,400,500,600,700,800,900,1000,1100]:
      n===350?[400,450,500,550,600,650,700,750]:[400,450,500,550,600,650,700];
    let prev=-100;
    for(const nm of ticksX) {
      const x=X(nm);
      if(nm!==hi&&(x-prev<47||Rx-x<44))continue;
      prev=x;
      d.strokeStyle='#899bb41b';d.beginPath();d.moveTo(x,top);d.lineTo(x,base);d.stroke();
      d.fillStyle='#a4b4c4';d.textAlign=nm===lo?'left':nm===hi?'right':'center';
      d.fillText(nm+(nm===hi?' nm':''),x,base+22);
    }
    const grad=d.createLinearGradient(Lx,0,Rx,0);
    for(const [nm,c] of [[350,'#5b5599'],[400,'#7a62de'],[456,'#528bea'],[505,'#53bcba'],[560,'#91c674'],[595,'#ffd469'],[650,'#ff924d'],[700,'#ed625a'],[750,'#a64853'],[820,'#803e49'],[1100,'#6e474e']]){
      if(nm>=lo&&nm<=hi)grad.addColorStop((nm-lo)/n,c);
    }
    d.fillStyle=grad;d.fillRect(Lx,base+4,wi,3);
    if(hi>750 && W>465){
      d.save();d.setLineDash([3,5]);d.strokeStyle='#ceabb069';
      d.beginPath();d.moveTo(X(750),top);d.lineTo(X(750),base);d.stroke();d.restore();
      d.fillStyle='#ceafb6';d.textAlign='left';d.fillText('750 nm',X(750)+6,top+8);
    }
    const order=traces.slice().sort((a,b)=>Number(a.id===focusId)-Number(b.id===focusId));
    for(const t of order) {
      const ink=colour(t.id);
      d.save();d.beginPath();d.rect(Lx,top,wi,he);d.clip();
      if(focusId && traces.some(a=>a.id===focusId)&&t.id!==focusId)d.globalAlpha=.18;
      const path=new Path2D();
      for(let i=0;i<t.y.length;i++){
        const y=Y(t.y[i]),x=X(lo+i*t.step);
        if(i===0)path.moveTo(x,y);else path.lineTo(x,y);
        path.lineTo(X(lo+(i+1)*t.step),y);
      }
      if(traces.length===1 || t.id===focusId){
        const area=new Path2D(path);
        area.lineTo(Rx,base);area.lineTo(Lx,base);area.closePath();
        const fade=d.createLinearGradient(0,top,0,base);
        fade.addColorStop(0,ink+'4d');fade.addColorStop(1,ink+'03');
        d.fillStyle=fade;d.fill(area);
      }
      d.lineWidth=t.id===focusId?2.1:(traces.length===1?1.35:1.15);
      d.lineJoin='round';d.strokeStyle=ink;d.stroke(path);d.restore();
    }
    if(cursor==null){tip.hidden=true;return}
    const x=X(cursor+.5);
    d.strokeStyle='#e2eaf578';d.beginPath();d.moveTo(x,top);d.lineTo(x,base);d.stroke();
    tip.replaceChildren();
    const title=document.createElement('b');
    const common=traces.every(t=>t.step===traces[0].step);
    const a=common?lo+point(traces[0],cursor)*traces[0].step:cursor;
    title.textContent=(common?a+'–'+(a+traces[0].step):cursor+.5)+' nm · '+unit();
    tip.append(title);
    const summary=traces.map(t=>{
      d.beginPath();d.arc(x,Y(t.y[point(t,cursor)]),3,0,2*Math.PI);d.fillStyle=colour(t.id);d.fill();
      return drawTip(t,cursor);
    });
    tip.hidden=false;
    tip.style.left=Math.max(0,Math.min(W-tip.offsetWidth,x>W*.54?x-tip.offsetWidth-13:x+13))+'px';
    root.setAttribute('aria-valuenow',cursor);
    root.setAttribute('aria-valuetext',title.textContent+'，'+summary.join('，'));
  }
  function readAt(ev){
    if(!plot||!traces.length)return;
    const r=root.getBoundingClientRect(),{lo,hi,Lx,Rx}=plot;
    cursor=Math.max(lo,Math.min(hi-1,Math.floor((ev.clientX-r.left-Lx)/(Rx-Lx)*(hi-lo)+lo)));
    schedule();
  }
  root.onpointermove=e=>{if(!pinned || e.pointerType==='touch')readAt(e)};
  root.onpointerleave=()=>{if(!pinned){cursor=null;schedule()}};
  root.onclick=e=>{if(e.detail===0)return;readAt(e);pinned=!pinned;};
  root.onfocus=()=>{if(cursor===null){cursor=680;schedule()}};
  root.onblur=()=>{cursor=null;pinned=false;schedule()};
  root.onkeydown=e=>{
    const step=(e.shiftKey?10:traces.length===1?traces[0].step:1);
    const [lo,hi]=L.data.windows[L.band];
    const keys={ArrowLeft:(cursor??680)-step,ArrowRight:(cursor??680)+step,Home:lo,End:hi-1};
    if(e.key==='Escape'){cursor=null;pinned=false;schedule();return}
    if(!Object.hasOwn(keys,e.key))return;
    e.preventDefault();cursor=Math.max(lo,Math.min(hi-1,keys[e.key]));schedule();
  };
  new ResizeObserver(schedule).observe(root);
  window.absTrace=id=>{if(focusId===id)return;focusId=id;schedule()};
  const describe=id=>{
    const obj=L.stars[id],source=obj.sp;
    return [loc.value==='one'?obj.name:label(id),fmt(position(id),6)+' au',source.label].join(' · ');
  };
  function render(ids,compare){
    if(!ids.length)return;
    if(isCompare!==compare||lastIds.join(',')!==ids.join(','))focusId=null;
    if(isCompare!==compare)requested=null;
    lastIds=ids.slice();isCompare=compare;
    if(!ids.includes(selectId))selectId=ids[0];
    const [lo,hi]=L.data.windows[L.band];
    traces=records(ids);
    const miss=ids.filter(id=>!traces.some(t=>t.id===id));
    const maxima=traces.map(t=>Math.max(...t.y));
    log=requested??(maxima.length>1 && Math.max(...maxima)>Math.min(...maxima)*30);
    $('absScale').setAttribute('aria-pressed',log);
    root.hidden=!traces.length;$('absNone').hidden=traces.length>0;
    $('absDownload').disabled=!traces.length;
    $('absScale').disabled=!traces.length;
    $('absBand').value=L.band;
    $('absPower').setAttribute('aria-pressed',axis==='energy');
    $('absPhotons').setAttribute('aria-pressed',axis==='photon');
    $('absNone').textContent=miss.map(id=>L.stars[id].name+' · '+L.missing(id)).join(' ');
    $('absUnits').textContent=unit();
    which.disabled=loc.value==='one';
    which.parentElement.hidden=which.disabled;
    const list=ids.flatMap(id=>Object.entries(L.stars[id].orbits).map(([key,p])=>[id,key,p]));
    const signature=ids.join(',');
    if(which.dataset.signature!==signature){
      which.replaceChildren();
      for(const id of ids){
        const group=document.createElement('optgroup');
        group.label=L.stars[id].name;
        for(const [k,key,p] of list) if(k===id)group.append(new Option(p.name+' · '+L.au(p.a,5),k+'/'+key));
        which.append(group);
      }
      which.dataset.signature=signature;
    }
    which.value=selectId+'/'+L.selected(selectId);
    $('absLabel').textContent=compare?
      (loc.value==='one'?'统一 1 au':'各星所选半长轴')+' · '+traces.length+' 条谱 · '+(log?'对数纵轴':'线性纵轴')+' · 图例积分值 '+totalUnit():
      describe(ids[0])+' · '+L.stars[ids[0]].sp.step+' nm 分箱';
    $('absAlert').textContent=[
      ...miss.map(id=>L.stars[id].name+' 仅至 1020 nm，未绘制'),
      ids.includes('trappist1')?'TRAPPIST-1 含低信噪区估计':'',
      ids.includes('barnard') && L.band!=='LONG_WAVE'?'巴纳德星有跨谱差异':''
    ].filter(Boolean).join(' · ');
    const s=L.stars[ids[0]],integral=total(ids[0]);
    if(!compare){
      $('spectralNote').querySelector('.region').textContent=(axis==='photon'?'波段 PFD':'波段辐照度')+' · '+label(ids[0]);
      $('farValue').textContent=fmt(integral,5);
      $('spectralNote').querySelector('.interval').textContent=totalUnit();
      $('description').textContent=integral==null?L.missing(ids[0]):s.sp.kind+'。'+s.sp.note;
    }
    cursor=null;pinned=false;tip.hidden=true;
    root.setAttribute('aria-valuemin',lo);root.setAttribute('aria-valuemax',hi-1);
    root.setAttribute('aria-valuenow',680);root.removeAttribute('aria-valuetext');
    schedule();
  }
  function source(){
    modal('绝对光谱 · 标定与质量',window.AtlasReading.purpose(lastIds.length>1?'comparison':'spectra')+lastIds.map(id=>L.evidence(id,link)).join('')+L.methods(link));
  }
  $('absAbout').onclick=$('absSources').onclick=source;
  $('absBand').onchange=e=>{L.setBand(e.target.value);refresh()};
  loc.onchange=()=>{requested=null;refresh()};
  which.onchange=()=>{
    const [id,k]=which.value.split('/');
    selectId=id;L.select(id,k);refresh();pick(id);
  };
  $('absPower').onclick=()=>{axis='energy';refresh()};
  $('absPhotons').onclick=()=>{axis='photon';refresh()};
  $('absScale').onclick=()=>{requested=!log;refresh()};
  $('absDownload').onclick=()=>{
    if(!traces.length)return;
    const rows=[['star','target','distance_au','geometry','band_nm','lo_nm','hi_nm','mean_W_m-2_nm-1',
      'mean_umol_m-2_s-1_nm-1','source','source_url','source_file','status','scale_pc','sampling','note']];
    for(const t of traces){
      const s=L.stars[t.id].sp;
      for(let i=0;i<t.y.length;i++){
        const lo=t.lo+i*t.step;
        rows.push([t.id,label(t.id),t.d,'TOA normal',t.lo+'-'+t.hi,lo,lo+t.step,L.scaled(s.energy[t.start+i],t.d),
          L.scaled(s.photon[t.start+i],t.d),s.label,s.link,s.file,s.state,s.sourcePc,s.sampling,s.note]);
      }
    }
    L.csv('absolute-'+L.band+'-'+loc.value+'-v'+L.data.version,rows);
  };
  return {render,source,position,total,totalUnit,isPhoton:()=>axis==='photon',
    resetAxis:()=>{loc.value='a';requested=null;},
    focus(id){
      selectId=id;
      if(lastIds.includes(id))which.value=id+'/'+L.selected(id);
    }};
};
