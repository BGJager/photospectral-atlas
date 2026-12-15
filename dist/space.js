'use strict';
window.createAtlas = function createAtlas({stars,modal,link,censusUrl}) {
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
  // Fixed display radii and artist's palettes keep each object selectable.
  const scales = {sun:[.71,.9,1.02,.77,1.64,1.39,1.21,1.17],trappist1:[.97,1,.79,1,.98,1.18,.91]};
  for (const [key,host] of Object.entries(hosts)) {
    Object.assign(host,window.ORBIT_CATALOG[key],window.POSITIONS[key]);
    host.planets = host.planets.map((planet,index)=>({
      ...planet,short:key==='sun'?planet.name:planet.id,
      art:key==='sun' ? planet.id : key+'-'+planet.id,size:scales[key]?.[index] || 1.13
    }));
  }
  // Illustrative, user-editable targets. The presets are arbitrary scenarios.
  const organisms = {
    pcc6803:{code:'PCC 6803',name:'Synechocystis sp.',target:1},
    pcc6912:{code:'PCC 6912',name:'Chlorogloeopsis fritschii',target:1.4},
    mbic11017:{code:'MBIC 11017',name:'Acaryochloris marina',target:.75}
  };
  const state = {
    host:'trappist1', map:false, hidden:false, picked:null, hover:null, linear:false,
    playing:false, days:0, rate:.2, following:false, band:true, organism:'pcc6912', target:organisms.pcc6912.target
  };
  const currentHost = ()=>hosts[state.host];
  const organism = ()=>organisms[state.organism];
  const scene=window.createScene({state,hosts,selectBody});
  const icon = id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
  const distance = host=>host.pc===0 ? '距离原点 0 pc' : (host.pc*3.26156).toFixed(2)+' 光年';
  const planetLabel = p=>p.name+' · '+p.a+' AU';
  const playButton = $('run');
  const rateOptions = [.02,.1,.2,.5,1,5,20,100,500,1000,2000,5000];
  const pair=window.ALPHA_ORBIT;
  const binaryInfo='<p>两颗恒星绕共同质心公转，十字标记质心。双星周期 '+pair.periodYears+' 年，轨道偏心率 '+pair.eccentricity+
    '，相对半长轴约 '+(pair.semimajorArcsec/pair.parallaxArcsec).toFixed(2)+' AU。演示使用双星轨道平面，初始相位与观察方向为展示设定。</p>'+
    '<p>两星的质心轨道由 A 分量质量分数 '+pair.massFractionA+' 确定。半长轴采用同一组解的角半长轴与视差换算。'+
    link(pair.source,'Akeson 等（2021）表 8')+'</p>';

  function play(value) {
    state.playing = Boolean(value && !state.hidden && !state.map);
    playButton.title = state.playing ? '暂停公转' : '播放公转';
    playButton.setAttribute('aria-label',playButton.title);
    playButton.innerHTML = icon(state.playing?'pause':'play');
    scene.schedule();
  }
  playButton.onclick = ()=>play(!state.playing);
  $('scrub').oninput=event=>{
    play(false);
    state.days=Number(event.target.value);
  };
  $('rewind').onclick = ()=>{
    play(false);
    state.days=0;
    $('elapsed').textContent='+0.00 天';
  };
  function setRate(rate) {
    state.rate=rate;
    $('rate').textContent=rate+' 天/秒';
    $('rate').title='设置模拟速度';
  }
  $('rate').onclick=()=>{
    modal('公转演示速度','<p>每秒推进的模拟天数。下方时间条可拖动，选中行星后以它的一个周期为范围。初始相位为示意。</p><div class="rateGrid"></div>');
    const grid=$('detailBody').querySelector('.rateGrid');
    for(const speed of rateOptions) {
      const button=document.createElement('button');
      button.textContent=speed+' 天/秒';
      button.setAttribute('aria-pressed',state.rate===speed);
      button.onclick=()=>{setRate(speed);$('details').close();};
      grid.append(button);
    }
  };
  document.addEventListener('visibilitychange',()=>{ if (document.hidden) play(false); });

  function toggleScale() {
    state.linear=!state.linear;
    showScale();
    scene.reset();
  }
  function showScale() {
    $('scaleMode').disabled = !state.map && currentHost().planets.length<=1;
    $('scaleMode').hidden = !state.map && !currentHost().planets.length;
    $('scaleMode').textContent = state.linear?'线性距离':'压缩距离';
    $('scaleMode').title = $('scaleMode').disabled ? '单条轨道使用线性比例' : (state.linear?'切换为压缩距离':'切换为线性距离');
    $('scaleMode').setAttribute('aria-pressed',state.linear);
  }
  $('scaleMode').onclick=toggleScale;
  let paintPortrait;
  function showPortrait(planet) {
    play(false);
    const host=currentHost();
    const name=planet ? planet.name : host.name;
    const facts=planet ? host.name+'　·　'+planet.a+' AU　·　'+planet.period+' 天' :
      host.type+'　·　'+host.temp+' K　·　'+(host.pc?distance(host):'太阳系');
    const panel=planet ?
      '<canvas id="portraitArt" width="768" height="768" role="img" aria-label="'+name+'的艺术示意"></canvas>'+
      '<label for="phase">示意相位角 <output id="phaseReadout"></output></label>'+
      '<input id="phase" min="0" max="180" value="62" type="range">' :
      '<img id="portraitArt" src="art/'+host.art+'.webp" alt="'+name+'的艺术示意">';
    const caption=planet ? '拖动滑块改变明暗面。相位角为演示设定，图中纹理和颜色为艺术示意。' :
      '恒星表面与日珥为艺术示意。温度采用恒星资料中的参考有效温度。';
    modal(name+' · 特写','<section class="portrait"><p>'+facts+'</p>'+panel+
      '<p class="caption">'+caption+'</p><div id="portraitStrip"></div></section>');
    if (planet) {
      paintPortrait ||= window.createGlobePainter(384);
      const ctx=$('portraitArt').getContext('2d');
      const slider=$('phase');
      const label=$('phaseReadout');
      const surface=new Image();
      function paint() {
        label.textContent=slider.value+'°';
        ctx.clearRect(0,0,768,768);
        const radius=planet.art==='saturn' ? 147 : 328;
        paintPortrait(ctx,surface,planet.art,384,384,radius,-2.65,Math.cos(slider.value*Math.PI/180));
      }
      slider.oninput=paint;
      surface.onload=paint;
      surface.src='art/'+planet.art+'-surface.webp';
    }
    const gallery=host.binary ? [hosts.alphaA,hosts.alphaB] : [host,...host.planets];
    for (const body of gallery) {
      const button=document.createElement('button');
      button.title=body.name;
      button.setAttribute('aria-label',body.name+'特写');
      button.setAttribute('aria-pressed',body.name===name);
      button.innerHTML='<img alt="" src="art/'+body.art+'.webp">';
      button.onclick=()=>{
        if (body.binary) selectBody(body.art);
        showPortrait(body.period ? body : null);
      };
      $('portraitStrip').append(button);
    }
    $('portraitStrip').querySelector('[aria-pressed=true]').focus({preventScroll:true});
  }
  $('starDetail').onclick=()=>showPortrait(null);
  function bodyDetail(planet) {
    const card=$('planetInfo');
    card.hidden=!planet;
    if (!planet) return;
    card.innerHTML='<button aria-label="关闭行星详情" id="closePlanet">'+icon('close')+'</button>'+
      '<div class="planetHeading"><img alt="" src="art/'+planet.art+'.webp"><div><small>已确认行星 · 艺术示意</small><h2>'+planet.name+'</h2></div></div>'+
      '<dl><div><dt>轨道半长轴</dt><dd>'+planet.a+' AU</dd></div><div><dt>公转周期</dt><dd>'+planet.period+' 天</dd></div></dl>'+
      '<div class="row bodyActions"><button id="follow">'+icon('focus')+' 跟随</button>'+
      '<button id="bodyPortrait">'+icon('expand')+' 特写</button>'+
      '<button id="orbitSource">轨道来源 '+icon('info')+'</button></div>';
    $('follow').onclick=()=>scene.follow(!state.following);
    scene.follow(state.following);
    $('bodyPortrait').onclick=()=>showPortrait(planet);
    $('closePlanet').onclick=()=>selectBody(null);
    $('orbitSource').onclick=mapHelp;
  }
  function setScrubPeriod() {
    const host=currentHost();
    const selected=host.planets.find(p=>p.id===state.picked);
    state.span=host.binary ? pair.periodYears*365.25 : (selected || host.planets.at(-1)).period;
    state.start=Math.floor(state.days/state.span)*state.span;
    $('scrub').title='拖动时间 · '+(host.binary ? '双星' : (selected || host.planets.at(-1)).name)+' 的一个周期';
  }
  function selectBody(id) {
    if (state.map) {enter(id);return;}
    if (currentHost().binary) {
      state.host=id;
      renderView(true);
      for (const b of $('planetStrip').children) b.setAttribute('aria-pressed',b.dataset.id===id);
      return;
    }
    scene.follow(false);
    state.picked = id===state.picked ? null : id;
    setScrubPeriod();
    if (state.picked) play(false);
    bodyDetail(currentHost().planets.find(p=>p.id===state.picked));
    for (const b of $('planetStrip').children) b.setAttribute('aria-pressed',b.dataset.id===state.picked);
    scene.schedule();
  }
  document.addEventListener('keydown',e=>{
    if (e.key==='Escape' && !$('details').open && !state.hidden) {
      if (state.picked) selectBody(null);
      else if (state.map) enter(state.host);
    }
  });
  function buildStrip() {
    const strip=$('planetStrip');
    strip.replaceChildren();
    setScrubPeriod();
    strip.setAttribute('aria-label',currentHost().binary?'选择双星分量':'选择已确认行星');
    if (currentHost().binary) {
      for (const id of ['alphaA','alphaB']) {
        const button=document.createElement('button');
        button.dataset.id=id;
        button.setAttribute('aria-pressed',state.host===id);
        button.innerHTML='<img alt="" src="art/'+id+'.webp"><span>'+hosts[id].short+'</span>';
        button.onclick=()=>selectBody(id);
        strip.append(button);
      }
    }
    for (const p of currentHost().planets) {
      const button=document.createElement('button');
      button.dataset.id=p.id;
      button.title=planetLabel(p);
      button.setAttribute('aria-label',p.name);
      button.setAttribute('aria-pressed','false');
      button.innerHTML='<img alt="" src="art/'+p.art+'.webp"><span>'+p.short+'</span>';
      button.onclick=()=>selectBody(p.id);
      strip.append(button);
    }
    strip.scrollLeft=0;
  }
  function buildHostMenu(node) {
    node.replaceChildren();
    for (const [id,h] of Object.entries(hosts)) {
      const button=document.createElement('button');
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
    modal('选择恒星系','<div id="hostMenu" class="hostMenu"></div><p>有已确认行星的系统可切换光合生物。半人马座 α A 与 B 共享双星轨道视图。</p>');
    buildHostMenu($('hostMenu'));
  };
  function syncBiology() {
    for (const button of $('life').children) {
      button.setAttribute('aria-pressed',button.dataset.org===state.organism);
    }
    state.target=organism().target;
    $('relativeLight').value=state.target;
    $('relativeReadout').textContent=state.target.toFixed(2)+'×';
    $('bandToggle').setAttribute('aria-checked',state.band);
    $('bioPanel').classList.toggle('muted',!state.band);
    $('offText').hidden=state.band;
    scene.schedule();
  }
  for(const [id,bio] of Object.entries(organisms)) {
    const button=document.createElement('button');
    button.dataset.org=id;
    button.innerHTML='<img alt="" src="art/'+id+'.webp"><span><strong>'+bio.code+'</strong><em>'+bio.name+'</em></span><i></i>';
    button.onclick=()=>{
      state.organism=id;
      syncBiology();
    };
    $('life').append(button);
  }
  $('bandToggle').onclick=()=>{state.band=!state.band;syncBiology();};

  $('relativeLight').oninput=event=>{
    organism().target=Number(event.target.value);
    syncBiology();
  };
  function explain() {
    const host=currentHost();
    modal('光合宜居带 · 概念示意',
      '<p>如果某一类光合生物需要适量的光，离恒星太近时光照可能过强，太远时又可能不足。绿色代表接近设定值，黄色表示偏离，红色表示偏离更大。虚线标出目标值所在的位置。</p>'+
      '<h3>'+host.name+' × '+organism().code+'</h3>'+
      '<p>将'+host.reference+(state.host==='gj411'?'':'的半长轴')+'设为参考半径 r₀，把这条轨道上的相对光量约定为 1。当前假设适宜光量 T 为 '+state.target.toFixed(2)+' 倍。试着调高 T，绿色虚线就会向恒星靠近。</p>'+
      '<p>每种蓝细菌可以各自保存一个光量假设，刷新页面后恢复预设。三个初始值仅为演示选择，不能据此判断菌株的需光量或耐光性。三种生物的实验文献列在数据来源中。</p>'+
      '<h3>光带如何绘制</h3><p>示意光量 Q = (r₀/r)²。绿色中心满足 Q = T，Q 与 T 相差约 2 倍时为黄色，约 4 倍时为红色，远端逐渐淡出。色阶和参考轨道均为教学设定。</p>'+
      '<p>各系统单独选取参考轨道，光带宽度无法直接比较绝对辐照。此图只演示距离与光量的关系，未引入生物吸收谱、光补偿点、饱和与抑制阈值、大气、液态水或气候，无法判定行星宜居性或生物生长。</p>');
  }
  $('learn').onclick=explain;
  $('understand').onclick=explain;
  function provenance(host) {
    const extra=host.paper?link(host.paper,'原论文'):link(host.periodSource,'恒星公转周期表');
    return '<p>'+host.note+' '+link(host.source,host.citation)+' · '+extra+'</p>'+(host.binary?binaryInfo:'');
  }
  const mapNote='<p>太阳为原点。赤经、赤纬与距离确定三维位置，细虚线连接至赤道参考面。环线标记参考面上的距离，10 pc 圈以金色显示。近邻目录沿用各条目的参考历元，未自行外推到今天。半人马座 α A/B 在此比例下几乎重合，可用列表分别进入。</p>';
  const simNote='<p>行星按目录半长轴排布，采用共面圆轨道。演示按公转周期匀速推进，初始相位和视角为展示设定。行星当前位置不对应观测星历。星体大小经过放大，插图不代表观测到的表面。</p>'+
    '<p>横向拖动改变方位，纵向拖动改变俯仰，滚轮或双指捏合缩放。点中央恒星可看特写，选中行星可查看半长轴和周期。行星明暗按演示几何绘制。线性距离模式适合比较轨道半径，靠近恒星的行星可能被放大的星体遮住。</p>';
  function mapHelp() {
    modal(state.map?'三维近邻星空':'轨道与比例',
      (state.map?mapNote:(currentHost().binary?'':simNote)+provenance(currentHost()))+
      '<h3>距离比例</h3><p>线性模式保留空间半径比例。压缩模式下，邻域距离按 asinh(d / 0.5 pc) 缩放，行星轨道按半长轴的对数排布。每个系统单独缩放。图中的位置会受透视投影影响。</p>');
  }
  $('mapHelp').onclick=mapHelp;
  $('stripInfo').onclick=mapHelp;
  function sources() {
    const rows=Object.values(hosts).map(host=>'<details><summary>'+host.name+' · '+host.planets.length+' 颗</summary>'+provenance(host)+'</details>');
    modal('星图数据来源','<h3>恒星和行星</h3><p>2026-12-15 核对 NASA 系外行星档案和 JPL 行星参数。仅绘制已确认行星，保留各恒星分量的归属。轨道表显示文献中心值，误差与备选解见原始资料。</p>'+rows.join('')+
      '<p>太阳邻域采用 '+link(censusUrl,'Reylé 等（2021）表 A.1')+' 的天球坐标和视差。TRAPPIST-1 位于 10 pc 外，采用 NASA 档案坐标及 '+link('https://academic.oup.com/view-large/403121406','距离表')+' 的 12.43 pc。</p>'+
      '<h3>相对光谱与光合生物</h3><p>恒星光谱页使用历史 PHOENIX / BT-Settl v0.3 分箱数据。太阳、比邻星、TRAPPIST-1 对应 5800、2900、2600 K。恒星光谱页的数据来源提供模型列名和文件摘要。</p>'+
      '<p>光带使用可调的假设光量。菌株标签对应公开研究中的光合生物，预设值仅供交互演示。下列文献用于了解不同光照下的光合生物。</p>'+
      '<p>PCC 6803 与 PCC 6912 · '+link('https://doi.org/10.3389/fpls.2023.1070359','Battistuzzi 等（2023）')+'</p>'+
      '<p>MBIC 11017 · '+link('https://doi.org/10.1111/nph.70188','Oliver 等（2025）')+' · '+link('https://doi.org/10.5281/zenodo.15308510','Zenodo 数据')+'</p>'+
      '<h3>示意与尺度</h3>'+simNote+mapNote+
      '<p>光带是可调的光量偏好示意。星体、细胞图标和背景均为程序生成的插图。系外行星的表面颜色、云纹和地貌为想象绘制。行星气候和生物适生结论需要额外的物理与生理约束。</p>');
  }
  function renderView(keepCamera=false) {
    const host=currentHost();
    const inMap=state.map;
    $('universe').classList.toggle('starMap',inMap);
    $('universe').classList.toggle('noClock',inMap);
    $('mapList').hidden=!inMap;
    $('simulation').hidden=inMap;
    $('stripInfo').querySelector('span').textContent=host.binary?'双星轨道示意':'圆轨道示意';
    $('infoCard').hidden=inMap||Boolean(host.anchor);
    $('bioPanel').hidden=inMap||!host.anchor;
    $('systemName').textContent=inMap?'太阳邻域':host.name;
    $('backMap').querySelector('span').textContent=inMap?'返回 '+host.name:'近邻星空';
    $('factsLine').textContent=inMap?'8 个恒星分量  ·  含 10 pc 外参照':
      host.type+'  ·  '+(host.pc?distance(host):'太阳系')+'  ·  '+host.planets.length+' 颗已确认行星';
    if (!inMap && host.pc>10) {
      const external=document.createElement('strong');
      external.textContent='10 pc 外参照';
      $('factsLine').append(external);
    }
    $('quickHost').hidden=inMap;
    for (const b of $('quickHost').children) b.setAttribute('aria-pressed',b.dataset.host===state.host);
    const noun = inMap?'恒星进入系统':host.binary?'恒星切换分量':'行星查看详情';
    $('gesture').textContent='拖动旋转　·　滚轮缩放　·　点击'+noun;
    $('scene').setAttribute('aria-label',(inMap?'三维近邻星空':host.name+' 轨道图')+'，拖动或用方向键旋转，滚轮或加减键缩放，按 0 复位');
    if (inMap) buildHostMenu($('mapList'));
    else if (!host.anchor) {
      const binaryText=host.binary?'<p>双星绕质心运动 · '+pair.periodYears+' 年</p>':'';
      $('infoCard').innerHTML='<h2>'+host.category+' · '+host.temp+' K</h2>'+binaryText+'<p>'+host.note+'</p>'+
        '<p>双星光场涉及两个光源，此处展示两颗恒星的运动。</p><div class="row bodyActions"><button id="otherPortrait">恒星特写 '+icon('expand')+'</button><button id="moreOrbits">轨道来源 '+icon('book')+'</button></div>';
      $('otherPortrait').onclick=()=>showPortrait(null);
      $('moreOrbits').onclick=mapHelp;
    }
    showScale();
    bodyDetail(null);
    if (keepCamera) scene.schedule();
    else scene.rebuild();
  }
  const defaultLinear = id=>id==='proxima' || hosts[id].planets.length===1;
  function enter(id) {
    Object.assign(state,{host:id,hidden:false,map:false,picked:null,linear:defaultLinear(id),days:0});
    play(false);
    $('elapsed').textContent='+0.00 天';
    setRate({sun:20,proxima:.5,trappist1:.2,barnard:.2,epsilon:100,gj411:1,alphaA:1000,alphaB:1000}[id]);
    buildStrip();
    renderView();
  }
  function toggleMap() {
    state.map=!state.map;
    state.linear=!state.map && defaultLinear(state.host);
    state.picked=null;
    play(false);
    buildStrip();
    renderView();
  }
  $('backMap').onclick=toggleMap;
  syncBiology();
  enter(state.host);
  return {
    current:()=>state.host,enter,toggleMap,sources,
    hide:()=>{state.hidden=true;play(false);}
  };
};
