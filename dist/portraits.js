'use strict';
// Sidereal rotation period (days) and equatorial gravity (m/s²):
// https://ssd.jpl.nasa.gov/planets/phys_par.html
const solarFacts = {
  mercury:[58.6462,3.70,'水星表面保留着巨大的撞击盆地，表面上方只有一层极稀薄的外逸层。'],
  venus:[-243.018,8.87,'金星大气以二氧化碳为主，浓密的硫酸云遮住了地表。'],
  earth:[.99726968,9.80,'海洋覆盖了地球约 71% 的表面。图中轨道以地月质心为参照。'],
  mars:[1.02595676,3.71,'火星岩石和尘埃里的铁发生氧化，使地表呈现出红色。'],
  jupiter:[.41354,24.79,'相邻的云带形成木星的明暗条纹。大红斑是一场持续多年的风暴。'],
  saturn:[.44401,10.44,'土星环由无数冰块和岩石碎片组成。拖动球面可以改变观察环面的角度。'],
  uranus:[-.71833,8.87,'天王星的自转轴倾角约为 98°，几乎侧躺着绕太阳公转。大气中的甲烷吸收红光。'],
  neptune:[.67125,11.15,'海王星大气以氢和氦为主，强风的时速可超过 2,000 公里。']
};

window.buildPortrait = function buildPortrait({state,host,planet,link,refresh,setPhase,sources}) {
  const panel=document.getElementById('bodyPanel');
  const solar=state.host==='sun';
  const body=planet || host;
  const facts=[];
  let intro, note, references, category;
  if (planet) {
    category=(solar?'太阳系':host.name)+'  /  '+(solar?planet.id.toUpperCase():'系外行星');
    facts.push(['轨道半长轴',planet.a+' AU'],['公转周期',planet.period+' 天'],
      ['平均半径',planet.radius?planet.radius.toLocaleString('zh-CN',{maximumFractionDigits:4})+' km':'待约束']);
    if (planet.elements) {
      const {e,i}=planet.elements;
      const tiltBase=planet.moon && planet.id!=='moon' ? '赤道面' : '黄道面';
      const asset=window.atlasAssets[planet.id];
      const label=planet.id==='moon'?'NASA LRO 月面图':asset.tint?'示意纹理':'NASA 模型底图';
      category=planet.kind+'  /  '+planet.id.toUpperCase();
      facts[0][1]=planet.moon?planet.a.toLocaleString('zh-CN')+' km':planet.a.toFixed(5)+' AU';
      if (planet.years) facts[1][1]=planet.years+' 年';
      facts.push(['轨道偏心率',String(e)],['倾角 · 相对'+tiltBase,Number(i.toFixed(4))+'°'],
        ['公转方向',i>90?'逆行':'顺行']);
      const notes={
        moon:'轨道中心距约为 38.44 万千米。月球轨道倾角以黄道面为基准。',
        triton:'海卫一的轨道倾角超过 90°，绕行方向与海王星的自转相反。',
        charon:'冥王星与冥卫一共同围绕质心运动。卫星系视图展示两者的相对轨道。',
        pluto:'冥王星的轨道偏心率较大，在近日点附近，日心距离可以小于海王星的日心距离。',
        haumea:'妊神星的实际形状明显拉长。图中按等体积半径绘制球体。',
        eris:'阋神星的轨道向黄道面外延伸，远日点越过柯伊伯带主体。',
        ceres:'谷神星位于火星与木星轨道之间，是主小行星带中的矮行星。',
        vesta:'灶神星位于主小行星带。这里单独绘制它的轨道，以便与背景粒子的示意分布对照。'
      };
      intro=notes[planet.id] || (planet.moon?
        '轨道以'+planet.parentName+'为中心，倾角相对主天体赤道面。初始位置、轨道朝向和照明均为示意。':
        '这颗矮行星位于海王星轨道以外。虚线显示由轨道根数推算的固定椭圆轨道。');
      note=label+' · 球面近似，照明为示意'+(planet.id==='pluto'?'。背面和南极含低分辨率补绘。':'');
      references=link(planet.refs[0],'轨道参数')+' · '+link(planet.refs[1],'半径来源');
      if (asset.page) references+=' · '+link(asset.page,'表面图来源');
    } else if (solar) {
      const [rotation,gravity,text]=solarFacts[planet.id];
      const shape=window.JPL_ELEMENTS[planet.id];
      facts.push(['轨道偏心率',shape.e.toFixed(4)],['赤道重力',gravity.toFixed(2)+' m/s²'],
        ['自转周期',Math.abs(rotation)+' 天'+(rotation<0?' · 逆行':'')]);
      intro=text;
      note='NASA 三维模型底图 · 照明与姿态为示意';
      references=link('https://science.nasa.gov/'+planet.id+'/facts/','NASA Science')+' · '+
        link('https://ssd.jpl.nasa.gov/planets/phys_par.html','JPL 物理参数');
    } else {
      intro=host.note;
      if(host.voyage){
        facts.push(['偏心率',planet.orbitE==null?(planet.source.limit==='1'?'仅有上限':'未采用'):String(planet.orbitE)]);
        intro=window.VoyageUI.planetNote(planet);
      }
      note=host.voyage?'程序绘制的示意球面，不表示实测半径、颜色、大气或地貌。':'地表与大气为艺术想象，照明为示意。';
      references=link(host.source,'NASA 系外行星档案');
    }
  } else if (solar) {
    category='太阳系  /  SUN';
    intro='太阳核心的温度约为 1,500 万摄氏度。氢聚变为氦，释放的能量最终从光球层向太空辐射。';
    facts.push(['光谱型',host.type],['有效温度',host.temp+' K'],['平均半径','695,700 km'],
      ['质量','1.9884 × 10³⁰ kg'],['赤道重力','274 m/s²'],['光度','3.828 × 10²⁶ W']);
    references=link('https://nispdata.nso.edu/ftp/oHA/hai/202405/mrhai240520/mrhai240520t022425c2284_000.fits','GONG FITS')+' · '+
      link('https://nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html','NASA 太阳参数')+
      ' · '+link('https://svs.gsfc.nasa.gov/30362/','NASA SVS 观测图');
  } else if(host.voyage){
    category='目录宿主  /  '+host.type;
    const input=window.AtlasVoyage.waterInput(state.host)?.adopt;
    intro=window.VoyageUI.intro(host);
    facts.push(['光谱型',host.type],['距太阳',(host.pc*3.26156).toFixed(2)+' 光年'],['可示意轨道',host.planets.length+' 条']);
    if(input)facts.push(['参考温度',input.T+' K'],['参考光度',input.L+' L☉']);
    note='光球外观与大小仅作示意，不用于光量计算。';
    references=link(host.source,'NASA 系外行星档案')+(input?' · '+link(input.url,input.cite):'');
  } else {
    category=host.category+'  /  '+host.type;
    intro=host.text || host.note;
    facts.push(['光谱型',host.type],['有效温度',host.temp+' K'],['半径',host.radius+' R☉'],
      ['距太阳',(host.pc*3.26156).toFixed(2)+' 光年'],['已确认行星',host.planets.length+' 颗']);
    note='恒星光球纹理和色彩为艺术示意。';
    references=link(host.source,'NASA 系外行星档案');
  }
  const rows=facts.map(([label,value])=>'<div><dt>'+label+'</dt><dd>'+value+'</dd></div>').join('');
  const phase='<label for="phase">相位角 · 环绕视角 <output id="phaseReadout"></output></label>'+
    '<input id="phase" min="0" max="180" type="range">';
  const layers='<div id="sunLayers" role="group" aria-label="太阳图层">'+
    '<button data-layer="halpha">Hα · 656.28 nm</button>'+
    '<button data-layer="sun">光球示意</button>'+
    '<button data-layer="euv">极紫外 · 30.4 nm</button></div>';
  panel.innerHTML='<small>'+category+'</small><h1>'+body.name+'</h1><p>'+intro+'</p><dl>'+rows+'</dl>'+
    (planet?phase:solar?layers:'')+'<p id="surfaceNote">'+(note||'')+'</p>'+
    '<div class="credits">'+references+' · <button id="detailSources">建模说明</button></div>';
  document.getElementById('detailSources').onclick=sources;
  if (planet) {
    const slider=document.getElementById('phase');
    slider.oninput=()=>setPhase(Number(slider.value));
  } else if (solar) {
    const buttons=document.querySelectorAll('#sunLayers button');
    const notes={
      halpha:'NSO/GONG · CR 2284。2024 年 4 月 29 日至 6 月 8 日的 712 帧色球观测合成。橙红色为强度伪彩，极区灰色表示缺测。',
      sun:'光球、黑子及日珥为艺术示意。',
      euv:'NASA / JPL · 2012 年 STEREO 与 SDO 合成的日面图，用伪彩色显示 30.4 nm 辐射。亮区对应太阳活动区。'
    };
    function layer(type) {
      state.sunLayer=type;
      for (const button of buttons) button.setAttribute('aria-pressed',button.dataset.layer===type);
      document.getElementById('surfaceNote').textContent=notes[type];
      refresh();
    }
    for (const button of buttons) button.onclick=()=>layer(button.dataset.layer);
    layer(state.sunLayer);
  }
  panel.scrollTop=0;
};
