'use strict';
window.VoyageUI=(()=>{
  const V=window.AtlasVoyage, N=()=>window.NearbyIndex, $=s=>document.getElementById(s);
  const fmt=(x,n=5)=>Number.isFinite(x)?String(+x.toPrecision(n)):'—';
  const pct=n=>n==null?'未估算':Number((100*n).toFixed(1))+'%';
  const signed=x=>(x>0?'+':'')+Number(x.toPrecision(3));
  const titleHost=o=>V.label(o);
  const meta=()=>window.AtlasClimate.meta();
  const name=k=>({IN_BAND:'带内',HOT_SIDE:'内缘以内',COLD_SIDE:'外缘以外'}[k]||'未核');
  const idData=id=>V.waterInput(id);
  const origin='https://gucds.inaf.it/GCNS/The10pcSample/v2/';
  const gaia='https://gea.esac.esa.int/archive/documentation/GDR3/Data_processing/chap_cu3ast/sec_cu3ast_intro/ssec_cu3ast_intro_tansforms.html';
  const ps='https://exoplanetarchive.ipac.caltech.edu/docs/API_PS_columns.html';
  const cases={
    'v-c56':{cue:'三颗行星，一条水带',lead:'从 b 到 d，比较三条轨道与水带边界。只有 c 的半长轴落在参考带内。',extra:'依据 Dreizler 等（2024）表 2、表 4 模型 E。自转、云和潮汐效应待核。',body:'c'},
    'v-c91':{cue:'一圈轨道，几时在带内？',lead:'c 的轨道跨过水带内缘。它的半长轴在带内，但并非整个周期都在带内。',extra:'Rivera 等（2010）表 3 描述四行星共面拟合。此处按固定椭圆推进，不追踪共振摄动，不预测真实会合。',body:'c'},
    'v-c203':{cue:'六条轨道之间的空隙',lead:'g 与 h 的半长轴分处水带两侧。换一组恒星参数，观察两条边界移动多少。',extra:'b、c、f、d 用 Bétrisey 等（2026）表 C.1，g、h 沿用 NASA PS 所采 Vogt 等（2015）的解。Vogt 等预印本第 8 页将 94.2 天、2247 天两条轨道称作 f、g，本图按 NASA 目录标为 g、h。六条轨道不构成同一套动力学拟合。',body:'g'}
  };
  const morePapers={
    'v-c56':[['https://arxiv.org/html/2402.00923v1','Dreizler 等 · 表 4']],
    'v-c91':[['https://arxiv.org/pdf/1006.4244#page=37','Rivera 等 · 表 3'],['https://arxiv.org/abs/2007.15077','Cifuentes 等 · 方法']],
    'v-c203':[['https://arxiv.org/pdf/2610.13200#page=14','Bétrisey 等 · 表 C.1'],['https://arxiv.org/pdf/1509.07912#page=8','Vogt 等 · 预印本轨道表']]
  };
  function intro(h){
    if(cases[h.id])return cases[h.id].lead;
    const o=V.objects.get(h.voyage),s=N().systems.get(o.sid);
    const multi=s.members.length>1?'仅显示 '+o.display+' 的行星，未模拟伴星摄动。':'';
    const gap=h.omitted.length?'缺少半长轴或周期，暂不画 '+h.omitted.join('、')+'。':'';
    return multi+gap+(o.id==='c501'?'AU Mic 的部分信号仍有候选性质。':'')+(!multi&&!gap?'按档案的半长轴和周期展示轨道，尚未接入此恒星的光量与水带。':'');
  }
  function previousName(p){
    if(p.name==='HD 219134 g'&&p.period===94.2&&p.a===.3753)return 'f';
    if(p.name==='HD 219134 h'&&p.period===2247&&p.a===3.11)return 'g';
    return null;
  }
  function planetNote(p){
    const how=p.orbitE==null?(p.source.limit==='1'?'仅有偏心率上限，不用上限画椭圆。':'缺可用偏心率。')+'虚线为圆轨道示意。':
      p.orbitE===0?'档案采用圆轨道解，可能是拟合时固定为零。':'按档案偏心率 '+p.orbitE+' 绘制椭圆。';
    const old=previousName(p);
    return how+'朝向和初相位为示意。来源为 '+p.source.ref+'。'+(old?'本图沿用 NASA 编号 '+p.id+'，对应 Vogt 等预印本的 '+old+'。':'');
  }
  function skyMethod(link,o){
    return '<h3>从这里看太阳</h3><p>点星表中的恒星分量或从它的轨道进入。镜头先朝向太阳。拖动环视，点「太阳」或按 0 找回太阳。缩小回到星图，需另点明确入口进入轨道。选中的分量没有可用轨道时，只打开资料。</p>'+
      (o?'<p>观察点为 '+titleHost(o)+'，距太阳约 '+o.pc.toFixed(3)+' pc。'+(o.flags.includes('shared_position')?'此分量沿用共享的系统位置。':'')+
      (o.flags.includes('imprecise')?'视差相对误差超过 10%，观察点和方向仅供示意。':'')+'</p>':'')+
      '<p>底部的覆盖长度是从观察点沿镜头中心视线，穿过以太阳为中心的 10 pc 球体的路程。太阳不在画面内时，金色指针指示太阳所在的方向。转到背向太阳的一侧，样本截断会更明显。无星点不等于没有恒星。区外的 TRAPPIST-1 另列为参照。</p>'+
      '<p>星点和标签采用相对位置，距离从当前观察点起算。搜索清单和目录导出仍以太阳为原点。环视不画本系统成员，不虚构未分辨双星的间距。星点颜色、辉光仅用于区分，未换算目视亮度。背景是无星点的微光。</p>'+
      '<p>主表按 '+link(origin,'10 pc v2')+' 的赤经、赤纬、距离和自行，沿天球切平面近似归到 J2016.0，距离固定。相减得到观察方向，坐标网仍平行于原赤道系。未计径向运动、光行时、长期摄动和视差误差传播。区外参照保留原坐标。'+link(gaia,'Gaia 坐标变换')+'。</p>';
  }
  function compare(h){
    const d=idData(h.id),z=V.zone(h.id);
    if(!d||!z)return '';
    const refs=[d.adopt,...d.others];
    return '<div class="vxCompare"><p class="vxTiny">同一模型 · 仅变更恒星参数 · 距离单位 au</p>'+refs.map((r,j)=>{
      const t=z.sensitivity[j],inBand=t.inside.join('、')||'无';
      return '<section><strong>'+(j?'对照':'采用')+' · '+r.cite+'</strong><p>'+fmt(r.T,6)+' K　·　'+fmt(r.L,6)+' L☉</p><b>'+fmt(t.inner)+' – '+fmt(t.outer)+'</b>'+
        (j?'<p>内缘 '+signed(t.shiftIn)+'　外缘 '+signed(t.shiftOut)+' au</p>':'')+
        (h.id==='v-c91'?'<p>c 带内时间 '+pct(t.fractions.c)+'</p>':'')+
        '<p>半长轴在带内　'+inBand+'</p></section>';
    }).join('')+'<p class="vxTiny">正值向外，负值向内。不同来源的差异不等于统计误差。轨道和星图始终用采用值。</p></div>';
  }
  function reference(h){
    const key=V.objects.get(h.voyage).refOnly;
    const r=key&&window.ATLAS_CANDIDATES[key];if(!r)return '';
    return '<section class="vxReference"><strong>1 au 光子通量密度 · 仅作光源对照</strong>'+
      '<p>400–700 nm　'+r.values[1].toFixed(2)+'<br>400–750 nm　'+r.values[0].toFixed(2)+'<br>单位 µmol m⁻² s⁻¹</p>'+
      '<p>'+r.reference+' · 标定距离 '+r.pc+' pc。未换算到行星轨道，未接入叶片收支。'+
      (r.ratio[0]!=null?'与拼接谱仍有差异。':'')+'</p></section>';
  }
  function sources(h,link){
    const d=idData(h.id);
    const rows=h.planets.map(p=>'<li><strong>'+p.name+'</strong>　'+p.a+' au · '+p.period+' 天<br>'+planetNote(p)+
      (p.source.bib?' '+link('https://ui.adsabs.harvard.edu/abs/'+encodeURIComponent(p.source.bib)+'/abstract','原记录'):'')+'</li>').join('');
    return '<h3>'+h.name+' · 轨道依据</h3><p>'+intro(h)+' '+(cases[h.id]?.extra||'')+'</p><p>'+
      link(h.source,'NASA 系外行星档案')+' · '+link(ps,'PS 字段说明')+' · 快照 '+window.ATLAS_NEAR.nasaUTC+'</p>'+
      '<p>每条轨道按自身周期做独立开普勒示意。示意球面、方位和时钟起点不代表实际观测，未采纳半径的分量不提供真实大小比例。星表有参数误差和完整别名。</p><ul class="vxList">'+rows+'</ul>'+
      (morePapers[h.id]?.map(([u,t])=>link(u,t)).join(' · ')||'')+
      (d?'<h3>液态水参考 · '+meta().label+'</h3><p>1 个地球质量，失控温室至最大温室。按 T−5780 K 计算有效辐照，距离为 √[(L/L☉)/S_eff] au。'+link(meta().paper,meta().source)+'。</p>'+
        '<p>半长轴判定和轨道带内时间分列。带内时间按固定椭圆的平近点角差计算，忽略摄动。气候滞后、云、自转和真实行星大气未模拟。参考带不代表地表存在液态水或能够光合。</p>'+compare(h)+
        [d.adopt,...d.others].map(r=>'<p>'+link(r.url,r.cite)+'　'+r.why+'<br>'+r.T+(r.dT!=null?' ± '+r.dT:'')+' K　'+r.L+(r.dL!=null?' ± '+r.dL:'')+' L☉</p>').join(''):'')+
      reference(h);
  }
  function save(h){
    const d=idData(h.id);
    const make=(model,s,j,p)=>{
      const r=d?[d.adopt,...d.others][j]:null,t=s?.sensitivity[j];
      const a=p.a;
      return ['0.8.6',h.id,h.name,p.name,a,p.source.aMinus,p.source.aPlus,p.period,p.source.pMinus,p.source.pPlus,p.orbitE,p.source.e,p.source.limit,p.source.ref,p.source.bib,previousName(p),'illustrative',model,r?(j?'alternative':'adopted'):'',r?.T,r?.L,r?.cite,r?.url,t?.inner,t?.outer,t?.shiftIn,t?.shiftOut,t?(a<t.inner?'HOT_SIDE':a>t.outer?'COLD_SIDE':'IN_BAND'):'',t?.fractions[p.id],s?'fixed Kepler orbit only; no cloud or rotation inference':'no climate input'];
    };
    const body=d?Object.entries(d.models).flatMap(([k,s])=>s.sensitivity.flatMap((_,j)=>h.planets.map(p=>make(k,s,j,p)))):h.planets.map(p=>make('',null,0,p));
    window.OrbitLight.csv('atlas-v0.8.6-'+h.id,[['site_version','host_id','host','planet','a_au','a_err_minus_au','a_err_plus_au','period_days','period_err_minus_days','period_err_plus_days','adopted_e','archive_e','archive_e_limit','orbit_source','bibcode','vogt2015_preprint_letter','phase','climate_model','stellar_pair_role','teff_K','luminosity_solar','stellar_reference','stellar_url','inner_au','outer_au','shift_inner_au','shift_outer_au','semimajor_location','time_fraction','scope'],...body]);
  }
  function install({state,hosts,scene,modal,link,enter,toggleMap,locate,update}){
    const here=()=>hosts[state.host];
    let studyUpdate=()=>{};
    // Share the visible climate toggle across both the original and catalogue routes.
    function go(key,pid){
      if($('details').open)$('details').close();
      if(!$('universe').hidden){
        if(pid)locate(key,pid);else enter(key);
        window.scrollTo(0,0);$('scene').focus({preventScroll:true});
      }
    }
    function suggestions(parent){
      const block=document.createElement('div');block.className='vxPicks';
      for(const oid of V.standards){
        const k=V.destination(V.objects.get(oid)),h=hosts[k];
        const b=document.createElement('button');b.dataset.visit=k;b.title='进入 '+h.name;
        b.innerHTML='<i></i><span><strong>'+h.name+'</strong><small>'+cases[k].cue+'</small></span><b aria-hidden="true">↗</b>';
        b.onclick=()=>go(k);
        block.append(b);
      }
      parent.append(block);
    }
    function news(){
      modal('光合星图 · v0.8.6','<div class="vxNews"><p class="publicRead"><a href="whats-new.html" target="_blank" rel="noopener noreferrer">阅读累计更新公告 · v0.7.3 至 v0.8.6</a></p><small>空间探索　/　三站导览</small><h3>从这里看太阳</h3>'+
        '<p>在星表或轨道页选一颗恒星，点「从这里看太阳」，找找太阳在那片天空中的位置。试着拖动视野，再点「太阳」找回它。星空取自太阳周围约 10 pc 的目录，视野边缘的空白可能只是资料有限。</p>'+
        '<div id="vxNewsAction"></div><h3>多了 56 个可以进入的系统</h3><p>108 条新增行星轨道可以播放、拖动时间、跟随和查看特写。虚线代表缺少可用偏心率的圆轨道示意。打开「近邻星空 → 星表」查找，或试试下列三站。</p><div id="vxNewsPicks"></div>'+
        '<p>这三站都可对照 ExoColumn、K14 和不同恒星参数的影响。水带只表示气候参考。GJ 876、HD 219134 的光量仅作 1 au 对照，暂不推算新行星的光合收支。</p><p class="publicRefs"><a href="credits.html" target="_blank" rel="noopener noreferrer">数据、署名与非商业使用说明</a></p></div>');
      if(!$('universe').hidden){
        const b=document.createElement('button');b.className='vxJump';b.textContent='从蒂加登星回望太阳　↗';
        b.onclick=()=>{$('details').close();state.near.visit(V.objects.get('c56'));};
        $('vxNewsAction').append(b);suggestions($('vxNewsPicks'));
      }
    }
    const explain=()=>{if(here().voyage)modal('轨道与研究依据',sources(here(),link));};
    function render(){
      const h=here(),extra=!!h.voyage,water=!!idData(state.host),on=state.water;
      $('vxRoutes').hidden=state.map||state.host==='sun'||!!state.parent;
      $('vxEvidence').hidden=!extra;
      $('vxWater').hidden=!water;
      $('vxWater').setAttribute('aria-checked',String(on&&water));
      $('vxWater').querySelector('span').textContent=on?'水带 · '+meta().label:'液态水参考带';
      $('vxWater').title=on?'收起参考带':'显示传统液态水参考带';
      const note=$('vxOrbitNote');
      note.hidden=state.map||!extra||state.aligned;
      if(!note.hidden){
        const z=V.zone(state.host);
        const p=h.planets.find(q=>q.id===state.picked);
        let entry='';
        if(z&&on){
          const at=p?name(z.tracks[p.id].zone):z.sensitivity[0].inside.length?z.sensitivity[0].inside.join('、')+' 在带内':'无半长轴落在带内';
          entry='<span class="vxKey"></span><strong>'+fmt(z.inner,4)+'–'+fmt(z.outer,4)+' au</strong>　'+(p?p.id+' 半长轴'+at:at)+
           '<small>1 M⊕ 参考 · 自转与云条件未核</small>';
        }else if(cases[h.id])entry='<strong>'+cases[h.id].cue+'</strong><small>打开液态水参考带，或在「研究」对照参数。</small>';
        else if(h.omitted.length)entry='<strong>部分轨道未绘制</strong><small>'+h.omitted.join('、')+' 缺半长轴或周期</small>';
        else entry='<small>'+(h.planets.some(q=>q.orbitE==null)?'虚线为圆轨道示意 · ':'')+'相位、方向与天体外观为示意</small>';
        note.innerHTML=entry;
      }
      scene.schedule();
    }
    function selection(){render();}
    function describe(card,p){
      const t=document.createElement('div');t.className='vxOrbitTag';
      t.textContent=p.orbitE==null?(p.source.limit==='1'?'偏心率仅有上限 · 圆轨道示意':'未采用偏心率 · 圆轨道示意'):
        p.orbitE===0?'圆轨道拟合 · 相位示意':'偏心率 '+p.orbitE+' · 相位示意';
      card.querySelector('.bodyActions').before(t);
    }
    function water(){
      if(!idData(state.host))return;
      state.water=!state.water;render();studyUpdate(state.water);update();
    }
    $('vxLook').onclick=()=>{
      const o=N().stops.get(state.host);
      if(V.eligible(o))state.near.visit(o);
    };
    $('vxEvidence').onclick=explain;$('vxWater').onclick=water;
    $('voyageNews').onclick=news;
    window.AtlasClimate.watch(()=>{if(!state.map&&here().voyage)render();});
    return {render,suggestions,selection,describe,explain,water,save:()=>save(here()),active:()=>state.water,watch:f=>{studyUpdate=f;}};
  }
  return {intro,planetNote,compare,reference,sources,skyMethod,install,fmt,pct,name,cases};
})();
