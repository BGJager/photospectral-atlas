'use strict';
// Use the same research dock and model choice. Never pass a catalogue host to OrbitLight.
window.createVoyageStudy=function({space,link,modal,closeOnSmall,sync}){
  const V=window.AtlasVoyage,U=window.VoyageUI,C=window.AtlasClimate;
  const $=id=>document.getElementById(id),el=$('vxStudy'),selection=new Map();
  const show=(text,label)=>'<p class="vxMetric"><span>'+label+'</span><b>'+text+'</b></p>';
  function diagram(h,p,z){
    // Every item is a semimajor axis, not the projected position in the phase animation.
    const xs=h.planets.map(q=>q.a),lo=Math.log(Math.min(z.inner,...xs))-.19,hi=Math.log(Math.max(z.outer,...xs))+.19;
    const x=d=>100*(Math.log(d)-lo)/(hi-lo);
    const bars=h.planets.map(q=>'<i class="'+(p===q?'chosen':'')+'" style="left:'+x(q.a)+'%"></i>').join('');
    return '<div class="vxLine" role="img" aria-label="对数轴上的半长轴分布，高亮 '+p.id+'，蓝色为参考带"><span style="left:'+x(z.inner)+'%;width:'+(x(z.outer)-x(z.inner))+'%"></span>'+bars+'</div>';
  }
  function render(ctx,route){
    const id=ctx.sky.host,h=V.named(id),d=V.waterInput(id),z=V.zone(id),on=space.voyage.active();
    const key=ctx.sky.planet||selection.get(id)||U.cases[id]?.body;
    const p=h.planets.find(q=>q.id===key)||h.planets[0];
    selection.set(id,p.id);
    const latest=el.dataset.id===id&&el.querySelector('.vxCompareBlock')?.open;
    const active=el.contains(document.activeElement)?document.activeElement.id:null;
    const old=el.dataset.id, scroll=$('ncGate').scrollTop;
    el.dataset.id=id;el.hidden=false;
    $('ncObject').textContent=h.name;
    $('ncMeaning').textContent=route===2?'本宿主尚未接入可用于叶片光子收支的绝对谱，轨道光量与吸收结果留空。':U.intro(h);
    $('ncResearch').hidden=true;
    $('ncGate').querySelector('small.vxOverline').textContent=route===2?'光子收支 · 数据范围':'目录轨道 · '+h.type;
    const mode=C.key, switcher='<div class="vxModels" role="group" aria-label="选择液态水参考模型">'+C.models.map(k=>'<button id="vxModel'+k+'" aria-pressed="'+(mode===k)+'">'+(k==='EXO'?'ExoColumn':'K14 · 历史')+'</button>').join('')+'</div>';
    const controls='<div class="vxSelector"><select id="vxBody" aria-label="新系统轨道">'+h.planets.map(q=>'<option value="'+q.id+'" '+(p===q?'selected':'')+'>'+q.name+'</option>').join('')+'</select><button id="vxFocus">定位</button></div>';
    const inf=show(p.a+' au','半长轴')+show(p.period+' 天','周期')+
        '<p class="vxTiny">'+U.planetNote(p)+'</p>';
    const source='<div class="vxFoot"><button id="vxRef">资料与依据</button><button id="vxSave">导出 CSV</button></div>';
    const t=z?.tracks[p.id];
    let climate='';
    if(route===0&&d){
      const inner=U.fmt(z.inner),outer=U.fmt(z.outer);
      climate='<section class="vxHZ"><button id="vxWaterStudy" aria-checked="'+on+'" role="switch">传统液态水参考带<i></i></button>'+
        '<div id="vxBound">'+switcher+'<p class="vxCaveat">1 M⊕ 气候参考 · 自转与云条件未核</p>'+
        '<p class="vxNum">'+inner+' – '+outer+' <small>au</small></p>'+diagram(h,p,z)+
        show(U.name(t.zone),p.id+' 的半长轴')+show(U.pct(t.fraction),'固定轨道带内时间占比')+
        '<p class="vxTiny">'+(h.id==='v-c91'?'忽略共振摄动，按单一椭圆估算。':'按档案椭圆或圆轨道解估算。')+'带内时间不代表地表有水的时间。'+
        (ctx.sky.aligned||ctx.sky.portrait?'返回轨道总览可看水带。':on?'蓝带已显示在轨道图上。':'打开上方开关可在轨道图上查看蓝带。')+'</p>'+
        '<p class="vxTiny vxSource">采用 '+d.adopt.cite+'<br>'+U.fmt(d.adopt.T,6)+' K　·　'+U.fmt(d.adopt.L,6)+' L☉</p>'+
        '<details class="vxCompareBlock" '+(latest?'open':'')+'><summary>更换恒星参数，边界移动多少？</summary>'+U.compare(h)+'</details></div></section>';
    }else if(route===0){
      climate='<p class="vxMissing">此分量的成对温度与总光度尚未通过本版水带审核。标定光谱、PFD 与历史 C 留空。</p>';
    }
    el.innerHTML=(route===0?controls+inf+climate:'')+U.reference(h)+
      (d&&route!==2?'<p class="vxTiny">暂无逐轨道 PFD、叶片收支与历史相容度 C。</p>':'')+source;
    if(route===0){
      $('vxBody').onchange=e=>{
        selection.set(id,e.target.value);space.locateOrbit(id,e.target.value);
        sync(true);
      };
      $('vxFocus').onclick=()=>{closeOnSmall();space.locateOrbit(id,p.id);$('scene').focus({preventScroll:true});sync(true);};
      if(d){
        $('vxWaterStudy').onclick=space.voyage.water;
        for(const k of C.models)$('vxModel'+k).onclick=()=>C.select(k);
      }
    }
    $('vxRef').onclick=space.voyage.explain;$('vxSave').onclick=space.voyage.save;
    if(old!==id)$('ncGate').scrollTop=0;else $('ncGate').scrollTop=scroll;
    if(active&&$(active))$(active).focus({preventScroll:true});
    $('studyLive').textContent=h.name+'，'+p.name+(d?'，'+C.meta().label+' 参考，半长轴'+U.name(t.zone):'，暂未接入光量');
  }
  function bearingsCSV(local){
    const o=local.here;
    const head=['site_version','observer_key','observer','observer_system','observer_flags','object_key','object','system','category','source_epoch','orientation_year','bearing_method','ra_deg','dec_deg','distance_from_observer_pc','solar_distance_pc','distance_scope_pc','flags','in_default_catalogue','source'];
    const rows=[...local.rays.values()].sort((a,b)=>a.pc-b.pc).map(ray=>{
      const point=V.objects.get(ray.id);
      const outside=point.id==='trappist1'||o.id==='trappist1';
      const ra=(ray.ra*180/Math.PI)%360,dec=ray.dec*180/Math.PI;
      return ['0.8.6',o.id,o.display,o.sid,o.flags.join('|'),point.id,point.display,point.sid,point.category,
         point.epoch??'',V.epoch,outside?'fixed_reference_and_tangential_PM':'tangential_PM_fixed_distance',
         ra,dec,ray.pc,point.pc,local.span(ray.ra,ray.dec),point.flags.join('|'),point.ordinary,
         point.id==='sun'?'origin':point.id==='trappist1'?'external_reference':'10pc_v2'];
    });
    window.OrbitLight.csv('atlas-v0.8.6-'+o.id+'-directions',[head,...rows]);
  }
  function sky(nc){
    el.dataset.id='';el.hidden=true;el.replaceChildren();
    $('ncGate').querySelector('small.vxOverline').textContent='近邻星空 · 当前选择';
    $('ncResearch').hidden=false;
    if(!nc.observer)return;
    const local=V.viewpoint(nc.observer);
    el.hidden=false;
    el.innerHTML='<div class="vxOrigin">'+show(U.fmt(local.home.pc)+' pc','距太阳')+
      show((local.home.ra*180/Math.PI).toFixed(2)+'°','太阳方向 · 赤经')+show((local.home.dec*180/Math.PI).toFixed(2)+'°','太阳方向 · 赤纬')+
      '<p class="vxTiny">赤道轴与原坐标系平行。以下是主视图中较近的其他系统，距离从此地起算。</p>'+
      local.stops.map(m=>show(U.fmt(local.rays.get(m.id).pc,4)+' pc',m.display)).join('')+
      '<p class="vxTiny">可导出整片天空的方向，包含主表中隐藏的记录和区外参照。排除观察点所在系统，保留共用坐标标记。方向为近似值。</p><div class="vxFoot"><button id="vxSkyRef">方向与范围</button><button id="vxSkyCSV">全天方向 CSV</button></div></div>';
    $('vxSkyCSV').onclick=()=>bearingsCSV(local);
    $('vxSkyRef').onclick=()=>modal('当地星空',U.skyMethod(link,local.here));
  }
  return {render,sky,clear:()=>{el.hidden=true;el.replaceChildren();$('ncResearch').hidden=false;}};
};
