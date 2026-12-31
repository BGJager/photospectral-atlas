'use strict';
// Catalogue navigation has no authority to create an orbital, radiometric or climate record.
window.NearbyIndex=(()=>{
  const data=window.ATLAS_NEAR;
  const objects=new Map(data.members.map(m=>[m.id,m]));
  const systems=new Map(data.systems.map(s=>[s.id,s]));
  const special=o=>!o.obj;
  const scene=new Map(data.members.filter(o=>o.scene).map(o=>[o.scene,o]));
  const V=window.AtlasVoyage;
  const destination=o=>V?V.destination(o):o?.scene;
  const stops=new Map([...objects.values()].filter(o=>destination(o)).map(o=>[destination(o),o]));
  const getMembers=s=>s.members.map(id=>objects.get(id));
  const byPc=(a,b)=>a.pc-b.pc||a.obj-b.obj;
  const letters={A:'#a5caff',F:'#d0e5ff',G:'#ffdf9d',K:'#ffad67',M:'#ff855e',D:'#adebff',BD:'#c89bde',U:'#b3c3d3'};
  const names={A:'A 型',F:'F 型',G:'G 型',K:'K 型',M:'M 型',D:'白矮星',BD:'褐矮星',U:'类型待核'};
  const legends={candidate:'原表候选',outside:'标称距离超过 10 pc',edge:'视差误差范围跨 10 pc',
    near_boundary:'两来源在 10 pc 边界内外',no_error:'未给视差误差',uncertain_type:'天体分类待核',no_type:'缺少光谱型',
    shared_position:'共用目录位置，未独立分辨',imprecise:'视差相对误差超过 10%',
    distance_conflict:'NASA 距离与主表不一致，取主表视差',epoch_offset:'高自行对象，原坐标历元不同',
    gj_fallback:'以 GJ 编号、位置和视差交叉核对',dual_parallax:'星图取目录视差，1 au 对照保留独立视差'};
  const named={sun:'太阳基准',external:'10 pc 外参照','*':'恒星',LM:'低质量恒星',WD:'白矮星',BD:'褐矮星',
    'LM?':'可能的低质量恒星','WD?':'可能的白矮星','BD?':'可能的褐矮星',Sun:'太阳基准'};
  const ap=v=>String(v||'').normalize('NFKC').trim().toLowerCase().replace(/[−–—]/g,'-')
    .replace(/(α|alpha|阿尔法)/g,'alf').replace(/(ε|epsilon|埃普西隆)/g,'eps').replace(/(τ|tau)/g,'tau')
    .replace(/^gl(?:iese)?[ .]?(?=\d)/,'gj').replace(/[\s·'’_]/g,'').replace(/^gaia(?:e?dr3)?/,'');
  const pretty=(n,decimals=2)=>Number.isFinite(n)?n.toFixed(decimals):'—';
  const shortPc=o=>o.id==='sun'?'原点':pretty(o.pc)+' pc';
  const groupName=s=>s.display;
  const shade=o=>o.category.endsWith('?')?'U':o.category==='WD'?'D':o.category==='BD'?'BD':
    (o.spectral||'').replace(/^sd/,'').match(/^[AFGKM]/)?.[0]||'U';
  const color=o=>letters[shade(o)];
  const candidates=o=>o.flags.includes('candidate');
  const normCode=o=>o.obj?'R10PC2-'+String(o.obj).padStart(4,'0'):o.name;
  const optical=o=>o.scene&&window.ATLAS_LIGHT.stars[o.scene].sp?true:false;
  const hasPlanet=o=>o.planets.length>0 || (o.scene&&Object.keys(window.ATLAS_LIGHT.stars[o.scene].orbits).length>0);
  const positions=new Map();
  const matchers=new Map();
  for(const o of objects.values()){
    const names=[o.display,o.name,normCode(o),...o.aliases,...o.planets.map(p=>p.host)];
    // Retain the parent's single published location for the now resolved Ba,Bb pair.
    if(o.id==='c141')names.push('GJ 229 Ba','GJ 229 Bb','Gl 229 BaBb','GJ 229 Ba/Bb','HD 42581 Ba','HD 42581 Bb');
    if(o.obj)names.push('#'+o.obj);
    const ps=o.planets.map(p=>({ref:p.name,match:[p.name,...[o.display,o.name,o.aliases.find(t=>/^GJ\s/.test(t))].filter(Boolean).map(t=>t+' '+p.name.split(' ').at(-1))]}));
    if(o.scene){
      for(const [id,p] of Object.entries(window.ATLAS_LIGHT.stars[o.scene].orbits)){
        const item=ps.find(x=>x.ref.split(' ').at(-1)===id);
        if(item)item.match.push(p.name);
        else ps.push({ref:p.name,match:[p.name,id,o.name+' '+id]});
      }
    }
    matchers.set(o.id,{keys:[...new Set(names.map(ap).filter(Boolean))],planets:ps.map(p=>({ref:p.ref,keys:p.match.map(ap)}))});
    positions.set(o.id,{id:o.id,ra:o.ra*Math.PI/180,dec:o.dec*Math.PI/180,pc:o.pc});
  }
  const table=[...systems.values()].map(s=>{
    const members=getMembers(s);
    const keys=[s.name,groupName(s),...s.aliases].map(ap);
    return {s,members,keys,near:members.slice().sort(byPc)[0]};
  }).sort((a,b)=>byPc(a.near,b.near));
  const initial=()=>({q:'',area:'stars',type:'any',feature:'any'});
  function subset(o,s,filter,term){
    const {area,type,feature}=filter;
    if(area==='stars' && !term && (['BD','U'].includes(type)?candidates(o):!o.ordinary))return false;
    if(area==='main' && candidates(o))return false;
    if(area==='candidates' && !candidates(o))return false;
    if(['3','5'].includes(area) && (o.pc>Number(area)||candidates(o)))return false;
    if(type!=='any'&&type!==shade(o))return false;
    if(feature==='multi' && s.members.length<2)return false;
    if(feature==='single' && s.members.length!==1)return false;
    if(feature==='planet' && !hasPlanet(o))return false;
    if(feature==='scene' && !destination(o))return false;
    if(feature==='spectra' && !optical(o))return false;
    if(feature==='one' && !o.refOnly)return false;
    return true;
  }
  function query(filter){
    const term=ap(filter.q),rows=[],visible=new Set();
    const matches=(text)=>text===term?0:text.startsWith(term)?1:text.includes(term)?2:4;
    const score=keys=>Math.min(4,...keys.map(matches));
    for(const item of table){
      const {s,members}=item;
      const groupScore=term?score(item.keys):1;
      let best=groupScore;
      const result=[],direct=[];
      for(const m of members){
        if(!subset(m,s,filter,term))continue;
        const mm=matchers.get(m.id);
        const mscore=term?score(mm.keys):1;
        let pscore=4,pname=null;
        if(term){
          for(const p of mm.planets){
            const n=score(p.keys);
            if(n<pscore){pscore=n;pname=p.ref;}
          }
        }
        if(Math.min(groupScore,mscore,pscore)>=4)continue;
        result.push(m);visible.add(m.id);
        best=Math.min(best,mscore,pscore);
        if(mscore===0||pscore===0)direct.push({member:m,planet:pscore===0&&mscore!==0?pname:null});
      }
      if(!result.length)continue;
      // Never pick a component from a common identifier, a prefix, or a planet/stellar ambiguity.
      let target=term&&direct.length===1&&groupScore!==0?direct[0]:null;
      if(term&&direct.length>1&&groupScore!==0&&/[b-h]$/i.test(filter.q.trim())){
        const suffix=filter.q.trim().slice(-1);
        const body=direct.filter(d=>suffix===suffix.toLowerCase()?!!d.planet:
          (!d.planet&&[d.member.name,d.member.display,...d.member.aliases].some(n=>ap(n)===term&&n.endsWith(suffix))));
        if(body.length===1)target=body[0];
      }
      if(term&&members.length===1&&direct.length===1)target=direct[0];
      const id=target?.member || result.slice().sort(byPc)[0];
      rows.push({id:s.id,sys:s,hits:result,primary:id,direct:target?.member.id||null,planet:target?.planet||null,score:best});
    }
    rows.sort((a,b)=>a.score-b.score||byPc(a.primary,b.primary));
    return {rows,visible,term};
  }
  // Labels represent systems, not line-of-sight match probabilities.
  const hostsById=Object.fromEntries(Array.from(stops,([id,m])=>[id,m.id]));
  const references=['sun','trappist1'];
  const priority=['sun','s1','trappist1','s2','s7','s11','s6','s158','s45','s112','s12','s21','s140','s15','s16','s5'];
  function category(s){return ['','单星条目','双分量','三分量','四分量','五分量'][s.members.length]||s.members.length+' 分量';}
  return {data,objects,systems,scene,stops,destination,position:id=>positions.get(id),getMembers,groupName,shade,color,names,legends,named,pretty,shortPc,
          references,priority,initial,query,ap,category,hostsById,special,candidates,optical,hasPlanet,normCode};
})();
