'use strict';
// Shared location and spectral state for the three atlas views. No inputs from C, Q, or T.
window.OrbitLight=(()=>{
  const data=window.ATLAS_LIGHT, stars=data.stars;
  const axes={sun:'earth',proxima:'b',trappist1:'e',barnard:'c',gj411:'b',epsilon:'b'};
  const colors={sun:'#ffcf78',proxima:'#67d9f0',trappist1:'#ff8a81',barnard:'#b9a3ff',gj411:'#84e3bd',epsilon:'#ffabd5'};
  const ids=['sun','proxima','trappist1','barnard','gj411','epsilon'].filter(k=>stars[k].sp);
  const positive=v=>Number.isFinite(v)&&v>0;
  const format=(v,n=4)=>!Number.isFinite(v)?'—':v===0?'0':
      (Math.abs(v)<.0001||Math.abs(v)>=1e6)?v.toExponential(n-1).replace('e-','e−'):
      String(Number(v.toPrecision(n)));
  const au=(v,n=5)=>format(v,n)+' au';
  const pct=v=>v===0?'0%':v===1?'100%':v<.0001?'<0.01%':v>.9999?'>99.99%':format(v*100,4)+'%';
  const modes={JPL:'JPL 固定根数',circular_fit:'文献圆轨道拟合',illustrative:'示意相位 · 椭圆解',unresolved:'偏心率未采用'};
  let band='STANDARD';
  function select(id,planet){
    if(!Object.hasOwn(stars[id].orbits,planet)) throw Error('unknown host/planet');
    axes[id]=planet;
  }
  function selected(id){return axes[id] || null;}
  function track(id){return stars[id].orbits[selected(id)]||null;}
  function setBand(b){
    if(!Object.hasOwn(data.windows,b)) throw Error('unknown spectral window');
    band=b;
  }
  function scaled(value,d){
    if(!positive(value)||!positive(d)) return null;
    const q=value/(d*d);
    return positive(q)?q:null;
  }
  function reading(id,d,b=band){
    const item=stars[id].sp?.bands[b];
    return scaled(item?.p,d);
  }
  function fixed(id,p,b=band){
    const at=p?reading(id,p.a,b):null;
    if(at==null||!Number.isFinite(p.e)) return {at,mean:null,high:null,low:null};
    const e=p.e;
    return {at,mean:at/Math.sqrt(1-e*e),high:at/(1-e)**2,low:at/(1+e)**2};
  }
  function missing(id,b=band){
    return stars[id].sp?.bands[b]?.reason || '暂无通过本版核验的绝对参考谱。';
  }
  function csv(name,rows){
    const cell=v=>v==null?'':'"'+String(v).replaceAll('"','""')+'"';
    const text=rows.map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n';
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob(['\ufeff',text],{type:'text/csv;charset=utf-8'}));
    a.download=name+'.csv';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1500);
  }
  function saveOrbits(id){
    const s=stars[id],hz=s.hz,climate=window.AtlasClimate;
    const values=[['host','planet','name','band_low_nm','band_high_nm','PFD_unit','geometry','spectrum',
      'spectrum_url','status','a_au','e','orbit_kind','PFD_at_a','PFD_orbit_mean','PFD_min','PFD_max',
      'power_at_a_W_m-2','Teff_K','L_solar','K14_status','K14_inner_au','K14_outer_au','time_in_band_fraction',
      'orbit_url','luminosity_url','K14_reference','mass_assumption_Earth','parallax_source_id','note',
      'model_only_incident_share','DQ_nonzero_incident_share','K14_time_in_band_fraction',...climate.headings]];
    for(const [planet,p] of Object.entries(s.orbits)) for(const [key,edges] of Object.entries(data.windows)){
      const x=fixed(id,p,key), source=s.sp?.bands[key];
      values.push([id,planet,p.name,...edges,'umol photons m-2 s-1','TOA normal',s.sp?.label,s.sp?.link,
        source?.status||'NO_SPECTRUM',p.a,p.e,p.kind,x.at,x.mean,x.low,x.high,scaled(source?.w,p.a),
        s.teff,s.lum,hz.status,hz.inner,hz.outer,climate.track(id,planet).time,s.orbitLink,s.link,data.climateSource,1,
        s.sp?.sourceID?'Gaia DR3 '+s.sp.sourceID:null,x.at==null?missing(id,key):s.sp.note,
        window.ATLAS_REVIEW[id][key].model,window.ATLAS_REVIEW[id][key].dq,p.stay?.fraction,...climate.fields(id,planet)]);
    }
    if(values.length>1) csv('atlas-'+id+'-orbits-v0.8.6',values);
  }
  function methods(link){
    return '<h3>绝对光谱与轨道光量</h3><p>在恒星辐射稳定、无遮挡的假设下，PFD 表示大气层顶、垂直于入射光的单位面积每秒得到的光子量。单位为 µmol 光子 m⁻² s⁻¹。未做全球平均或地表大气校正。绝对光谱按距离平方反比换算，历史 C、培养光、教学目标 T 均不参与。</p>'+
      '<p>对标定的每纳米能量辐照度乘以 λ/(hc)，按波段积分，再换算为微摩尔。节点谱按能量谱线性插值并积分一阶矩。MAST 提供箱均值，假设原箱内能量谱密度恒定，按相交宽度和一阶矩求和。先积分后分箱，不从显示曲线估算总量。光谱图和 CSV 为显示箱的平均密度，采样间距不等于仪器分辨率。</p>'+
      '<p>轨道图仅演示几何稀释。固定参考用半长轴 a，模拟位置用解开普勒方程得到的 r，周期均值为 PFD(a) / √(1−e²)。无合格偏心率时只给固定参考。额外小数位用于观察位置变化，恒星活动、测量误差和轨道误差未联合传播。</p>'+
      window.AtlasClimate.methods(link)+
      '<p>带内时间用平近点角计算，表示单圈内距离落在两边界之间的时间份额。只反映轨道几何，不能说明液态水、气候稳定性或生长。浅蓝面表示参考带，金色虚线单独标记教学目标 Q = T。侧视时请看研究栏的距离轴。</p>'+
      '<h3>绝对参考谱来源</h3><p>'+link('https://lasp.colorado.edu/lisird/data/tsis1_hsrs/','Coddington 等 · TSIS-1 HSRS v2')+' · '+
      link('https://stdatu.stsci.edu/hlsp/muscles','MUSCLES 团队 / HST / STScI / MAST')+'（'+link('https://doi.org/10.17909/T9DG6F','数据 DOI')+'，'+
      link('https://stdatu.stsci.edu/publishing/data-use','HLSP 使用条款')+'） · '+
      link('https://www.cosmos.esa.int/web/gaia-users/credits','ESA/Gaia/DPAC · DR3')+'（'+link('https://www.cosmos.esa.int/web/esdc/terms-and-conditions','使用条件')+'）。光谱经分箱与距离换算，用于非商业科教比较。TRAPPIST-1 的光量含模型与自适应估算。<span class="publicRefs"><a href="credits.html" target="_blank" rel="noopener noreferrer">数据、署名与非商业使用说明</a></span></p>'+
      '<p>本工作使用欧洲空间局 Gaia 任务数据，由 Gaia 数据处理与分析联盟（DPAC）处理。DPAC 的资助来自各国机构，尤其是参与 Gaia 多边协议的机构。'+
      link('https://www.cosmos.esa.int/web/gaia/dpac/consortium','DPAC 成员与致谢')+'。</p>';
  }
  function evidence(id,link,b=band){
    const h=stars[id],s=h.sp;
    if(!s)return '<p>'+missing(id,b)+'</p>';
    const entry=s.bands[b], info=entry.coverage;
    let msg='<h3>'+h.name+' · '+link(s.link,s.label)+'</h3><p>'+s.note+'</p>';
    const audit=window.ATLAS_REVIEW[id][b];
    const grade=audit.grade==='INCOMPLETE'?'暂缓 · 覆盖不足':audit.grade==='ADAPTIVE_WITH_CAUTION'?'条件估算 · 低信噪区合并':'参考值 · 积分复核通过';
    msg+='<div class="modelReference current"><strong>'+grade+'</strong><span>'+data.windows[b].join('–')+' nm</span></div>';
    if(audit.model!=null)msg+='<p>按本窗入射光子量计，纯 PHOENIX 模型箱占 '+pct(audit.model)+'，质量标志 DQ 非零的箱占 '+pct(audit.dq)+
      '。两类可能重叠，标志占比不代表测量误差。叶片收支页另按吸收量统计。</p>';
    else if(entry.p)msg+='<p>产品未提供同口径的模型和质量分箱占比。这两项在轨道 CSV 中留空。</p>';
    msg+='<p>'+data.windows[b].join('–')+' nm · '+s.kind+'。显示箱宽 '+s.step+' nm。'+
      (s.sourcePc ? '观测距离按 Gaia DR3 视差倒数取 '+format(s.sourcePc,6)+' pc（'+s.sourceID+'）。'
                  : '源产品在 1 au 标定，未把有限波段强制归一到太阳常数。')+'</p>';
    if(id==='gj411')msg+='<p>天体位置匹配 Gaia DR3。NASA 行星档案的距离列与视差不一致，此处没有使用该距离列。</p>';
    if(id==='trappist1')msg+='<p>星图沿用目录展示距离 12.43 pc。绝对谱采用独立的 Gaia DR3 视差距离，未用展示距离二次换算。</p>';
    if(id==='sun')msg+='<p>按作者标定谱直接积分。与另一份 1 nm 分辨率产品相比，三个波段的积分相对差均小于 0.01%。这是分辨率对照，不代表标定精度。</p>';
    if(!entry.p)msg+='<p>'+missing(id,b)+'</p>';
    if(info){
      msg+='<p>原等宽谱包含 '+info.n+' 个与本窗相交的谱箱。观测 '+info.observation+'，模型 '+info.pureModel+'，混合 '+info.mixed+'。箱数不代表能量比例。'+
        '其中 '+info.DQnonzero+' 个箱有仪器质量标志，保留原标志，不作逐线精度保证。'+
        link('https://archive.stsci.edu/hlsps/muscles/hlsp_muscles_readme.md','拼接与标志说明')+'</p>';
    }
    if(entry.negative)msg+='<p>此窗原版含 '+entry.negative+' 个负值。采用作者的自适应合并版，主图保留估计标识。与未截负原版的积分相差约 '+format(Math.abs(entry.delta)*100,2)+'%。自适应版 '+entry.dqFractional+' 条质量记录为非整数，未作位掩码解读。</p>';
    if(entry.alternate)msg+='<p>同窗独立参考 Gaia DR3 XP 在 1 au 为 '+format(entry.alternate)+' µmol m⁻² s⁻¹，比本版 MAST 谱高 '+format((entry.alternate/entry.p-1)*100,3)+'%。二者的时间、模型成分和标定有差异，未合并。</p>';
    if(Number.isFinite(entry.ribasRelative))msg+='<p>'+link('https://doi.org/10.26093/cds/vizier.36030058','Ribas 等 2017 表 8')+' 在 0.0485 au 标定。以 1 nm 取样作节点近似，较同距离 MAST 值'+(entry.ribasRelative>0?'高':'低')+format(Math.abs(entry.ribasRelative*100),2)+'%。原箱边界不明，仅作对照。比邻星 b 的目录半长轴是 0.04848 au。</p>';
    if(s.bolometricRatio)msg+='<p>该谱头总通量按 Gaia 距离折算的光度，与气候层采用的独立文献光度之比为 '+format(s.bolometricRatio,4)+'。两层没有相互重标定。</p>';
    return msg;
  }
  function climateInfo(id,p,link){
    const h=stars[id],C=window.AtlasClimate,hz=C.zone(id),pid=Object.keys(h.orbits).find(k=>h.orbits[k]===p),tr=C.track(id,pid),err=(n,e)=>format(n,6)+(e==null?'':' ± '+format(e,3));
    return C.details(id,pid,link)+'<h3>'+h.name+' · 恒星参数</h3><p>有效温度 '+err(h.teff,h.teffError)+' K，总光度 '+err(h.lum,h.lumError)+' L☉。'+
      link(h.link,h.cite)+'。使用中心值，误差不构成联合置信区间。</p>'+
      (hz.inner?'<p>失控温室 S<sub>eff</sub> = '+format(hz.innerFlux,5)+'，最大温室 S<sub>eff</sub> = '+format(hz.outerFlux,5)+'。'+
      '按 r = √[(L / L☉) / S<sub>eff</sub>] 得 '+au(hz.inner,6)+' 至 '+au(hz.outer,6)+'。'+
      (h.isolated?'仅按单独分量估算，未合并伴星辐照，未检验轨道稳定性。':'')+'</p>':
      '<p>温度超出拟合适用域。未替换温度或外推边界。</p>')+
      (p?'<h3>'+p.name+' · '+modes[p.kind]+'</h3><p>'+link(h.orbitLink,h.orbitCitation)+'。半长轴 '+au(p.a,8)+
        (tr?.aPlus==null?'':'（+'+format(tr?.aPlus)+' / '+format(tr?.aMinus)+' au）')+'，偏心率 '+
        (p.e==null?'未采用':format(p.e)+(p.ePlus==null?'':'（+'+format(p.ePlus)+' / '+format(p.eMinus)+'）'))+'。'+
        (p.kind==='circular_fit'?'这里采用论文圆轨道模型，不代表真实偏心率精确为零。':'')+
        (p.kind==='JPL'?'J2000 固定根数，忽略长期摄动。地球采用地月质心。':'轨道方向与相位仅作演示。')+'</p>':'');
  }
  function scenario(id,planet,link){
    const isProx=id==='proxima'&&planet==='b';
    if(!isProx && !(id==='trappist1'&&planet==='e'))return '';
    const b=isProx?['Control ProxB','0.0485','881.7','11.2','378','219.1','286.3','149.5']:['Control TRAP-1e','0.029','837.7','6.1','400','231.0','281.6','157.3'];
    return '<h3>'+stars[id].orbits[planet].name+' · '+b[0]+'</h3>'+
      '<p>文献模型假设全海洋、零偏心率、同步自转、湿润氮气大气和 '+b[4]+' ppmv CO₂。模型距离 '+b[1]+' au，周期 '+b[3]+' 个地球日，总辐照度 '+b[2]+' W m⁻²。</p>'+
      '<p>论文地表温度图（300 日平均）报告全球均温 '+b[5]+' K，图中温度范围 '+b[7]+'–'+b[6]+' K。这是设定下的模拟，不代表实测气候。没有用它修正本页的轨道 PFD 或传统水带。</p>'+
      '<p>'+link('https://doi.org/10.3847/PSJ/acc9c4','Cohen 等（2023）表 1–3、图 1')+' · '+
      link('https://zenodo.org/records/7752337','公开样本，每组 200 日')+'。据论文归纳，原始气候数组未复算。</p>';
  }
  return {data,stars,ids,colors,selected,track,setBand,select,scaled,reading,fixed,format,au,pct,csv,
          get band(){return band;},modes,methods,evidence,climateInfo,scenario,saveOrbits,missing};
})();
