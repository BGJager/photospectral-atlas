'use strict';
// The fixed historical archive and calibrated irradiance use separate data sources.
window.createStudy = function createStudy({space,stars,context,modal,link,choose,openSpace,openFlux,refreshFlux,pointSpectrum}) {
  const $=id=>document.getElementById(id);
  const text=(id,value)=>{ $(id).textContent=value; };
  const climateView=window.AtlasClimate;
  const data=window.ATLAS_STATUS;
  const hostIds=['sun','proxima','alphaA','alphaB','barnard','gj411','epsilon','trappist1'];
  const L=window.OrbitLight;
  const bands=[...document.querySelectorAll('[data-study-band]')];
  const dock=$('studyPanel'), shade=$('studyShade'), toggle=$('researchToggle');
  const compact=matchMedia('(max-width:1279px)');
  const choices=$('studyChoices');
  const orbitByHost={get:L.selected,set:L.select};
  let band='STANDARD', water=false, focus=null, displayed=null, graph=null;
  let previousSky='', previousRender='', wasMinimal=false;
  const label=host=>space.names[host].name;
  const range=()=>data.windows[band].join('–')+' nm';
  const enabled=()=>!dock.hidden;
  const voyageStudy=window.createVoyageStudy({space,link,modal,closeOnSmall:()=>{if(compact.matches)setOpen(false);},sync});
  space.voyage.watch(value=>{water=value;sync(true);});
  const leaf=window.createLeafView({modal,link,changeBand:value=>{
    const source=bands.find(b=>b.dataset.studyBand===value);
    if(source)source.click();
  }});
  const routes=[$('studySkyTab'),$('studyLeafTab'),$('studyBudgetTab')];
  let route=0, seenLeaf=false;
  const budget=window.createBudgetView({space,modal,link,
    pickLeaf:code=>{leaf.selectForBudget(code);seenLeaf=true;},
    locate:(id,planet)=>{
      L.select(id,planet);
      if(compact.matches)setOpen(false);
      openSpace(id,planet);sync(true);
    }
  });
  const savedScroll=[0,0,0];
  const scroll=dock.querySelector('.rsScroll');
  const bandRow=dock.querySelector('.rsBands');
  function setRoute(next) {
    if(next===route) return;
    savedScroll[route]=scroll.scrollTop;
    route=next;
    dock.classList.toggle('leafOpen',route===1);
    dock.classList.toggle('budgetOpen',route===2);
    for(const node of [dock.querySelector('.rsSubject'),$('studyResource'),$('studyClimate'),$('studyShape')])node.hidden=route!==0;
    $('leafDock').hidden=route!==1;
    $('budgetDock').hidden=route!==2;
    bandRow.hidden=route===2;
    if(route===1)seenLeaf=true;
    if(route===2)budget.useLeaf(seenLeaf?leaf.selected():'CORN1');
    $('studyHeading').textContent='研究 · '+['光谱与轨道','生物光谱','光子收支'][route];
    const title=['研究指标与出处','叶片测量与资料来源','光子收支口径与数据依据'][route];
    $('studyAbout').setAttribute('aria-label',title);
    $('studyAbout').title=title;
    routes.forEach((btn,i)=>btn.setAttribute('aria-pressed',route===i));
    bandRow.setAttribute('aria-label',route===1?'叶片光谱波段':'相容度与光量的研究波段');
    if(route!==0){graph=null;window.highlightSpectrum(null);window.absTrace?.(null);}
    sync(true);
    scroll.scrollTop=savedScroll[route];
  }
  routes.forEach((btn,i)=>btn.onclick=()=>setRoute(i));
  const percentages=v=>(100*v).toFixed(4)+'%';

  function measure(id) {
    const source=data.stars[id];
    const temp=source.teff;
    return source.error===null ? temp+' K 标称' : temp+' ± '+source.error+' K';
  }
  function historical(id) {
    return data.stars[id].shape[band]==='HISTORICAL_ONLY';
  }
  function metric(id,profile) {
    return historical(id) ? window.PROFILES[profile].overlap[id].toFixed(4) : null;
  }
  function replaceOptions(select,options,value) {
    const signature=JSON.stringify(options);
    if (select.dataset.signature!==signature) {
      select.replaceChildren(...options.map(([id,title])=>new Option(title,id)));
      select.dataset.signature=signature;
    }
    select.value=value;
  }
  function currentHost(ctx) {
    if (ctx.mode==='space') return ctx.sky.host;
    if (ctx.mode==='single') return ctx.current;
    if (!ctx.active.includes(focus)) {
      focus=ctx.active.includes(ctx.current) ? ctx.current : ctx.active[0];
    }
    return focus;
  }
  function subject(ctx,id) {
    const multi=ctx.mode==='compare';
    $('studySingle').hidden=multi;
    $('studyCompare').hidden=!multi;
    if (multi) {
      text('studyCompareLabel', ctx.absolute?'半长轴 PFD · µmol m⁻² s⁻¹':band==='STANDARD' ? '已选恒星 · 历史 C' : '已选恒星');
      choices.setAttribute('aria-label',ctx.absolute?'所选恒星在行星半长轴处的 PFD':'所选恒星的历史相容度');
      const signature=ctx.active.join(',')+ctx.absolute;
      if (choices.dataset.ids!==signature) {
        choices.replaceChildren();
        for (const key of ctx.active) {
          const button=document.createElement('button');
          button.dataset.target=key;
          button.style.setProperty('--star',L.colors[key]);
          const name=document.createElement('span');
          name.textContent=label(key);
          button.append(name,document.createElement('strong'));
          button.onclick=()=>{focus=key;sync();};
          const trace=value=>ctx.absolute?window.absTrace?.(value?key:null):window.highlightSpectrum(value?key:null);
          button.onpointerenter=e=>{if(e.pointerType!=='touch')trace(true);};
          button.onpointerleave=button.onblur=()=>trace(false);
          button.onfocus=()=>{if(button.matches(':focus-visible'))trace(true);};
          choices.append(button);
        }
        choices.dataset.ids=signature;
      }
      for (const key of choices.children) {
        const value=metric(key.dataset.target,ctx.sky.profile);
        key.querySelector('strong').textContent=ctx.absolute?L.format(L.fixed(key.dataset.target,L.track(key.dataset.target)).at):value===null?'暂无值':'C '+value;
        key.setAttribute('aria-pressed',key.dataset.target===id);
      }
    } else {
      const ids=ctx.mode==='space' ? hostIds : ctx.absolute?L.ids:Object.keys(stars);
      const host=space.names[id];
      replaceOptions($('studyHost'),ids.map(key=>[key,label(key)]),id);
      const img=$('studyDisc');
      const url='art/'+host.art+'.webp';
      if(img.getAttribute('src')!==url) img.src=url;
      text('studyName',host.name);
      text('studyStellar',host.type+' · '+measure(id)+(id==='trappist1'?' · 10 pc 外':''));
    }
  }

  function readBin() {
    if (!graph) return;
    const i=Number($('studyProbe').value);
    const bin=(i+400)+'–'+(i+401)+' nm';
    const p=percentages(graph.star[i]), a=percentages(graph.cells[i]);
    text('studyBin',bin);
    text('studyPhoton','光子 '+p);
    text('studyWeight','权重 '+a);
    $('studyCursor').style.left=(i+.5)*100/350+'%';
    $('studyProbe').setAttribute('aria-valuetext',bin+'，光子份额 '+p+'，吸收权重 '+a);
  }
  function showGraph(ctx,id) {
    const star=stars[id], cells=window.PROFILES[ctx.sky.profile].absorption;
    graph={star:star.photons,cells};
    const top=Math.ceil(Math.max(...graph.star,...cells)*1000)/1000;
    // Same linear ordinate for the two per-bin mass fractions; no peak normalisation.
    const step=vector=>vector.map((v,i)=>(i?'V':'M0 ')+(149-148*v/top).toFixed(5)+'H'+(2*i+2)).join('');
    const trace=step(graph.star);
    $('rsStar').setAttribute('d',trace);
    $('rsFill').setAttribute('d',trace+'V149H0Z');
    $('rsBio').setAttribute('d',step(cells));
    text('studyTop',(100*top).toFixed(1)+'%');
    text('studyKey',label(id)+'光子份额');
    $('studyChart').style.setProperty('--rsStar',ctx.mode==='compare'?star.color:'#ffd28c');
    readBin();
  }
  function shape(ctx,id) {
    const value=metric(id,ctx.sky.profile);
    const ok=value!==null;
    $('studyChart').hidden=!ok;
    $('studyBlank').hidden=ok;
    const teaching=ctx.mode==='space' && ctx.sky.bandActive;
    $('profileChoice').hidden=!ok && !(teaching && stars[id]);
    $('scenarioChoice').hidden=!(teaching && !stars[id]);
    if (!$('scenarioChoice').hidden) replaceOptions($('studyScenario'),space.organismNames,ctx.sky.organism);
    $('studyValue').classList.toggle('unavailable',!ok);
    text('studyValue',ok ? value : '暂无值');
    replaceOptions($('studyProfile'),space.profileNames,ctx.sky.profile);
    if (ok) {
      const model='模型 '+stars[id].node+' K';
      text('studyScope',ctx.mode==='compare' ? label(id)+' · '+model : '历史值 · '+model);
      showGraph(ctx,id);
      text('studyWhy','');
      text('studyGap','');
      const source=ctx.sky.profile.startsWith('mbic11017') ? '图 1a 作者归一数表' :
        ctx.sky.profile.startsWith('pcc6912') ? '图 6A 数字化曲线' : '图 6B 数字化曲线';
      text('studySource','吸收谱取自'+source+'。以太阳 × PCC 6803（模拟太阳光）为 1，基准原表待核。');
    } else {
      graph=null;
      for (const key of ['rsStar','rsFill','rsBio']) $(key).removeAttribute('d');
      for (const key of ['studyKey','studyTop','studyBin','studyPhoton','studyWeight']) text(key,'');
      $('studyProbe').removeAttribute('aria-valuetext');
      text('studyScope',label(id)+' · '+range());
      if (band==='STANDARD') {
        text('studyWhy','尚无这颗恒星的历史光谱');
        text('studyGap',L.stars[id].sp?'本版绝对参考谱独立于历史 C 的输入，未重算相容度。':'各恒星分量单独核查，不能从温度推算谱形。');
      } else if (band==='PAR') {
        text('studyWhy','对照窗需要独立的参照');
        text('studyGap','缩短波段会改变归一化结果。400–700 nm 窗口尚无独立核准的吸收权重和参照分母。');
      } else {
        text('studyWhy','长波窗缺少完整的逐点证据');
        text('studyGap','恒星光谱与整细胞吸收谱均需覆盖 350–1100 nm。未知部分不补零，也不向外延伸。');
      }
      const fixed=ctx.absolute?'绝对光谱使用独立参考数据。历史 C 仅限 400–750 nm。':ctx.mode!=='space' ? '主图与 CSV 保留 400–750 nm 的历史口径。' :
        teaching && stars[id] ? '此时选择菌株与培养光仅改变 400–750 nm 的光量示意带。' :
        stars[id] ? '光量示意带采用 400–750 nm 的历史参考。' :
        space.names[id] && window.ORBIT_CATALOG[id].planets.length ? '光量示意带仅用于演示距离效应。' :
        '双星系统的分量与行星轨道分别核查。';
      text('studySource',fixed);
    }
  }

  let targetPlanet=null, latest=null, lastTick=-1e6;
  function change(id,value) {
    if($(id).textContent!==value) text(id,value);
  }
  function updateClock(time,playing) {
    if(!$('ncGate').hidden)return;
    if(route===2 && enabled() && !wasMinimal)budget.tick(time,playing);
    if(!enabled()||!latest||!Number.isFinite(latest.p.e)||wasMinimal) return;
    if(playing && time-lastTick<90) return;
    lastTick=time;
    const {id,p,series,raw,key}=latest;
    const r=space.pointInTime(id,key);
    if(!r) return;
    if(series.at!=null) {
      const value=L.scaled(raw.p,r);
      change('pfdNow',L.format(value,5));
      change('pfdRadius',L.au(r,5));
      if(p.e>0) $('pfdDot').style.left=Math.min(100,Math.max(0,100*(value-series.low)/(series.high-series.low)))+'%';
    }
    if(water && latest.pos) $('hzPosition').style.left=latest.pos(r);
  }

  function orbit(ctx,id) {
    const planets=window.ORBIT_CATALOG[id].planets,host=L.stars[id],sp=host.sp;
    const sky=ctx.mode==='space'?ctx.sky:null;
    const unsupported=sky?.object && !sky.planet;
    const key=L.selected(id);
    const p=targetPlanet=unsupported?null:L.track(id);
    const located=p && sky?.planet===key && !sky.moon;
    const moon=p && sky?.moon && sky.planet===key;
    $('studyOrbitRow').hidden=!p;
    $('studyLocate').hidden=!p||located||moon;
    replaceOptions($('studyOrbit'),p?planets.map(x=>[x.id,x.name]):[],p?key:'');
    text('studyAxis',p?'半长轴 '+p.a+' au':'');
    const series=L.fixed(id,p,band), raw=sp?.bands[band];
    latest=p?{id,p,key,series,raw}:null;
    $('lightReadout').hidden=series.at==null;
    $('lightActions').hidden=!p;
    $('openAbs').hidden=!sp;
    $('lightSource').hidden=!sp;
    text('lightSource',sp?sp.label+' ↗':'');
    for(const f of ['pfdAt','pfdNow','pfdAvg','pfdRadius','pfdMin','pfdMax','pfdMessage']) text(f,'');
    let note;
    if(unsupported) note=sky.objectName+'不在本版 24 条行星轨道内。解除锁定或选中行星后可查看轨道参考。';
    else if(!p) note='该分量未列出已确认行星。双星质心轨道无法作为行星轨道。';
    else {
      const location=moon ? sky.objectName+'采用'+p.name+'绕日轨道作参考。' : located?'已锁定'+p.name+'。' :
        sky?.planet && sky.planet!==key ? '正在查看'+p.name+'，可点准星切换星图。' : '';
      if(series.at==null) note=location+L.missing(id,band);
      else {
        const hasE=Number.isFinite(p.e);
        text('pfdAt',L.format(series.at,5));
        $('pfdClock').hidden=$('pfdDynamic').hidden=!hasE;
        $('pfdDynamic').classList.toggle('circular',p.e===0);
        if(hasE){
          text('pfdMin','远星点 '+L.format(series.low,4));
          text('pfdMax','近星点 '+L.format(series.high,4));
          text('pfdAvg','周期平均 '+L.format(series.mean,5));
          updateClock(performance.now(),false);
        }
        let warning='';
        if(raw.negative) warning='估算 · 作者合并低信噪区。原版此窗有 '+raw.negative+' 个负值，质量标志待核。';
        if(raw.alternate) warning='Gaia XP 同窗结果高 '+L.format((raw.alternate/raw.p-1)*100,3)+'%，详见来源。';
        if(id==='epsilon') warning='此窗以标定后的光球模型为主。';
        $('pfdMessage').hidden=!warning;
        text('pfdMessage',warning);
        note=location+(hasE ? (p.e===0?'圆轨道拟合，三个读数相等':
          'e = '+L.format(p.e)+' · '+(p.kind==='JPL'?'固定根数演示':'相位与方向示意')) :
          '仅半长轴参考。偏心率未采用，示意圆轨道不用于计算。');
        if(hasE && ctx.mode!=='space')note+=' · 公转暂停';
      }
    }
    text('studyPlace',note);
  }

  function climate(ctx,id) {
    const h=L.stars[id],hz=climateView.zone(id),p=targetPlanet;
    const key=p?L.selected(id):null;
    const tag=climateView.track(id,key);
    climateView.controls();
    space.setClimate(water,$('waterRay').checked);
    $('studyWater').setAttribute('aria-checked',water);
    $('studyClimateBody').hidden=!water;
    $('hzDiagram').hidden=!hz.inner;
    $('hzCaution').hidden=!hz.inner || h.teff>=4000;
    text('hzCaution',$('hzCaution').hidden?'':'自转与云条件未核');
    $('literatureCard').hidden=!L.scenario(id,key,link);
    for(const field of ['studyClimateState','studyClimateNote','hzInner','hzOuter','hzKey','hzFraction'])text(field,'');
    climateView.showTrack(id,water?key:null);
    if(latest)delete latest.pos;
    if(!water)return;
    if(!hz.inner){
      text('studyClimateState',climateView.meta().label+' · 低于 '+climateView.meta().low+' K 拟合下限');
      text('studyClimateNote',label(id)+' 有效温度 '+measure(id)+'，超出 '+climateView.meta().low+'–7200 K 适用域。未外推，边界与停留时间留空。可切回 ExoColumn。');
      return;
    }
    const {inner,outer}=hz;
    const sky=ctx.sky;
    const active=ctx.mode==='space'&&!h.isolated&&!sky.inMap&&!sky.local&&!sky.portrait&&!sky.aligned;
    const peak=active && sky.bandActive?sky.targetAu:null;
    const numbers=[inner,outer];
    if(p) numbers.push(p.a*(1-(p.e??0)),p.a*(1+(p.e??0)));
    if(peak)numbers.push(peak);
    const a=Math.log(Math.min(...numbers))-.16, span=Math.log(Math.max(...numbers))+.16-a;
    const pos=r=>100*(Math.log(r)-a)/span;
    const set=(node,x,y)=>{
      $(node).style.left=pos(x)+'%';
      if(y!=null) $(node).style.width=(pos(y)-pos(x))+'%';
    };
    set('hzSpan',inner,outer);
    $('hzOrbit').hidden=$('hzPosition').hidden=!p;
    $('hzPeak').hidden=!peak;
    if(peak)set('hzPeak',peak);
    if(p){
      set('hzOrbit',p.a*(1-(p.e??0)),p.a*(1+(p.e??0)));
      set('hzPosition',p.a);
      latest.pos=r=>pos(r)+'%';
      updateClock(performance.now(),false);
    }
    const scenario=h.isolated?'孤立分量参考 · 1 个地球质量':'1 个地球质量';
    text('studyClimateState',scenario+' · '+climateView.meta().label);
    text('hzInner','内缘 '+L.au(inner,4));
    text('hzOuter','外缘 '+L.au(outer,4));
    $('hzOrbitInfo').hidden=!p;
    if(p) text('hzFraction',tag?.time!=null?L.pct(tag.time):'未计算');
    const instant=p&&Number.isFinite(p.e);
    text('hzKey','对数距离'+(p?' · 白点为'+(instant?'模拟位置':'半长轴'):'')+(peak?' · 金线为 Q = T':''));
    $('rayChoice').hidden=!active || !p || sky.planet!==key || sky.moon;
    let tail=h.isolated?'只按此分量单独估算，未计伴星辐照和稳定性，不绘联合水带。':
      (ctx.mode==='space'&&!active?'返回恒星系轨道视图可见蓝色参考带。':'')+'带内占比只反映轨道几何，不能判定液态水存在。';
    if(p?.kind==='circular_fit')tail='按圆轨道假设计算。'+tail;
    if(id==='sun'&&key==='mars'){
      const share=model=>L.pct(climateView.track(id,key,model).time);
      tail='火星远日点约 1.666 au，越过 ExoColumn 外缘。带内时间为 ExoColumn '+share('EXO')+'、K14 '+share('K14')+'。这是轨道几何对照，未模拟火星大气。';
    }
    if(id==='trappist1'&&p)tail=climateView.caution(id,key)+' 未采用偏心率，无法判断整圈停留时间。';
    text('studyClimateNote',tail);
  }

  function sync(force=false) {
    // Remember a real planet selection even if the panel was closed when the user locked it.
    const ctx=context();
    band=L.band;
    if (ctx.mode==='space') {
      const key=JSON.stringify([ctx.sky.host,ctx.sky.object,ctx.sky.inMap]);
      if (!ctx.sky.voyage && key!==previousSky && ctx.sky.planet) orbitByHost.set(ctx.sky.host,ctx.sky.planet);
      previousSky=key;
    }
    if (!enabled()) return;
    const id=currentHost(ctx);
    const key=JSON.stringify([ctx,id,band,water,climateView.key,orbitByHost.get(id)]);
    if (!force && key===previousRender) return;
    previousRender=key;
    const remote=ctx.mode==='space'&&ctx.sky.voyage;
    const nc=ctx.mode==='space'&&ctx.sky.inMap?(ctx.sky.near || (window.AtlasVoyage.named(ctx.sky.host)?{name:'太阳邻域',id:'map',scope:'在星表选择分量',type:'10 pc 星表'}:null)):null;
    if(remote&&route!==1){
      $('ncGate').hidden=false;scroll.hidden=true;
      displayed=latest=graph=null;dock.dataset.host=id;dock.dataset.mode=ctx.mode;dock.dataset.window=band;
      window.AtlasReading.catalogue(route,{voyage:true});
      voyageStudy.render(ctx,route);return;
    }
    if(!nc)voyageStudy.clear();
    if(remote&&route===1){
      $('ncGate').hidden=true;scroll.hidden=false;
      dock.dataset.host=id;dock.dataset.mode=ctx.mode;dock.dataset.window=band;
      displayed=latest=graph=null;
      for(const button of bands)button.setAttribute('aria-pressed',button.dataset.studyBand===band);
      leaf.sync(band,ctx.mode,window.AtlasVoyage.named(id).name+' · 独立叶片资料',false);
      return;
    }
    $('ncGate').hidden=!nc;
    scroll.hidden=!!nc;
    if(nc){
      window.AtlasReading.catalogue(route,nc);voyageStudy.sky(nc);
      graph=latest=null;displayed=null;
      dock.dataset.mode=ctx.mode;dock.dataset.host='';dock.dataset.window=band;
      text('ncObject',nc.name);
      text('ncMeaning',nc.type+' · '+nc.scope+'。'+(nc.planet?'选中 '+nc.planet+'。':'')+
        (nc.observer?'星点只取目录资料。':(nc.scene||nc.extra)?'进入场景后再读取该天体的研究数据。':'没有为这个对象分配其他恒星的光谱或光量。'));
      text('ncResearch',nc.observer?'重新指向太阳':(nc.scene||nc.extra)?'进入该分量场景':'返回星图查找');
      text('studyLive',nc.name+'，'+nc.scope);
      return;
    }
    displayed=id;
    if(ctx.absolute && ctx.mode==='compare')pointSpectrum(id);
    dock.dataset.mode=ctx.mode;
    dock.dataset.host=id;
    dock.dataset.window=band;
    for (const button of bands) button.setAttribute('aria-pressed',button.dataset.studyBand===band);
    subject(ctx,id);
    if(route===0)shape(ctx,id);
    orbit(ctx,id);
    climate(ctx,id);
    if(route===0)window.AtlasReading.sky({ctx,band,hasOrbit:!!targetPlanet,hasLight:!$('lightReadout').hidden,canReadC:historical(id)});
    if(route===2){
      budget.sync(ctx,id,targetPlanet?L.selected(id):null);
      return;
    }
    if(route===1) {
      const selected=ctx.mode==='space'?ctx.sky.objectName:null;
      const planet=targetPlanet?$('studyOrbit').selectedOptions[0]?.textContent:'';
      const place=ctx.mode==='compare'?('已选 '+ctx.active.length+' 颗恒星'):
        [label(id),selected || planet].filter(Boolean).join(' · ');
      leaf.sync(band,ctx.mode,place,ctx.mode==='space' && ctx.sky.bandActive);
      return;
    }
    const c=metric(id,ctx.sky.profile);
    text('studyLive',label(id)+'，'+range()+'，'+(c===null?$('studyWhy').textContent:'历史 C '+c));
  }

  function methodText() {
    return window.AtlasReading.purpose('sky')+'<p>研究面板使用 v0.7.3 留存的三个恒星模型和五条整细胞吸收权重。仅主窗有历史 C。切换研究波段不改变原光子光谱、CSV 或光量示意带的口径。</p>'+
      '<h3>相对谱形 C</h3><p>在 400–750 nm 等总光子条件下，将每个 1 nm 箱的恒星光子份额和整细胞吸收权重相乘并求和，除以太阳与 PCC 6803 模拟太阳光状态的同类重叠。培养光决定所用的吸收谱。C 无量纲，可大于 1，不能据此推断实际吸收率、产氧量或生长概率。</p>'+
      '<p>研究小图的两条曲线各自总和为 1，共用每箱百分比纵轴。光谱对比只列已选恒星，按原目录顺序显示。原吸收谱对照图为观察峰位，仍按各自峰高缩放。</p>'+
      '<p>现有 15 个 C 可从存档数组复算。按图数字化的模拟太阳光权重中，PCC 6803 末 7 箱、PCC 6912 末 5 箱各自相同。保留原值，原因尚未确认。数组一致不能说明重建精度。</p>'+
      space.spectrumSources()+
      L.methods(link);
  }

  function layout() {
    const mounted=enabled() && !wasMinimal;
    const small=mounted && compact.matches;
    shade.hidden=!small;
    for (const node of [$('universe'),$('spectral')]) node.inert=small;
    document.body.classList.toggle('withStudy',mounted);
    document.body.classList.toggle('studyOverlay',small);
    space.setStudyDocked(mounted && !small);
  }
  function setOpen(open) {
    if (open===enabled()) return;
    dock.hidden=!open;
    toggle.setAttribute('aria-checked',open);
    toggle.title=open?'关闭研究面板':'打开研究面板';
    layout();
    if (open) {
      sync(true);
      $('studyClose').focus({preventScroll:true});
    } else {
      window.highlightSpectrum(null);
      window.absTrace?.(null);
      toggle.focus({preventScroll:true});
    }
  }
  toggle.onclick=()=>setOpen(!enabled());
  $('studyClose').onclick=shade.onclick=()=>setOpen(false);
  compact.addEventListener('change',layout);
  document.addEventListener('keydown',e=>{
    if (!enabled() || e.key!=='Escape' || $('details').open || $('leafStage').open || $('budgetStage').open || wasMinimal) return;
    if (!compact.matches && !dock.contains(e.target) && e.target!==toggle) return;
    e.stopPropagation();
    setOpen(false);
  },true);
  new MutationObserver(()=>{
    const minimal=$('universe').classList.contains('minimal');
    if (minimal===wasMinimal) return;
    wasMinimal=minimal;
    dock.inert=minimal;
    layout();
  }).observe($('universe'),{attributeFilter:['class']});

  $('studyHost').onchange=e=>{
    if(context().mode==='space') space.setStudyHost(e.target.value);
    else choose(e.target.value);
    sync();
  };
  $('studyProfile').onchange=e=>{space.setStudyProfile(e.target.value);sync();};
  $('studyScenario').onchange=e=>{space.setOrganism(e.target.value);sync();};
  $('studyOrbit').onchange=e=>{
    orbitByHost.set(displayed,e.target.value);
    if(context().absolute){pointSpectrum(displayed);refreshFlux();}
    sync();
    text('studyLive',e.target.selectedOptions[0].text+'，'+$('studyAxis').textContent);
  };
  $('studyLocate').onclick=()=>{
    const id=displayed, planet=$('studyOrbit').value;
    if (!planet) return;
    if (compact.matches) setOpen(false);
    openSpace(id,planet);
    sync(true);
    if (enabled()) $('studyOrbit').focus({preventScroll:true});
    else $('scene').focus({preventScroll:true});
  };
  for(const b of $('hzModels').querySelectorAll('[data-hz]'))b.onclick=()=>climateView.select(b.dataset.hz);
  climateView.watch(()=>{
    climateView.controls();
    sync(true);
    if(context().mode==='space'&&context().sky.voyage)return;
    text('studyLive','当前液态水参考模型为 '+climateView.meta().label+'。'+$('studyClimateState').textContent);
  });
  $('hzCSV').onclick=()=>{if(displayed)climateView.saveAll(displayed);};
  $('hzSevenList').addEventListener('click',event=>{
    const k=event.target.closest('[data-hz-planet]')?.dataset.hzPlanet;
    const ctx=context(),sky=ctx.sky;
    if(!k||displayed!=='trappist1'||ctx.mode!=='space'||sky.inMap||sky.local||sky.aligned||sky.portrait)return;
    space.locateOrbit(displayed,k);
    sync(true);
  });
  $('studyWater').onclick=()=>{
    water=!water;
    space.setClimate(water,$('waterRay').checked);
    sync();
    if (water) {
      text('studyLive',$('studyClimateState').textContent);
      $('studyClimateBody').scrollIntoView({block:'nearest'});
    }
  };
  $('waterChip').onclick=()=>{water=false;space.setClimate(false);sync(true);};
  $('waterRay').onchange=()=>space.setClimate(water,$('waterRay').checked);
  $('lightSource').onclick=()=>modal('光谱来源与质量',L.evidence(displayed,link)+L.methods(link));
  $('hzDetails').onclick=()=>modal('气候参考与轨道依据',L.climateInfo(displayed,targetPlanet,link)+L.methods(link));
  $('literatureCard').onclick=()=>modal('文献气候情景',L.scenario(displayed,L.selected(displayed),link));
  $('openAbs').onclick=()=>{
    if (compact.matches) setOpen(false);
    openFlux(displayed);
  };
  $('saveOrbit').onclick=()=>L.saveOrbits(displayed);
  space.trackLight(updateClock);
  $('ncResearch').onclick=()=>{
    if(compact.matches)setOpen(false);
    space.catalogueAction();
  };
  $('studyAbout').onclick=()=>context().mode==='space'&&context().sky.voyage&&route!==1?space.voyage.explain():!$('ncGate').hidden?modal('近邻星表与来源',space.catalogueMethods()):route===2?budget.info():route===1?leaf.info():modal('研究指标与出处 · v0.8.6',methodText());
  for (const button of bands) button.onclick=()=>{L.setBand(button.dataset.studyBand);if(context().absolute)refreshFlux();sync();};
  $('studyProbe').oninput=readBin;
  $('studyProbe').onpointermove=e=>{
    if(e.buttons || e.pointerType!=='mouse' || !graph) return;
    const box=$('studyProbe').getBoundingClientRect();
    $('studyProbe').value=Math.floor(350*(e.clientX-box.left)/box.width);
    readBin();
  };
  // The chart already reports bin centre wavelengths, including keyboard or pinned reads.
  new MutationObserver(()=>{
    if (!enabled() || !graph || context().absolute || dock.dataset.mode==='space' || $('tooltip').hidden) return;
    $('studyProbe').value=Number($('plot').getAttribute('aria-valuenow'))-400.5;
    readBin();
  }).observe($('plot'),{attributeFilter:['aria-valuenow']});
  return {sync,methodText,focusHost:key=>{focus=key;sync(true);}};
};
