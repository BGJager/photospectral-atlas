'use strict';
// Local, versioned single-leaf trial. All spectra or integrals are the verified
// display allowlist. This panel cannot reconfigure the original light layers.
window.createBudgetView=function({space,modal,link,pickLeaf,locate}){
  const $=id=>document.getElementById(id);
  const B=window.AtlasBudget,L=window.OrbitLight,S=$('budgetStage'),dock=$('budgetDock');
  const {numeric:num,pct,signed,span}=B,units='µmol 光子 m⁻² s⁻¹';
  const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
  const timeSwitch=id=>'<div class="pbTime" id="'+id+'" role="group" aria-label="轨道光量口径">'+
    Object.entries(B.times).map(([k,t])=>'<button data-time="'+k+'" aria-pressed="'+(k==='a')+'">'+t+'</button>').join('')+'</div>';
  const field=(id,lab)=>'<label class="pbField">'+lab+'<span><select id="'+id+'" aria-label="'+lab+'"></select>'+icon("down")+'</span></label>';
  const dual=(prefix,small=false)=>'<table class="pbMatrix" aria-label="双波段单叶光子收支">'+
    '<thead><tr><th scope="col">波段 · nm</th><th scope="col">400–750</th><th scope="col">400–700</th></tr></thead><tbody>'+
    [['abs','估算吸收'],['f','吸收比例'],['p','入射参考']].map(([f,name])=>
      '<tr class="pbRow-'+f+'"><th scope="row">'+name+'</th><td id="'+prefix+f+'0">—</td><td id="'+prefix+f+'1">—</td></tr>').join('')+
    '</tbody></table>'+(small?'':'<div class="pbUnits">通量单位 · '+units+'</div>');
  const budgetTitle='<div class="pbHeading"><h3>单叶光子收支</h3><span>无大气 · 垂直入射</span></div>';
  dock.innerHTML=budgetTitle+
    '<div class="pbFields">'+field('pbOrbit','行星轨道')+field('pbSample','具名叶片')+'</div>'+
    '<div class="pbFollow"><span id="pbContext"></span><button id="pbReset" hidden>跟随当前</button><button id="pbLocate">'+icon('focus')+'定位</button></div>'+
    timeSwitch('pbMode')+
    '<div id="pbMissing" hidden></div><div id="pbSummary">'+
      '<div class="pbSource"><span id="pbOrigin"></span><span id="pbDistance"></span></div>'+
      dual('pb')+
      '<div id="pbTail" class="pbTail"><span>700–750 nm 新增吸收</span><b id="pbTailValue"></b></div>'+
      '<div class="pbMeta" id="pbBasis"></div><div id="pbWarn" class="pbWarn" hidden></div>'+
      '<div class="pbActions"><button id="pbCompare">'+icon('compare')+'跨系统对比</button><button id="pbExport">'+icon("save")+'导出收支</button></div>'+
      '<details id="pbEvidence"><summary>来源与限制</summary><div id="pbProof"></div><button class="pbMore" id="pbMethod">计算口径与引用 '+icon('info')+'</button></details>'+
      '<details id="pbLong"><summary>独立长窗 <span>350–1100 nm</span></summary><div id="pbLongRead"></div><div id="pbLongSource"></div></details>'+
    '</div><details id="pbCandidates"><summary>邻星光量对照 <span>统一 1 au</span></summary>'+
      '<div id="pbCandidateView"></div><button class="pbMore" id="pbCandidateCSV">'+icon('save')+'导出 1 au 参考</button></details>'+
    '<div id="pbLive" class="rsLive" role="status" aria-live="polite"></div>';
  const pairBox=(key)=>'<article class="pbPair" data-pair="'+key+'">'+
    '<div class="pbLine"><strong>'+key+'</strong><span id="pbName'+key+'"></span></div>'+
    '<div class="pbPairFields">'+field('pbOrbit'+key,'行星轨道 '+key)+field('pbLeaf'+key,'具名叶片 '+key)+'</div>'+
    '<div class="pbSource"><span id="pbOrigin'+key+'"></span><span id="pbDistance'+key+'"></span></div>'+
    dual('pb'+key,true)+'<div class="pbTail"><span>700–750 nm 新增吸收</span><b id="pbFar'+key+'"></b></div>'+
    '<div class="pbWarn" id="pbNote'+key+'" hidden></div>'+
    '<details class="pbSmallProof"><summary>来源与限制</summary><div id="pbProof'+key+'"></div></details></article>';
  S.innerHTML='<div class="pbModalTop"><h2>光子收支对比</h2><button id="pbInfo" aria-label="对比口径说明">'+icon('info')+'</button>'+
    '<button id="pbClose" aria-label="关闭光子收支对比">'+icon('close')+'</button></div>'+
    '<div class="pbWork"><div id="pairReadGuide"></div><div class="pbToolbar">'+
    '<div class="pbMatch" role="group" aria-label="固定比较条件">'+
      '<button data-match="orbit" aria-pressed="true">同叶换轨道</button><button data-match="leaf" aria-pressed="false">同轨换叶片</button></div>'+
      timeSwitch("pbPairMode")+'</div>'+
    '<div class="pbHeadline" id="pbComparisonScope"></div>'+
    '<div class="pbCards">'+pairBox('A')+pairBox('B')+'</div>'+
    '<div id="pbShiftWarning" class="pbWarn" hidden></div>'+
    '<div class="pbChartTop"><h3>吸收光子谱</h3>'+
      '<div class="pbWhich" role="group" aria-label="光谱图的波段">'+B.bands.map(b=>'<button data-pb-band="'+b+'">'+span(b)+'</button>').join('')+'</div>'+
      '<div class="pbAxis" role="group" aria-label="光谱纵轴"><button data-pb-axis="actual">轨道光量</button><button data-pb-axis="equal">等入射光子</button></div></div>'+
    '<div id="pbPlotLabel" class="pbMeta"></div><div id="pbSpectrum"><canvas id="pbGraph" aria-hidden="true"></canvas>'+
      '<input type="range" id="pbProbe" min="400" max="749" value="680" step="1" aria-label="读取吸收光谱，方向键每次移动 1 nm">'+
      '<div id="pbCursor"></div><div id="pbNoSpectrum" hidden></div></div>'+
    '<div class="pbLegend"><output id="pbNm"></output><span id="pbValueA"></span><span id="pbValueB"></span></div>'+
    '<div class="pbWarnings" id="pbSpectrumNote"></div>'+
    '<div class="pbChartTop"><h3>轨道距离 <small>au</small></h3><div class="pbOptions">'+
    '<label><input type="checkbox" id="pbWater">水带参考</label><label><input type="checkbox" id="pbLight" checked>入射光量</label>'+
    '<label><input type="checkbox" id="pbLog">对数轴</label></div></div>'+
    '<label id="pbClimateRow" hidden>两条轨道共用水带模型<select id="pbClimate" aria-label="光子收支对比中的水带模型"><option value="EXO">ExoColumn</option><option value="K14">K14 · 历史</option></select></label>'+
    '<div id="pbTracks"><canvas id="pbAuChart" aria-hidden="true"></canvas></div><div id="pbAuDesc" class="pbMeta"></div>'+
    '<div class="pbBottom"><span>光谱按 1 nm 区间积分 · 仅限当前叶片条件</span><button id="pbSpectralCSV">'+icon('save')+'逐波长 CSV</button>'+
    '<button id="pbPairCSV">'+icon('save')+'收支 CSV</button></div></div>';
  const plots=window.makeBudgetPlots(B);
  const put=(id,v)=>{if($(id).textContent!==v)$(id).textContent=v;};
  const on=(btn,t)=>btn.setAttribute('aria-pressed',String(t));
  function options(select,entries,value) {
    const signature=JSON.stringify(entries);
    if(select.dataset.options!==signature) {
      select.replaceChildren(...entries.map(([v,t])=>new Option(t,v)));
      select.dataset.options=signature;
    }
    select.value=value;
  }
  const orbits=B.orbits.map(p=>[p.key,p.name]);
  const leafs=B.leaves.samples.map(s=>[s.code,s.name+' · '+s.code]);
  const astro=k=>B.catalog.get(k);
  const calc=(key,code)=>B.evaluate(key,code,mode,space.pointInTime);
  const lead=()=>pinned||following;
  let following=null,pinned=null,sample='CORN1',second='proxima/b',other='BEANQ',mode='a',match='orbit';
  let current=null,modeHint='',frozen=false,lastTime=-1e12,openKey='',lastLabel='',band='STANDARD',axis='actual';
  function setLeaf(c){
    if(!B.table.has(c))return;
    if(c===other)other=sample;
    sample=c;pickLeaf(c);
  }
  function setOrbit(k) {
    const old=lead();
    if(!astro(k))return;
    if(k===second&&old)second=old;
    pinned=k===following?null:k;
  }
  function pairKeys(){
    const primary=lead();
    if(!primary)return [];
    if(primary===second)second=primary==='sun/earth'?'proxima/b':'sun/earth';
    const site=B.table.get(sample);
    if(other===sample || B.table.get(other)?.series!==site.series)
      other=B.leaves.samples.find(s=>s.code!==sample&&s.series===site.series&&s.anchor!==site.anchor)?.code ||
            B.leaves.samples.find(s=>s.code!==sample&&s.series===site.series)?.code;
    return [[primary,sample],[match==='orbit'?second:primary,match==='orbit'?sample:other]];
  }
  const readings=()=>pairKeys().map(a=>calc(...a));
  function timeControls(){
    const entries=pairKeys().map(([k])=>astro(k));
    const unavailable=entries.some(t=>!Number.isFinite(t.p.e));
    const budgetOnly=!Number.isFinite(entries[0]?.p.e);
    if((S.open?unavailable:budgetOnly)&&mode!=='a'){
      mode='a';modeHint='偏心率未采用，已回到半长轴参考。';
    }
    for(const b of document.querySelectorAll('#pbMode button,#pbPairMode button')){
      const locked=(b.closest('#pbPairMode')?unavailable:budgetOnly) && b.dataset.time!=='a';
      b.disabled=!entries.length||locked;
      b.title=locked?'未采用偏心率，仅提供半长轴参考':'';
      on(b,b.dataset.time===mode);
    }
  }
  function ruler(r) {
    if(r.pos.note)return '无位置读数';
    if(r.mode==='mean')return 'a = '+r.entry.p.a+' au';
    return r.mode==='now'?'r = '+L.au(r.pos.au,7):'a = '+r.entry.p.a+' au';
  }
  function orbitNote(r){
    const kind=r.entry.p.kind;
    if(kind==='unresolved')return '偏心率未采用，仅有半长轴参考';
    if(kind==='circular_fit')return '圆轨道拟合，三种口径相同';
    if(r.mode==='mean')return '按公转时间平均，距离栏标半长轴';
    if(r.mode==='now')return (kind==='JPL'?'固定轨道根数演示':'示意相位，不能对应真实日期')+(frozen?' · 暂停':'');
    return '';
  }
  function sourceName(r,b='STANDARD'){
    const label=B.sourceLabel(r.entry.host,b);
    return label+(b==='LONG_WAVE'&&r.values[b].mark==='ADAPTIVE_WITH_CAUTION'&&!label.includes('估算')?' · 估算':'');
  }
  function setMatrix(prefix,row) {
    for(const [i,b] of ['STANDARD','PAR'].entries()){
      const t=row.values[b];
      put(prefix+'p'+i,num(t.incident));
      put(prefix+'f'+i,pct(t.fraction));
      put(prefix+'abs'+i,num(t.absorbed));
    }
  }
  function warn(id,r){
    const msg=B.estimateWarning(r);
    put(id,msg);$(id).hidden=!msg;
  }
  const htmlLine=(tag,value)=>'<div class="pbLineItem"><span>'+tag+'</span><div>'+value+'</div></div>';
  const tag=s=>s.name+' · '+s.code;
  const noteFor=leaf=>leaf.flags.map(f=>({gospo:'异常备注指向另一仪器 GoSPo',yellow:'叶色偏黄',damaged:'有受损斑点',date:'测量日超出论文概述区间'})[f]).filter(Boolean).join('，');

  function provenance(r,keys=['STANDARD','PAR']){
    const s=r.leaf,sp=r.star.sp,archive=B.leaves.methods[s.series];
    const cs=keys.map(k=>r.values[k]);
    const pair=(fn)=>cs.map(w=>w.record?fn(w.record,w):'—').join(' / ');
    const order=keys.map(k=>span(k)).join('、')+' nm';
    const first=cs.find(w=>w.record)?.record;
    const source=link(sp.link,sp.label)+' · '+sp.kind;
    let result=htmlLine('全谱来源',source)+htmlLine('具名叶片',link('https://doi.org/'+archive.doi,tag(s))+
      ' · '+archive.device+' · '+(s.series==='LOTUS'?'正面':'向轴面')+(noteFor(s)?'。'+noteFor(s):''));
    result+=htmlLine('轨道',link(r.star.orbitLink,r.entry.p.name)+' · '+L.modes[r.entry.p.kind]+(r.entry.p.e!=null?' · e = '+r.entry.p.e:''));
    result+=htmlLine('窗口顺序',order);
    if(first){
      if(first.model!=null){
        result+=htmlLine('纯模型占比',pair(m=>pct(m.model)))+
            htmlLine('混合箱占比',pair(m=>pct(m.mixed)))+
            htmlLine('带标记占比',pair(m=>pct(m.dq)));
        if(cs.some(w=>w.record?.frac>0)) result+=htmlLine('非整数标志',pair(m=>pct(m.frac))+'，不作位解码');
        result+='<div class="pbSmall">以上占比分母为各窗估算吸收量。带标记指 DQ 非零，与模型分类不互斥，不能解读为错误率。</div>';
      }else result+=htmlLine('模型占比','无同口径的分箱来源标记');
      result+=htmlLine('标尺上界',pair(m=>num(m.shift,3))+' 个百分点')+
        '<div class="pbSmall">同名波长与标准空气假设的差值上界。超过 0.10 个百分点时标记复核。未覆盖仪器、光变或标定的联合误差。</div>';
      if(first.ref){
        const compare={solar_1nm_resolution:'太阳 1 nm 分辨率产品',Gaia_XP_DR3:'Gaia DR3 XP',signed_equal_width_diagnostic_only:'原等宽版（含负值，仅诊断）',
          'Ribas_2017_nodes_0.0485au':'Ribas 表 8（同按 0.0485 au，节点近似）'}[first.ref];
        result+=htmlLine('另版对照',compare)+htmlLine('吸收量变化',pair(m=>signed(m.delta*100,3)+'%'))+
          htmlLine('比例变化',pair(m=>signed(m.deltaF,3))+' 个百分点');
      }
    }
    const alert=cs.filter(w=>w.record?.alert).map(w=>span(w.b));
    if(alert.length)result+=htmlLine('标尺复核',alert.join('、')+' nm');
    if(!first)result+=htmlLine('暂缓说明',[...new Set(cs.map(w=>w.reason).filter(Boolean))].join('。'));
    return result+'<div class="pbSmall">'+sp.note+' '+archive.calibration+'</div>';
  }

  function info(){
    modal('光子收支 · 口径与来源',window.AtlasReading.purpose('budget')+'<h3>单叶光学试算</h3><p>入射为大气层顶、无遮蔽、垂直于光束的光子通量密度。单叶取同一面的实测反射 R 和透射 T，以 1 − R − T 估算表观吸收率。保持样品状态不变，逐波长加权。这一层未模拟地表、天气、昼夜或植被覆盖，不推断光合效率和生长。</p>'+
      '<h3>两个窗口各自计算</h3><p>400–750 nm 是主窗，400–700 nm 是对照。两窗吸收量之差给出 700–750 nm 的新增量。吸收比例各自除以本窗入射光子量，不能直接相减作为尾段比例。独立长窗 350–1100 nm 只用于光学比较。</p>'+
      '<h3>轨道与等光子对比</h3><p>半长轴使用 a，模拟位置使用同一演示时钟的瞬时距离 r，周期均值按时间平均。偏心率缺失时只给半长轴。等入射光子图将每条曲线分别除以本窗入射总量，积分为每 100 个入射光子中的吸收数。显示读数按原生谱积分，图线为 1 nm 区间结果。波段外不推算。</p>'+
      '<h3>来源与边界</h3><p>叶片波长标尺未明确，按标注 nm 与恒星真空波长同数值试算，另核查标准干空气情形。± 误差未作统一假设。来源占比按估算吸收光子量计。历史 C 和教学光量示意带与本模型彼此独立。</p>'+
      '<p>'+link('https://doi.org/10.20383/103.0606','Peters 与 Noble · LOTUS')+' · '+link('https://doi.org/10.17632/3bkrwhk4p3.1','Mercier 等 · V1')+
      ' · '+link('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0')+'。仅从合格波段派生试算量，原档案未给逐点测量误差。</p>'+
      '<p>'+link('https://doi.org/10.1111/pce.13730','单叶光子吸收与窗口比较')+' · '+link('https://doi.org/10.3389/fpls.2020.581156','单叶按光谱加权的先例')+' · '+
      link('https://doi.org/10.26093/cds/vizier.36030058','比邻星独立对照')+'</p>'+L.methods(link));
  }
  function dockDraw(r,full){
    if(!r)return;
    setMatrix('pb',r);
    put('pbDistance',ruler(r));
    put('pbTailValue',num(r.difference.absorbed));
    const w=r.values.LONG_WAVE;
    if($('pbLong').open||full) {
      const extra=w.allowed?' · 估算吸收 '+num(w.absorbed)+' · '+pct(w.fraction):' · 暂缓吸收量与比例';
      put('pbLongRead','入射 '+num(w.incident)+extra+'。'+(w.reason||'仅作宽波段光学参考。'));
    }
    if(!full)return;
    if(!dock.hidden)window.AtlasReading.budget(r);
    put('pbOrigin',sourceName(r));
    put('pbBasis',[r.values.STANDARD.allowed?'叶片标尺待核 · 按同名波长试算':'未计算的吸收量留空',orbitNote(r),modeHint].filter(Boolean).join('。'));
    $('pbTail').hidden=r.difference.absorbed==null;
    warn('pbWarn',r);
    $('pbProof').innerHTML=provenance(r);
    $('pbLongSource').innerHTML=provenance(r,['LONG_WAVE']);
    put('pbLive',r.entry.name+'，'+tag(r.leaf)+'，'+B.times[mode]+'，主窗'+
      (r.values.STANDARD.allowed?'吸收比例 '+pct(r.values.STANDARD.fraction):r.values.STANDARD.reason));
  }
  function redraw(full=true){
    const key=lead(),choice=astro(key);
    if(full){
      timeControls();
      options($('pbOrbit'),choice?orbits:[['','请选择轨道'],...orbits],key||'');
      options($('pbSample'),leafs,sample);
      $('pbReset').hidden=!pinned;
      $('pbLocate').hidden=!choice;
      $('pbMissing').hidden=!!choice;
      $('pbSummary').hidden=!choice;
      put('pbContext',pinned?'自选参考 · '+choice.star:lastLabel);
      put('pbMissing',choice?'':'当前对象缺少可用的轨道和绝对光谱组合。可选择其他轨道单独查看。');
      if(!choice&&S.open)S.close();
    }
    if(!choice){if(!dock.hidden)window.AtlasReading.budget(null);return;}
    const r=calc(key,sample);
    dockDraw(r,full);
    if(S.open){
      const [one,two]=readings();
      if(full)updateControls(one,two);
      drawComparison(one,two,full);
    }
  }
  function updateControls(a,b){
    const lock=match==='orbit';
    for(const btn of S.querySelectorAll('[data-match]'))on(btn,btn.dataset.match===match);
    options($('pbOrbitA'),orbits,a.entry.key);
    options($('pbOrbitB'),lock?orbits.filter(v=>v[0]!==a.entry.key):orbits,b.entry.key);
    options($('pbLeafA'),leafs,a.leaf.code);
    options($('pbLeafB'),lock?leafs:leafs.filter(v=>B.table.get(v[0]).series===a.leaf.series&&v[0]!==sample),b.leaf.code);
    $('pbOrbitB').disabled= !lock;
    $('pbLeafB').disabled=lock;
    for(const btn of S.querySelectorAll('[data-pb-band]'))on(btn,btn.dataset.pbBand===band);
    for(const btn of S.querySelectorAll('[data-pb-axis]'))on(btn,btn.dataset.pbAxis===axis);
    put('pbComparisonScope','双窗通量 · '+units+'  /  无大气 · 正面垂直入射 · 按同名波长试算'+
      (mode==='now'?'  /  示意相位，非观测日期':'')+
      ((a.entry.p.e===null||b.entry.p.e===null)?'  /  偏心率未采用，仅比较半长轴':''));
  }
  function drawComparison(a,b,full){
    if(full)window.AtlasReading.pair(match,axis);
    if(full){
      $('pbClimate').value=window.AtlasClimate.key;
      const x=a.values,y=b.values;
      const complete=[x.STANDARD,x.PAR,y.STANDARD,y.PAR].every(v=>v.allowed&&Number.isFinite(v.fraction));
      const flips=match==='orbit'&&a.entry.host!==b.entry.host&&complete&&
        (x.STANDARD.fraction-y.STANDARD.fraction)*(x.PAR.fraction-y.PAR.fraction)<0;
      $('pbShiftWarning').hidden=!flips;
      put('pbShiftWarning',flips?'同一片叶在两个波段的吸收比例高低顺序不同。比较时请说明波段，差异按未舍入值判断。':'');
    }
    for(const [id,r] of [['A',a],['B',b]]){
      setMatrix('pb'+id,r);
      put('pbDistance'+id,ruler(r));
      put('pbFar'+id,num(r.difference.absorbed));
      if(full){
        put('pbName'+id,r.entry.star+' · '+tag(r.leaf));
        put('pbOrigin'+id,sourceName(r));
        warn('pbNote'+id,r);
        $('pbProof'+id).innerHTML=provenance(r,band==='LONG_WAVE'?['STANDARD','PAR','LONG_WAVE']:['STANDARD','PAR']);
      }
    }
    plots.render(a,b,band,axis);
  }

  function save(rows,spectra=false){
    const head=['atlas_version','calibration','leaf_version','method','position_mode','host','planet','planet_name','leaf_id',
      'taxon','orbit_kind','a_au','e','radius_used_au','band','wavelength_low_nm','wavelength_high_nm','pfd_unit',
      'incident','absorbed','fraction','extra_700_750_incident','extra_700_750_absorbed',
      'geometry','atmosphere','star_source','source_status','star_link','orbit_link','leaf_doi','leaf_notice',
      'leaf_method','leaf_face','leaf_R_hash','leaf_T_hash','status','reason','leaf_hold','medium_status',
      'medium_delta_bound_pp','medium_review','model_only_abs_share','model_mixed_abs_share','dq_nonzero_abs_share',
      'dq_fractional_abs_share','alternative','delta_abs_rel','delta_fraction_pp','star_note','attribution','license',
      'uncertainty','manifest','slot','comparison',...window.AtlasClimate.headings];
    if(spectra)head.push('lower_nm','upper_nm','incident_in_bin','absorbed_in_bin','per_100_incident_in_window','sampling');
    const data=[head];
    rows.forEach((r,index)=>{
      const m=B.leaves.methods[r.leaf.series];
      for(const k of spectra?[band]:B.bands) {
        const w=r.values[k], meta=w.record;
        const ref=[B.data.version,B.data.calibration,B.data.optics,B.data.method,r.mode,r.entry.host,r.entry.pid,r.entry.name,
          r.leaf.code,r.leaf.taxon,r.entry.p.kind,r.entry.p.a,r.entry.p.e,r.pos.au,k,...B.leaves.bands[k],'umol photons m-2 s-1',
          w.incident,w.absorbed,w.fraction,k==='STANDARD'?r.difference.incident:null,k==='STANDARD'?r.difference.absorbed:null,
          'TOA_normal','transmittance=1',r.star.sp.label,w.mark,r.star.sp.link,r.star.orbitLink,m.doi,r.leaf.flags.join('|'),
          m.device,r.leaf.series==='LOTUS'?'front_non_b':'adaxial',r.leaf.files.R.sha256,r.leaf.files.T.sha256,
          w.allowed?'NOMINAL_ONLY':'HOLD',w.reason,r.leaf.bands[k].hold.join('|'),'stellar_vacuum_leaf_undeclared',
          meta?.shift,meta?.alert,meta?.model,meta?.mixed,meta?.dq,meta?.frac,meta?.ref,meta?.delta,meta?.deltaF,
          r.star.sp.note,m.title,m.license,'not_propagated',B.data.manifest,index===0?'A':'B',rows.length===1?'single':match,...window.AtlasClimate.fields(r.entry.host,r.entry.pid)];
        if(!spectra){data.push(ref);continue;}
        const s=B.distribution(r,k);
        if(!s){data.push([...ref,null,null,null,null,null,'not_available']);continue;}
        for(let i=0;i<s.inc.length;i++)
          data.push([...ref,s.lo+i,s.lo+i+1,s.inc[i],s.abs?.[i],s.abs?100*s.abs[i]/w.incident:null,'integral_per_bin_1nm']);
      }
    });
    if(data.length>1){
      const suffix=rows.map(r=>r.entry.host+'-'+r.entry.pid+'-'+r.leaf.code).join('_');
      L.csv('atlas-v'+B.data.version+'-'+(spectra?'spectrum-'+band:'leaf-budget')+'-'+mode+'-'+suffix,data);
      put('pbLive','已准备 '+(data.length-1)+' 行收支数据');
    }
  }
  function showCandidates(){
    const {hd219134:K,gj876:M}=window.ATLAS_CANDIDATES;
    const xpref='https://doi.org/10.1051/0004-6361/202243880',mref='https://archive.stsci.edu/hlsps/muscles/v22/gj876/';
    const base=id=>{const s=L.stars[id];return [s.name,s.sp.label,'既有对照',B.bands.map(b=>s.sp.bands[b].p??null),s.sp.sourceID||'',s.sp.link];};
    const refs=[base('sun'),base('epsilon'),[K.name,K.reference,'K3 V 候选',K.values,K.id,xpref],
      base('proxima'),[M.name,M.reference,'M4 候选 · 模型拼接',M.values,M.id,mref],
      [M.name,'Gaia DR3 XP','M4 候选 · 独立对照',M.values.map((v,i)=>M.ratio[i]?v*M.ratio[i]:null),M.id,xpref]];
    $('pbCandidateView').innerHTML='<div class="pbSmall">仅比较相同距离下的入射光量，单位 '+units+'。候选光谱不参与轨道或叶片计算。</div>'+
      '<table class="pbMatrix pbCatalog" aria-label="邻星入射光量，距离一 au"><thead><tr><th>光源</th><th>400–750</th><th>400–700</th></tr></thead><tbody>'+
      refs.map(r=>'<tr><th scope="row">'+r[0]+'<small>'+r[1]+'</small></th><td>'+num(r[3][0],3)+'</td><td>'+num(r[3][1],3)+'</td></tr>').join('')+
      '</tbody></table><div class="pbSmall">候选 HD 219134（K3 V）和 GJ 876（M4）的 '+link(xpref,'Gaia XP')+' 仅至 1020 nm。GJ 876 的 '+
      link(mref,'MUSCLES v22')+' 长窗入射为 '+num(M.values[2],3)+'。</div>'+
      '<div class="pbWarn">GJ 876 两窗的 Gaia 读数分别高 '+pct(M.ratio[0]-1)+' 和 '+pct(M.ratio[1]-1)+'。保留两套原值，不合并。</div>';
    $('pbCandidateCSV').onclick=()=>L.csv('atlas-1au-reference-v'+B.data.version,[
      ['host','reference','use','distance_au','window_nm','pfd','unit','status','gaia_dr3_id','source_url','geometry'],
      ...refs.flatMap(r=>B.bands.map((b,i)=>[r[0],r[1],r[2],1,span(b),r[3][i],'umol photons m-2 s-1',r[3][i]==null?'NO_COVERAGE':'AT_1AU_ONLY',r[4]?'Gaia DR3 '+r[4]:'',r[5],'TOA normal']))]);
  }
  showCandidates();
  function useLeaf(code){
    setLeaf(code);
  }
  function sync(ctx,id,planet){
    current=ctx;
    const next=planet?id+'/'+planet:null;
    following=astro(next)?next:null;
    if(pinned===following)pinned=null;
    frozen=ctx.mode!=='space';
    const moon=ctx.mode==='space'&&ctx.sky.moon;
    lastLabel=(!following?'当前无参考轨道':moon?'以母行星轨道为参照':ctx.mode==='compare'?'对比焦点 · '+L.stars[id].name:'跟随 · '+L.stars[id].name);
    const sig=JSON.stringify([ctx.mode,id,following,moon,ctx.sky.object]);
    if(sig!==openKey){modeHint='';openKey=sig;}
    redraw();
  }
  function tick(time,playing){
    if(!current||mode!=='now'||!lead())return;
    if(playing && time-lastTime<120)return;
    lastTime=time;
    redraw(false);
  }
  $('pbOrbit').onchange=$('pbOrbitA').onchange=e=>{modeHint='';setOrbit(e.target.value);redraw();};
  $('pbSample').onchange=$('pbLeafA').onchange=e=>{setLeaf(e.target.value);redraw();};
  $('pbOrbitB').onchange=e=>{second=e.target.value;redraw();};
  $('pbLeafB').onchange=e=>{other=e.target.value;redraw();};
  $('pbReset').onclick=()=>{pinned=null;modeHint='';redraw();};
  $('pbLocate').onclick=()=>{
    const row=astro(lead());
    if(!row)return;
    pinned=null;locate(row.host,row.pid);
  };
  for(const b of document.querySelectorAll('#pbMode button,#pbPairMode button'))b.onclick=()=>{
    mode=b.dataset.time; modeHint='';redraw();
  };
  for(const b of S.querySelectorAll('[data-match]'))b.onclick=()=>{match=b.dataset.match;redraw();};
  for(const b of S.querySelectorAll('[data-pb-band]'))b.onclick=()=>{band=b.dataset.pbBand;redraw();};
  for(const b of S.querySelectorAll('[data-pb-axis]'))b.onclick=()=>{axis=b.dataset.pbAxis;redraw();};
  for(const id of ['pbLog','pbLight'])$(id).onchange=()=>redraw(false);
  $('pbWater').onchange=()=>{$('pbClimateRow').hidden=!$('pbWater').checked;redraw(false);};
  $('pbClimate').onchange=e=>window.AtlasClimate.select(e.target.value);
  $('pbCompare').onclick=()=>{
    if(current?.mode==='compare' && match==='orbit' && !S.dataset.manual){
      const alt=current.active.find(v=>v!==astro(lead()).host && L.selected(v));
      if(alt)second=alt+'/'+L.selected(alt);
    }
    S.showModal();S.scrollTop=0;
    redraw();
    $('pbClose').focus({preventScroll:true});
  };
  $('pbOrbitB').addEventListener('change',()=>{S.dataset.manual='1';});
  $('pbClose').onclick=()=>S.close();
  S.onclose=()=>{redraw();$('pbCompare').focus({preventScroll:true});};
  $('pbExport').onclick=()=>save([calc(lead(),sample)]);
  $('pbPairCSV').onclick=()=>save(readings());
  $('pbSpectralCSV').onclick=()=>save(readings(),true);
  $('pbInfo').onclick=$('pbMethod').onclick=info;
  return {sync,info,tick,useLeaf};
};
