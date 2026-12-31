'use strict';
window.createNeighbourhood=function({scene,state,enter,toggleMap,locate,modal,link,update}){
  const N=window.NearbyIndex, renderer=window.createNeighbourRenderer(),$=s=>document.getElementById(s);
  const pane=$('mapList'),canvas=$('scene');
  const el=(tag,cls,value)=>{
    const node=document.createElement(tag);if(cls)node.className=cls;
    if(value!=null)node.textContent=value;return node;
  };
  const button=(cls,name,handler)=>{const node=el('button',cls,name);node.type='button';node.onclick=handler;return node;};
  const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
  const badge=(s,cl='')=>el('span','ncBadge '+cl,s);
  const rows=N.objects;
  const stage=$('universe');
  const view={filter:N.initial(),focus:null,hover:null,visible:new Set(),poles:false,context:false};
  let results=null,level='list',group=null,member=null,planet=null,fromClick=[],scrollPos=0,shown=0,priorSelected=null;
  const paper='https://gucds.inaf.it/GCNS/The10pcSample/v2/';
  const nasa='https://exoplanetarchive.ipac.caltech.edu/docs/API_PS_columns.html';
  const path='https://exoplanetarchive.ipac.caltech.edu/overview/';
  const fmt=(v,n=5)=>Number.isFinite(v)?String(+v.toPrecision(n)):'未列';
  const controls=[$('ncSearch'),$('ncArea'),$('ncType'),$('ncFeature')];
  const list=$('ncRows'),stats=$('ncCount'),viewBox=$('ncView'),sheet=$('ncSheet');
  const V=window.AtlasVoyage;
  const current=()=>N.stops.get(state.host);
  const hereRay=id=>view.remote?view.remote.rays.get(id):id==='sun'?null:N.position(id);
  const distLabel=o=>view.remote&&hereRay(o.id)?hereRay(o.id).pc.toFixed(2)+' pc':N.shortPc(o);
  const small=()=>matchMedia('(max-width:820px)').matches;
  let revision=0;
  const invalidate=()=>{revision++;scene.schedule();};
  function drawer(open){
    pane.hidden=!open;
    stage.classList.toggle('chartOpen',open);
    $('ncFinder').setAttribute('aria-expanded',String(open));
    view.drawer=open;
    invalidate();
  }
  function collapse(){
    if(level!=='list')resultsView(false);
    setHover(null);drawer(false);if(!scene.atSun())scene.reset();
    $('ncFinder').focus({preventScroll:true});
    if(small())window.scrollTo(0,0);
  }
  function updateHeader(){
    if(!state.map||!results)return;
    const f=view.filter;
    const filtered=!!f.q||f.type!=='any'||f.feature!=='any'||f.area!=='stars';
    $('factsLine').textContent=filtered?'已筛选  ·  '+results.rows.length+' 组  ·  '+results.visible.size+' 个分量':
      view.remote?(view.remote.here.flags.includes('imprecise')?'距离估计误差较大 · ':view.remote.here.flags.includes('shared_position')?'共用位置 · ':'')+'太阳距此约 '+(view.remote.here.pc*3.26156).toFixed(2)+' 光年':view.solar?'太阳为观察点':'10 pc  ·  '+N.data.counts.ordinary_systems+' 个近邻系统  ·  '+N.data.counts.ordinary+' 个恒星分量';
    if(view.solar&&!filtered){
      const count=el('span','','  ·  环视中');
      count.id='sunVisible';count.title='星点中心在视场范围内的系统数，按系统去重，含可见的区外参照。';
      $('factsLine').append(count);
    }
    $('ncFinder').classList.toggle('activeFilter',filtered);
    if(filtered){
      const reset=button('journeyReset','恢复近邻',()=>{
        startOver();if(!scene.atSun())scene.reset();$('ncFinder').focus({preventScroll:true});
      });
      reset.title='清除搜索与筛选，恢复近邻视角';
      $('factsLine').append(reset);
    }
  }
  const travel=window.createTravel({
    index:N,here:()=>({map:state.map,local:!!state.parent,sid:view.remote?.here.sid||group?.id||current()?.sid}),
    onMenu:()=>setTip([]),
    goScene:id=>{openScene(id);},
    goMap:o=>{
      if(!state.map)toggleMap();
      if(scene.atSun())scene.backToChart();
      view.context=!$('ncReset').hidden;
      inspect([o.id]);scene.centerCatalogue();
      if(small())pane.scrollIntoView({block:'nearest'});
    }
  });
  $('ncHide').onclick=collapse;
  $('ncWide').onclick=()=>scene.frameCatalogue();
  const setHover=id=>{if(view.hover!==id){view.hover=id;invalidate();}};
  const setFocus=id=>{view.focus=id;markSight(null);view.hover=null;invalidate();update();};
  const sunStops=[['c1','比邻星'],['c13','天狼星'],['c5','巴纳德星'],['trappist1','TRAPPIST-1']];
  const skyDefault=()=>!view.filter.q&&view.filter.type==='any'&&view.filter.feature==='any'&&view.filter.area==='stars';
  const solarAim=$('sunBearings');
  function markSight(id){
    if(view.sight===id)return;
    view.sight=id;
    for(const b of solarAim.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.sight===id));
    invalidate();
  }
  function aimAt(id){
    if(!scene.atSun())return;
    if(level!=='list')resultsView(false);
    if(view.drawer)drawer(false);
    if(view.remote&&!results.visible.has(id)&&id!=='sun')startOver();
    markSight(id);setHover(null);scene.turnTo(id);
    if(small())window.scrollTo(0,0);
  }
  function bearings(remote){
    const title=el('span','','转向');
    solarAim.replaceChildren(title);
    const directions=remote?[['sun','太阳'],...remote.stops.map(m=>[m.id,m.display])]:sunStops;
    for(const [id,name] of directions){
    const b=button('sunStop',name,()=>aimAt(id));
    b.dataset.sight=id;b.setAttribute('aria-pressed','false');
    b.setAttribute('aria-label','转向'+name);b.title='转向'+name+' · '+distLabel(rows.get(id));
    b.style.setProperty('--tint',N.color(rows.get(id)));
    if(remote&&id==='sun'){
      const compass=el('i','vxCompass');compass.setAttribute('aria-hidden','true');b.prepend(compass);
    }
    solarAim.append(b);
    }
  }
  bearings(null);
  let beforeRemote=null;
  function visit(o){
    const next=V.viewpoint(o.id);if(!next)return;
    if(!state.map)toggleMap();
    if(!view.remote)beforeRemote={...view.filter};
    scene.flyToObserver(next);
    canvas.focus({preventScroll:true});
  }
  function sunMode(active,face=null,remote=null){
    const returning=!!view.remote&&!remote;
    view.remote=remote;
    stage.classList.toggle('remoteSky',!!remote);
    const backStar=$('vxReturn');
    backStar.hidden=!remote;
    if(remote){
      backStar.textContent=N.destination(remote.here)?'返回轨道':'观察点资料';
      backStar.onclick=()=>{
        const key=N.destination(remote.here);
        if(key)openScene(key);
        else {scene.backToChart();showObject(remote.here.id);}
      };
      startOver();drawer(false);view.sight=null;
    }else if(returning&&beforeRemote){
      const f=beforeRemote;beforeRemote=null;
      $('ncSearch').value=f.q;$('ncArea').value=f.area;$('ncType').value=f.type;$('ncFeature').value=f.feature;
      applyFilter();drawer(false);
    }
    bearings(remote);
    $('vxScope').hidden=!remote;
    $('sunHint').hidden=!!remote;
    $('vxScope').onclick=()=>modal('从这里看太阳',window.VoyageUI.skyMethod(link,remote?.here));
    view.solar=active;setTip([]);travel.close();
    stage.classList.toggle('fromSun',active);
    $('fromSun').hidden=active;
    $('toSolarSystem').hidden=!active||!!remote;
    $('sunTools').hidden=$('sunBearing').hidden=!active;
    $('ncWide').hidden=$('scaleMode').hidden=$('ncLegend').hidden=active;
    $('systemName').textContent=remote?V.label(remote.here)+' · 环视':active?'日心环视':'太阳邻域';
    const backLabel=active?'返回星图':'返回 '+current().display;
    $('backMap').querySelector('span').textContent=backLabel;
    $('backMap').setAttribute('aria-label',backLabel);
    $('backMap').title=backLabel;
    const axis=active?'显示或隐藏赤道坐标网':'俯视星图';
    $('axis').title=axis;$('axis').setAttribute('aria-label',axis);
    $('zoomReadout').title=active?'画面长边的视场角':'相对星图全景的放大倍数';
    canvas.setAttribute('aria-label',remote?'从'+V.label(remote.here)+'回望太阳。拖动或用方向键转向，按 0 指向太阳，缩小返回星图。':active?'日心环视，拖动或用方向键转向，放大查看，缩小回到近邻星图。':'三维近邻星空，拖动或用方向键旋转，滚轮或加减键缩放，按 0 复位');
    if(active&&!remote&&view.focus==='sun'){
      startOver();drawer(false);
    }
    if(active&&small())window.scrollTo(0,0);
    const cent=sheet.querySelector('.ncCenter');
    if(cent)cent.lastChild.textContent=active?'转向':'居中';
    markSight(active?face:null);
    updateHeader();invalidate();update();
  }
  $('fromSun').onclick=()=>{
    scene.flyToSun();canvas.focus({preventScroll:true});
  };
  $('toSolarSystem').onclick=()=>openScene('sun');
  function skyDraw(env){
    const anchor=renderer.draw(env,view);
    if(view.solar&&env.lens){
      const {ra,dec}=env.lens.direction;
      const lon=((Math.round(ra*1800/Math.PI)%3600)/10).toFixed(1);
      const lat=(dec*180/Math.PI).toFixed(1);
      const label='赤经 '+lon+'°   ·   赤纬 '+(lat>0?'+':'')+lat+'°';
      if(view.remote){
        const span=view.remote.span(ra,dec), key=$('vxScope');
        const prefix=view.remote.here.id==='trappist1'?'区外参照 · ':'';
        const compass=solarAim.querySelector('.vxCompass');
        if(compass){
          const v=view.remote.home.v;
          const off=!renderer.rendered().points.some(q=>q.id==='sun'&&q.x>=env.inset&&q.x<env.width&&q.y>=0&&q.y<env.height);
          const x=-v[0]*Math.sin(ra)+v[2]*Math.cos(ra);
          const y=(v[0]*Math.cos(ra)+v[2]*Math.sin(ra))*Math.sin(dec)-v[1]*Math.cos(dec);
          compass.classList.toggle('vxAway',off);
          if(off)compass.style.transform='rotate('+Math.atan2(y,x)+'rad)';
          else compass.style.removeProperty('transform');
        }
        const line=prefix+'日心 10 pc 星表 · '+(span<.005?'视线已在范围外':'当前视线覆盖约 '+span.toFixed(2)+' pc');
        if(key.textContent!==line)key.textContent=line;
      }
      const out=$('sunBearing');
      if(out.textContent!==label)out.textContent=label;
      const count=$('sunVisible');
      if(count&&env.lens.progress===1){
        const seen=new Set();
        for(const p of renderer.rendered().points){
          if(p.x>=env.inset&&p.x<env.width&&p.y>=0&&p.y<env.height)seen.add(p.system);
        }
        const text='  ·  视场内 '+seen.size+' 个系统';
        if(count.textContent!==text)count.textContent=text;
      }
    }
    return anchor;
  }
  const originName=o=>o.id==='sun'?'太阳基准':o.id==='trappist1'?'10 pc 外参照':N.candidates(o)?'候选':N.named[o.category];
  function starDisk(o){
    const d=el('i','ncDisc');d.style.setProperty('--tint',N.color(o));d.setAttribute('aria-hidden','true');
    if(o.category==='BD'||o.category.endsWith('?'))d.classList.add('ncDim');
    return d;
  }
  function hoverLink(btn,o){
    btn.onpointerenter=e=>{if(e.pointerType!=='touch')setHover(o.id);};
    btn.onpointerleave=()=>setHover(null);
    btn.onfocus=()=>setHover(o.id);btn.onblur=()=>setHover(null);
  }
  function actionRow(o,title,more,handler,cls){
    const b=button('ncRow '+(cls||''),'',handler);
    const desc=el('span','ncDesc');
    desc.append(el('b','',title),el('small','',more));
    b.append(starDisk(o),desc,el('span','ncPc',N.shortPc(o)));
    b.title=title+' · '+more+' · '+N.shortPc(o);
    hoverLink(b,o);
    return b;
  }
  function firstChoice(item){
    if(!item)return;
    priorSelected=item.id;
    const s=item.sys;
    if(item.direct || s.members.length===1)showObject(item.direct||s.members[0],item.planet);
    else showGroup(s.id,item.primary.id);
  }
  function moreRows(){
    const part=results.rows.slice(shown,shown+32);
    for(const row of part){
      const o=row.primary,multi=row.sys.members.length>1&&!row.direct;
      const title=multi?N.groupName(row.sys):o.display;
      const sub=[];
      if(multi) sub.push(row.sys.members.length+' 分量',N.getMembers(row.sys).map(t=>t.spectral||'?').join(' / '));
      else sub.push(o.spectral||'类型未列',originName(o));
      if(row.planet)sub.push(row.planet);
      else if(o.refOnly)sub.push('1 au 对照');
      else if(multi?N.getMembers(row.sys).some(N.hasPlanet):N.hasPlanet(o))sub.push('含行星');
      const b=actionRow(o,title,sub.join(' · '),()=>firstChoice(row),'ncResult');
      b.dataset.system=row.id;b.dataset.direct=row.direct||'';
      b.setAttribute('aria-expanded','false');
      if(row.primary.id===N.hostsById[state.host])b.setAttribute('aria-current','true');
      if(multi)b.setAttribute('aria-label',title+'，'+sub.join('，')+'，最近匹配分量 '+N.shortPc(o));
      list.append(b);
    }
    shown+=part.length;
    $('ncMore').hidden=shown>=results.rows.length;
    $('ncMore').textContent='继续浏览 · 余 '+(results.rows.length-shown)+' 组';
  }
  function resultsView(restart=true){
    group=member=planet=null;level='list';fromClick=[];view.context=false;view.group=false;
    $('ncList').hidden=false;sheet.hidden=true;sheet.replaceChildren();pane.classList.remove('hasDetail');
    $('ncActions').hidden=false;
    const f=view.filter;
    results=N.query(f);
    view.visible=results.visible;setFocus(null);
    for(const b of $('ncClassKey').children)b.setAttribute('aria-pressed',f.type===b.dataset.ty);
    const defaults=!results.term&&f.area==='stars'&&f.feature==='any'&&f.type==='any';
    const count=results.rows.length,excluded=N.references.filter(id=>results.visible.has(id)).length;
    const msg=defaults?'主视图 · '+(count-excluded)+' 系统 / '+(results.visible.size-excluded)+' 分量':
      '匹配 '+count+' 组 · '+results.visible.size+' 分量';
    stats.textContent=msg;
    updateHeader();
    $('ncExport').disabled=!results.visible.size;
    $('ncQuick').hidden=!defaults;
    $('ncReset').hidden=defaults;
    $('ncEmpty').hidden=!!count;
    $('ncListNote').textContent=view.remote?'星表距离以太阳为原点，画面标签以此处为原点。':defaults?'另含太阳基准与 TRAPPIST-1 区外参照':
      (f.area==='stars'&&results.term?'按名称检索，含褐矮星与候选。':'')+'参照点常驻，清单仅计匹配项。';
    list.replaceChildren();shown=0;
    moreRows();
    if(!restart){
      while(shown<results.rows.length&&list.scrollHeight<scrollPos+viewBox.clientHeight+120)moreRows();
    }
    viewBox.scrollTop=restart?0:scrollPos;
    $('ncClear').hidden=!f.q;
    $('ncReset').title='重置全部筛选和检索';
    update();
  }
  function applyFilter(){
    view.filter={q:$('ncSearch').value.trim(),area:$('ncArea').value,type:$('ncType').value,feature:$('ncFeature').value};
    resultsView();
  }
  function startOver(){
    $('ncSearch').value='';$('ncArea').value='stars';$('ncType').value=$('ncFeature').value='any';
    applyFilter();
  }
  function back(){
    if(level==='object'&&group&&group.members.length>1){
      showGroup(group.id,member?.id,false);return;
    }
    if(level!=='list'){
      resultsView(false);
      const b=[...list.querySelectorAll('button')].find(n=>n.dataset.system===priorSelected);
      (b||$('ncSearch')).focus({preventScroll:true});return;
    }
    if(!$('ncReset').hidden)startOver();
    else if(view.drawer)collapse();
    else return false;
  }
  function head(s,o,title,meta){
    if(!view.drawer)drawer(true);
    if(level==='list')scrollPos=viewBox.scrollTop;
    group=s;
    $('ncList').hidden=true;sheet.hidden=false;pane.classList.add('hasDetail');
    sheet.replaceChildren();
    const bar=el('div','ncNav');
    const ret=button('ncBack',s.members.length>1&&member?'所有分量':'星表',back);
    ret.prepend(el('span','ncLeft','‹'));
    const cent=button('ncCenter','居中',()=>{if(scene.atSun()&&!hereRay(o.id)){scene.backToChart();return;}setFocus(o.id);scene.centerCatalogue();if(small())$('viewport').scrollIntoView({block:'center'});});
    cent.innerHTML=icon('focus')+(scene.atSun()?(!hereRay(o.id)?'返回星图':'转向'):'居中');
    bar.append(ret);
    const showContext=button('ncContext','',()=>{view.context=!view.context;hint();invalidate();});
    function hint(){
      showContext.setAttribute('aria-pressed',String(view.context));
      showContext.textContent=view.context?'仅看匹配':'显示邻星';
      $('ncListNote').textContent=view.context?'暗点为主视图邻星，未加入筛选结果。':
        (s.members.length>1?'同系统分量可切换，共用位置不作错位。':'目录位置按原历元显示。');
    }
    hint();
    if(results.visible.size<N.data.counts.ordinary+N.references.length||view.context)bar.append(showContext);
    bar.append(cent);
    const h=el('div','ncTitle');
    h.append(starDisk(o),el('h2','',title));
    sheet.append(bar,h,el('div','ncSub',meta));
    $('ncActions').hidden=true;
    if(fromClick.length>1){
      const line=el('div','ncSwitch');line.append(el('small','','邻近方向'));
      for(const id of fromClick){
        const t=rows.get(id),o2=N.systems.get(t.sid);
        const b=button('',N.groupName(o2),()=>inspect([id],false));
        b.setAttribute('aria-pressed',s.id===o2.id);
        line.append(b);
      }
      sheet.append(line);
    }
    viewBox.scrollTop=0;
    setFocus(o.id);
    if(scene.atSun()||(!fromClick.length&&view.filter.q))scene.centerCatalogue();
    ret.focus({preventScroll:true});
    if(small() && !stage.classList.contains('minimal'))pane.scrollIntoView({block:'nearest'});
  }
  function showGroup(id,focus,fromList=true){
    view.group=true;
    const s=N.systems.get(id),parts=N.getMembers(s);
    if(fromList && level==='list')priorSelected=id;
    member=null;planet=null;
    const o=parts.find(m=>m.id===focus)||parts[0];
    head(s,o,N.groupName(s),parts.length+' 个非行星分量 · 目录系统 '+id.slice(1));
    level='group';
    if(id==='s1')sheet.append(el('div','ncTip','A 与 B 构成近双星。比邻星是远距 C 分量，行星归在比邻星名下。'));
    else if(id==='s75')sheet.append(el('div','ncTip','原表列 A 和 B，后续观测将 B 分辨为 Ba、Bb。小写 b 是行星。选择 B 可查论文。'));
    else sheet.append(el('div','ncTip','按星表列出同一系统的成员。树线只表示归属，不表示轨道或分离尺度。'));
    const tree=el('div','ncTree');
    const appendPart=t=>{
      const extra=[t.spectral||'光谱型未列',originName(t)];
      if(t.flags.includes('shared_position'))extra.push('共用位置');
      if(t.planets.length)extra.push(t.planets.length+' 颗行星');
      const b=actionRow(t,t.display,extra.join(' · '),()=>showObject(t.id),'ncMember');
      b.dataset.member=t.id;tree.append(b);
    };
    if(id==='s1'){
      tree.append(el('small','ncBranch','近双星 · A / B'));appendPart(rows.get('c3'));appendPart(rows.get('c4'));
      tree.append(el('small','ncBranch','远距伴星 · C'));appendPart(rows.get('c1'));
    }else parts.forEach(appendPart);
    sheet.append(tree);
    if(id==='s1')sheet.append(button('ncGo','查看 A / B 双星轨道',()=>openScene('alphaA')));
    if(parts.some(t=>t.flags.includes('shared_position')))sheet.append(el('div','ncWarning','部分分量沿用相同坐标，星图不人为分开星点。'));
    sheet.append(el('div','ncFoot','系统成员按原目录列全。点选分量查阅其别名和数据来源。'));
    viewBox.scrollTop=0;
  }
  function hyperlink(url,title){
    const a=el('a','ncLink',title);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;
  }
  function line(key,text){
    const r=el('div','ncMetaRow');r.append(el('span','',key),el('span','',text));return r;
  }
  function asPlanets(o){
    if(o.planets.length || !o.scene)return o.planets;
    return Object.entries(window.OrbitLight.stars[o.scene].orbits).map(([oid,v])=>({
       name:v.name,host:o.name,a:v.a,days:v.period,e:v.e,limit:null,source:window.OrbitLight.stars[o.scene].orbitLink,oid
    }));
  }
  function openScene(id,pid){
    if(!id)return;
    if($('details').open)$('details').close();
    if(pid)locate(id,pid);else enter(id);
    if(small())window.scrollTo(0,0);
    $('scene').focus({preventScroll:true});
  }

  function planetPanel(o,planets,selected){
    const area=el('div','ncPlanets');
    const source=o.planets.length>0;
    const orbit=window.OrbitLight.stars[o.scene]?.orbits;
    const systemTitle=el('h3','',planets.length+' 颗行星');
    const heading=el('div','ncSectionTitle');
    const which=el('select','');which.setAttribute('aria-label','查阅行星');
    for(const m of planets)which.add(new Option(m.name,m.name));
    if(selected&&planets.some(m=>m.name===selected))which.value=selected;
    heading.append(systemTitle,which);
    const bar=el('div','ncPlanAxis'),panel=el('div','ncPlanetBody');
    const valid=planets.filter(m=>m.a!=null);
    const extent=valid.map(m=>Math.log10(m.a));
    const a0=Math.min(-1,...extent),a1=Math.max(0,...extent);
    const left=Math.floor(a0),right=Math.ceil(a1);
    const ticks=el('div','ncScale');
    const tx=n=>6+(n-left)/(right-left)*88;
    for(let i=left;i<=right;i++){
      const q=el('span','',fmt(10**i));q.style.left=tx(i)+'%';ticks.append(q);
    }
    const load=()=>{
      const p=planets.find(m=>m.name===which.value);
      planet=p.name;panel.replaceChildren();bar.replaceChildren();update();
      const desc=el('span','ncDimText','半长轴 · 对数 au');
      bar.append(desc);
      if(valid.length){
        bar.append(ticks);
        const tracks=el('div','ncTrack');bar.append(tracks);
        const levels=[];
        for(const v of valid) {
          const dot=button('ncOrb',v.name.split(' ').at(-1),()=>{which.value=v.name;load();which.focus({preventScroll:true});});
          const x=tx(Math.log10(v.a));
          let y=levels.findIndex(last=>x-last>=11.5);
          if(y<0)y=levels.length;
          levels[y]=x;
          dot.style.left=x+'%';dot.style.top=(12+y*24)+'px';
          if(y>0)dot.style.setProperty('--stem',y*24+'px');
          dot.setAttribute('aria-pressed',p===v);dot.setAttribute('aria-label',v.name+' · '+v.a+' au');dot.title=v.name+' · '+v.a+' au';tracks.append(dot);
        }
        tracks.style.height=(24*levels.length)+'px';
      }else bar.append(el('span','ncDimText','缺少可用半长轴'));
      const cite=source?'NASA PS 快照':'场景轨道参考';
      const ecc=p.e==null?'未列':((p.limit==='1'?'上限 ':p.limit==='-1'?'下限 ':'')+fmt(p.e));
      panel.append(line('半长轴',p.a==null?'档案未列':fmt(p.a,8)+' au'),line('公转周期',p.days?fmt(p.days,8)+' 天':'档案未列'),line('偏心率',ecc));
      if(p.method)panel.append(line('发现方法',({Transit:'凌星',Astrometry:'天体测量','Transit Timing Variations':'凌星时间变化','Radial Velocity':'视向速度'})[p.method]||p.method));
      if(source){
        const uncertainty=el('details','ncErrors');
        const range=(plus,minus,unit)=>plus==null||minus==null?'误差未列':
          ('+'+fmt(plus,6)+' / −'+fmt(Math.abs(minus),6)+' '+unit);
        uncertainty.append(el('summary','','档案误差与取值说明'));
        if(p.a!=null)uncertainty.append(line('半长轴',range(p.aPlus,p.aMinus,'au')));
        uncertainty.append(line('周期',range(p.pPlus,p.pMinus,'天')));
        uncertainty.append(el('div','ncDimText','沿用 NASA PS 默认解的上下误差，未统一置信水平。未引入偏心率误差。'+
          (p.e===0?'偏心率列为 0，可能源于固定圆轨道拟合。':'')+'快照日期 '+N.data.nasaUTC+' UTC。'));
        panel.append(uncertainty);
      }
      const foot=el('div','ncDimText');
      if(p.bib)foot.append(hyperlink('https://ui.adsabs.harvard.edu/abs/'+encodeURIComponent(p.bib)+'/abstract',p.ref||p.bib));
      if(p.ref)foot.append(' · ');
      foot.append(hyperlink(p.source||path+encodeURIComponent(p.host),cite));
      panel.append(foot);
      if(p.a==null)panel.append(el('div','ncWarning',p.name+' 缺少半长轴，未标到距离轴。'));
      if(orbit){
        const id=p.oid||p.name.split(' ').at(-1);
        if(orbit[id])panel.append(button('ncGo','在轨道场景定位 '+p.name,()=>openScene(o.scene,id)));
      }else if(N.destination(o)&&V.orbit(p)){
        const key=N.destination(o),body=V.named(key).planets.find(t=>t.name===p.name);
        panel.append(button('ncGo','在轨道场景定位 '+p.name,()=>openScene(key,body.id)));
      }else panel.append(el('div','ncFoot','缺少半长轴或周期，未绘制这条轨道。'));
    };
    which.onchange=load;area.append(heading,bar,panel);load();
    return area;
  }
  function showObject(id,planetName){
    view.group=false;
    const o=rows.get(id),s=N.systems.get(o.sid);
    member=o;planet=null;
    head(s,o,o.display,[o.spectral||'光谱型未列',originName(o),o.pc?N.shortPc(o):'原点'].join(' · '));
    level='object';
    if(s.members.length>1){
      const fam=button('ncFamily',N.groupName(s)+'  ·  '+s.members.length+' 个分量',()=>showGroup(o.sid,o.id));
      sheet.append(fam);
    }
    const aliases=[o.name,...o.aliases].filter(k=>k!==o.display&&!/^\d{14}|Gaia |R10PC|^[a-zA-Z]+$/.test(k));
    if(aliases.length)sheet.append(el('div','ncAlias',[...new Set(aliases)].slice(0,4).join(' · ')));
    const status=el('div','ncStatus');
    status.append(badge(N.destination(o)?'轨道场景':'目录记录',N.destination(o)?'ok':''));
    if(N.optical(o))status.append(badge(o.scene==='trappist1'?'光谱估算':'已接入光谱','ok'));
    else if(o.refOnly)status.append(badge('仅 1 au 对照','gold'));
    else status.append(badge('未接入标定谱'));
    sheet.append(status);
    if(o.id==='c141'){
      sheet.append(el('div','ncWarning','后续观测已将 B 分辨为 Ba 与 Bb。此处保留原目录 B 的位置，未为两个子分量编造坐标。'),
        hyperlink('https://www.nature.com/articles/s41586-024-08064-x','Xuan 等 · Nature 2024'));
    }
    if(N.destination(o)){
      sheet.append(button('ncGo',o.id==='c3'||o.id==='c4'?'进入 '+o.display+' 双星视图':o.id==='sun'?'进入太阳系':'进入 '+V.label(o)+' 系统',()=>openScene(N.destination(o))));
    }
    if(V.eligible(o)){
      const local=button('ncLook',view.remote?.here.id===o.id?'重新指向太阳':'从这里看太阳',()=>visit(o));
      local.prepend((()=>{const i=el('i');i.setAttribute('aria-hidden','true');return i;})());
      sheet.append(local);
    }
    if(view.remote){
      const v=hereRay(o.id);
      if(v)sheet.append(line('距观察点',v.pc.toFixed(3)+' pc'),line('当地视线',(v.ra*180/Math.PI).toFixed(2)+'° / '+(v.dec*180/Math.PI).toFixed(2)+'°'));
      else sheet.append(el('div','ncFoot',o.sid===view.remote.here.sid?'与观察点同系统，不拼接分量间的相对轨道。':'此条目未纳入当地天空。'));
    }
    if(o.refOnly){
      const r=window.ATLAS_CANDIDATES[o.refOnly];
      sheet.append(line('1 au 入射',r.values[0].toFixed(2)+' / '+r.values[1].toFixed(2)));
      sheet.append(el('div','ncFoot','400–750 / 400–700 nm · µmol 光子 m⁻² s⁻¹ · '+r.reference));
      if(r.ratio[0]!=null)sheet.append(el('div','ncWarning','Gaia 双窗结果分别高 '+((r.ratio[0]-1)*100).toFixed(1)+'%、'+((r.ratio[1]-1)*100).toFixed(1)+'%。只作光源对照。'));
    }
    const cautions=o.flags.filter(x=>!['no_type','gj_fallback','epoch_offset','dual_parallax'].includes(x)).map(f=>N.legends[f]);
    if(cautions.length)sheet.append(el('div','ncWarning',cautions.join(' · ')));
    if(o.pc){
      const err=o.error!=null && o.error<o.plx ? ' (+'+fmt(1000/(o.plx-o.error)-o.pc,2)+' / −'+fmt(o.pc-1000/(o.plx+o.error),2)+')':'';
      sheet.append(line('太阳距离',o.pc.toFixed(o.obj?4:2)+' pc · '+(o.pc*3.26156).toFixed(2)+' 光年'));
      if(err&&o.flags.some(k=>['imprecise','edge','near_boundary','candidate'].includes(k)))
        sheet.append(line('视差端点',o.pc.toFixed(3)+err+' pc'));
    }
    const ps=asPlanets(o);
    if(ps.length)sheet.append(planetPanel(o,ps,planetName));
    else if(o.obj)sheet.append(el('div','ncFoot','当前快照未关联到行星。未收录不代表不存在。'));
    const details=el('details','ncFacts');
    details.append(el('summary','','位置与目录依据'));
    if(o.id!=='sun'){
      details.append(line('赤经',o.ra.toFixed(6)+'°'),line('赤纬',o.dec.toFixed(6)+'°'));
      if(o.obj){
        details.append(line('历元',String(o.epoch)),line('视差',fmt(o.plx,7)+(o.error==null?'（误差未报）':' ± '+fmt(o.error,4))+' mas'));
        if(o.gaia)details.append(line('Gaia EDR3',o.gaia));
        const x=window.AtlasClimate.data.astrometry[o.id];
        if(x){
          details.append(line('Gaia DR3 复核',fmt(x.pc,7)+' pc'),line('NASA PS 距离列',fmt(x.archive,7)+' pc'));
          details.append(el('div','ncDimText',x.edge?'两表跨越 10 pc，主表保留，默认近邻视图暂不纳入。':'DR3 视差倒数与近邻星表一致。未用 NASA 距离列重标定。'));
          details.append(hyperlink(window.AtlasClimate.data.gaiaURL,'ESA Gaia DR3 · '+x.id));
        }
        if(o.specMethod)details.append(line('光谱依据',o.specMethod));
        if(o.starRef && o.starRef!=='...')details.append(line('视差出处',o.starRef));
        details.append(line('目录行号','NB_OBJ '+o.obj+' · NB_SYS '+o.sid.slice(1)));
        details.append(hyperlink(paper,'Reylé 等 · 10 pc v2'));
      }else details.append(el('div','ncFoot','沿用参照星图示距离 12.43 pc，光量计算使用独立视差。'));
    }else details.append(el('div','ncFoot','以太阳为原点，不设太阳自身的赤经、赤纬和视差。'));
    if(o.refPc)details.append(line('光谱距离',o.refPc.toFixed(5)+' pc'));
    for(const f of o.flags.filter(k=>['epoch_offset','gj_fallback','dual_parallax'].includes(k)))
      details.append(el('div','ncDimText',N.legends[f]));
    if(o.obj)details.append(el('div','ncFoot','原表坐标按各自历元显示。当地环视另用自行近似换算方向。'));
    sheet.append(details);
    viewBox.scrollTop=0;
    if(planetName&&ps.length)sheet.querySelector('.ncPlanets')?.scrollIntoView({block:'nearest'});
  }
  function inspect(ids,replace=true){
    if(!ids.length)return;
    if(replace)fromClick=ids;
    const m=rows.get(ids[0]),s=N.systems.get(m.sid);
    priorSelected=s.id;
    if(s.members.length===1)showObject(m.id);else showGroup(s.id,m.id);
    if(stage.classList.contains('minimal'))$('clearSky').click();
  }
  function selectInput(){
    if(!state.map)return;
    if(!view.drawer)drawer(true);
    if(level!=='list')resultsView();
    $('ncSearch').focus({preventScroll:true});$('ncSearch').select();
    if(small())$('ncSearch').scrollIntoView({block:'center'});
  }
  function show(){
    if(!results)resultsView(false);
    drawer(!!view.drawer);
    updateHeader();
    for(const b of $('ncQuick').querySelectorAll('button'))b.setAttribute('aria-pressed',b.dataset.host===state.host);
    $('fromSun').hidden=false;
    $('ncWide').hidden=$('ncFinder').hidden=$('ncLegend').hidden=false;
  }
  function leave(){
    if(view.solar)sunMode(false);
    $('backMap').removeAttribute('aria-label');$('backMap').removeAttribute('title');
    $('axis').title='俯视轨道';$('axis').setAttribute('aria-label','俯视轨道');
    $('fromSun').hidden=true;
    drawer(false);$('ncWide').hidden=true;travel.close();
    member=group=null;planet=null;level='list';view.focus=view.hover=null;fromClick=[];
    $('ncTip').hidden=$('ncFinder').hidden=$('ncLegend').hidden=true;
    if(results)resultsView(false);
  }
  function download(){
    const values=[['snapshot','object_key','system_key','name','catalogue_name','component_type','spectral_type','ra_deg','dec_deg','epoch',
      'distance_pc','parallax_mas','parallax_sigma_mas','Gaia_source','scene','reference_at_1au','scope','notes',
      'planet','semimajor_au','period_days','eccentricity','e_limit','planet_source','archive_date',
      'a_err_plus_au','a_err_minus_au','period_err_plus_days','period_err_minus_days','orbit_origin','default_included',
      'position_reference','parallax_bibcode','discovery_method','ID_10pc_v2','verified_Gaia_DR3_pc','PS_distance_column_pc','Gaia_audit_source_id']];
    for(const id of view.visible){
      const o=rows.get(id);
      const p=asPlanets(o);
      for(const v of (p.length?p:[null])){
        const cite=v?.bib?'https://ui.adsabs.harvard.edu/abs/'+encodeURIComponent(v.bib)+'/abstract':v?.source||'';
        values.push([o.obj?'10pc_v2':'reference',o.id,o.sid,o.display,o.name,o.category,o.spectral,
          o.id==='sun'?null:o.ra,o.id==='sun'?null:o.dec,o.epoch,o.pc,o.plx,o.error,o.gaia?'Gaia EDR3 '+o.gaia:'',
          N.destination(o)||'',o.refOnly||'',o.obj?(N.candidates(o)?'candidate':'main'):'reference',o.flags.join('|'),
          v?.name,v?.a,v?.days,v?.e,v?.limit,cite,v?.bib?N.data.nasaUTC:'',
          v?.aPlus,v?.aMinus,v?.pPlus,v?.pMinus,v?(v.bib?'NASA_PS_default':'existing_scene'):'',o.ordinary,
          o.obj?paper:(o.id==='sun'?'origin':'TRAPPIST-1 reference'),o.starRef,v?.method,o.obj?N.normCode(o):'',
          window.AtlasClimate.data.astrometry[o.id]?.pc,window.AtlasClimate.data.astrometry[o.id]?.archive,
          window.AtlasClimate.data.astrometry[o.id]?'Gaia DR3 '+o.gaia:'']);
      }
    }
    if(values.length>1)window.OrbitLight.csv('atlas-neighborhood-v0.8.6',values);
  }

  function help(){
    modal('太阳邻域 · 目录和显示范围',method());
  }
  function method(){
    return window.VoyageUI.skyMethod(link,view.remote?.here)+'<h3>从太阳看</h3><p>近邻星图朝太阳持续放大，或点「从太阳看」，将观察点移至太阳。拖动、方向键或「转向」按钮可环顾近邻，缩小或点「返回星图」退出。要查看行星轨道请点「进入太阳系」。</p>'+
      '<p>用目录原历元赤经和赤纬确定方向，不做自行外推。中央方向以度显示，长边视场角随缩放变化。坐标网的金线是天赤道，间隔 30°。同一方向的成员可从星表分辨。星点用颜色标识光谱类，大小与辉光供辨认，不代表肉眼亮度。银河和微弱星尘为示意背景。</p>'+
      '<h3>恒星目录</h3><p>'+link(paper,'Reylé 等 · 10 pc v2')+' 的 336 个主表系统中有 456 个非行星分量（含褐矮星和类型待核）。历史行星行不作为星点。太阳基准与 TRAPPIST-1 区外参照另列。</p>'+
      '<p>默认保留主表的恒星、低质量恒星和白矮星，要求位置与视差可用，视差相对误差不超过 10%，视差减一倍误差仍大于 100 mas，且未发现跨 10 pc 边界的来源冲突。该筛选为本图展示约定。默认 '+N.data.counts.ordinary+' 个近邻分量来自 '+N.data.counts.ordinary_systems+' 个系统，共 '+N.data.counts.default_locations+' 个不同位置。重合点通过成员列表区分。</p>'+
      '<p>选「全部主表」可纳入褐矮星、分类待核和边界条目。另有 21 个候选，按原档案单列，不自动并入主表。主视图输入名字时可跨分类搜到这些条目。点选「褐矮星」「类型待核」会检索主表中的对应分类。结果距离为当前匹配分量中离太阳最近者，系统详情列出所有同组成员。「显示邻星」只补回主视图的星点作背景，不增加导出的行。</p>'+
      '<p>成员计数以原表为准，后续分辨的分量另行说明。参见 '+link('https://www.aanda.org/articles/aa/pdf/2019/03/aa34371-18.pdf#page=14','比邻星与半人马座 α')+' 和 '+link('https://doi.org/10.1038/s41586-024-08064-x','GJ 229 B 的分解')+'。同名末尾用大写 B 表示恒星或伴星，小写 b 表示行星。</p>'+
      '<h3>行星与光谱</h3><p>使用 '+link(nasa,'NASA 系外行星档案 · PS 默认解')+'（UTC '+N.data.nasaUTC+' 快照）。结合 Gaia 源号、宿主编号和位置，不依据最近星点自动分配。123 条行星资料与 62 个近邻宿主分量关联。距离轴只表示半长轴，不表示行星的瞬时位置或实际方向。</p>'+
      '<p>原 8 个恒星条目使用 24 条行星轨道。新增 56 个系统、57 个宿主和 108 条有半长轴及周期的目录轨道，虚线表示缺偏心率或仅有上限时的圆轨道示意。初相位、方向、外观均为示意。三颗重点宿主有液态水参考。HD 219134 和 GJ 876 的光量只列独立的 1 au 参考。没有接入光量的对象不能视为零。未将旧星表的行星列表与 NASA 快照重复累计。</p>'+
      '<h3>如何读图</h3><p>按各目录历元赤经、赤纬和视差倒数作图，未按时钟推进恒星位置。色彩提示光谱类别，大小和辉光便于定位，重点标记依据已建场景与典型天体选取，不表示实测光度或访问量。点选后细环提示多分量，菱形提示候选、边界或较大视差误差。标签只标重点对象。点「全景」查看更大范围，点「星表」查找。点星或名称打开信息，放大以选中对象为中心。按 Esc 逐级返回。标尺使用 pc，行星使用 au。</p>'+
      '<h3>随机旅行</h3><p>默认在有轨道场景的 62 个系统间旅行。每轮先按系统等概率抽取，再在系统内抽取一个可进入的分量。切换到「整张星图」后，按全部 356 个系统抽取并打开目录，包含候选、太阳和 TRAPPIST-1。旅行不受当前筛选限制，也不会扩充导出结果。展开箭头可回到上一站或结束旅行。</p>';
  }
  function setTip(ids,event){
    const bar=$('ncTip');
    const o=rows.get(ids[0]);
    if(!o||!state.map||stage.classList.contains('minimal')){
      bar.hidden=true;setHover(null);canvas.style.cursor='';return;
    }
    const s=N.systems.get(o.sid);
    const title=s.members.length>1?N.groupName(s)+' · '+s.members.length+' 分量':o.display;
    bar.textContent=title+'　'+(o.spectral||'')+' · '+(view.remote?'距此 ':'')+distLabel(o)+(ids.length>1?'　重叠 '+ids.length+' 组':'');
    bar.hidden=false;
    const rect=$('viewport').getBoundingClientRect();
    const xx=event.clientX-rect.left,yy=event.clientY-rect.top;
    bar.style.left=Math.max(8,Math.min(rect.width-bar.offsetWidth-8,xx+14))+'px';
    bar.style.top=Math.max(8,yy-44)+'px';
    // Reflowing the labels on hover can move the selected caption out from under the pointer.
    const {x,y}=localPoint(event);
    if(!renderer.labelAt(x,y))setHover(o.id);
    canvas.style.cursor='pointer';
  }
  function localPoint(e){
    // The transition scales the canvas while the tooltip remains in viewport coordinates.
    const g=canvas.getBoundingClientRect();
    return {x:(e.clientX-g.left)*canvas.clientWidth/g.width,
            y:(e.clientY-g.top)*canvas.clientHeight/g.height};
  }
  function picks(e){
    const {x,y}=localPoint(e);
    return renderer.pick(x,y,e.pointerType==='touch');
  }
  canvas.addEventListener('pointermove',e=>{
    if(!state.map||e.buttons||e.pointerType==='touch'){if(!$('ncTip').hidden)setTip([]);return;}
    setTip(picks(e),e);
  });
  canvas.addEventListener('pointerleave',()=>{if(!$('ncTip').hidden)setTip([]);});
  canvas.addEventListener('click',e=>{
    if(!state.map)return;
    const ids=picks(e);setTip([]);
    if(ids.length)inspect(ids);
  });
  for(const c of controls)c.addEventListener(c===$('ncSearch')?'input':'change',applyFilter);
  $('ncSearch').onkeydown=e=>{
    if(e.key==='Enter'&&!e.isComposing){e.preventDefault();firstChoice(results.rows[0]);}
    if(e.key==='ArrowDown'&&list.firstElementChild){e.preventDefault();list.firstElementChild.focus();}
  };
  $('ncRows').onkeydown=e=>{
    if(!['ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();
    const next=e.key==='ArrowDown'?e.target.nextElementSibling:e.target.previousElementSibling;
    if(next)next.focus();else if(e.key==='ArrowUp')$('ncSearch').focus();
    else if(!$('ncMore').hidden){const len=list.children.length;moreRows();list.children[len]?.focus();}
  };
  $('ncReset').onclick=startOver;
  $('ncClear').onclick=()=>{$('ncSearch').value='';applyFilter();selectInput();};
  $('ncExport').onclick=download;$('ncMore').onclick=moreRows;
  $('ncExplain').onclick=help;$('ncFinder').onclick=selectInput;
  $('ncPoles').onchange=e=>{view.poles=e.target.checked;invalidate();};
  for(const [id,short] of [['sun','太阳'],['proxima','比邻星'],['alphaA','α A'],['alphaB','α B'],
    ['barnard','巴纳德'],['gj411','GJ 411'],['epsilon','ε Eri'],['trappist1','TRAPPIST-1'],['v-c56','蒂加登星'],['v-c91','GJ 876'],['v-c203','HD 219134']]){
    const o=N.stops.get(id);
    const b=button('ncFast',short,()=>openScene(id));
    b.title='直达 '+o.display;b.setAttribute('aria-label',b.title);b.dataset.host=id;
    hoverLink(b,o);$('ncFast').append(b);
  }
  const legend=$('ncClassKey');
  for(const ty of ['A','F','G','K','M','D','BD']){
    const b=button('ncKey',ty==='D'?'白矮':ty==='BD'?'褐矮':ty,()=>{
      if(!view.drawer)drawer(true);
      $('ncType').value=$('ncType').value===ty?'any':ty;applyFilter();
    });
    b.dataset.ty=ty;b.setAttribute('aria-label','筛选'+N.names[ty]);b.setAttribute('aria-pressed','false');
    b.style.setProperty('--tint',N.color({category:ty==='D'?'WD':ty==='BD'?'BD':'*',spectral:ty}));
    legend.append(b);
  }
  function summary(){
    if(state.map&&view.remote&&(!group||level==='list')){
      const o=view.remote.here;
      return {id:'sky-'+o.id,observer:o.id,name:V.label(o)+' · 环视',type:'从这里看太阳',scene:null,planet:null,
        scope:'距太阳约 '+(o.pc*3.26156).toFixed(2)+' 光年。星表以太阳为中心，覆盖约 10 pc'};
    }
    if(state.map&&view.solar&&(!group||level==='list'))return {id:'sun-sky',name:'日心环视',type:'太阳为观察点',scope:'点选天体查阅目录',scene:null,planet:null};
    if(!state.map||!group||level==='list')return null;
    const o=member,sys=group;
    return {id:sys.id,name:o?o.display:N.groupName(sys),type:o?originName(o):sys.members.length+' 个分量',
      scene:o?.scene||null,extra:o&&!o.scene?N.destination(o):null,planet:planet||null,scope:o?.refOnly?'轨道示意与水带可用，光量仅作 1 au 参考':o?.scene?'可进入原场景查看研究数据':N.destination(o)?'轨道示意可用，尚未接入绝对光谱':'暂限目录资料'};
  }
  function research(){
    if(N.destination(member))openScene(N.destination(member));
    else if(view.remote&&level==='list')aimAt('sun');
    else if(state.map)selectInput();
  }
  function escape(){
    if(!state.map)return false;
    if(stage.classList.contains('minimal'))return false;
    if(document.activeElement===$('ncSearch')&&$('ncSearch').value){
      $('ncSearch').value='';applyFilter();return true;
    }
    if(back()!==false)return true;
    if(scene.atSun()){scene.backToChart();return true;}
    return false;
  }
  return {show,leave,summary,escape,research,method,selectInput,
    travel,drawerOpen:()=>!!view.drawer,
    sunMode,visit,observer:()=>view.remote,sightline:hereRay,defaultSky:skyDefault,clearSight:()=>markSight(null),focusId:()=>view.focus,
    draw:skyDraw,anchor:()=>view.focus?renderer.centroid(view.focus):null,
    selected:()=>Boolean(view.focus),canApproachSun:()=>view.focus==='sun'||(!view.focus&&skyDefault()),revision:()=>revision
  };
};
