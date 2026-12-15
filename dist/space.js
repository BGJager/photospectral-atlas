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
  const sizeSources='<h3>半径与画面比例</h3><p>轨道图按同一套示意比例绘制天体，行星半径按幂次压缩。太阳系中的木星视直径在相同景深时约为太阳的一半。线性距离下，内侧轨道限制恒星及行星的展示尺寸，微小行星以亮点标位。横排图将行星按半长轴排序，间隔仅供展示。太阳系及 TRAPPIST-1 可开启「行星等比例」横向比较行星半径，恒星保持独立比例。其余系统的行星采用示意大小。</p>'+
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
    host:'sun', inspecting:false, phase:62, euv:false, aligned:false, measured:false, map:false, hidden:false, picked:null, hover:null, linear:false,
    playing:false, days:0, rate:.2, following:false, band:false, organism:'pcc6912', target:1
  };
  const currentHost = ()=>hosts[state.host];
  const organism = ()=>organisms[state.organism];
  const profileId = ()=>state.organism+'_'+organism().condition;
  const getIndex = ()=>profiles[profileId()].overlap[state.host];
  let sharedTarget=1;
  const scene=window.createScene({state,hosts,selectBody,getIndex,navigate});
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
  $('align').onclick=()=>{
    state.aligned=!state.aligned;
    state.measured=false;
    play(false);
    scene.reset();
    renderView(true);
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
    if (window.atlasAssets[body.art]) {
      return '<canvas width="112" height="112" aria-hidden="true" data-sphere="'+body.art+'"></canvas>';
    }
    return '<img alt="" src="art/'+body.art+'.webp">';
  }
  const paintIcon=window.spheres.painter(drawThumbnails);
  function drawThumbnails(container=$('universe')) {
    for (const canvas of container.querySelectorAll('canvas[data-sphere]')) {
      const art=canvas.dataset.sphere;
      const ctx=canvas.getContext('2d');
      ctx.clearRect(0,0,112,112);
      const view={azimuth:.5,tilt:.13,roll:0,dpr:1};
      paintIcon(ctx,art,56,56,art==='saturn'?24:49,view,-2.96,.78);
    }
  }
  const lockedPlanet=()=>currentHost().planets.find(p=>p.id===state.picked);
  function syncLock() {
    const target=(state.map?null:lockedPlanet()) || currentHost();
    $('lockAction').querySelector('span').textContent=(state.map?'进入 ':'锁定 · ')+target.name;
    $('lockAction').title=state.map?'进入'+target.name:'查看'+target.name+'特写';
    $('lockAction').onclick=()=>state.map ? toggleMap() : showPortrait(lockedPlanet());
    for (const b of $('planetStrip').children) {
      b.setAttribute('aria-pressed',b.dataset.id===(currentHost().binary?state.host:state.picked));
    }
  }
  function navigate(destination) {
    if (destination==='detail') showPortrait(lockedPlanet());
    if (destination==='back') closePortrait();
    if (destination==='map' || destination==='system') toggleMap();
  }
  function showPortrait(planet) {
    play(false);
    const host=currentHost();
    if ($('universe').classList.contains('minimal')) $('clearSky').click();
    if (state.picked!==(planet?.id || null)) {
      scene.follow(false);
      state.picked=planet?.id || null;
      setScrubPeriod();
      bodyDetail(planet);
    }
    state.phase=62;
    state.euv=false;
    const switching=state.inspecting;
    state.inspecting=true;
    $('universe').classList.add('inspecting');
    $('inspection').hidden=false;
    $('exitPortrait').textContent=state.aligned?'返回横排':'返回轨道';
    $('scene').setAttribute('aria-label',(planet||host).name+'特写，拖动旋转，向下滚动返回');
    window.buildPortrait({state,host,planet,link,refresh:scene.schedule,sources});
    const gallery=host.binary ? [hosts.alphaA,hosts.alphaB] : [host,...host.planets];
    $('portraitStrip').replaceChildren();
    for (const body of gallery) {
      const button=document.createElement('button');
      button.title=body.name;
      button.setAttribute('aria-label',body.name+'特写');
      button.setAttribute('aria-pressed',body===(planet||host));
      button.innerHTML=thumbnail(body);
      button.onclick=()=>{
        if (body.binary) state.host=body.art;
        showPortrait(body.period ? body : null);
      };
      $('portraitStrip').append(button);
    }
    drawThumbnails($('portraitStrip'));
    syncLock();
    scene.focus(true,switching);
    const focus=switching?$('portraitStrip').querySelector('[aria-pressed=true]'):$('exitPortrait');
    focus.focus({preventScroll:true});
  }
  function closePortrait() {
    if (!state.inspecting) return;
    state.inspecting=false;
    state.euv=false;
    $('universe').classList.remove('inspecting');
    $('inspection').hidden=true;
    scene.focus(false);
    renderView(true);
    $('scene').focus({preventScroll:true});
  }
  $('exitPortrait').onclick=closePortrait;
  $('starDetail').onclick=()=>showPortrait(null);
  function bodyDetail(planet) {
    const card=$('planetInfo');
    card.hidden=!planet;
    if (!planet) return;
    card.innerHTML='<button aria-label="关闭行星详情" id="closePlanet">'+icon('close')+'</button>'+
      '<div class="planetHeading">'+thumbnail(planet)+'<div><small>已确认行星 · '+
      (state.host==='sun'?'NASA 模型':'艺术示意')+'</small><h2>'+planet.name+'</h2></div></div>'+
      '<dl><div><dt>轨道半长轴</dt><dd>'+planet.a+' AU</dd></div><div><dt>公转周期</dt><dd>'+planet.period+' 天</dd></div>'+
      '<div><dt>行星半径</dt><dd>'+(planet.radius?planet.radius+' km':'待约束')+'</dd></div></dl>'+
      '<div class="row bodyActions"><button id="follow">'+icon('focus')+' 跟随</button>'+
      '<button id="bodyPortrait">'+icon('expand')+' 特写</button>'+
      '<button id="orbitSource">轨道来源 '+icon('info')+'</button></div>';
    drawThumbnails(card);
    $('follow').hidden=state.aligned;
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
    if ($('universe').classList.contains('minimal')) $('clearSky').click();
    if (state.map) {
      if (id===state.host) toggleMap();
      else enter(id);
      return;
    }
    if (currentHost().binary) {
      state.host=id;
      renderView(true);
      for (const b of $('planetStrip').children) b.setAttribute('aria-pressed',b.dataset.id===id);
      return;
    }
    scene.releaseLock();
    state.picked = id===state.picked ? null : id;
    setScrubPeriod();
    if (state.picked) play(false);
    bodyDetail(currentHost().planets.find(p=>p.id===state.picked));
    syncLock();
    scene.schedule();
  }
  document.addEventListener('keydown',e=>{
    if (e.key==='Escape' && !$('details').open && !state.hidden) {
      if (state.inspecting) { closePortrait(); return; }
      if ($('universe').classList.contains('minimal')) { $('clearSky').click(); return; }
      if (state.picked && !state.map) selectBody(null);
      else if (state.map) toggleMap();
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
      button.innerHTML=thumbnail(p)+'<span>'+p.short+'</span>';
      button.onclick=()=>selectBody(p.id);
      strip.append(button);
    }
    drawThumbnails(strip);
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
  const hint=$('bioPanel').querySelector('.bioHint');
  hint.innerHTML='<output id="shapeIndex"></output><select id="condition" aria-label="培养光照"></select>';
  const conditionMenu=$('condition');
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
    $('shapeIndex').textContent=research ? '相容度 C = '+index.toFixed(3) : '仅距离示意 · 暂无相容度';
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
    $('relativeReadout').textContent=state.target.toFixed(2)+'×';
    $('bandToggle').setAttribute('aria-checked',state.band);
    $('bioPanel').classList.toggle('muted',!state.band);
    $('offText').hidden=state.band;
    $('openData').querySelector('span').textContent=research?'5 条吸收谱 · 15 个相容度值':'光量示意说明';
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
  $('bandToggle').onclick=()=>{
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
      '<p>PCC 6803 和 PCC 6912 取图 6 数字化曲线。'+link('https://doi.org/10.3389/fpls.2023.1070359','Battistuzzi 等（2023）')+'</p>'+
      '<p>MBIC 11017 取图 1a 原始数值。'+link('https://doi.org/10.1111/nph.70188','Oliver 等（2025）')+' · '+link('https://doi.org/10.5281/zenodo.15308510','Zenodo 数据')+'</p>';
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
      '<table id="compatibility"><caption>等光子条件下的相对光谱相容度 C</caption><thead><tr><th scope="col">菌株与培养光</th>'+headings+'</tr></thead><tbody>'+rows+'</tbody></table>'+
      '<p class="traceNote">以太阳 × PCC 6803 模拟太阳光状态为 1。C 反映谱形匹配程度，无法单独预测生长。</p>'+
      '<details><summary>数据来源与归一化</summary>'+spectrumSources()+'</details>'+
      '<button class="researchLink" id="bandMethod">光合宜居带怎样绘制？ '+icon('info')+'</button>');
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
      '采用历史相对光谱相容度 C = '+index.toFixed(3)+'（'+conditions[organism().condition]+'）。三颗有光谱的恒星共用目标光量 T，便于比较吸收谱形的影响。' :
      '此恒星缺少配套的光谱相容度，仅演示距离效应。各菌株的预设光量为独立假设，切换时改变的是目标光量 T。';
    modal('光合宜居带 · 概念示意',
      '<p>近处光照可能过强，远处又可能不足。绿色表示接近假设适宜光量，黄色约相差 2 倍，红色约相差 4 倍，更远处逐渐淡出。虚线标记目标光量所在的位置。</p>'+
      '<h3>'+host.name+' × '+organism().code+'</h3><p>'+assumption+'</p>'+
      '<p>把'+reference+'取作参考半径 r₀，约定该处未加权光量为 1。示意光量 Q = '+(research?'C × ':'')+'(r₀/r)²。绿色中心满足 Q = T，当前 T 为 '+state.target.toFixed(2)+' 倍。调高目标值后，光带会向恒星靠近。</p>'+
      '<p>各系统单独选取参考轨道，无法用光带宽度比较绝对辐照。图中未引入实测光补偿点、光饱和与抑制阈值、大气或气候，颜色只描述假设情景。</p>'+
      (research?'<button class="researchLink" id="researchProfiles">查看吸收谱与相容度 '+icon('wave')+'</button>':''));
    if (research) $('researchProfiles').onclick=showProfiles;
  }
  $('learn').onclick=explain;
  $('openData').onclick=$('understand').onclick=()=>getIndex()===undefined ? explain() : showProfiles();
  function provenance(host) {
    const extra=host.paper?link(host.paper,'原论文'):link(host.periodSource,'恒星公转周期表');
    return '<p>'+host.note+' '+link(host.source,host.citation)+' · '+extra+'</p>'+(host.binary?binaryInfo:'');
  }
  const mapNote='<p>太阳为原点。赤经、赤纬与距离确定三维位置，细虚线连接至赤道参考面。环线标记参考面上的距离，10 pc 圈以金色显示。近邻目录沿用各条目的参考历元，未自行外推到今天。半人马座 α A/B 在此比例下几乎重合，可用列表分别进入。</p>';
  const simNote='<p>太阳系采用 JPL 表 1 的 J2000 轨道根数，按恒星公转周期推进固定的开普勒椭圆，起点在 J2000.0 之后 2,000 天。地球位置用地月质心。省略长期变化与摄动，画面仅供演示。系外行星采用共面圆轨道及示意初相位。</p>'+
    '<p>点击行星或底栏缩略图即可锁定，再次点击回到主星。拖动旋转，向上滚动至近端进入锁定天体的特写，向下滚动可返回轨道并进入近邻星空。在近邻星空向上滚动可回到当前恒星系。</p>';
  function mapHelp() {
    modal(state.map?'三维近邻星空':'轨道与比例',
      (state.map?mapNote:(currentHost().binary?'':simNote)+provenance(currentHost()))+
      '<h3>距离比例</h3><p>线性模式保留空间半径比例。压缩模式下，邻域距离按 asinh(d / 0.5 pc) 缩放，行星轨道按日心或星心距离的对数压缩，椭圆外形随映射改变。线性距离保留轨道几何，天体仍按展示尺寸绘制。每个系统单独缩放。图中的位置会受透视投影影响。</p>'+sizeSources);
  }
  $('mapHelp').onclick=mapHelp;
  $('stripInfo').onclick=mapHelp;
  function sources() {
    const rows=Object.values(hosts).map(host=>'<details><summary>'+host.name+' · '+host.planets.length+' 颗</summary>'+provenance(host)+'</details>');
    modal('星图数据来源 · v0.4','<h3>恒星和行星</h3><p>2026-12-15 核对 NASA 系外行星档案和 JPL 行星参数。仅绘制已确认行星，保留各恒星分量的归属。轨道表显示文献中心值，误差与备选解见原始资料。</p>'+rows.join('')+
      '<p>太阳邻域采用 '+link(censusUrl,'Reylé 等（2021）表 A.1')+' 的天球坐标和视差。TRAPPIST-1 位于 10 pc 外，采用 NASA 档案坐标及 '+link('https://academic.oup.com/view-large/403121406','距离表')+' 的 12.43 pc。</p>'+
      '<h3>光子谱与整细胞吸收谱</h3>'+spectrumSources()+
      '<p>太阳、比邻星、TRAPPIST-1 的示意光带使用 5 条吸收谱对应的 15 个历史相容度。巴纳德星、GJ 411 和波江座 ε 仅演示随距离变化的光量。</p>'+
      '<h3>示意与尺度</h3>'+simNote+mapNote+sizeSources+
      '<h3>图像与模型</h3><p>太阳系行星球面采用 NASA Visualization Technology Applications and Development（VTAD）模型，火星署名 NASA/JPL-Caltech。几何贴图投影到经纬网格后由本图重建光照，自转方向与展示姿态仅供示意。土星环为程序绘制。</p>'+
      '<p>'+hosts.sun.planets.map(body=>link(window.atlasAssets[body.id].page,body.name)).join(' · ')+'</p>'+
      '<p>太阳默认光球为程序示意，极紫外层取自 '+link('https://svs.gsfc.nasa.gov/30362/','NASA/JPL · STEREO 与 SDO 2012 年日面图')+'，即 30.4 nm 的伪彩色合成图。太阳物理量见 '+link('https://nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html','NASA 太阳参数表')+'。</p>'+
      '<p>系外行星的表面、云层和色彩均为艺术想象。光带仅表示假设光量偏好。生物适生结论还需要额外的物理和生理约束。</p>');
  }
  function renderView(keepCamera=false) {
    const host=currentHost();
    const inMap=state.map;
    $('universe').classList.toggle('starMap',inMap);
    $('universe').classList.toggle('noClock',inMap);
    $('mapList').hidden=!inMap;
    $('simulation').hidden=inMap;
    $('stripInfo').querySelector('span').textContent=host.binary?'双星轨道示意':state.host==='sun'?'JPL 椭圆轨道':'圆轨道示意';
    $('infoCard').hidden=inMap||Boolean(host.anchor);
    $('bioPanel').hidden=inMap||!host.anchor||state.aligned;
    $('align').hidden=inMap||!!host.binary;
    $('align').textContent=state.aligned?'返回轨道':'一字排开';
    $('align').setAttribute('aria-pressed',state.aligned);
    $('measure').hidden=!state.aligned||!radiusKm[state.host];
    $('measure').setAttribute('aria-pressed',state.measured);
    $('axis').hidden=state.aligned;
    $('clock').hidden=$('scrub').hidden=state.aligned;
    $('lineLegend').hidden=!state.aligned;
    $('lineLegend').textContent=state.measured?'行星半径等比例 · 恒星另计':'按轨道距离排序 · 大小示意';
    if (state.aligned) $('stripInfo').querySelector('span').textContent='比例说明';
    $('universe').classList.toggle('lineup',state.aligned);
    if (!inMap && host.anchor) syncBiology();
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
    syncLock();
    $('wheelHelp').textContent=inMap?'上滚进入当前恒星系　·　点击恒星切换':'上滚看特写　·　下滚到近邻星空';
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
    $('scaleMode').hidden=state.aligned||$('scaleMode').hidden;
    bodyDetail(host.planets.find(p=>p.id===state.picked));
    if (keepCamera) scene.schedule();
    else scene.rebuild();
  }
  const defaultLinear = id=>id==='proxima' || hosts[id].planets.length===1;
  function enter(id) {
    if (state.map) scene.crossfade(false,id);
    if (hosts[id].binary) state.aligned=false;
    state.measured=state.measured && !!radiusKm[id];
    Object.assign(state,{host:id,hidden:false,map:false,picked:null,linear:defaultLinear(id),days:0});
    play(false);
    $('elapsed').textContent='+0.00 天';
    setRate({sun:20,proxima:.5,trappist1:.2,barnard:.2,epsilon:100,gj411:1,alphaA:1000,alphaB:1000}[id]);
    buildStrip();
    renderView();
  }
  let returnState;
  function toggleMap() {
    if (state.inspecting) closePortrait();
    if ($('universe').classList.contains('minimal')) $('clearSky').click();
    scene.crossfade(!state.map);
    if (state.map) {
      Object.assign(state,returnState,{map:false});
    } else {
      const {aligned,measured,linear,picked}=state;
      returnState={aligned,measured,linear,picked};
      Object.assign(state,{map:true,aligned:false,measured:false,linear:false,picked:null});
    }
    play(false);
    buildStrip();
    renderView();
  }
  $('backMap').onclick=toggleMap;
  enter(state.host);
  return {
    current:()=>state.host,enter,toggleMap,sources,
    hide:()=>{closePortrait();state.hidden=true;play(false);}
  };
};
