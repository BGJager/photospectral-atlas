'use strict';
// Immutable native spectral kernels. Distances come from the same calibrated orbit
// reference as the light panel. No leaf response, clock or graph affects the legacy index.
window.AtlasBudget = (()=>{
  const data=window.ATLAS_BUDGET, leaves=window.ATLAS_LEAVES, L=window.OrbitLight;
  if(data.calibration!==L.data.version || data.optics!==leaves.version)throw Error('光谱数据版本不一致');
  const table=new Map(leaves.samples.map(s=>[s.code,s]));
  const bands=['STANDARD','PAR','LONG_WAVE'];
  const times={a:'半长轴',now:'模拟位置',mean:'周期均值'};
  const span=key=>leaves.bands[key].join('–');
  const orbits=Object.entries(L.stars).flatMap(([host,item])=>
    Object.entries(item.orbits).map(([pid,p])=>({host,pid,p,key:host+'/'+pid,star:item.name,name:p.name})));
  const catalog=new Map(orbits.map(row=>[row.key,row]));
  const why={damage:'叶面受损',geometry:'反射与透射的入射角可比性未核实',date:'测量日与概述不符',range:'光学通道超出范围'};
  const numeric=(v,n=2)=>!Number.isFinite(v)?'—':v===0?'0':Math.abs(v)<.01?v.toPrecision(3):v.toLocaleString('en-US',{minimumFractionDigits:n,maximumFractionDigits:n});
  const pct=(v,n=2)=>!Number.isFinite(v)?'—':numeric(v*100,n)+'%';
  const signed=(v,n=2)=>Number.isFinite(v)?(v>0?'+':'')+numeric(v,n):'—';
  const sourceLabel=(h,b)=>{
    if(!h || !data.inputs[h]?.[b])return '覆盖不足';
    if(h==='sun')return '太阳混合参考谱';
    if(h==='gj411')return 'Gaia 低分辨率观测谱';
    if(h==='trappist1')return '观测与模型 · 自适应估算';
    const input=data.inputs[h][b];
    if(!input.model_cells&&!input.mixed_cells)return 'HST 观测谱';
    if(input.model_cells>input.segments*.9)return '以模型为主';
    return '观测与模型拼接';
  };
  const position=(entry,mode,distance)=>{
    if(!entry)return {note:'没有对应的行星轨道',factor:null,au:null};
    const {p,host,pid}=entry;
    if(mode==='a')return {au:p.a,factor:1/p.a**2,note:''};
    if(!Number.isFinite(p.e))return {au:null,factor:null,note:'未采用偏心率，仅有半长轴参考'};
    if(mode==='mean')return {au:null,factor:1/(p.a*p.a*Math.sqrt(1-p.e**2)),note:''};
    if(mode!=='now')throw Error('无效的时间口径');
    const r=distance(host,pid);
    if(!(Number.isFinite(r)&&r>0))return {au:null,factor:null,note:'该模拟位置无有效距离'};
    return {au:r,factor:1/(r*r),note:''};
  };
  function evaluate(key,code,mode='a',distance=()=>null){
    const entry=catalog.get(key), leaf=table.get(code);
    if(!entry||!leaf||!Object.hasOwn(times,mode))throw Error('未登记的轨道、叶片或时间');
    const {host,pid,p}=entry, star=L.stars[host],source=star.sp;
    const pos=position(entry,mode,distance);
    const values={};
    for(const b of bands){
      const m=data.pairs[host]?.[code]?.[b],f=source.bands[b],gate=leaf.bands[b];
      const has=Number.isFinite(f?.p)&&f.p>0;
      if(Boolean(m)!==(has&&!!gate.alpha))throw Error('光谱许可与结果不一致');
      const reasons=[];
      if(pos.note)reasons.push(pos.note);
      if(!has)reasons.push(f?.reason||'恒星光谱缺少完整覆盖');
      for(const item of gate.hold)reasons.push(item==='range'&&gate.invalid['T<0'] ?
        '透射有 '+gate.invalid['T<0'].length+' 个负读数':why[item]||item);
      const valid=!!m&&pos.factor!==null;
      values[b]={b,source:sourceLabel(host,b),mark:f.status,record:m||null,
        incident:has&&pos.factor!==null?f.p*pos.factor:null,
        absorbed:valid?m.abs*pos.factor:null,fraction:valid?m.f:null,
        allowed:valid,reason:reasons.join(' · '),leafHold:gate.hold.join('|')};
    }
    const main=values.STANDARD,short=values.PAR,ok=main.allowed&&short.allowed;
    const difference={incident:main.incident!=null&&short.incident!=null?main.incident-short.incident:null,
      absorbed:ok?main.record.farAbs*pos.factor:null};
    return {entry,leaf,mode,star,values,pos,difference};
  }
  function distribution(x,b){
    const w=x.values[b],k=data.kernels[x.entry.host]?.[b==='PAR'?'STANDARD':b];
    if(!k || w.incident==null)return null;
    const [lo,hi]=leaves.bands[b],alpha=x.leaf.bands[b].alpha;
    const n=hi-lo,inc=new Float64Array(n),abs=w.allowed?new Float64Array(n):null;
    for(let i=0;i<n;i++){
      const l=k[0][i],r=k[1][i];
      inc[i]=(l+r)*x.pos.factor;
      if(abs)abs[i]=(l*Number(alpha[i])+r*Number(alpha[i+1]))*x.pos.factor;
    }
    return {lo,hi,inc,abs};
  }
  function estimateWarning(x){
    const main=x.values.STANDARD,short=x.values.PAR;
    if(!main.allowed||!short.allowed) {
      if(main.reason===short.reason)return main.reason;
      return [main,short].filter(w=>w.reason).map(w=>span(w.b)+' nm · '+w.reason).join('。');
    }
    const a=main.record,b=short.record;
    if(x.entry.host==='trappist1')return '低信噪区采用作者自适应估算，主窗吸收量的 '+pct(a.model,1)+' 来自纯模型分箱。';
    if(x.entry.host==='barnard')return '换用 Gaia XP，两窗吸收量分别变化 '+signed(a.delta*100)+'% 和 '+signed(b.delta*100)+'%。';
    if(a.model>.90)return '主窗吸收量的 '+pct(a.model,1)+' 来自纯模型分箱。';
    if(a.alert||b.alert)return (a.alert?'主窗':'对照窗')+'标尺敏感，吸收比例差值上界 '+numeric(a.alert?a.shift:b.shift,3)+' 个百分点。';
    return '';
  }
  // The source and calibrated sample are linked; flag counts never stand in for confidence.
  const api={data,leaves,table,bands,times,span,orbits,catalog,numeric,pct,signed,sourceLabel,
    evaluate,distribution,estimateWarning};
  return Object.freeze(api);
})();
