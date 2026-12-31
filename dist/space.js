'use strict';
window.createAtlas = function createAtlas({stars,modal,link,censusUrl,onStudyChange}) {
  const $ = id=>document.getElementById(id);
  const hosts = {
    sun:{ ...stars.sun, anchor:1.00000261, reference:'地球', category:'太阳系' },
    proxima:{ ...stars.proxima, anchor:.04848, reference:'比邻星 b', category:'红矮星' },
    trappist1:{ ...stars.trappist1, anchor:.02925, reference:'TRAPPIST-1 e', category:'超冷矮星' },
    alphaA:{name:'半人马座 α A',short:'α Cen A',type:'G2',art:'alphaA',temp:5804,category:'黄矮星',binary:true},
    alphaB:{name:'半人马座 α B',short:'α Cen B',type:'K1',art:'alphaB',temp:5207,category:'橙矮星',binary:true},
    barnard:{anchor:.0274,reference:'巴纳德星 c',name:'巴纳德星',type:'M3.5',art:'barnard',temp:3195,category:'红矮星'},
    gj411:{anchor:Math.sqrt(.07879*2.94),reference:'GJ 411 两颗行星轨道半长轴的几何平均值',name:'GJ 411',type:'M1.5e',art:'gj411',temp:3547,category:'红矮星'},
    epsilon:{anchor:3.53,reference:'波江座 ε b',name:'波江座 ε',type:'K2',art:'k',temp:5062,category:'橙矮星'}
  };
  // Central radius estimates for drawing. Absent planet radii remain unknown.
  const stellarRadii={sun:1,proxima:.146,trappist1:.1192,alphaA:1.2175,alphaB:.8591,
    barnard:.1869,gj411:.3924,epsilon:.735};
  const radiusKm={
    sun:[2439.4,6051.8,6371.0084,3389.50,69911,58232,25362,24622],
    trappist1:[7119,6995,5026,5868,6664,7204,4817]
  };
  for (const [key,host] of Object.entries(hosts)) {
    Object.assign(host,window.ORBIT_CATALOG[key],window.POSITIONS[key]);
    host.radius=stellarRadii[key];
    host.planets = host.planets.map((planet,index)=>({
      ...planet,short:key==='sun'?planet.name:planet.id,
      art:key==='sun' ? planet.id : key+'-'+planet.id,radius:radiusKm[key]?.[index]
    }));
  }
  const V=window.AtlasVoyage,VUI=window.VoyageUI;
  const featured=Object.keys(hosts);
  for(const [key,h] of V.extras)hosts[key]=h;
  const solar=window.solarAtlas;
  const fields=solar.ranges(hosts.sun.planets);
  const systems=solar.createSystems(hosts.sun.planets);
  const sizeSources='<h3>半径与画面比例</h3><p>舒展比例保留了天体之间的大小差异，按幂次压缩距离，单独放大天体。线性距离保留行星的星心距离比例，在独立卫星系内保留卫星到主天体的距离比例。真实比例按同一长度标尺绘制轨道和已知半径，十字光点只标记低于显示分辨率或半径未知的天体位置。横排图将行星按半长轴排序，间隔仅供展示。太阳系及 TRAPPIST-1 可开启「行星等比例」横向比较行星半径，恒星保持独立比例。其余系统的行星采用示意大小。</p>'+
    '<p>行星半径采用 '+link('https://ssd.jpl.nasa.gov/planets/phys_par.html','JPL 平均半径')+' 及 '+link('https://arxiv.org/pdf/2010.01074#page=21','Agol 等（2021）表 6')+'。恒星半径采用太阳半径为单位，按同文表 7、'+
    link('https://www.aanda.org/articles/aa/pdf/2017/07/aa30582-17.pdf#page=11','Ribas 等（2017）表 11')+'、'+
    link('https://chara.gsu.edu/files/papers/2012_Boyajian_ApJ_757_112.pdf#page=11','Boyajian 等（2012）表 6')+' 及 '+
    link('https://iopscience.iop.org/article/10.3847/1538-3881/abfaff/pdf#page=9','Akeson 等（2021）表 8')+' 的中心值绘制。图中没有显示半径误差。</p>';
  // Keep the three distance-only scenarios independent of the shared research target.
  const organisms = {
    pcc6803:{code:'PCC 6803',name:'Synechocystis sp.',target:1,condition:'sol'},
    pcc6912:{code:'PCC 6912',name:'Chlorogloeopsis fritschii',target:1.4,condition:'fr'},
    mbic11017:{code:'MBIC 11017',name:'Acaryochloris marina',target:.75,condition:'frl'}
  };
  const profiles = window.PROFILES;
  const conditions = {sol:'模拟太阳光',fr:'远红光',frl:'远红光',wl:'白光'};
  const profileColors = ['#83e1bb','#90bcff','#cfaff0','#f0a8a6','#71dfe6'];
  const profileRows = Object.entries(profiles).map(([id,data],i)=>{
    const [org,condition]=id.split('_');
    return {id,org,condition,data,color:profileColors[i]};
  });
  const state = {
    range:'planets', field:fields.planets, parent:null, bodies:[], sceneBodies:[], belts:true, physical:false,
    host:'sun', inspecting:false, sunLayer:'halpha', aligned:false, measured:false, map:false, hidden:false, picked:null, hover:null, linear:false,
    playing:false, days:0, rate:.2, following:false, water:false, waterRay:true, band:false, compactBand:false, organism:'pcc6803', target:1
  };
  const currentHost = ()=>hosts[state.host];
  const organism = ()=>organisms[state.organism];
  const profileId = ()=>state.organism+'_'+organism().condition;
  const getIndex = ()=>profiles[profileId()].overlap[state.host];
  let sharedTarget=1;
  const scene=window.createScene({state,hosts,systems,activateBody,getIndex,navigate,enter});
  state.near=window.createNeighbourhood({scene,state,enter,toggleMap,locate:locateOrbit,modal,link,update:onStudyChange});
  const voyage=VUI.install({state,hosts,scene,modal,link,enter,toggleMap,locate:locateOrbit,update:onStudyChange});
  const icon = id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
  const distance = host=>host.pc===0 ? '距离原点 0 pc' : (host.pc*3.26156).toFixed(2)+' 光年';
  const distanceLabel=p=>p.moon ? p.a.toLocaleString('zh-CN')+' km' : p.a+' AU';
  const periodLabel=p=>p.years ? p.years+' 年' : p.period+' 天';
  const planetLabel=p=>p.name+' · '+distanceLabel(p);
  const playButton = $('run');
  const alternateClocks=[$('detailClock'),$('mapClock')];
  let fixedRate=false;
  const rateOptions = [.02,.1,.2,.5,1,4,5,20,100,500,1000,2000,5000];
  const pair=window.ALPHA_ORBIT;
  const binaryInfo='<p>两颗恒星绕共同质心公转，十字标记质心。双星周期 '+pair.periodYears+' 年，轨道偏心率 '+pair.eccentricity+
    '，相对半长轴约 '+(pair.semimajorArcsec/pair.parallaxArcsec).toFixed(2)+' AU。演示使用双星轨道平面，初始相位与观察方向为展示设定。</p>'+
    '<p>两星的质心轨道由 A 分量质量分数 '+pair.massFractionA+' 确定。半长轴采用同一组解的角半长轴与视差换算。'+
    link(pair.source,'Akeson 等（2021）表 8')+'</p>';

  function play(value) {
    state.playing = Boolean(value && !state.hidden);
    playButton.title = state.playing ? '暂停公转' : '播放公转';
    playButton.setAttribute('aria-label',playButton.title);
    playButton.innerHTML = icon(state.playing?'pause':'play');
    for (const clock of alternateClocks) {
      clock.title=playButton.title;
      clock.setAttribute('aria-label',playButton.title);
    }
    scene.schedule();
  }
  playButton.onclick = ()=>play(!state.playing);
  for (const clock of alternateClocks) clock.onclick=playButton.onclick;
  $('scrub').oninput=event=>{
    play(false);
    state.days=Number(event.target.value);
  };
  $('rewind').onclick = ()=>{
    play(false);
    state.days=0;
    $('elapsed').textContent='+0.00 天';
  };
  function setRate(rate,explicit=false) {
    if (!explicit && fixedRate) return;
    if (explicit) fixedRate=true;
    state.rate=rate;
    $('rate').textContent=rate+' 天/秒';
    $('rate').title='设置模拟速度';
  }
  $('rate').onclick=()=>{
    modal('公转演示速度','<p>各恒星系共用模拟天数。默认速度随轨道尺度调整，手动选择后跨系统沿用。下方时间条可拖动，选中行星后以它的一个周期为范围。初始相位为示意。</p><div class="rateGrid"></div>');
    const grid=$('detailBody').querySelector('.rateGrid');
    for(const speed of rateOptions) {
      const button=document.createElement('button');
      button.textContent=speed+' 天/秒';
      button.setAttribute('aria-pressed',state.rate===speed);
      button.onclick=()=>{setRate(speed,true);$('details').close();};
      grid.append(button);
    }
  };
  document.addEventListener('visibilitychange',()=>{ if (document.hidden) play(false); });

  function toggleScale() {
    if (state.map) {
      state.linear=!state.linear;
      showScale();
      scene.schedule();
      return;
    }
    const options=[
      ['舒展比例','压缩轨道距离，适度放大天体，便于识别。'],
      ['线性距离',state.host==='sun' && !state.parent ?
        '日心距离按比例显示，卫星间距单独缩放，天体半径适度放大。' :
        '轨道距离按比例显示，天体半径适度放大。'],
      ['真实比例','半径和轨道共用长度标尺。十字标记微小天体或半径待约束的目标。']
    ];
    if(currentHost().voyage)options.pop(); // unmeasured radii do not support physical scale
    modal('空间比例','<div class="scaleChoices"></div><p>单击天体或底栏缩略图锁定，双击进入特写。滚轮可逐步靠近。</p>');
    options.forEach(([title,hint],index)=>{
      const button=document.createElement('button');
      button.innerHTML='<span>'+title+'</span><small>'+hint+'</small>';
      button.setAttribute('aria-pressed',index===(state.physical?2:Number(state.linear)));
      button.onclick=()=>{
        state.linear=index>0;
        state.physical=index===2;
        $('details').close();
        scene.releaseLock();
        showScale();
      };
      $('detailBody').querySelector('.scaleChoices').append(button);
    });
  }
  function syncSunLayer() {
    const visible=state.host==='sun' && !state.map && !state.parent && state.sunLayer==='halpha';
    $('sunCredit').hidden=!visible;
    $('observationCredit').hidden=!visible || !!state.picked;
    scene.schedule();
  }
  const sunSources='<p>默认日面采用 NSO/GONG 的第 2284 个卡林顿自转周合成图。2024 年 4 月 29 日至 6 月 8 日的 712 帧观测按经度和纬度正弦投影至球面。橙红色表示经对比度拉伸的相对强度，灰色标记极区缺测。高纬度观测角度倾斜，极区明暗和经度拼接边缘需谨慎解读。这幅跨日期合成图仅用于外观展示。光谱和光合相容度沿用独立的数据源。</p>'+
      '<p>'+link('https://nispdata.nso.edu/ftp/oHA/hai/202405/mrhai240520/mrhai240520t022425c2284_000.fits','原始 FITS · 720 × 360')+' · '+link('https://gong2.nso.edu/HA/hag/202405/20240509/20240509113222Th.jpg','同期单帧 · 5 月 9 日')+' · '+link('https://nso.edu/data/','NSO 数据说明')+'</p>'+
      '<p>Data were acquired by GONG instruments operated by NISP/NSO/AURA/NSF with contribution from NOAA.</p>'+
      '<p>光球层为程序示意，极紫外层取自 '+link('https://svs.gsfc.nasa.gov/30362/','NASA/JPL · STEREO 与 SDO 2012 年日面图')+'，即 30.4 nm 的伪彩色合成图。太阳物理量见 '+link('https://nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html','NASA 太阳参数表')+'。</p>';
  const showSunSources=()=>modal('太阳色球 · Hα 656.28 nm',sunSources);
  $('sunCredit').onclick=showSunSources;
  $('observationCredit').onclick=showSunSources;
  function showScale() {
    syncSunLayer();
    const control=$('scaleMode');
    control.hidden=state.aligned || (!state.map && currentHost().binary);
    control.textContent=state.map ? (state.linear?'线性距离':'压缩距离') :
      (state.physical?'真实比例':state.linear?'线性距离':'舒展比例');
    control.title=state.map ? '切换星际距离比例' : '选择天体和轨道的比例';
    control.classList.toggle('selectScale',!state.map);
    $('universe').classList.toggle('physical',state.physical && !state.map && !state.aligned);
    $('wheelHelp').textContent=state.map?'点选星点查资料　·　拖动旋转　·　滚轮缩放':
      state.physical && !state.aligned?'十字标位　·　滚轮缩放':
      '双击或上滚看特写　·　下滚到'+(state.parent?'太阳系':'近邻星空');
  }
  $('scaleMode').onclick=toggleScale;
  $('align').onclick=()=>{
    scene.rememberView();
    state.aligned=!state.aligned;
    state.measured=false;
    buildStrip();
    renderView();
  };
  $('measure').onclick=()=>{
    state.measured=!state.measured;
    renderView(true);
  };
  $('clearSky').onclick=()=>{
    const hidden=$('universe').classList.toggle('minimal');
    const button=$('clearSky');
    button.setAttribute('aria-pressed',hidden);
    button.title=hidden?'显示面板':'隐藏面板';
    button.setAttribute('aria-label',button.title);
    scene.schedule();
  };
  function thumbnail(body) {
    if (window.atlasAssets[body.art] || body.voyage) {
      return '<canvas width="112" height="112" aria-hidden="true" data-sphere="'+body.art+'"></canvas>';
    }
    return '<img alt="" src="art/'+body.art+'.webp">';
  }
  const paintIcon=window.spheres.painter(drawThumbnails);
  function drawThumbnails(container=document) {
    for (const canvas of container.querySelectorAll('canvas[data-sphere]')) {
      const art=canvas.dataset.sphere;
      const ctx=canvas.getContext('2d');
      ctx.clearRect(0,0,112,112);
      const view={azimuth:.5,tilt:.13,roll:0,dpr:1};
      paintIcon(ctx,art,56,56,art==='saturn'?24:49,view,-2.96,.78);
    }
  }
  const sceneBody=id=>state.sceneBodies.find(p=>p.id===id);
  const lockedPlanet=()=>sceneBody(state.picked);
  function syncLock() {
    onStudyChange();
    const target=(state.map?null:lockedPlanet()) || state.parent || currentHost();
    $('lockAction').querySelector('span').textContent=(state.map?'进入 ':'锁定 · ')+target.name;
    const abbreviation=$('lockAction').querySelector('span');
    const suffix=target.period?target.id:'恒星';
    if(!state.map&&currentHost().voyage){
      abbreviation.dataset.abbr='锁定 · '+suffix;
      $('lockAction').setAttribute('aria-label','查看 '+target.name+' 特写');
    }else{delete abbreviation.dataset.abbr;$('lockAction').removeAttribute('aria-label');}
    $('lockAction').title=state.map?'进入'+target.name:'查看'+target.name+'特写';
    $('lockAction').onclick=()=>state.map ? toggleMap() : showPortrait(lockedPlanet());
    for (const b of $('planetStrip').children) {
      b.setAttribute('aria-pressed',b.dataset.id===(currentHost().binary?state.host:state.picked));
    }
  }
  function navigate(destination,fromZoom=false) {
    if (destination==='detail') showPortrait(lockedPlanet(),fromZoom);
    if (destination==='back') closePortrait(fromZoom);
    if (destination==='map' || destination==='system') toggleMap(fromZoom);
  }
  function portraitGallery(subject) {
    const host=currentHost();
    if (host.binary) return [hosts.alphaA,hosts.alphaB];
    if (state.parent) return [state.parent,...state.bodies];
    if (subject.moon) {
      const family=systems[subject.parentId];
      return [host,family.parent,...family.moons];
    }
    if (subject!==host && !state.bodies.includes(subject)) return [host,...fields.inner.bodies];
    return [host,...state.bodies];
  }
  function showPortrait(planet,fromZoom=false) {
    clearPress();
    const host=currentHost();
    const subject=planet || state.parent || host;
    if ($('universe').classList.contains('minimal')) $('clearSky').click();
    if (state.picked!==(planet?.id || null)) {
      if (!state.inspecting) scene.releaseLock(true);
      else scene.follow(false);
      state.picked=planet?.id || null;
      setScrubPeriod();
      bodyDetail(planet);
    }
    const switching=state.inspecting;
    state.inspecting=true;
    $('detailClock').hidden=false;
    $('mapClock').hidden=true;
    $('universe').classList.add('inspecting');
    $('inspection').inert=false;
    $('inspection').hidden=false;
    $('exitPortrait').textContent=state.aligned?'返回横排':state.parent?'返回卫星系':'返回轨道';
    $('scene').setAttribute('aria-label',subject.name+'特写，拖动环视，向下滚动返回');
    const solarDisc=state.host==='sun' && !planet && !state.parent;
    window.buildPortrait({state,host,planet:planet || state.parent,link,refresh:syncSunLayer,
      setPhase:scene.setPhase,sources:solarDisc?showSunSources:sources});
    syncSunLayer();
    addMoonLink($('bodyPanel'),subject);
    $('portraitStrip').replaceChildren();
    for (const body of portraitGallery(subject)) {
      const button=document.createElement('button');
      button.title=body.name;
      button.setAttribute('aria-label',body.name+'特写');
      button.setAttribute('aria-pressed',body===subject);
      button.innerHTML=thumbnail(body);
      button.onclick=()=>{
        if (body.binary) state.host=body.art;
        showPortrait(body.period && body!==state.parent ? body : null);
      };
      $('portraitStrip').append(button);
    }
    drawThumbnails($('portraitStrip'));
    syncLock();
    scene.focus(true,switching,fromZoom);
    const focus=switching?$('portraitStrip').querySelector('[aria-pressed=true]'):$('exitPortrait');
    if (!fromZoom) {
      focus.focus({preventScroll:true});
      if (matchMedia('(max-width:820px)').matches) $('viewport').scrollIntoView({block:'nearest'});
    }
  }
  function closePortrait(fromZoom=false) {
    if (!state.inspecting) return;
    state.inspecting=false;
    $('universe').classList.remove('inspecting');
    $('inspection').inert=true;
    scene.focus(false,false,fromZoom);
    renderView(true);
    $('scene').focus({preventScroll:true});
  }
  $('exitPortrait').onclick=()=>closePortrait();
  $('starDetail').onclick=()=>showPortrait(null);
  function bodyDetail(planet) {
    const card=$('planetInfo');
    card.hidden=!planet;
    voyage.selection(planet);
    if (!planet) return;
    card.innerHTML='<button aria-label="关闭天体详情" id="closePlanet">'+icon('close')+'</button>'+
      '<div class="planetHeading">'+thumbnail(planet)+'<div><small>'+
      (planet.kind || (state.host==='sun'?'已确认行星 · NASA 模型':'已确认行星 · 艺术示意'))+
      '</small><h2>'+planet.name+'</h2></div></div>'+
      '<dl><div><dt>轨道半长轴</dt><dd>'+distanceLabel(planet)+'</dd></div><div><dt>公转周期</dt><dd>'+periodLabel(planet)+'</dd></div>'+
      '<div><dt>平均半径</dt><dd>'+(planet.radius?planet.radius+' km':'待约束')+'</dd></div></dl>'+
      '<div class="row bodyActions"><button id="follow">'+icon('focus')+' 跟随</button>'+
      '<button id="bodyPortrait">'+icon('expand')+' 特写</button>'+
      '<button id="orbitSource">轨道来源 '+icon('info')+'</button></div>';
    if(currentHost().voyage)voyage.describe(card,planet);
    addMoonLink(card,planet);
    drawThumbnails(card);
    $('follow').hidden=state.aligned;
    $('follow').onclick=()=>scene.follow(!state.following);
    scene.follow(state.following);
    $('bodyPortrait').onclick=()=>showPortrait(planet);
    $('closePlanet').onclick=()=>selectBody(null);
    $('orbitSource').onclick=currentHost().voyage?voyage.explain:mapHelp;
  }
  function setScrubPeriod() {
    const host=currentHost();
    const selected=lockedPlanet();
    state.span=host.binary ? pair.periodYears*365.25 : (selected || state.bodies.at(-1)).period;
    state.start=Math.floor(state.days/state.span)*state.span;
    $('scrub').title='拖动时间 · '+(host.binary ? '双星' : (selected || state.bodies.at(-1)).name)+' 的一个周期';
  }
  const doublePressMs=400;
  let lastPress;
  function clearPress() {
    clearTimeout(lastPress?.timer);
    lastPress=null;
  }
  function activateBody(id,event) {
    if (state.map || !event.detail) return selectBody(id);
    const {currentTarget:button,timeStamp:time,clientX:x,clientY:y}=event;
    const repeat=lastPress?.button===button && lastPress.id===id && time-lastPress.time<=doublePressMs &&
      (event.detail===2 || Math.hypot(x-lastPress.x,y-lastPress.y)<18);
    if (repeat) return showPortrait(sceneBody(id));

    // Lock immediately. Delay only unlocking so a second tap on a moving
    // target can open its portrait without losing the camera's anchor.
    const unlock=state.picked===id;
    if (unlock) clearPress();
    else selectBody(id);
    lastPress={button,id,time,x,y};
    if (unlock) lastPress.timer=setTimeout(()=>selectBody(null),doublePressMs);
  }
  function selectBody(id) {
    clearPress();
    if ($('universe').classList.contains('minimal')) $('clearSky').click();
    if (state.map) {
      if (id===state.host) toggleMap();
      else enter(id);
      return;
    }
    if (currentHost().binary) {
      scene.releaseLock(true);
      state.host=id;
      renderView(true);
      for (const b of $('planetStrip').children) b.setAttribute('aria-pressed',b.dataset.id===id);
      return;
    }
    scene.releaseLock(true);
    state.picked = id===state.picked ? null : id;
    setScrubPeriod();
    bodyDetail(lockedPlanet());
    syncLock();
    scene.schedule();
  }
  document.addEventListener('keydown',e=>{
    if (e.key==='Escape' && !$('details').open && !$('leafStage').open && !$('budgetStage').open && !state.hidden) {
      if (state.inspecting) { closePortrait(); return; }
      if ($('universe').classList.contains('minimal')) { $('clearSky').click(); return; }
      if (state.map && state.near.escape()){ e.preventDefault();return; }
      if (state.picked && !state.map) selectBody(null);
      else if (state.map || state.parent) toggleMap();
    }
  });
  function buildStrip() {
    clearPress();
    const strip=$('planetStrip');
    strip.replaceChildren();
    state.field=fields[state.range];
    state.bodies=currentHost().planets;
    if (state.parent) state.bodies=systems[state.parent.id].moons;
    else if (state.host==='sun' && !state.aligned) state.bodies=state.field.bodies;
    // Keep the range controls and default time span tied to the main bodies.
    // Secondary objects share the scene and are individually selectable.
    state.sceneBodies=state.bodies;
    if (state.host==='sun' && !state.parent && !state.aligned && !state.map) {
      const mainBelt=state.range==='planets' ? solar.minors.filter(body=>fields.inner.bodies.includes(body)) : [];
      const moons=state.bodies.flatMap(body=>systems[body.id]?.moons || []);
      state.sceneBodies=[...state.bodies,...mainBelt,...moons];
    }
    if (state.picked && !lockedPlanet()) state.picked=null;
    setScrubPeriod();
    strip.setAttribute('aria-label',currentHost().binary?'选择双星分量':state.parent?'选择卫星':'选择轨道天体');
    if (currentHost().binary) {
      for (const id of ['alphaA','alphaB']) {
        const button=document.createElement('button');
        button.dataset.id=id;
        button.setAttribute('aria-pressed',state.host===id);
        button.innerHTML='<img alt="" src="art/'+id+'.webp"><span>'+hosts[id].short+'</span>';
        button.onclick=event=>activateBody(id,event);
        strip.append(button);
      }
    }
    for (const p of state.bodies) {
      const button=document.createElement('button');
      button.dataset.id=p.id;
      button.title=planetLabel(p);
      button.setAttribute('aria-label',p.name);
      button.setAttribute('aria-pressed','false');
      button.innerHTML=thumbnail(p)+'<span>'+p.short+'</span>';
      button.onclick=event=>activateBody(p.id,event);
      strip.append(button);
    }
    drawThumbnails(strip);
    strip.scrollLeft=0;
  }
  function setRange(range) {
    if (state.range===range && !state.parent) return;
    scene.rememberView();
    const previousView=state.parent?solarView:scene.angles();
    state.parent=null;
    state.range=range;
    const field=fields[range];
    setRate(field.rate);
    buildStrip();
    renderView(false,previousView);
  }
  for (const button of $('solarNav').querySelectorAll('[data-range]')) {
    button.onclick=()=>setRange(button.dataset.range);
  }
  $('beltSwitch').onclick=()=>{
    state.belts=!state.belts;
    $('beltSwitch').setAttribute('aria-pressed',state.belts);
    scene.schedule();
  };

  let beforeMoons,solarView;
  function enterMoons(parent,moon=null) {
    if (state.inspecting) closePortrait();
    scene.rememberView();
    if (!state.parent) {
      const {range,aligned,measured,picked,linear,physical}=state;
      solarView=scene.angles();
      beforeMoons={range,aligned,measured,picked,linear,physical};
      if (!moon && state.bodies.includes(parent)) beforeMoons.picked=parent.id;
    }
    Object.assign(state,{parent,picked:moon?.id || null,aligned:false,measured:false,linear:state.physical});
    const initialRate={earth:1,mars:.02,jupiter:.2,saturn:.2,uranus:.2,neptune:.2,pluto:.2};
    setRate(initialRate[parent.id]);
    buildStrip();
    renderView();
    scene.fade();
  }
  function leaveMoons(fromZoom=false) {
    scene.rememberView(fromZoom);
    Object.assign(state,beforeMoons,{parent:null});
    setRate(fields[state.range].rate);
    buildStrip();
    renderView(false,solarView);
  }
  function addMoonLink(node,body) {
    if (state.parent) return;
    const family=systems[body.parentId || body.id];
    if (!family) return;
    const button=document.createElement('button');
    button.className='moonLink';
    const label=body.moon ? body.parentName+'卫星系' : '探索卫星系';
    button.innerHTML=icon('orbit')+' '+label+' · '+family.moons.length+' 颗';
    button.onclick=()=>enterMoons(family.parent,body.moon ? body : null);
    node.append(button);
  }
  $('satelliteMenu').onclick=()=>{
    modal('卫星系','<div id="moonMenu" class="hostMenu"></div><p>收录 7 个主天体的 21 颗代表性卫星。局部轨道以主天体为中心，距离单位为千米。</p>');
    const menu=$('moonMenu');
    for (const {parent,moons} of Object.values(systems)) {
      const button=document.createElement('button');
      button.innerHTML=thumbnail(parent)+'<span>'+parent.name+'</span><small>'+moons.length+' 颗</small>';
      button.onclick=()=>{
        $('details').close();
        enterMoons(parent);
      };
      menu.append(button);
    }
    drawThumbnails(menu);
  };
  function solarControls() {
    const local=!!state.parent;
    const active=state.host==='sun' && !state.map && !state.aligned;
    $('universe').classList.toggle('satellites',local);
    $('solarNav').hidden=!active;
    for (const button of $('solarNav').querySelectorAll('[data-range]')) {
      button.setAttribute('aria-pressed',!local && button.dataset.range===state.range);
    }
    $('satelliteMenu').setAttribute('aria-pressed',local);
    $('planeTools').hidden=!active;
    $('axis').hidden=state.aligned || active;
    $('beltSwitch').hidden=!active || local;
    $('beltSwitch').textContent=state.range==='outer'?'柯伊伯带':'小行星带';
    $('beltSwitch').setAttribute('aria-pressed',state.belts);
    $('starDetail').setAttribute('aria-label',local?'查看'+state.parent.name+'特写':'查看恒星特写');
    $('starDetail').title=$('starDetail').getAttribute('aria-label');
    if (!active) return;
    if (local) {
      $('bioPanel').hidden=true;
      $('stripInfo').querySelector('span').textContent='卫星轨道';
      $('systemName').textContent=state.parent.name;
      $('factsLine').textContent='卫星系 · 展示 '+state.bodies.length+' 颗卫星 · km';
      $('backMap').querySelector('span').textContent='返回太阳系';
      $('scene').setAttribute('aria-label',state.parent.name+'卫星系，拖动旋转，滚轮缩放');
    } else if (state.range!=='planets') {
      $('factsLine').textContent=state.range==='inner'?'内太阳系 · 四颗行星与主带天体':'外太阳系 · 四颗巨行星与四颗矮行星';
      $('stripInfo').querySelector('span').textContent='轨道来源';
    }
  }
  function buildHostMenu(node) {
    node.replaceChildren();
    for (const id of featured) {
      const h=hosts[id];
      const button=document.createElement('button');
      if (node===$('mapList')) {
        button.dataset.host=id;
        if (id===state.host) button.setAttribute('aria-current','true');
        const highlight=value=>{state.hover=value;scene.schedule();};
        button.onpointerenter=button.onfocus=()=>highlight(id);
        button.onpointerleave=button.onblur=()=>highlight(null);
      }
      button.innerHTML='<canvas width="100" height="100"></canvas><span>'+h.name+
        '</span><small>'+(h.pc?h.pc.toFixed(2)+' pc':'原点')+'</small>';
      window.paintStar(button.querySelector('canvas'),h.art);
      button.onclick=()=>{
        if ($('details').open) $('details').close();
        enter(id);
      };
      node.append(button);
    }
  }
  for (const id of Object.keys(stars)) {
    const button=document.createElement('button');
    button.dataset.host=id;
    button.innerHTML='<canvas width="96" height="96"></canvas>'+hosts[id].name;
    window.paintStar(button.querySelector('canvas'),hosts[id].art);
    button.onclick=()=>enter(id);
    $('quickHost').append(button);
  }
  $('systems').onclick=()=>{
    if(state.map){state.near.selectInput();return;}
    modal('选择恒星系','<div id="hostMenu" class="hostMenu"></div><p>有已确认行星的系统可切换光合生物。半人马座 α A 与 B 共享双星轨道视图。</p>');
    buildHostMenu($('hostMenu'));
    voyage.suggestions($('detailBody'));
    const browse=document.createElement('button');browse.id='ncOpenCatalogue';browse.textContent='打开 10 pc 星表 · 搜索恒星与行星';
    browse.onclick=()=>{$('details').close();toggleMap();state.near.selectInput();};
    $('hostMenu').before(browse);
  };
  const hint=$('bioPanel').querySelector('.bioHint');
  hint.innerHTML='<output id="shapeIndex"></output><select id="condition" aria-label="培养光照"></select>';
  const conditionMenu=$('condition');
  let studyDocked=false, controlsExpanded=false;
  function syncBandLayout() {
    const canFold=studyDocked && state.band;
    state.compactBand=canFold && !controlsExpanded;
    $('bioPanel').classList.toggle('compactBand',state.compactBand);
    const more=$('bandMore');
    more.hidden=!canFold;
    more.setAttribute('aria-expanded',canFold && controlsExpanded);
    const action=controlsExpanded?'收起':'展开';
    more.querySelector('span').textContent=action;
    more.title=action+'光量示意带控制';
    more.setAttribute('aria-label',more.title);
    const profileLabel=organism().code+' · '+(getIndex()===undefined?'距离示意':conditions[organism().condition]);
    $('bandTargetLabel').textContent=state.compactBand ? profileLabel : '假设目标光量 T';
    $('relativeLight').setAttribute('aria-label','假设目标光量 T，'+profileLabel);
    $('relativeReadout').textContent=(state.compactBand?'T ':'')+state.target.toFixed(2)+'×';
    scene.schedule();
  }
  function setStudyDocked(value) {
    if (studyDocked===value) return;
    studyDocked=value;
    controlsExpanded=false;
    syncBandLayout();
  }
  $('bandMore').onclick=()=>{
    controlsExpanded=!controlsExpanded;
    syncBandLayout();
  };
  conditionMenu.onchange=()=>{
    organism().condition=conditionMenu.value;
    syncBiology();
  };
  function syncBiology() {
    for (const button of $('life').children) {
      button.setAttribute('aria-pressed',button.dataset.org===state.organism);
    }
    const index=getIndex();
    const research=index!==undefined;
    $('shapeIndex').textContent=research ? '历史 C = '+index.toFixed(4) : '仅距离示意 · 暂无相容度';
    conditionMenu.hidden=!research;
    if (research && conditionMenu.dataset.org!==state.organism) {
      conditionMenu.dataset.org=state.organism;
      conditionMenu.replaceChildren();
      for (const row of profileRows.filter(item=>item.org===state.organism)) {
        conditionMenu.add(new Option(conditions[row.condition],row.condition));
      }
      conditionMenu.disabled=conditionMenu.options.length===1;
    }
    conditionMenu.value=organism().condition;
    $('understand').querySelector('span').textContent=research ? '吸收谱与相容度对照' : '怎样解读这条光带？';
    state.target=research ? sharedTarget : organism().target;
    $('relativeLight').value=state.target;
    syncBandLayout();
    setClimate(state.water,state.waterRay);
    const au=currentHost().anchor*Math.sqrt((index??1)/state.target);
    $('teachAU').textContent=Number.isFinite(au)?window.OrbitLight.au(au,4):'';
    $('bandToggle').setAttribute('aria-checked',state.band);
    $('bioPanel').classList.toggle('muted',!state.band);
    $('offText').hidden=state.band;
    $('openData').querySelector('span').textContent=research?'5 条吸收谱 · 15 个相容度值':'光量示意说明';
    onStudyChange();
  }
  for(const [id,bio] of Object.entries(organisms)) {
    const button=document.createElement('button');
    button.dataset.org=id;
    button.innerHTML='<img alt="" src="art/'+id+'.webp"><span><strong>'+bio.code+'</strong><em>'+bio.name+'</em></span><i></i>';
    button.onclick=()=>setOrganism(id);
    $('life').append(button);
  }
  function setOrganism(id) {
    if (!Object.hasOwn(organisms,id)) return;
    state.organism=id;
    syncBiology();
  }
  $('bandToggle').onclick=()=>{
    controlsExpanded=false;
    state.band=!state.band;
    syncBiology();
  };

  $('relativeLight').oninput=event=>{
    if (getIndex()===undefined) organism().target=Number(event.target.value);
    else sharedTarget=Number(event.target.value);
    syncBiology();
  };
  function spectrumSources() {
    return '<p>历史模型光子谱取自 PHOENIX / BT-Settl 的 1 nm 分箱。太阳、比邻星、TRAPPIST-1 分别取 5800、2900、2600 K。2600 K 来自 cool 包，另两组来自 hot 包，跨包比较可能受网格版本影响。模型文件与列名见恒星光谱页。</p>'+
      '<p>历史相容度 C 使用 400–750 nm 等总光子条件。每条恒星光子谱与单位面积整细胞吸收谱的重叠值，除以太阳与 PCC 6803 模拟太阳光状态的重叠值，得到无量纲比值。此量仅比较谱形。</p>'+
      '<p>PCC 6803 和 PCC 6912 沿用图 6B、6A 的历史数字化曲线。基准为第 21 天 SOL 条件下的 PCC 6803，作者逐点数表仍待核实。'+link('https://doi.org/10.3389/fpls.2023.1070359','Battistuzzi 等（2023）')+'</p>'+
      '<p>MBIC 11017 取图 1a 的作者归一数表。站内吸收权重按窗口再次归一。'+link('https://doi.org/10.1111/nph.70188','Oliver 等（2025）')+' · '+link('https://doi.org/10.5281/zenodo.15308510','Zenodo 数据')+' · '+link('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0')+'</p>';
  }
  function compareShapes() {
    const canvas=$('signals');
    const width=canvas.clientWidth;
    const height=canvas.clientHeight;
    const ctx=canvas.getContext('2d');
    canvas.width=width*2;
    canvas.height=height*2;
    ctx.scale(2,2);
    const base=height-24;
    const xAt=wave=>26+(wave-400)/350*(width-44);
    ctx.font='11px monospace';
    ctx.textAlign='center';
    ctx.fillStyle='#aab5c4';
    ctx.strokeStyle='#ffffff22';
    ctx.beginPath();
    for (const tick of [400,500,600,700,750]) {
      const x=xAt(tick);
      ctx.fillText(tick,x,height-6);
      ctx.moveTo(x,9);
      ctx.lineTo(x,base);
    }
    for (const level of [0,.5,1]) {
      const y=base-level*(base-9);
      ctx.fillText(level,10,y+3);
      ctx.moveTo(xAt(400),y);
      ctx.lineTo(xAt(750),y);
    }
    ctx.stroke();
    function trace(values,color,weight) {
      const peak=Math.max(...values);
      ctx.strokeStyle=color;
      ctx.lineWidth=weight;
      ctx.beginPath();
      values.forEach((v,i)=>ctx.lineTo(xAt(400.5+i),base-(base-9)*v/peak));
      ctx.stroke();
    }
    trace(currentHost().photons,'#ffd28cb0',1.15);
    for (const row of profileRows) {
      if (row.id!==profileId()) trace(row.data.absorption,row.color+'88',1.05);
    }
    const selected=profileRows.find(row=>row.id===profileId());
    trace(selected.data.absorption,selected.color,2.3);
    const label=organism().code+' · '+conditions[selected.condition];
    $('traceSelection').textContent=label;
    $('traceSelection').style.color=selected.color;
    canvas.setAttribute('aria-label',currentHost().name+'光子谱与五条吸收谱，突出显示'+label);
    for (const button of $('compatibility').querySelectorAll('button')) {
      button.setAttribute('aria-pressed',button.dataset.id===selected.id);
    }
  }
  window.addEventListener('resize',()=>{
    if ($('details').open && $('signals')) compareShapes();
  });
  function showProfiles() {
    const starIds=['sun','proxima','trappist1'];
    const headings=starIds.map(id=>'<th scope="col">'+hosts[id].name+'</th>').join('');
    const rows=profileRows.map(row=>{
      const label=organisms[row.org].code+'<small>'+conditions[row.condition]+'</small>';
      const values=starIds.map(id=>{
        const c=row.data.overlap[id];
        return '<td title="'+c+'" class="'+(id===state.host?'activeHost':'')+'">'+
          '<span>'+c.toFixed(6)+'</span><small>'+c.toFixed(3)+'</small></td>';
      }).join('');
      return '<tr style="--trace:'+row.color+'"><th scope="row"><button data-id="'+row.id+'">'+label+'</button></th>'+values+'</tr>';
    }).join('');
    modal('吸收谱与相容度对照',
      '<div class="traceKey"><span>'+currentHost().name+' · 光子谱</span><output id="traceSelection"></output></div>'+
      '<canvas id="signals" role="img"></canvas>'+
      '<p class="traceNote">波长（nm） · 每条曲线按自身峰值缩放。点选下方培养条件，同时切换星图上的吸收谱。</p>'+
      '<table id="compatibility"><caption>历史相对光谱相容度 C · 400–750 nm 等总光子</caption><thead><tr><th scope="col">菌株与培养光</th>'+headings+'</tr></thead><tbody>'+rows+'</tbody></table>'+
      '<p class="traceNote">以太阳 × PCC 6803 模拟太阳光状态为 1。C 反映谱形匹配程度，无法单独预测生长。</p>'+
      '<details><summary>数据来源与归一化</summary>'+spectrumSources()+'</details>'+
      '<button class="researchLink" id="bandMethod">光量示意带怎样绘制？ '+icon('info')+'</button>');
    for (const button of $('compatibility').querySelectorAll('button')) {
      button.onclick=()=>{
        const row=profileRows.find(item=>item.id===button.dataset.id);
        state.organism=row.org;
        organism().condition=row.condition;
        syncBiology();
        compareShapes();
      };
    }
    $('bandMethod').onclick=explain;
    compareShapes();
  }
  function explain() {
    const host=currentHost();
    const index=getIndex();
    const research=index!==undefined;
    const reference=host.reference+(state.host==='gj411'?'':'的半长轴');
    const assumption=research ?
      '采用历史相对光谱相容度 C = '+index.toFixed(4)+'（'+conditions[organism().condition]+'）。三颗有历史谱形的恒星共用目标光量 T，便于比较吸收谱形的影响。' :
      '此恒星缺少配套的光谱相容度，仅演示距离效应。各菌株的预设光量为独立假设，切换时改变的是目标光量 T。';
    modal('光量示意带 · 教学情景',
      '<p>绿色表示接近假设目标光量，黄色约相差 2 倍，红色约相差 4 倍，更远处逐渐淡出。金色虚线表示 Q = T。若同时开启传统液态水宜居带，浅蓝底色只表示气候参考范围，光量仅保留金色目标线。</p>'+
      '<h3>'+host.name+' × '+organism().code+'</h3><p>'+assumption+'</p>'+
      '<p>把'+reference+'取作参考半径 r₀，约定该处未加权光量为 1。示意光量 Q = '+(research?'C × ':'')+'(r₀/r)²。金色虚线满足 Q = T，当前 T 为 '+state.target.toFixed(2)+' 倍。调高目标值后，光带会向恒星靠近。</p>'+
      '<p>各系统单独选取参考轨道，无法用光带宽度比较绝对辐照。图中未引入实测光补偿点、光饱和与抑制阈值、大气或气候，颜色只描述假设情景。</p>'+
      (research?'<button class="researchLink" id="researchProfiles">查看吸收谱与相容度 '+icon('wave')+'</button>':''));
    if (research) $('researchProfiles').onclick=showProfiles;
  }
  $('learn').onclick=explain;
  $('openData').onclick=$('understand').onclick=()=>getIndex()===undefined ? explain() : showProfiles();
  function provenance(host) {
    if(host.voyage)return VUI.sources(host,link);
    const extra=host.paper?link(host.paper,'原论文'):link(host.periodSource,'恒星公转周期表');
    return '<p>'+host.note+' '+link(host.source,host.citation)+' · '+extra+'</p>'+(host.binary?binaryInfo:'');
  }
  const mapNote='<p>太阳为原点。赤经、赤纬与距离确定三维位置。环线、星下垂线与刻度是赤道参考面上的距离示意，金圈标记 10 pc。亮点大小和辉光便于定位，背景星尘仅作示意。近邻目录沿用各条目的参考历元，未自行外推到今天。半人马座 α A/B 在此比例下几乎重合，可用列表分别进入。</p>';
  const solarNotes='<h3>黄道参考面与卫星</h3><p>太阳系以 J2000 平黄道面为水平面，画面角度表示镜头相对参考面的仰角。点击「黄道侧视」沿黄道面观察。侧视时平面光带的投影接近零。月球轨道倾角相对黄道面，其他卫星相对主天体赤道面。卫星的相位、升交点和近心点方向用于演示，海卫一按大于 90° 的倾角逆行。局部轨道总览采用示意平行光，特写使用日心方向。冥卫一按冥王星中心距绘制。</p>'+
    '<p>特写与全景共用模拟时钟。滚轮沿当前方向拉近。双击天体或点「特写」时，默认视角下的部分目标会自动同框。拖动可绕目标环视，选择「同框」会转向另一颗天体。主天体的赤道方向参考 '+link('https://naif.jpl.nasa.gov/pub/naif/generic_kernels/pck/pck00011.tpc','NAIF PCK00011')+' 在 J2000 的自转极。月面朝向、自转相位、表面光照和背景星空为示意。</p>'+
    '<p>在太阳系总览中，舒展比例和线性距离会根据邻近轨道的间隙收紧卫星轨道，必要时一起缩小主天体和卫星。视线重叠时，卫星轨道线在日心轨道线旁留出空隙。选择「卫星系」可看完整轨道。选择「真实比例」可用同一长度标尺比较日心距离、主卫间距和半径。</p>'+
    '<p>卫星轨道见 NASA 行星资料表 · '+Object.values(systems).map(({parent})=>link(solar.moonReferences[parent.id],parent.name)).join(' · ')+
    '。半径见 '+link(solar.satelliteRadii,'JPL 卫星物理参数')+'。半径和距离换算采用 '+link('https://ssd.jpl.nasa.gov/astro_par.html','1 AU = 149,597,870.7 km')+'。</p>'+
    '<h3>主带与海王星外天体</h3><p>主带粒子取 2.1–3.3 AU，'+link('https://science.nasa.gov/solar-system/kuiper-belt/facts/','柯伊伯带主体')+'取 30–50 AU。两条带的点数、厚度和分布为视觉示意。虚线表示有独立轨道资料的小天体。阋神星属于离散盘。</p>'+
    '<p>冥王星采用 Standish 与 Williams 表 8.10.2 的 J2000 根数，其余五颗采用 van Buitenen 转录的小行星中心资料（历元 JD 2461200.5）。按各自历元和表列周期推进固定轨道。</p>'+
    solar.minors.map(p=>'<p>'+p.name+' · '+link(p.refs[0],'轨道')+' · '+link(p.refs[1],'半径')+'</p>').join('');
  const simNote='<p>太阳系采用 JPL 表 1 的 J2000 轨道根数，按恒星公转周期推进固定的开普勒椭圆，起点在 J2000.0 之后 2,000 天。地球位置用地月质心。省略长期变化与摄动，画面仅供演示。系外行星采用共面示意方向和初相位，偏心率取目录同解中心值。比邻星采用文献圆轨道拟合，TRAPPIST-1 以示意圆轨道绘制，偏心率未采用。</p>'+
    '<p>单击轨道天体或底栏缩略图即可锁定，双击进入特写。再次单击已锁定的目标可解除锁定。拖动旋转，松开后短暂滑行，按下可停止。滚轮向上逐步放大轨道，至近端进入锁定天体的特写。反向滚动可中途折返，继续向下可进入近邻星空。在近邻星图朝太阳继续放大会进入日心环视。缩小返回星图。进入恒星系轨道请点相应按钮。</p>';
  const directionNote='<h3>邻星方向</h3><p>将恒星系缩到约 0.5×，点星名可进入相应系统。蓝白星点按目录方向定位，单箭头指向可用画面外的恒星，双箭头表示镜头后方。距离从当前恒星算起，单位为秒差距（pc）。半人马座 α A/B 共用 A 的方向标记，进入后可切换分量。</p>'+
    '<p>方向按各星目录历元的坐标估算，未校正自行。太阳系采用 J2000 平黄道坐标。其他恒星系沿用同一背景坐标，轨道面的朝向为展示假设。银河和远景星尘为背景示意。近邻星图中的彩色星点即使没有名称标签，也可以点选查阅目录。</p>';
  function mapHelp() {
    modal(state.map?'三维近邻星空':'轨道与比例',
      window.AtlasReading.purpose('space')+
      (state.map?mapNote+state.near.method():(currentHost().binary?'':simNote)+provenance(currentHost()))+
      '<h3>距离比例</h3><p>邻域的压缩距离按 asinh(d / 0.5 pc) 显示。舒展视图按星心距离的幂次压缩，线性距离和真实比例保留行星绕恒星的轨道几何。透视会影响屏幕上的间距。各系统单独取景。</p>'+sizeSources+
      (!state.map && !state.parent && !state.aligned?directionNote:'')+
      (!state.map && state.host==='sun'?solarNotes:''));
  }
  $('mapHelp').onclick=mapHelp;
  $('stripInfo').onclick=mapHelp;
  function sources() {
    const rows=featured.map(k=>hosts[k]).map(host=>'<details><summary>'+host.name+' · '+host.planets.length+' 颗</summary>'+provenance(host)+'</details>');
    modal('星图数据来源 · v0.8.6','<p class="publicRefs"><a href="credits.html" target="_blank" rel="noopener noreferrer">数据、署名与非商业使用说明</a></p>'+(currentHost().voyage&&!state.map?VUI.sources(currentHost(),link):'')+'<h3>原有恒星和行星</h3><p>2026-12-15 核对 NASA 系外行星档案和 JPL 行星参数。行星计数仅含已确认行星，矮行星、小行星和卫星另列。轨道表显示文献中心值，误差与备选解见原始资料。</p>'+rows.join('')+
      state.near.method()+'<p>既有六个近邻场景沿用 '+link(censusUrl,'Reylé 等（2021）表 A.1')+' 的天球坐标和视差。TRAPPIST-1 位于 10 pc 外，采用 NASA 档案坐标及 '+link('https://academic.oup.com/view-large/403121406','距离表')+' 的 12.43 pc。</p>'+
      '<h3>光子谱与整细胞吸收谱</h3>'+spectrumSources()+
      '<p>太阳、比邻星、TRAPPIST-1 的光量示意带使用 5 条吸收谱对应的 15 个历史相容度。巴纳德星、GJ 411 和波江座 ε 的教学目标线仅演示距离效应。绝对光谱、轨道 PFD 与 气候参考带（ExoColumn / K14）另在「研究」中给出。</p>'+
      '<h3>示意与尺度</h3>'+simNote+mapNote+directionNote+sizeSources+solarNotes+
      '<h3>图像与模型</h3><p>太阳系行星球面采用 NASA Visualization Technology Applications and Development（VTAD）模型，火星和火卫一、火卫二署名 NASA/JPL-Caltech。几何贴图投影到经纬网格后由本图重建光照，自转方向与展示姿态仅供示意。土星环为程序绘制。</p>'+
      '<p>'+hosts.sun.planets.map(body=>link(window.atlasAssets[body.id].page,body.name)).join(' · ')+'</p>'+
      '<h3>太阳色球 · Hα 656.28 nm</h3>'+sunSources+
      '<p>月球采用 '+link(window.atlasAssets.moon.page,"NASA’s Scientific Visualization Studio · CGI Moon Kit")+' 的 LRO 拼图。火卫一、二由 NASA/JPL-Caltech 提供。以下天体采用 NASA 发布的模型底图，近似为球面。'+
      Object.values(systems).flatMap(system=>system.moons).concat(solar.minors).filter(p=>window.atlasAssets[p.art].page && p.id!=='moon').map(p=>link(window.atlasAssets[p.art].page,p.name)).join(' · ')+'。其余小天体与卫星采用示意纹理。</p>'+
      '<p>系外行星的表面、云层和色彩均为艺术想象。光带仅表示假设光量偏好。生物适生结论还需要额外的物理和生理约束。</p>');
  }
  function renderView(keepCamera=false,previousView=null) {
    const host=currentHost();
    const inMap=state.map;
    $('universe').classList.toggle('starMap',inMap);
    $('universe').classList.toggle('noClock',inMap);
    $('universe').classList.toggle('voyageOrbit',!!host.voyage&&!inMap);
    if(!inMap)$('mapList').hidden=true;
    state.near.travel.sync();
    $('mapClock').hidden=!inMap && !state.aligned;
    $('simulation').hidden=inMap;
    $('stripInfo').querySelector('span').textContent=host.voyage?'目录轨道示意':host.binary?'双星轨道示意':state.host==='sun'?'JPL 椭圆轨道':state.host==='trappist1'?'圆轨道示意':state.host==='proxima'?'圆轨道拟合':'椭圆轨道示意';
    $('infoCard').hidden=inMap||Boolean(host.anchor)||!!host.voyage;
    $('bioPanel').hidden=inMap||!host.anchor||state.aligned;
    $('align').hidden=inMap || !!host.binary || !!state.parent || state.range!=='planets';
    $('align').textContent=state.aligned?'返回轨道':'一字排开';
    $('align').setAttribute('aria-pressed',state.aligned);
    $('measure').hidden=!state.aligned||!radiusKm[state.host];
    $('measure').setAttribute('aria-pressed',state.measured);

    $('clock').hidden=$('scrub').hidden=state.aligned;
    $('lineLegend').hidden=!state.aligned;
    $('lineLegend').textContent=state.measured?'行星半径等比例 · 恒星另计':'按轨道距离排序 · 大小示意';
    if (state.aligned) $('stripInfo').querySelector('span').textContent='比例说明';
    $('universe').classList.toggle('lineup',state.aligned);
    if (!inMap && host.anchor) syncBiology();
    $('systemName').textContent=inMap?'太阳邻域':host.name;
    $('backMap').querySelector('span').textContent=inMap?'返回 '+host.name:'近邻星空';
    $('factsLine').textContent=inMap?'10 pc · 另含区外参照':
      host.type+'  ·  '+(host.pc?distance(host):'太阳系')+'  ·  '+host.planets.length+(host.voyage?' 条轨道示意':' 颗已确认行星');
    if (!inMap && host.pc>10) {
      const external=document.createElement('strong');
      external.textContent='10 pc 外参照';
      $('factsLine').append(external);
    }
    $('quickHost').hidden=inMap||!!host.voyage;
    voyage.render();
    for (const b of $('quickHost').children) b.setAttribute('aria-pressed',b.dataset.host===state.host);
    syncLock();

    $('scene').setAttribute('aria-label',(inMap?'三维近邻星空':host.name+' 轨道图')+'，拖动或用方向键旋转，滚轮或加减键缩放，按 0 复位');
    if (inMap) state.near.show();
    else if (!host.anchor&&!host.voyage) {
      const binaryText=host.binary?'<p>双星绕质心运动 · '+pair.periodYears+' 年</p>':'';
      $('infoCard').innerHTML='<h2>'+host.category+' · '+host.temp+' K</h2>'+binaryText+'<p>'+host.note+'</p>'+
        '<p>双星光场涉及两个光源，此处展示两颗恒星的运动。</p><div class="row bodyActions"><button id="otherPortrait">恒星特写 '+icon('expand')+'</button><button id="moreOrbits">轨道来源 '+icon('book')+'</button></div>';
      $('otherPortrait').onclick=()=>showPortrait(null);
      $('moreOrbits').onclick=mapHelp;
    }
    solarControls();
    showScale();
    bodyDetail(lockedPlanet());
    if (keepCamera) scene.schedule();
    else scene.rebuild(previousView);
  }
  const defaultLinear = id=>id==='proxima';
  const hostViews=new Map();
  function hostSettings() {
    if (state.parent) return beforeMoons;
    const {range,aligned,measured,picked,linear,physical}=state;
    return {range,aligned,measured,picked,linear,physical};
  }
  let returnState;
  function enter(id) {
    if(!Object.hasOwn(hosts,id))return;
    if(state.inspecting)closePortrait();
    const initialized=Boolean(state.span);
    state.hidden=false;
    if (state.map && id===state.host) return toggleMap(false,true);
    if (initialized) {
      hostViews.set(state.host,state.map ? returnState : hostSettings());
      if (state.map) scene.crossfade(false,id);
      else scene.rememberView();
    }
    const settings=hostViews.get(id) || {range:'planets',aligned:false,measured:false,
      picked:null,linear:id==='v-c56'||defaultLinear(id),physical:false};
    if(state.map)state.near.leave();
    Object.assign(state,settings,{host:id,map:false,parent:null});
    setRate(hosts[id].voyage?V.rate(hosts[id]):{sun:fields[state.range].rate,proxima:.5,trappist1:.2,barnard:.2,epsilon:100,gj411:1,alphaA:1000,alphaB:1000}[id]);
    if (!initialized) play(false);
    buildStrip();
    renderView();
    if (initialized && !returnState) scene.fade();
    returnState=null;
  }
  function toggleMap(fromZoom=false,explicitOrbit=false) {
    if(state.map&&scene.atSun()&&!explicitOrbit){scene.backToChart();return;}
    if (state.inspecting) closePortrait();
    if (state.parent) {
      leaveMoons(fromZoom);
      return;
    }
    if ($('universe').classList.contains('minimal')) $('clearSky').click();
    scene.crossfade(!state.map,state.host,fromZoom);
    if (state.map) {
      state.near.leave();
      Object.assign(state,returnState,{map:false});
      returnState=null;
    } else {
      returnState=hostSettings();
      Object.assign(state,{map:true,aligned:false,measured:false,linear:false,physical:false,picked:null});
    }
    buildStrip();
    renderView();
  }
  $('backMap').onclick=()=>toggleMap();
  // Expose only explicit changes, never camera or per-frame state.
  function studyContext() {
    const body = state.map ? null : lockedPlanet() || state.parent;
    const orbitId = body?.moon ? body.parentId : body?.id;
    const planet = currentHost().planets.find(p=>p.id===orbitId);
    return {voyage:!state.map&&currentHost().voyage||null,host:state.host,profile:profileId(),targetQ:state.target,near:state.near.summary(),
      targetAu:currentHost().anchor?currentHost().anchor*Math.sqrt((getIndex()??1)/state.target):null,portrait:state.inspecting,local:!!state.parent,aligned:state.aligned,organism:state.organism,inMap:state.map,
      bandActive:state.band && !!currentHost().anchor && !state.map && !state.aligned && !state.parent && !state.inspecting,
      object:body?.id || null,objectName:body?.name || null,moon:Boolean(body?.moon),
      planet:planet?.id || null};
  }
  function setStudyProfile(id) {
    const row=profileRows.find(item=>item.id===id);
    if (!row || profileId()===id) return;
    state.organism=row.org;
    organism().condition=row.condition;
    syncBiology();
  }
  function setStudyHost(id) {
    if (!Object.hasOwn(hosts,id)) return;
    if (state.inspecting) closePortrait();
    if (state.host!==id || state.map || state.hidden) enter(id);
  }
  function locateOrbit(host,id) {
    if (!hosts[host]?.planets.some(planet=>planet.id===id)) return;
    setStudyHost(host);
    if (state.parent) leaveMoons();
    if (state.aligned) $('align').click();
    if (host==='sun' && !currentHost().planets.some(p=>p.id===id && state.bodies.includes(p))) {
      setRange('planets');
    }
    if (state.picked!==id) selectBody(id);
    else syncLock();
    scene.schedule();
  }
  function setClimate(enabled,ray=true) {
    state.water=Boolean(enabled);
    state.waterRay=Boolean(ray);
    if(currentHost().voyage && !state.map)voyage.render();
    const available=state.water && !currentHost().voyage && !currentHost().binary && !!window.AtlasClimate.zone(state.host).inner;
    $('bioPanel').classList.toggle('waterOn',available);
    $('waterChip').hidden=!available;
    $('waterChip').setAttribute('aria-checked',String(available));
    scene.schedule();
  }
  function pointInTime(host,id) {
    return window.orbitWorld.distanceAt(host,id,state.days);
  }
  enter(state.host);
  return {
    setClimate,pointInTime,trackLight:fn=>{state.lightTick=fn;},
    current:()=>state.host,enter,toggleMap,sources,voyage,
    resumeCatalogue:()=>{state.hidden=false;scene.schedule();onStudyChange();},
    resumeVoyage:()=>{state.hidden=false;voyage.render();scene.schedule();onStudyChange();},
    studyContext,setStudyProfile,setStudyHost,locateOrbit,spectrumSources,setStudyDocked,setOrganism,
    catalogueAction:()=>state.near.research(),catalogueMethods:()=>state.near.method(),
    organismNames:Object.entries(organisms).map(([id,org])=>[id,org.code]),
    names:Object.fromEntries(featured.map(id=>[id,hosts[id]]).map(([id,h])=>[id,{name:h.name,type:h.type,art:h.art,temp:h.temp}])),
    profileNames:profileRows.map(row=>[row.id,organisms[row.org].code+' · '+conditions[row.condition]]),
    hide:()=>{clearPress();closePortrait();state.hidden=true;play(false);}
  };
};
