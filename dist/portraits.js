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

window.buildPortrait = function buildPortrait({state,host,planet,link,refresh,sources}) {
  const panel=document.getElementById('bodyPanel');
  const solar=state.host==='sun';
  const body=planet || host;
  const facts=[];
  let intro, note, references, category;
  if (planet) {
    category=(solar?'太阳系':host.name)+'  /  '+(solar?planet.id.toUpperCase():'系外行星');
    facts.push(['轨道半长轴',planet.a+' AU'],['公转周期',planet.period+' 天'],
      ['平均半径',planet.radius?planet.radius.toLocaleString('zh-CN',{maximumFractionDigits:4})+' km':'待约束']);
    if (solar) {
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
      note='地表与大气为艺术想象，照明为示意。';
      references=link(host.source,'NASA 系外行星档案');
    }
  } else if (solar) {
    category='太阳系  /  SUN';
    intro='太阳核心的温度约为 1,500 万摄氏度。氢聚变为氦，释放的能量最终从光球层向太空辐射。';
    facts.push(['光谱型',host.type],['有效温度',host.temp+' K'],['平均半径','695,700 km'],
      ['质量','1.9884 × 10³⁰ kg'],['赤道重力','274 m/s²'],['光度','3.828 × 10²⁶ W']);
    references=link('https://nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html','NASA 太阳参数')+
      ' · '+link('https://svs.gsfc.nasa.gov/30362/','NASA SVS 观测图');
  } else {
    category=host.category+'  /  '+host.type;
    intro=host.text || host.note;
    facts.push(['光谱型',host.type],['有效温度',host.temp+' K'],['半径',host.radius+' R☉'],
      ['距太阳',(host.pc*3.26156).toFixed(2)+' 光年'],['已确认行星',host.planets.length+' 颗']);
    note='恒星光球纹理和色彩为艺术示意。';
    references=link(host.source,'NASA 系外行星档案');
  }
  const rows=facts.map(([label,value])=>'<div><dt>'+label+'</dt><dd>'+value+'</dd></div>').join('');
  const phase='<label for="phase">示意相位角 <output id="phaseReadout"></output></label>'+
    '<input id="phase" min="0" max="180" value="'+state.phase+'" type="range">';
  const layers='<div id="sunLayers" role="group" aria-label="太阳图层">'+
    '<button aria-pressed="true">光球示意</button><button aria-pressed="false">极紫外 · 30.4 nm</button></div>';
  panel.innerHTML='<small>'+category+'</small><h1>'+body.name+'</h1><p>'+intro+'</p><dl>'+rows+'</dl>'+
    (planet?phase:solar?layers:'')+'<p id="surfaceNote">'+(note||'')+'</p>'+
    '<div class="credits">'+references+' · <button id="detailSources">建模说明</button></div>';
  document.getElementById('detailSources').onclick=sources;
  if (planet) {
    const slider=document.getElementById('phase');
    slider.oninput=()=>{
      state.phase=Number(slider.value);
      document.getElementById('phaseReadout').textContent=state.phase+'°';
      refresh();
    };
    slider.oninput();
  } else if (solar) {
    const buttons=document.querySelectorAll('#sunLayers button');
    function layer(euv) {
      state.euv=euv;
      buttons[0].setAttribute('aria-pressed',!euv);
      buttons[1].setAttribute('aria-pressed',euv);
      document.getElementById('surfaceNote').textContent=euv ?
        'NASA / JPL · 2012 年 STEREO 与 SDO 合成的日面图，用伪彩色显示 30.4 nm 辐射。亮区对应太阳活动区。' :
        '光球、黑子及日珥为艺术示意。可切换查看 NASA 极紫外观测图。';
      refresh();
    }
    buttons.forEach((button,i)=>{button.onclick=()=>layer(i===1);});
    layer(false);
  }
  panel.scrollTop=0;
};
