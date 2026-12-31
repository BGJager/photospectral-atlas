'use strict';
// One shared climate selection. Never mutate the archived K14 values or the irradiance pipeline.
window.AtlasClimate=(()=>{
  const D=window.ATLAS_CLIMATE, H=window.ATLAS_LIGHT.stars;
  let chosen=D.defaultModel;
  const models=['EXO','K14'];
  const meta=(key=chosen)=>D.models[key];
  const zone=(id,key=chosen)=>D.stars[id][key];
  const track=(id,pid,key=chosen)=>pid?zone(id,key).tracks[pid]:null;
  const deltaLabel=z=>({IN_BAND:'在带内',HOT_SIDE:'在内缘以内',COLD_SIDE:'在外缘以外',EDGE:'跨越边界'}[z]||'超出适用域');
  const ppm=(x,n=5)=>Number.isFinite(x)?String(+x.toPrecision(n)):'—';
  const listeners=new Set();
  const $=id=>document.getElementById(id);
  function select(k){
    if(!models.includes(k))throw new RangeError('Unknown climate model');
    if(chosen===k)return;
    chosen=k;
    for(const f of listeners)f(chosen);
  }
  function watch(fn){listeners.add(fn);return ()=>listeners.delete(fn);}
  function controls(){
    for(const b of $('hzModels').querySelectorAll('[data-hz]'))b.setAttribute('aria-pressed',String(chosen===b.dataset.hz));
    if($('pbClimate'))$('pbClimate').value=chosen;
    $('waterLabel').textContent='水带 · '+meta().label;
    $('waterChip').title='隐藏液态水参考带 · '+meta().label;
    $('studyClimateBody').dataset.model=chosen;
  }
  function caution(id,pid){
    if(id!=='trappist1'||chosen!=='EXO')return '';
    return ({
      b:'位于内缘以内。此处只比较轨道受到的辐照。',
      c:'位于内缘以内。此处只比较轨道受到的辐照。',
      d:'d 在一维参考带内缘以内。个别三维气候情景有不同结果，详见模型依据。',
      e:'e 的实际大气和地表水状态仍未知。',
      f:'f 在参考带内。能否保持地表液态水还取决于温室气体和云。',
      g:'g 靠近外缘。已报输入端点组合下余量约 0.00014 au，未计模型差异。',
      h:'h 在参考带外缘以外。此处未模拟其他增温机制。'
    })[pid]||'';
  }
  function showTrack(id,pid){
    const h=zone(id),r=track(id,pid);
    const yes=!!(r&&h.inner);
    $('hzOutcome').hidden=!yes;
    $('hzSeven').hidden=!yes||id!=='trappist1';
    $('hzAtA').textContent=yes?'半长轴'+deltaLabel(r.zone):'';
    $('hzStellarFlux').textContent=yes?'总辐照 '+ppm(r.Seff,4)+' S⊕':'';
    const group=$('hzSevenList');
    if($('hzSeven').hidden){group.replaceChildren();$('hzSevenNote').textContent='';return;}
    if(!group.children.length){
      for(const k of Object.keys(h.tracks)){
        const b=document.createElement('button');b.type='button';b.dataset.hzPlanet=k;
        b.textContent=k;
        b.onclick=()=>{
          const control=$('studyOrbit');
          if(control.disabled||!Array.from(control.options).some(o=>o.value===k))return;
          control.value=k;
          control.dispatchEvent(new Event('change',{bubbles:true}));
        };
        group.append(b);
      }
    }
    for(const b of group.children){
      const k=b.dataset.hzPlanet;
      b.dataset.zone=h.tracks[k].zone;
      b.setAttribute('aria-pressed',String(pid===k));
      b.title='TRAPPIST-1 '+k+' · 半长轴'+deltaLabel(h.tracks[k].zone);
      b.setAttribute('aria-label',b.title);
    }
    const inside=Object.keys(h.tracks).filter(k=>h.tracks[k].zone==='IN_BAND');
    $('hzSevenNote').textContent='按半长轴，'+inside.join('、')+' 在参考带内。'+
      (pid==='g'?'g 距外缘约 '+ppm(h.outer-H[id].orbits[pid].a,3)+' au。':'');
  }
  const headings=['site_version','active_hz_model','active_hz_version','active_hz_status','active_inner_au','active_outer_au',
    'active_inner_Seff','active_outer_Seff','zone_at_semimajor_axis','stellar_flux_Searth_at_a','active_orbit_time_fraction','fraction_status',
    'a_error_plus_used_au','a_error_minus_used_au','a_error_plus_archive_au','a_error_minus_archive_au','a_error_source','active_hz_paper',
    'active_hz_coefficients','reference_mass_Mearth','hz_scope','hz_input_endpoint_class','low_teff_rotation_cloud_review'];
  function fields(id,pid,k=chosen){
    const h=zone(id,k),m=meta(k),p=H[id].orbits[pid],t=track(id,pid,k);
    const status=!h.inner?'OUTSIDE_DOMAIN':!p?'NO_PLANET':p.e==null?'ECCENTRICITY_NOT_ADOPTED':p.kind==='circular_fit'?'CIRCULAR_ASSUMPTION':'KEPLER_GEOMETRY';
    return ['0.8.6',m.label,m.version,h.status,h.inner,h.outer,h.innerFlux,h.outerFlux,
      t?.zone,t?.Seff,t?.time,status,t?.aPlus,t?.aMinus,p?.aPlus,p?.aMinus,t?.errorConflict?'Agol2021_Table6_NASA_difference':id==='trappist1'?'Agol2021_Table6':p?H[id].orbitCitation:null,
      m.paper,m.grid,1,H[id].isolated?'isolated_component_only':'1D_climate_reference_only',t?.endpointZone,H[id].teff<4000?'not_modelled':null];
  }
  function saveAll(id){
    const star=H[id],keys=Object.keys(star.orbits);
    const entries=[['host','planet','Teff_K','Teff_err_K','L_solar','L_err_solar','a_au','eccentricity',
                    'stellar_source','orbit_source','selected_in_UI',...headings]];
    for(const pid of keys.length?keys:[null]){
      const p=star.orbits[pid];
      for(const k of models){
        entries.push([id,pid,star.teff,star.teffError,star.lum,star.lumError,p?.a,p?.e,star.link,star.orbitLink,k===chosen,...fields(id,pid,k)]);
      }
    }
    window.OrbitLight.csv('atlas-'+id+'-climate-v0.8.6',entries);
  }
  function methods(link){
    const t=D.models;
    return '<h3>传统液态水宜居带</h3>'+
      '<p>默认使用 '+link(t.EXO.paper,t.EXO.source)+' 的一维 ExoColumn 参考。适用有效温度 2000–7200 K，采用'+link(t.EXO.grid,'作者 v1.1.0 高精度系数')+'（'+link(t.EXO.archive,'版本记录')+' · '+link('ExoColumn-LICENSE.txt','MIT 许可')+'）。历史对照为 '+link(t.K14.paper,t.K14.source)+'，范围 2600–7200 K。超出范围时只说明缺口，不外推。</p>'+
      '<p>两者均按 1 个地球质量的类地行星比较失控温室内缘和最大温室外缘。使用恒星总光度和有效温度，温度偏移以 5780 K 为零点。S⊕ 表示地球在 1 au 处的总入射辐照度单位。以半长轴为距离比较时，不作全球除以 4 的平均。</p>'+
      '<p>一维模型不能描述同步自转下的昼夜环流与云反馈。图中给出气候参照，未确认大气、水量或地表状态。模型切换只改变水带及其轨道判读，不改变入射光谱、光子收支、历史 C 或光量示意带。</p>';
  }
  function details(id,pid,link){
    const h=H[id],p=h.orbits[pid],t=track(id,pid),z=zone(id);
    const name=meta().label;
    const summary=models.map(k=>{
      const m=meta(k),v=zone(id,k);
      return '<div class="modelReference'+(k===chosen?' current':'')+'"><strong>'+m.label+(k===chosen?' · 当前':'')+'</strong><span>'+
        (v.inner?ppm(v.inner,6)+' – '+ppm(v.outer,6)+' au':'温度在适用域外')+'</span></div>';
    }).join('');
    let html='<h3>'+h.name+' · 参考行星为 1 个地球质量</h3>'+summary;
    if(z.inner){
      html+='<p>'+name+' 的温度适用范围为 '+meta().low+'–7200 K。按有效温度和总光度的中心值绘图。</p>';
      if(z.span&&(h.lumError||h.teffError)){
        const span=z.span,a=span.inner,b=span.outer;
        html+='<p>组合已报告的温度和光度误差端点，内缘范围 '+ppm(a[0],5)+'–'+ppm(a[1],5)+' au，外缘 '+ppm(b[0],5)+'–'+ppm(b[1],5)+' au。未计参数相关性与气候模型误差，不能作为联合置信区间。</p>';
      }
      if(t)html+='<p>'+p.name+' 的半长轴'+deltaLabel(t.zone)+'，该距离下总辐照约 '+ppm(t.Seff,5)+' S⊕。'+(p.e==null?'无已采用的偏心率，暂不计算带内停留时间。':'')+'</p>';
    }
    if(id==='sun'&&pid==='mars'){
      const ap=p.a*(1+p.e),days=p.period*track(id,pid,'EXO').time;
      html+='<h3>火星为何随模型变化</h3><p>火星半长轴在两条参考带内，远日点 '+ppm(ap,5)+' au 位于两模型外缘之间。'+
        '按固定的 JPL 椭圆轨道，ExoColumn 对应每圈约 '+Math.round(days)+' 个地球日在带内，K14 对应整圈。参考质量按 1 个地球质量设定，未计算火星气候或水存在的天数。</p>';
    }
    if(id==='trappist1'){
      html+='<h3>TRAPPIST-1 · 怎样理解这条带</h3>'+
        '<p>'+link(D.agol,'Agol 等（2021）表 6、7')+'给出恒星有效温度 2566 ± 26 K。K14 的 2600 K 下限不能用历史光谱节点替代。ExoColumn 适用，但七颗行星的实际质量、同步自转、云和大气仍须逐颗研究。</p>'+
        '<p>d 的半长轴在 ExoColumn 内缘以内。'+link('https://doi.org/10.3847/2041-8213/adace0','Way（2025）')+' 在有限的海洋和大气假设下得到其他可能性。'+link('https://arxiv.org/abs/2508.08416','JWST 对 d 大气的限制')+'也要一并考虑。</p>'+
        '<p>'+link('https://www.aanda.org/articles/aa/pdf/2018/04/aa31620-17.pdf#page=19','Turbet 等（2018）§7.2–7.3')+' 的情景中，e 需要足够的水，f 和 g 的液态水条件依赖较强的温室增温。g 的输入端点最小余量约 0.00014 au。'+
        '已有海洋能否维持与'+link('https://arxiv.org/abs/2308.15110','蒸汽大气能否凝结出海洋')+'是两个问题。</p>';
      if(pid==='e')html+='<p>半长轴误差有来源差异。表 6 使用 10⁻² au 为单位，换算后为 ±0.00025 au。'+
        link('https://exoplanetarchive.ipac.caltech.edu/overview/TRAPPIST-1','NASA 档案快照')+'同参考行列为 ±0.0025 au。保留两值，采用论文值核对端点。中心值均为 0.02925 au。</p>';
    }
    return html;
  }
  // Match the reference to the host, model and actual adopted orbit. Never borrow a neighbour's.
  if(D.defaultModel!=='EXO'||models.some(k=>!meta(k)))throw new Error('Climate selection is incomplete');
  for(const id of Object.keys(H)){
    for(const k of models){
      const s=H[id],m=meta(k),z=zone(id,k);
      const accepted=s.teff>=m.low&&s.teff<=m.high&&s.lum>0;
      if(accepted!==(z.status==='REFERENCE')||accepted!==Boolean(z.inner>0&&z.outer>z.inner))throw new Error('Invalid climate envelope '+id);
      for(const [pid,p]of Object.entries(s.orbits)){
        const t=track(id,pid,k);
        if(!t||((t.time!=null)!==(accepted&&Number.isFinite(p.e)))||(!accepted&&t.zone!=null)||
            Math.abs(t.Seff-s.lum/p.a**2)>1e-9)throw new Error('Climate record mismatch '+id+' '+pid);
      }
    }
  }
  return {data:D,get key(){return chosen;},select,models,meta,zone,track,deltaLabel,caution,watch,controls,showTrack,
    fields,headings,saveAll,methods,details};
})();
