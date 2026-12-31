'use strict';
// Plain-language interpretation only. Reuse approved values and the existing controls.
window.AtlasReading=(()=>{
  const $=id=>document.getElementById(id);
  const memo=new Map();
  const node=(tag,c,label)=>{
    const el=document.createElement(tag);
    el.className=c;
    if(label!=null)el.textContent=label;
    return el;
  };
  const write=(n,v)=>{if(n.textContent!==v)n.textContent=v;};
  function display(target,kind,info){
    const host=$(target);
    if(!host)return;
    let r=memo.get(target);
    if(!r||r.kind!==kind){
      const head=node('button','guideHead'),title=node('span','guideTitle'),toggle=node('span','guideMore','怎么看');
      const sub=node('div','guideLead'),more=node('div','guideSteps'),actions=node('div','guideActions');
      head.type='button';head.setAttribute('aria-expanded','false');
      more.id=target+'Steps';more.hidden=true;head.setAttribute('aria-controls',more.id);
      head.append(title,toggle);
      const lines=['读图','试一试','边界'].map(label=>{
        const line=node('div','guideLine'),content=node('span','guideCopy');
        line.append(node('b','guideKey',label),content);more.append(line);return content;
      });
      const output=node('div','guideReading');output.hidden=true;
      more.append(actions,output);
      head.onclick=()=>{
        more.hidden=!more.hidden;
        head.setAttribute('aria-expanded',String(!more.hidden));
        toggle.textContent=more.hidden?'怎么看':'收起';
      };
      host.className='studyGuide';
      host.dataset.guide=kind;
      host.replaceChildren(head,sub,more);
      r={kind,title,sub,lines,actions,output};memo.set(target,r);
    }
    write(r.title,info.title);write(r.sub,info.lead);
    [info.read,info.try,info.limit].forEach((s,i)=>write(r.lines[i],s));
    const actions=info.actions||[];
    const key=actions.map(a=>a[0]).join('|');
    if(r.actionKey!==key){
      r.actionKey=key;r.actions.replaceChildren();r.actions.hidden=!actions.length;
      for(const [label,act] of actions){
        const btn=node('button','guideAction',label);
        btn.type='button';btn.onclick=act;r.actions.append(btn);
      }
    }
  }
  function sky({ctx,band,hasOrbit,hasLight,canReadC}){
    const compare=ctx.mode==='compare',space=ctx.mode==='space';
    display('readGuide','sky',{
      title:compare?'哪条轨道收到的光子更多？':space?'这条轨道能收到多少光子？':'恒星的光怎样到达行星？',
      lead:!hasOrbit?'当前对象没有可用的行星轨道。可先查星体资料。':
        !hasLight?'当前波段缺少入射参考。换到覆盖完整的波段再读数。':
        canReadC?'先看 PFD 了解入射量，再看 C 判断谱形重叠程度。':'先看半长轴处的 PFD。当前没有对应的历史 C。',
      read:'PFD 是每平方米每秒收到的光子量。半长轴处是固定距离的参考，周期平均按时间加权。模拟位置随演示时钟变化。',
      try:compare?'在研究栏逐颗选中对比对象，保持同一波段和时间口径，再比较各自行星的入射量。':
        !hasOrbit?'先选太阳和地球，再切换到火星。比较相同波段下半长轴处的 PFD。':
        band!=='STANDARD'?'切回 400–750 nm。对有历史记录的恒星，试着改变菌株和培养光，再观察 C。':
        space?'在同一颗恒星下换一条可用轨道，观察 PFD。再固定轨道换培养光，查看可用的历史 C。':
        '保持波段不变，换一颗恒星看入射量。再看光谱在哪些波长与整细胞吸收权重重叠。',
      limit:'历史 C 把总光子数归一后比较谱形，以太阳和模拟太阳光下的 PCC 6803 为基准。C 不能当作叶片吸收率。切换水带模型不改变 C 或 PFD，入带也不能确认地表有水。'
    });
  }
  function leaf({view,eligible,hazel}){
    const pair=view==='pair',spread=view==='spread';
    const jump=value=>()=>{
      const probe=$('leafProbe');probe.value=String(value);
      probe.dispatchEvent(new Event('input',{bubbles:true}));
      const r=memo.get($('leafStage').open?'leafReadGuide':'readGuide');
      r.output.hidden=false;
      r.output.setAttribute('role','status');
      leafValue(probe.getAttribute('aria-valuetext'));
      r.output.scrollIntoView({block:'nearest'});
    };
    const info={
      title:spread?'同种叶片的差异有多大？':pair?'两片叶在哪些波长差异最大？':
        eligible?'这片叶更容易吸收哪种光？':'这片叶怎样反射和透过光？',
      lead:spread?'线条代表当前叶片，色带是所选样品的最小值到最大值。':
        pair?'选同一种光学量，沿波长移动读数线，比较两片叶的差距。':
        eligible?'先看反射 R 和透射 T。选「估算 α」，读出各波长的吸收比例。':
        hazel?'只读反射和透射因子。两次测量的入射角可比性待核。':
        '本窗口的 α 暂缓。可查看反射和透射，原因见图下方。',
      read:hazel?'DHRF 与 DHTF 分别是方向–半球反射因子和透射因子。请按原测量量解读。':
        'R 表示反射出去的比例，T 表示透过叶片的比例。合格的同一叶面可用 α = 1 − R − T 估算表观吸收率。',
      try:'用下方两个波长按钮，比较绿光和红光的读数。想知道换一颗恒星后吸收多少光子，再看「光子收支」。',
      limit:spread?'色带只覆盖所选样品，不是整个物种的取值范围或置信区间。':
        '这里是具名样品的光学测量。换恒星不会改变叶片原始读数，吸收强也不等于光合效率高。',
      actions:[['读 550 nm',jump(550)],['读 680 nm',jump(680)]]
    };
    display('readGuide','leaf',info);display('leafReadGuide','leaf',info);
  }
  function budget(row){
    const v=row?.values.STANDARD,eligible=v?.allowed&&Number.isFinite(v.fraction);
    display('readGuide','budget',{
      title:'这片叶在轨道上能吸收多少光子？',
      lead:!row?'先选择一条有入射参考的轨道，再选叶片。':eligible?
        '在 400–750 nm，每 100 个入射光子约有 '+Math.round(100*v.fraction)+' 个被这片叶吸收。':
        '当前主窗暂缓估算。可先查入射参考和「来源与限制」。',
      read:'「估算吸收」是单位面积每秒吸收的光子量。「吸收比例」是它占本波段入射量的份额。比较两列吸收量，可看出 700–750 nm 增加了多少。',
      try:row?'点「跨系统对比」，固定这片叶，换一条轨道。先看吸收量，再看比例是否也变了。':'选地球和玉米 CORN1，先看半长轴处两个波段的估算吸收。',
      limit:'假设光束垂直照射单叶，不计大气、云和昼夜。结果不能换算成实际生长或产氧量。',
      actions:row?[['打开跨系统对比',()=>$('pbCompare').click()]]:[]
    });
  }
  function pair(match,axis){
    display('pairReadGuide','budget',{
      title:match==='orbit'?'同一片叶，换轨道会怎样？':'同一条轨道，换叶片会怎样？',
      lead:axis==='equal'?'曲线按每 100 个入射光子换算，上方两张表仍是各轨道的原始试算。':
        '先比较 A、B 的估算吸收量，再把读数线移到两条曲线差别大的波段。',
      read:'「轨道光量」保留入射强弱的差异。「等入射光子」把两边总入射光子数对齐，更便于比较各波长的贡献。',
      try:match==='orbit'?'选择地球与比邻星 b，固定同一片叶，切换两种纵轴。':'保持轨道和时间口径一致，挑选同一测量方法下的两片叶。',
      limit:'两列的入射总量不同。要看 700–750 nm 新增吸收，请比较量，不直接相减百分比。'
    });
  }
  function catalogue(route,nc){
    if(nc.observer)return display('gateReadGuide','sky',{
      title:'怎样找回太阳？',lead:'你正从另一颗恒星的目录位置看太阳。',read:'面板列出太阳和附近系统相对于观察点的方向或距离。',
      try:'转动视野，留意星表覆盖长度。按 0 或点「太阳」转回。',limit:'日心 10 pc 之外缺少记录，空白不表示没有恒星。'});
    if(nc.voyage)return display('gateReadGuide',route===2?'budget':'sky',{
      title:route===2?'为什么没有收支？':'怎样比较轨道？',
      lead:route===2?'叶片吸收量需要独立标定的入射光谱。':'先比较半长轴和周期，水带仅提供气候参考。',
      read:route===2?'1 au 参考光量不能直接当作行星表面光量。':'半长轴给出轨道的尺度，带内时间按轨道运动计算。',
      try:route===2?'切换到生物光谱可单独看叶片样品。':'选择行星并点定位。若有水带，切换两种参考模型。',
      limit:'未接入的研究指标留空，不能按零处理。'});
    const topic=[
      '光谱与轨道用于比较行星收到的光子量和相对谱形。',
      '生物光谱用于查一片叶反射、透过和吸收哪些光。',
      '光子收支把轨道入射谱与叶片吸收率结合，估算单叶吸收量。'
    ];
    display('gateReadGuide',['sky','leaf','budget'][route],{
      title:['怎样比较入射光？','怎样读叶片光谱？','怎样估算吸收光子量？'][route],
      lead:topic[route],
      read:['固定波段看 PFD，历史 C 单独比较相对谱形。','选样品，拖动读数线查看反射和透射。合格时再查看 α。','选有光谱的轨道和合格样品，比较两个波段的吸收量与比例。'][route],
      try:nc.scene?'进入分量场景查看可用信息。若没有可用轨道，可用太阳和地球演示。':'先在星表中选择具体分量。可用太阳和地球作为起点。',
      limit:'目录收录不表示具有独立光谱或可用的行星光量。'
    });
  }
  function leafValue(text){
    for(const target of ['readGuide','leafReadGuide']){
      const r=memo.get(target);
      if(!r||r.kind!=='leaf'||r.output.hidden)continue;
      write(r.output,text);
      for(const btn of r.actions.children){
        btn.setAttribute('aria-pressed',String(btn.textContent.includes(' '+$('leafProbe').value+' nm')));
      }
    }
  }
  function purpose(mode){
    const content={
      space:['从轨道到叶片','选一颗行星，打开「研究」。先看轨道收到多少光子，再去「生物光谱」选一片叶，最后在「光子收支」里看它预计能吸收多少。只有目录信息的天体可以先查看资料。'],
      spectra:['哪些光能被叶片吸收？','主图告诉你恒星的光子分布。打开「研究」中的「生物光谱」，在同一波长查看叶片如何反射和透过光。想知道吸收总量，再去「光子收支」选定轨道。'],
      comparison:['怎样比较两颗恒星？','先看谱形，再比较光量。在「研究」中打开「光子收支 → 跨系统对比」，固定一片叶，换两条轨道。选「等入射光子」可单看光谱分布造成的差别。'],
      sky:['怎样区分光子量和谱形？','轨道 PFD 表示指定波段内的入射量。相对谱形 C 比较总光子数对齐后，恒星光谱与特定整细胞吸收权重的重叠程度。'],
      leaf:['叶片对哪些波长吸收得多？','先选一片叶，在 550 nm 和 680 nm 读取反射和透射。若允许估算 α，就能直接比较两个波长的吸收比例。换一条轨道后的吸收总量请在「光子收支」查看。'],
      budget:['这片叶能吸收多少入射光子？','选定轨道和样品，先看估算吸收的光子量，再看它占入射量的比例。想分清差别来自光照还是叶片，进入「跨系统对比」，一次只换一个条件。']
    }[mode];
    return '<div class="readingEntry"><h3>'+content[0]+'</h3><p>'+content[1]+'</p></div>';
  }
  return {sky,leaf,leafValue,budget,pair,catalogue,purpose};
})();
