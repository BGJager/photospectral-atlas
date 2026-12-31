(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const stars = {
    sun: {
      name:'太阳', latin:'Sun', art:'sun', type:'G2 V', temp:5772, distance:'1', unit:'AU',
      tag:'黄矮星  ·  太阳系参照', color:'#ffd47d', heat:'255,122,22',
      text:'在太阳模型中，绿黄光和橙红光各占窗口内光子总数的三成左右。',
      citation:'IAU 2015 B3 的名义有效温度为 5772 K。地日距离以 1 AU 为参考值，实际距离随轨道变化。',
      source:'https://www.iau.org/static/resolutions/IAU2015_English.pdf#page=7',
      sourceName:'IAU 2015 · B3'
    },
    proxima: {
      name:'比邻星', latin:'Proxima Centauri', art:'m', type:'M5.5', temp:2980, distance:'4.25', unit:'光年',
      tag:'红矮星  ·  半人马座', color:'#66d9ee', heat:'255,71,20',
      text:'远红光波段仅宽 50 nm，光子占比仍高于前面任一 100 nm 波段。',
      citation:'有效温度 2980 ± 80 K 来自辐射通量和角直径的联合约束。模型曲线取自 2900 K 历史网格，温度与文献值有差别。',
      source:'https://doi.org/10.1051/0004-6361/201730582', sourceName:'Ribas 等（2017）表 11'
    },
    trappist1: {
      name:'TRAPPIST-1', latin:'', art:'late', type:'M8', temp:2566, distance:'40.54', unit:'光年',
      tag:'超冷矮星  ·  10 pc 外参照', color:'#ff827c', heat:'255,44,26',
      text:'在这颗超冷矮星的模型中，远红光占窗口内光子总数的一半以上。',
      citation:'采用有效温度 2566 ± 26 K。光谱型与距离取 M8、12.43 pc，作为太阳邻域样本的外部对照。',
      source:'https://exoplanetarchive.ipac.caltech.edu/overview/TRAPPIST-1',
      sourceName:'NASA Exoplanet Archive · Agol 等（2021）'
    }
  };
  for (const [id, star] of Object.entries(stars)) Object.assign(star, {id},window.SPECTRA[id]);
  const others = [
    ['半人马座 α A','G2','4.39','5804 ± 13','HIP 71683'],
    ['半人马座 α B','K1','4.39','5207 ± 12','HIP 71681'],
    ['巴纳德星','M3.5','5.96','3195 ± 28','González Hernández 等（2024）表 2','https://doi.org/10.1051/0004-6361/202451311'],
    ['GJ 411','M1.5e','8.30','3547 ± 18','Pineda 等（2021）表 3','https://doi.org/10.3847/1538-4357/ac0aea'],
    ['波江座 ε','K2','10.50','5062 ± 29','HIP 16537']
  ];
  const catalogueUrl = 'https://cdsarc.cds.unistra.fr/ftp/J/A+A/682/A145/catalog.dat';
  const censusUrl = 'https://vizier.cds.unistra.fr/viz-bin/VizieR?-source=J/A+A/650/A201';
  const modelUrl = 'https://www.stsci.edu/hst/instrumentation/reference-data-for-calibration-and-tools/astronomical-catalogs/phoenix-models-available-in-synphot';
  const link = (url,text) => '<a target="_blank" rel="noopener noreferrer" href="'+url+'">'+text+'</a>';
  let current = 'sun';
  // Comparing does not select a new host for the orbit camera.
  let orbitHost=current;
  let voyageReturn=false;
  let mapReturnHost=null;
  let comparing = false;
  const views = {single:'line', comparison:'line'};
  const activeView = ()=> comparing?'comparison':'single';
  let zoom = 1;
  const selected = new Set(Object.keys(stars));
  const L=window.OrbitLight;
  const allStars={...stars,
    barnard:{id:'barnard',name:'巴纳德星',latin:"Barnard’s Star",art:'barnard',type:'M3.5',temp:3195,distance:'5.96',unit:'光年',tag:'红矮星 · 近邻参照',heat:'255,90,48'},
    gj411:{id:'gj411',name:'GJ 411',latin:'Lalande 21185',art:'gj411',type:'M1.5e',temp:3547,distance:'8.30',unit:'光年',tag:'红矮星 · 近邻参照',heat:'255,97,38'},
    epsilon:{id:'epsilon',name:'波江座 ε',latin:'Epsilon Eridani',art:'k',type:'K2',temp:5062,distance:'10.50',unit:'光年',tag:'橙矮星 · 近邻参照',heat:'255,137,52'}
  };
  let study, pendingStudy = false, absolute=false, absolutePlot, lastLegacy='sun';
  const fluxSet=new Set(['sun','proxima','trappist1'].filter(id=>L.ids.includes(id)));
  const fluxIds=()=>L.ids.filter(id=>fluxSet.has(id));
  function updateAbsolute(){
    if (!absolute || $('spectral').hidden) return;
    const ids=comparing?fluxIds():[current];
    absolutePlot.render(ids,comparing);
    if(comparing)for(const button of $('absLegend').children){
      const id=button.dataset.absId, selected=fluxSet.has(id);
      button.setAttribute('aria-pressed',selected);
      button.disabled=selected&&fluxSet.size===1;
      const d=absolutePlot.position(id), p=absolutePlot.total(id);
      button.querySelector('small').textContent=$('absPosition').value==='one'?'1 au':L.track(id).name;
      button.querySelector('strong').textContent=p==null?'未覆盖':absolutePlot.isPhoton()?'PFD '+L.format(p,4):L.format(p,4)+' W/m²';
      button.setAttribute('aria-description',p==null?L.missing(id):L.format(p,5)+' '+absolutePlot.totalUnit());
      button.title=button.disabled?'至少保留一颗恒星':L.stars[id].name+' · '+L.au(d)+' · '+L.stars[id].sp.label;
    }
    updateStudy();
  }
  function setFamily(on){
    absolute=on;
    $('spectral').classList.toggle('absolute',on);
    $('absolute').hidden=$('absChooser').hidden=$('absLegend').hidden=!on;
    $('panel').hidden=$('chooser').hidden=$('legend').hidden=on;
    $('tooltip').hidden=true;
  }
  function switchFamily(on,id=current){
    if(on && !L.ids.includes(id))return;
    setFamily(on);
    if(!on && !stars[id]) id=lastLegacy;
    if(on && comparing){
      for(const key of Object.keys(stars)) {
        if(selected.has(key)&&L.ids.includes(key))fluxSet.add(key);
        else fluxSet.delete(key);
      }
      if(!fluxSet.size)fluxSet.add(id);
    }
    if(!on && comparing){
      const common=fluxIds().filter(k=>stars[k]);
      if(common.length) {selected.clear();common.forEach(k=>selected.add(k));}
    }
    if(!comparing)choose(id);else {updateLegend();updateGraph();}
  }
  function updateStudy() {
    if (!study || pendingStudy) return;
    pendingStudy = true;
    queueMicrotask(()=>{ pendingStudy=false; study.sync(); });
  }

  function setZoom(value) {
    zoom = Math.min(1.4, Math.max(.6, Math.round(10*value)/10));
    $('globe').style.setProperty('--zoom', zoom);
    $('zoomReset').textContent = zoom.toFixed(1)+'×';
    $('zoomOut').disabled = zoom<=.6;
    $('zoomIn').disabled = zoom>=1.4;
    $('magnify').style.cursor = zoom>1 ? 'zoom-out' : 'zoom-in';
    $('magnify').setAttribute('aria-label',zoom>1 ? '恢复恒星示意图大小' : '放大恒星示意图');
    $('magnify').title = $('magnify').getAttribute('aria-label');
  }
  $('zoomOut').onclick = ()=>setZoom(zoom-.2);
  $('zoomIn').onclick = ()=>setZoom(zoom+.2);
  $('zoomReset').onclick = ()=>setZoom(1);
  let wasDragged;
  $('magnify').onclick = event=>{
    if (event.detail && wasDragged?.()) return;
    setZoom(zoom>1?1:1.4);
  };
  function updateGraph() {
    if(absolute){updateAbsolute();return;}
    const series = comparing ? Object.values(stars).filter(s=>selected.has(s.id)) : [stars[current]];
    window.renderSpectrum(series,comparing,views[activeView()]);
    updateStudy();
  }
  function updateLegend() {
    const legend = $('legend');
    if (!comparing || absolute) return;
    function refreshLegend() {
      for (const key of legend.children) {
        const enabled = selected.has(key.dataset.series);
        key.setAttribute('aria-pressed',enabled);
        key.disabled = enabled && selected.size===1;
        key.title = key.disabled ? '请先选择另一颗恒星' : (enabled?'隐藏':'显示')+stars[key.dataset.series].name;
      }
    }
    if (legend.children.length) return refreshLegend();
    const paint=window.spheres.painter(paintDiscs);
    function paintDiscs() {
      for (const el of legend.children) {
        const star=stars[el.dataset.series], canvas=el.querySelector('canvas');
        const c=canvas.getContext('2d'), half=canvas.width/2;
        c.clearRect(0,0,canvas.width,canvas.height);
        paint(c,star.art,half,half,half*.65,{azimuth:0,tilt:.22,roll:0,dpr:1});
      }
    }
    for (const star of Object.values(stars)) {
      const button = document.createElement('button');
      button.dataset.series = star.id;
      button.setAttribute('aria-label',star.name);
      button.style.setProperty('--key',star.color);
      button.style.setProperty('--heat',star.heat);
      button.innerHTML = '<canvas width="620" height="620" aria-hidden="true"></canvas>'+
        '<span class="legendDetails"><span class="legendTitle"><i aria-hidden="true"></i>'+star.name+'</span>'+
        '<span class="legendModel"><b>'+star.type+' · </b>模型 '+star.node+' K</span>'+
        '<span class="legendShare">远红光 <strong>'+window.farRedShare(star)+'</strong></span></span>';
      button.setAttribute('aria-description',star.type+'，模型 '+star.node+' K，远红光占比 '+window.farRedShare(star));
      button.onclick = () => {
        if (selected.has(star.id) && selected.size===1) return;
        if (selected.has(star.id)) selected.delete(star.id);
        else selected.add(star.id);
        refreshLegend();
        updateGraph();
      };
      // Hover and keyboard focus can trace a line without changing the export.
      const highlight=on=>window.highlightSpectrum(on && selected.has(star.id)?star.id:null);
      button.onpointerenter=e=>{ if (e.pointerType!=='touch') highlight(true); };
      button.onpointerleave=button.onblur=()=>highlight(false);
      button.onfocus=()=>{ if (button.matches(':focus-visible')) highlight(true); };
      legend.append(button);
    }
    paintDiscs();
    refreshLegend();
  }
  function choose(id) {
    orbitHost=id;
    current = id;
    const star = allStars[id];
    if(!absolute)lastLegacy=id;
    $('absStar').value=id;
    $('tag').textContent = star.tag;
    $('starName').textContent = star.name;
    $('starName').classList.toggle('wide', id==='trappist1');
    $('latin').textContent = star.latin;
    if(!absolute){
      $('spectralNote').querySelector('.region').textContent='远红光占比';
      $('spectralNote').querySelector('.interval').textContent='700–750 nm';
      $('description').textContent = star.text;
      $('farValue').textContent = window.farRedShare(star);
    }
    $('spectype').textContent = star.type;
    $('temperature').innerHTML = star.temp.toLocaleString('en-US')+'<small>K</small>';
    $('distanceValue').innerHTML = star.distance+'<small>'+star.unit+'</small>';
    $('visual').style.setProperty('--heat',star.heat);
    wasDragged=window.spheres.inspect($('globe'),star.art,star.art,null,$('magnify'));
    setZoom(1);
    document.querySelectorAll('[data-star]').forEach(button=>{
      button.setAttribute('aria-pressed', button.dataset.star===id);
    });
    updateGraph();
  }
  for(const button of document.querySelectorAll('[data-star]')) {
    const star = stars[button.dataset.star];
    window.paintStar(button.querySelector('canvas'),star.art);
    button.onclick = ()=>choose(star.id);
  }
  function navigate(compare,choice) {
    const fromSpace=!$('universe').hidden;
    const near=fromSpace?space.studyContext().near:null;
    const remote=fromSpace&&space.studyContext().voyage;
    const target=choice || (fromSpace?(near&&!compare?near.scene:space.current()):orbitHost);
    // Do not leave an unmodelled host until the visitor has made a choice.
    if(!stars[target] && L.ids.includes(target) && (fromSpace||!compare)) {
      setFamily(true);
      if(compare)fluxSet.add(target);
    }
    if (!compare && !stars[target] && !L.ids.includes(target)) {
      modal('选择有光谱的恒星','<p>此分量没有独立标定的可用谱。可选择以下恒星，或在研究栏查看分量参考边界。</p><div id="availableStars"></div>');
      if(remote)$('availableStars').previousElementSibling.textContent=window.AtlasVoyage.named(space.current()).name+
        ' 目前未接入可用于光谱页的标定谱。可另选参考恒星，也可以关闭此窗口继续旅行。';
      if(near)$('availableStars').previousElementSibling.textContent=near.name+
        (near.scene||near.extra?' 暂无接入光谱页的独立标定谱。':' 当前仅提供目录或参考信息。')+
        '请选择要查阅光谱的恒星，或关闭此窗口继续查看星图。';
      for (const star of Object.values(stars)) {
        const button = document.createElement('button');
        button.className = 'entry';
        button.textContent = star.name+'　模型 '+star.node+' K';
        button.onclick = () => { $('details').close(); setFamily(false); navigate(false,star.id); };
        $('availableStars').append(button);
      }
      for(const key of L.ids.filter(k=>!stars[k])){
        const button=document.createElement('button');
        button.className='entry';
        button.textContent=allStars[key].name+' · 绝对光谱';
        button.onclick=()=>{$('details').close();setFamily(true);navigate(false,key)};
        $('detailBody').append(button);
      }
      return;
    }
    comparing=compare;
    if (fromSpace) {
      voyageReturn=!!remote;
      orbitHost=target;
      mapReturnHost=near?target:null;
      space.hide();
      $('universe').hidden = true;
      $('spectral').hidden = false;
      document.body.classList.replace('inSpace','inSpectra');
      $('spaceMode').setAttribute('aria-pressed', false);
    }
    $('explore').setAttribute('aria-pressed',!compare);
    $('compareMode').setAttribute('aria-pressed',compare);
    $('spectral').classList.toggle('comparing',compare);
    $('hero').hidden=compare;
    $('comparison').hidden=!compare;
    updateLegend();
    if (!compare) choose(target);
    else updateGraph();
    window.scrollTo(0,0);
  }
  $('compareMode').onclick = ()=>navigate(true);
  $('explore').onclick = ()=>navigate(false);
  $('lineView').onclick = ()=>{ views[activeView()]='line'; updateGraph(); };
  $('bandsView').onclick = ()=>{ views[activeView()]='bands'; updateGraph(); };

  function modal(title,html) {
    $('detailTitle').textContent = title;
    $('detailBody').innerHTML = html;
    if (!$('details').open) $('details').showModal();
    $('details').scrollTop = 0;
  }
  $('dismiss').onclick = ()=>$('details').close();
  $('details').onclick = e=>{
    if (e.target!==$('details')) return;
    const box = $('details').getBoundingClientRect();
    if (e.clientX<box.left || e.clientX>box.right || e.clientY<box.top || e.clientY>box.bottom) $('details').close();
  };
  $('catalogue').onclick = ()=>{
    modal('恒星目录','<h3>可浏览光谱</h3>');
    for (const star of Object.values(stars)) {
      const button = document.createElement('button');
      button.className = 'entry';
      button.innerHTML = '<canvas width="104" height="104"></canvas><strong>'+star.name+'</strong><small>'+
        star.type+' · '+star.distance+' '+star.unit+'</small>';
      window.paintStar(button.querySelector('canvas'),star.art);
      button.onclick = ()=>{choose(star.id); $('details').close();};
      $('detailBody').append(button);
    }
    for(const id of L.ids.filter(k=>!stars[k])){
      const obj=allStars[id],b=document.createElement('button');
      b.className='entry absAvailable';
      b.textContent=obj.name+'　'+obj.type+' · 绝对光谱';
      b.onclick=()=>{$('details').close();switchFamily(true,id)};
      $('detailBody').append(b);
    }
    const rows = others.slice(0,2).map(([name,type,distance,temperature,ref,url])=>{
      const source = url ? ref : 'Soubiran 等（2024）勘误版 · '+ref;
      return '<details><summary class="more"><span>'+name+'</span><small>'+type+' · '+distance+
        ' 光年</small></summary><p>文献有效温度 '+temperature+' K</p><p>'+link(url || catalogueUrl,source)+'</p></details>';
    });
    $('detailBody').insertAdjacentHTML('beforeend','<h3>仅有参数</h3>'+rows.join('')+
      '<p>距离与光谱型采用 '+link(censusUrl,'Reylé 等（2021）10 pc 目录')+' 中的分量记录。</p>');
  };
  const explanation = '<h3>如何读图</h3><p>横轴为波长，纵轴为每个 1 nm 分箱内的光子占比。每颗星在 400–750 nm 内的 350 个分箱合计为 100%。曲线连接分箱中心，色带用于定位波长。单星页用色彩标记波长，对比页用金色、青色和珊瑚色区分三颗恒星。点选对比页的恒星可切换曲线，悬停或键盘聚焦可突出对应曲线。</p>'+
    '<p>移动指针或轻触曲线查看单个分箱。点击可固定读数。键盘聚焦图表后，用方向键逐格移动，按住 Shift 每次移动 10 nm。</p>'+
    '<h3>远红光与光合作用</h3><p>波段占比视图将 400–700 nm 拆为三个等宽区间，并单列 700–750 nm 远红光。色名仅用于标识区间。上方远红光占比按同一模型的 700–750 nm 光子数除以 400–750 nm 光子总数。判断生物利用率还需要吸收或作用光谱。</p>'+
    '<h3>归一化与边界</h3><p>历史模型将能量谱乘以波长，按分箱积分后除以整个展示窗口的光子总数。常数 1/(hc) 在比值中消去。各区间左闭右开，最末区间含右端点。</p>'+
    '<p>曲线表示相对份额。点「绝对光谱」查看固定距离上的光子或能量谱，点「研究」查看轨道 PFD 和气候参考带。</p>';
  $('help').onclick = ()=>modal('光谱说明',window.AtlasReading.purpose(comparing?'comparison':'spectra')+explanation);
  $('refs').onclick = ()=>{
    if (!$('universe').hidden) {
      space.sources();
      const sky=space.studyContext(),near=sky.near;
      if(sky.voyage)return;
      if(sky.inMap&&!near?.scene){
        const entry=document.createElement('div'),title=document.createElement('h3');
        entry.className='readingEntry';entry.id='currentCatalogueSource';
        title.textContent=near?'当前选择 · '+near.name:'当前视图 · 太阳邻域';
        const note=document.createElement('p');
        note.textContent=near?near.type+' · '+near.scope+'。'+(near.planet?'当前行星 '+near.planet+'。':'')+
          '位置见目录资料。全站参考星的光谱和轨道数值不适用于当前选择。':
          '本页按目录历元显示近邻天体。选定分量后可查该对象的可用数据。';
        const refs=document.createElement('p');
        refs.innerHTML=link('https://gucds.inaf.it/GCNS/The10pcSample/v2/','近邻目录 · 10 pc v2')+' · '+
          link('https://doi.org/10.26133/NEA12','行星资料 · NASA PS');
        entry.append(title,note,refs);
        $('detailBody').prepend(entry);
        return;
      }
      const host=near?.scene||space.current();
      const citation='<details open><summary>当前恒星 · '+L.stars[host].name+' · 轨道与标定</summary>'+
        L.evidence(host,link)+L.climateInfo(host,null,link)+'</details>'+
        '<details><summary>绝对光谱和水带的计算方法</summary>'+L.methods(link)+'</details>';
      $('detailBody').insertAdjacentHTML('afterbegin',citation);
      return;
    }
    if(absolute){absolutePlot.source();return;}
    const sources = Object.values(stars).map(star=>{
      const extra = star.id==='trappist1'?' · '+link('https://academic.oup.com/view-large/403121406','距离与光谱型表 1'):'';
      return '<details><summary>'+star.name+' · '+star.temp+' K　<small>模型 '+star.node+' K</small></summary>'+
        '<p>'+star.citation+' '+link(star.source,star.sourceName)+extra+'</p>'+
        '<p>模型 log g = '+star.logg+'（cgs），[M/H] = '+star.metallicity+' dex。取 '+link(star.url,star.url.split('/').pop())+' 的 '+star.column+' 列。</p>'+
        '<p>归档 FITS SHA-256<br><code>'+star.sha256+'</code></p></details>';
    });
    modal('数据来源 · v0.8.6 · 历史数据 v0.7.3','<p class="publicRefs"><a href="credits.html" target="_blank" rel="noopener noreferrer">数据、署名与非商业使用说明</a></p><h3>恒星与模型</h3><p>主视图标注参考有效温度，曲线使用离散模型温度。恒星图像和背景星场均为艺术示意，尺寸、颜色与位置不按观测比例绘制。</p>'+
      sources.join('')+'<p>太阳采用 G2 V。比邻星与目录中其余五颗近邻星的光谱型、视差来自 '+link(censusUrl,'Reylé 等（2021）')+'，以视差倒数换算距离。</p>'+
      '<h3>光谱数据</h3><p>使用 '+link(modelUrl,'STScI PHOENIX / BT-Settl')+' AGSS2009 合成光谱的 1 nm 分箱。v0.3 为本图使用的数据处理版本。三颗星均取太阳丰度网格，[M/H] 为模型设定。</p>'+
      '<p>STScI 将 2600 K 归入 cool 源包，2900 和 5800 K 归入 hot 源包。比较 TRAPPIST-1 与另两颗星时，谱形差异可能也受分发版本影响。</p>'+explanation+
      '<h3>研究面板</h3>'+study.methodText());
  };
  if (!document.fullscreenEnabled) $('full').hidden = true;
  $('full').onclick = async ()=>{
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      modal('全屏显示','<p>当前浏览器限制了全屏显示。可使用浏览器菜单中的全屏选项。</p>');
    }
  };
  document.addEventListener('fullscreenchange',()=>{
    const active = Boolean(document.fullscreenElement);
    $('full').querySelector('use').setAttribute('href',active?'#shrink':'#expand');
    $('full').title = active?'退出全屏':'进入全屏';
    $('full').setAttribute('aria-label',$('full').title);
  });
  const space = window.createAtlas({stars, modal, link, censusUrl, onStudyChange:updateStudy});
  function openSpace(target, planet) {
    const entering = $('universe').hidden;
    $('spectral').hidden = true;
    $('universe').hidden = false;
    document.body.classList.replace('inSpectra','inSpace');
    $('spaceMode').setAttribute('aria-pressed', true);
    $('explore').setAttribute('aria-pressed', false);
    $('compareMode').setAttribute('aria-pressed', false);
    window.scrollTo(0,0);
    if (planet) {
      orbitHost=target;
      space.locateOrbit(target,planet);
    }
    else if (entering && voyageReturn && space.studyContext().voyage) space.resumeVoyage();
    else if (entering && mapReturnHost===orbitHost && space.studyContext().near) space.resumeCatalogue();
    else if (entering) space.enter(orbitHost);
    else space.toggleMap();
    mapReturnHost=null;voyageReturn=false;
    updateStudy();
  }
  $('spaceMode').onclick = ()=>openSpace();
  absolutePlot=window.createAbsolute({modal,link,refresh:updateAbsolute,pick:id=>study.focusHost(id)});
  const absLegend=document.createElement('div');
  absLegend.id='absLegend';
  absLegend.setAttribute('role','group');
  absLegend.setAttribute('aria-label','选择比较的绝对参考谱，至少保留一颗');
  $('comparison').append(absLegend);
  for(const id of L.ids){
    const h=allStars[id],btn=document.createElement('button');
    $('absStar').add(new Option(h.name+' · '+h.type,id));
    btn.dataset.absId=id;
    btn.style.setProperty('--key',L.colors[id]);
    btn.setAttribute('aria-label',h.name+'绝对光谱');
    btn.innerHTML='<img alt="" src="art/'+h.art+'.webp"><span><span class="legendTitle"><i aria-hidden="true"></i>'+h.name+'</span><small></small><strong></strong></span>';
    btn.onclick=()=>{
      if(fluxSet.has(id)){if(fluxSet.size===1)return;fluxSet.delete(id);}
      else fluxSet.add(id);
      updateAbsolute();
    };
    btn.onpointerenter=e=>{if(e.pointerType!=='touch')window.absTrace(id)};
    btn.onfocus=()=>window.absTrace(id);
    btn.onpointerleave=btn.onblur=()=>window.absTrace(null);
    absLegend.append(btn);
  }
  $('absStar').onchange=e=>choose(e.target.value);
  $('toAbsolute').onclick=()=>switchFamily(true);
  $('toHistory').onclick=()=>{
    const noMatch=comparing?!fluxIds().some(k=>stars[k]):!stars[current];
    if(!noMatch){switchFamily(false);return;}
    modal('选择历史参照','<p>当前选择没有归档的相对光谱。可选下列历史模型，绝对谱和轨道资料仍会保留。</p><div id="backToModels"></div>');
    for(const s of Object.values(stars)){
      const entry=document.createElement('button');
      entry.className='entry';
      entry.textContent=s.name+' · 模型 '+s.node+' K';
      entry.onclick=()=>{
        $('details').close();
        if(comparing){selected.clear();selected.add(s.id);current=s.id;lastLegacy=s.id;orbitHost=s.id;}
        switchFamily(false,s.id);
      };
      $('backToModels').append(entry);
    }
  };
  setFamily(false);
  function openFlux(id){
    absolutePlot.resetAxis();
    absolutePlot.focus(id);
    setFamily(true);
    if(comparing && !$('spectral').hidden && fluxSet.has(id)){
      updateAbsolute();
      study.focusHost(id);
    } else {
      navigate(false,id);
    }
    $('absolute').scrollIntoView({block:'nearest'});
  }
  study=window.createStudy({space,stars,modal,link,choose,openSpace,openFlux,refreshFlux:updateAbsolute,pointSpectrum:id=>absolutePlot.focus(id),context:()=>{
    const mode=!$('universe').hidden ? 'space' : comparing?'compare':'single';
    return {mode,current,absolute:mode!=='space'&&absolute,
      active:absolute && mode!=='space'?fluxIds():Object.keys(stars).filter(id=>selected.has(id)),sky:space.studyContext()};
  }});
  choose(space.current());
})();
