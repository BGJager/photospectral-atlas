'use strict';
// The input carries only public sample-level optics, no weights for C or Q.
window.createLeafView = function createLeafView({modal,link,changeBand}) {
  const $ = id=>document.getElementById(id);
  const D=window.ATLAS_LEAVES, db=new Map(D.samples.map(s=>[s.code,s]));
  const dock=$('leafDock'), stage=$('leafStage');
  const colors=['#8ddaf6','#f9c683','#90e5b2'];
  const leaves={
    BEANQ:'<path d="M24 32C16 23 12 12 24 3c11 9 8 20 0 29ZM19 33C11 34 4 29 3 17c10-1 16 4 16 16ZM29 33C38 34 44 29 45 17c-10-1-16 4-16 16Z"/><path d="M24 41V11m0 26L9 23m15 14 15-14M24 21l4-6m-4 10-5-7"/>',
    CORN1:'<path d="M24 41C22 23 27 9 36 2c-4 10-4 22-12 39ZM23 37C14 23 2 20 3 10c8 6 22 6 20 27ZM26 40c0-13 13-24 19-23-5 3-8 19-19 23Z"/><path d="M24 40c0-2 7-13 14-17M23 38c-2-11-8-15-13-21M24 39l5-22"/>',
    ROMAN:'<path d="M24 40C11 37 9 34 9 28 2 25 3 19 9 18 5 10 13 8 17 11 16 1 29 1 30 8c8-4 13 4 9 11 8 2 6 10 0 10 0 7-6 10-15 11Z"/><path d="m24 41-1-30m1 24-11-9m11 7 12-9M24 27l-9-9m8 7 8-11"/>',
    C_01_01:'<path d="M23 40C13 42 6 33 7 28l-3-5 3-1-2-7 4 1 1-5 4 1 5-5 1 3 6-7 4 6 4-1 2 6 5-1-1 6 4 1-4 6 2 2-5 5c-6 6-10 4-14 4Z"/><path d="m21 43 5-34m-3 23-11-9m12 2-9-9m9 14 12-8m-11 1 7-8"/>'
  };
  const glyph=s=>'<svg class="lfGlyph" viewBox="0 0 48 46" aria-hidden="true">'+leaves[s.anchor]+'</svg>';
  const expand='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6M3 3l6 6m12 12-6-6"/></svg>';
  const icon=name=>'<svg aria-hidden="true"><use href="#'+name+'"/></svg>';
  const legends={R:'反射',T:'透射',alpha:'估算吸收'};
  const hasMore=D.samples.length>D.anchors.length;
  dock.innerHTML=`
    <div id="leafBench">
      <div id="lfRibbon">
        <div id="lfPosition">
          <span id="lfContext"></span>
          <button id="leafExpand" title="在大图中逐点阅读" aria-label="放大叶片光谱图">`+expand+`放大</button>
        </div>
        <div class="lfSpecies" role="group" aria-label="植物样品组"></div>
        <div class="lfIdentity">
          <div><em id="lfTaxon"></em><small id="lfDate"></small></div>
          <label class="lfDrop"><select id="leafSample" aria-label="主样品编号"></select>`+icon('down')+`</label>
        </div>
        <div class="lfModes" role="group" aria-label="叶片查看方式">
          <button data-leaf-view="one" aria-pressed="true">单叶</button>
          <button data-leaf-view="pair" aria-pressed="false">双叶对比</button>
          <button data-leaf-view="spread" aria-pressed="false">同种变异</button>
        </div>
        <div id="lfCompare" hidden>
          <label for="leafSecond">同方法对照</label>
          <label class="lfDrop"><select id="leafSecond" aria-label="第二片叶的样品编号"></select>`+icon('down')+`</label>
        </div>
        <div id="lfGroupLine" hidden><p id="lfGroup"></p>
          <label id="lfFilter" hidden><input id="leafLimit" type="checkbox">只看概述日期内的叶片</label>
          <label id="lfEligible" hidden><input id="leafEligible" type="checkbox"><span id="lfEligibleText"></span></label>
        </div>
      </div>
      <div id="lfChartWrap">
        <div class="lfMetrics" role="group" aria-label="叶片光学量">
          <button data-leaf-q="R">反射 R</button>
          <button data-leaf-q="T">透射 T</button>
          <button data-leaf-q="alpha">估算 α</button>
        </div>
        <div id="lfPlot">
          <canvas id="leafCanvas" aria-hidden="true"></canvas>
          <div id="lfLine" aria-hidden="true"></div>
          <input id="leafProbe" type="range" min="400" max="750" value="680" step="1" aria-label="读取叶片光谱，左右键移动一个输出节点">
        </div>
        <div class="lfReadbar">
          <label id="lfCursor"><input id="leafNm" type="number" min="400" max="750" value="680" step="1" aria-label="读取波长，纳米"> nm</label>
          <div id="lfReading"></div>
        </div>
        <div id="lfScale"></div>
      </div>
      <div id="lfFoot">
        <div id="lfCaution"></div>
        <div id="lfSampleNotes"></div>
        <div class="lfLinks">
          <button id="leafSources">`+icon('info')+`测量与来源</button>
          <button id="leafExport" aria-label="导出当前叶片光谱 CSV">`+icon('save')+`导出 CSV</button>
        </div>
        <p id="lfMeaning">单叶光学量 · 未与恒星光谱加权</p>
      </div>
      <div class="rsLive" id="lfStatus" role="status" aria-live="polite" aria-atomic="true"></div>
    </div>`;
  const bench=$('leafBench'), probe=$('leafProbe'), nm=$('leafNm'), plot=$('lfPlot');
  let sample=db.get(D.anchors[0]), second=db.get(D.anchors[1]), view='one', q='R',
      channelSet=new Set(['R','T']), band='STANDARD', cursor=680, page='', visible=[], compared=[],
      context='', teaching=false, spread=[], chart=null, bounds=D.bands[band];
  const press=(el,status)=>el.setAttribute('aria-pressed',String(status));
  const same=s=>D.samples.filter(item=>item.anchor===s.anchor);
  const others=s=>D.samples.filter(item=>item.series===s.series && item!==s);
  const filled=group=>group.every(s=>s.bands[band].alpha!==null);
  const lines=s=>s.bands[band];
  const short=(s)=>s.code===s.anchor?s.name:s.code;
  const taxon=s=>s.taxon.split(' ').slice(0,2).join(' ');
  const dated=s=>s.date.slice(0,4)+'-'+s.date.slice(4,6)+'-'+s.date.slice(6);
  const opposite=()=>D.samples.filter(s=>s.series===sample.series && s!==sample);
  const spectrum=(s,k)=>k==='alpha'?lines(s).alpha:s[k].slice(bounds[0]-350,bounds[1]-349);
  const asPercent=(v,dp=2)=>v!==0 && Math.abs(v*100)<Math.pow(10,-dp)?(v*100).toPrecision(3)+'%':(v*100).toFixed(dp)+'%';
  const readName=(s,k)=>k==='alpha'?'α':D.methods[s.series].quantities[k==='R'?0:1];
  const altLabels=s=>s.name+' · '+s.code;
  const setOpt=(field,list,value)=>{
    const key=JSON.stringify(list);
    if(field.dataset.last!==key) {
      field.replaceChildren(...list.map(([id,name])=>new Option(name,id)));
      field.dataset.last=key;
    }
    field.value=value;
  };
  function choose(s) {
    if(s===second)second=sample;
    if(sample.anchor!==s.anchor)$('leafLimit').checked=$('leafEligible').checked=false;
    sample=s;
    if(view==='pair' && !others(sample).length)view='one';
    refresh();
  }
  const species=bench.querySelector('.lfSpecies');
  for(const code of D.anchors) {
    const s=db.get(code), b=document.createElement('button');
    b.innerHTML=glyph(s)+'<span>'+s.name+'</span>';
    b.dataset.plant=code;
    b.title=taxon(s)+' · '+code;
    b.onclick=()=>choose(s);
    species.append(b);
  }
  $('leafSample').onchange=e=>choose(db.get(e.target.value));
  $('leafSecond').onchange=e=>{second=db.get(e.target.value);refresh();};
  $('leafLimit').onchange=$('leafEligible').onchange=()=>refresh();
  const viewButtons=bench.querySelectorAll('[data-leaf-view]');
  const qButtons=bench.querySelectorAll('[data-leaf-q]');
  const spreadButton=bench.querySelector('[data-leaf-view="spread"]');
  spreadButton.hidden=!hasMore;
  for(const btn of viewButtons)btn.onclick=()=>{view=btn.dataset.leafView;refresh();};
  for(const b of qButtons) b.onclick=()=>{
    const k=b.dataset.leafQ;
    if(view==='one') {
      if(channelSet.has(k)) {
        if(channelSet.size===1)return;
        channelSet.delete(k);
      } else channelSet.add(k);
    } else q=k;
    refresh();
  };

  function makeSeries(s,key,i,label){
    return {s,key,values:spectrum(s,key).map(Number),color:colors[i],label,style:i===1?[5,3]:[]};
  }
  function prepSeries() {
    spread=[];
    if(view==='one') {
      visible=Object.keys(legends).filter(k=>channelSet.has(k)).map(k=>
        makeSeries(sample,k,['R','T','alpha'].indexOf(k),readName(sample,k)));
    } else if(view==='pair') {
      visible=[sample,second].map((s,i)=>makeSeries(s,q,i,s.anchor===sample.anchor && s.anchor===second.anchor?s.code:short(s)));
    } else {
      visible=[makeSeries(sample,q,0,sample.code)];
      const sets=compared.map(s=>spectrum(s,q).map(Number));
      spread=sets[0].map((_,i)=>{
        const data=sets.map(line=>line[i]);
        return [Math.min(...data),Math.max(...data)];
      });
    }
  }
  function read(wavelength) {
    const n=Number(wavelength);
    cursor=Math.min(bounds[1],Math.max(bounds[0],Number.isFinite(n)?Math.round(n):680));
    if(!visible.length)return;
    const idx=cursor-bounds[0], frac=idx/(bounds[1]-bounds[0]);
    nm.value=probe.value=cursor;
    const marks=[];
    for (const l of visible)marks.push({color:l.color,label:l.label,val:asPercent(l.values[idx]),extra:l.style.length?' dash':''});
    if(spread.length)marks.push({color:'#a9e8c5',label:'范围',val:spread[idx].map(v=>asPercent(v,1)).join('–'),extra:' range'});
    $('lfReading').innerHTML=marks.map(d=>'<span style="--lc:'+d.color+'" class="lfValue'+d.extra+'">'+
      '<small>'+d.label+'</small><b>'+d.val+'</b></span>').join('');
    probe.setAttribute('aria-valuetext',cursor+' 纳米，'+marks.map(d=>d.label+' '+d.val).join('，'));
    window.AtlasReading.leafValue(probe.getAttribute('aria-valuetext'));
    if(chart) {
      const guide=$('lfLine');
      guide.style.left=(chart.left+frac*chart.w)+'px';
      guide.style.height=chart.h+'px'; guide.style.top=chart.top+'px';
      guide.innerHTML=visible.map(l=>'<i style="--lc:'+l.color+';top:'+(chart.y(l.values[idx])-chart.top)+'px"></i>').join('');
    }
  }
  function draw(){
    if(!visible.length||!plot.clientWidth||!plot.clientHeight)return;
    const canvas=$('leafCanvas'), c=canvas.getContext('2d');
    const W=plot.clientWidth,H=plot.clientHeight,dpr=Math.min(devicePixelRatio||1,3);
    canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);c.setTransform(dpr,0,0,dpr,0,0);
    const wide=W>=550,left=wide?47:38,right=wide?26:17,top=16,base=H-35;
    const w=W-left-right,h=base-top,[lo,hi]=bounds;
    const negative=visible.some(v=>v.values.some(x=>x<0)) || spread.some(a=>a[0]<0);
    const bottom=negative?-.045:0;
    const x=n=>left+w*(n-lo)/(hi-lo), y=v=>top+h*(1-v)/(1-bottom);
    chart={left,top,w,h,y};
    Object.assign(probe.style,{left:left+'px',top:top+'px',width:w+'px',height:h+'px'});
    c.font=(wide?'12px':'11px')+' Consolas, monospace';
    c.textBaseline='middle';
    const grad=c.createLinearGradient(left,0,left+w,0);
    const hues=[[350,'#584167'],[400,'#937cff'],[460,'#59a8ff'],[490,'#6ce6de'],[540,'#83d874'],[580,'#fee379'],[620,'#ffaf55'],[675,'#fc746a'],[750,'#9a5969'],[1100,'#584654']];
    for(const [n,col] of hues)if(n>=lo&&n<=hi)grad.addColorStop((n-lo)/(hi-lo),col);
    if(hi===700)grad.addColorStop(1,'#ce5960');
    c.fillStyle=grad;c.globalAlpha=.72;c.fillRect(left,base+4,w,2.5);
    const line=(x0,y0,x1,y1,color)=>{
      c.beginPath();c.lineWidth=1;c.strokeStyle=color;c.moveTo(x0,y0);c.lineTo(x1,y1);c.stroke();
    };
    c.textAlign='right';
    for(const v of [0,.25,.5,.75,1]) {
      const a=y(v);
      line(left,a,left+w,a,v===0?'#a1bbcd65':'#a1bbcd2a');
      c.fillStyle='#bac8d7'; c.globalAlpha=1;
      c.fillText(Math.round(v*100)+'%',left-7,a);
    }
    c.textAlign='center';
    let ticks=hi===1100?(wide?[350,450,550,650,750,850,950,1100]:[350,500,650,800,950,1100]):
      (wide?Array.from({length:(hi-lo)/50+1},(_,i)=>lo+i*50):[400,500,600,hi]);
    for(const t of ticks){
      line(x(t),top,x(t),base,'#a1bbcd1c');
      c.fillStyle='#aab7ca'; c.fillText(String(t),x(t),base+20);
    }
    c.save();c.beginPath();c.rect(left-1,top-1,w+2,h+2);c.clip();
    if(spread.length) {
      const g=c.createLinearGradient(0,top,0,base);
      g.addColorStop(0,'#a7e3c64d');g.addColorStop(1,'#7adfb32f');
      c.beginPath();spread.forEach((v,i)=>i?c.lineTo(x(lo+i),y(v[1])):c.moveTo(x(lo),y(v[1])));
      for(let i=spread.length-1;i>=0;i--)c.lineTo(x(lo+i),y(spread[i][0]));
      c.closePath();c.fillStyle=g;c.fill();c.lineWidth=1;c.strokeStyle='#a9e8c581';c.stroke();
    }
    for(const l of visible) {
      c.beginPath();c.strokeStyle=l.color;c.setLineDash(l.style);
      c.lineWidth=wide?2.2:1.8;c.lineJoin='round';
      l.values.forEach((v,i)=>i===0?c.moveTo(x(lo),y(v)):c.lineTo(x(lo+i),y(v)));
      c.stroke();c.setLineDash([]);
      if(negative) {
        c.fillStyle='#ff9383';
        l.values.forEach((v,i)=>{if(v<0)c.fillRect(x(lo+i)-.65,base-4,1.3,4);});
      }
    }
    if(spread.length && negative){
      c.fillStyle='#ff9383';
      spread.forEach((v,i)=>{if(v[0]<0)c.fillRect(x(lo+i)-.65,base-4,1.3,4);});
    }
    c.restore();
    read(cursor);
  }
  const toNm=evt=>{
    const rect=probe.getBoundingClientRect();
    return bounds[0]+(evt.clientX-rect.left)/rect.width*(bounds[1]-bounds[0]);
  };
  probe.oninput=()=>read(probe.value);
  probe.onpointermove=e=>{if(e.pointerType==='mouse' && !e.buttons)read(toNm(e));};
  nm.onchange=()=>read(nm.value===''?cursor:nm.value);
  nm.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();nm.blur();}};
  new ResizeObserver(draw).observe(plot);

  const notes={
    gospo:'原表的异常备注针对另一套 GoSPo 测量，本图使用 Cary 5000。',
    date:'样品表测量日晚于论文所述区间，日期留待核实。',
    damaged:'原表注明有受损斑点，保留原通道，暂不推导 α。',
    yellow:'原表记录叶色偏黄。'
  };
  function updateNotice() {
    const count=compared.reduce((t,s)=>t+(lines(s).invalid['T<0']?.length||0),0);
    const flagged=compared.filter(s=>Object.keys(lines(s).invalid).length);
    const why=new Set(compared.flatMap(s=>lines(s).hold));
    const msg=[];
    if(why.has('geometry'))msg.push('仅展示方向–半球因子。两通道的入射角可比性未核实，暂不估算 α。');
    if(count>0) {
      const list=compared.flatMap(s=>lines(s).invalid['T<0']||[]);
      const bounds=[Math.min(...list),Math.max(...list)];
      msg.push((compared.length===1?'':flagged.length+' 片叶共 ')+count+' 个负透射读数（'+bounds.join('–')+
        ' nm 内），原值保留。'+(view==='one'?'该窗暂停估算 α。':view==='pair'?'暂不比较 α。':'全组仅比较 R、T。'));
    }
    if(why.has('range') && !count)msg.push('数值超出物理范围，原值保留，该窗暂停估算 α。');
    if(why.has('damage') && view==='spread')msg.push('CORN3 有受损斑点，全组仅展示 R、T。');
    const note=$('lfCaution');
    note.hidden=msg.length===0;
    note.textContent=msg.join(' ');
    let labels=(view==='pair'?compared:[sample]).flatMap(s=>s.flags.map(flag=>
      (view==='pair'?s.code+' · ':'')+notes[flag]));
    if(view==='spread') {
      const affected=compared.filter(s=>s.flags.includes('date')).length;
      if(affected) labels.push('共 '+affected+' 片叶的测量日期与论文概述不符。');
      labels.push('色带为所选叶片的最小至最大值，线条为当前单叶。');
      if($('leafEligible').checked)labels.push('已筛选可估算子集。换波段后恢复全组。');
    }
    const el=$('lfSampleNotes');
    el.hidden=!labels.length;
    el.textContent=labels.join(' ');
  }
  function refresh(){
    const limit=$('leafLimit'), inGroup=same(sample);
    const hazel=sample.series==='MERCIER1';
    const groupFilter=hazel && view==='spread' && hasMore;
    $('lfFilter').hidden=!groupFilter;
    if(!groupFilter)limit.checked=false;
    if(limit.checked && sample.flags.includes('date'))sample=db.get(sample.anchor);
    const eligible=inGroup.filter(s=>lines(s).alpha!==null);
    const filter=$('leafEligible');
    const canFilter=!hazel && view==='spread' && eligible.length>0 && eligible.length<inGroup.length;
    $('lfEligible').hidden=!canFilter;
    $('lfEligibleText').textContent='只看可估算 α 的叶片（'+eligible.length+' / '+inGroup.length+'）';
    if(!canFilter)filter.checked=false;
    const group=filter.checked?eligible:inGroup.filter(s=>!limit.checked || !s.flags.includes('date'));
    if(!group.includes(sample))sample=group[0];
    const pool=opposite();
    if(!pool.includes(second))second=pool.find(s=>s.anchor!==sample.anchor && s.code===s.anchor)||pool[0];
    if(view==='pair'&&!second)view='one';
    compared=view==='spread'?group:(view==='pair'?[sample,second]:[sample]);
    if(!filled(compared)) {
      if(q==='alpha')q='R';
      if(view==='one')channelSet.delete('alpha');
      if(!channelSet.size)channelSet=new Set(['R','T']);
    }
    $('lfContext').textContent=(page==='compare'?'':'参照 · ')+context;
    $('lfContext').title=context;
    for(const b of species.children)press(b,b.dataset.plant===sample.anchor);
    $('lfTaxon').textContent=taxon(sample);
    $('lfDate').textContent=(hazel?'测量 ':'采集 ')+dated(sample)+(sample.plant?' · '+sample.plant:' · 正面');
    setOpt($('leafSample'),group.map(s=>[s.code,s.code]),sample.code);
    for(const btn of viewButtons){
      const k=btn.dataset.leafView;
      press(btn,k===view);
      btn.disabled=k==='pair' && !pool.length;
      btn.title=btn.disabled?'没有第二份同方法样品':'';
    }
    $('lfCompare').hidden=view!=='pair';
    if(second)setOpt($('leafSecond'),pool.map(s=>[s.code,altLabels(s)]),second.code);
    $('lfGroupLine').hidden=view!=='spread';
    $('lfGroup').textContent=(hazel?'欧洲榛 · '+new Set(group.map(s=>s.plant)).size+' 株':
      ({BEANQ:'菜豆 · Dry bean',ROMAN:'生菜 · 罗马生菜',CORN1:'玉米 · 正面'})[sample.anchor])+
      ' · '+group.length+' 片'+(group.length!==inGroup.length?' / 全部 '+inGroup.length+' 片':'');
    viewButtons.forEach(b=>b.setAttribute('aria-controls','lfChartWrap'));
    for(const [idx,btn] of [...qButtons].entries()){
      const k=btn.dataset.leafQ;
      const active=view==='one'?channelSet.has(k):k===q;
      btn.style.setProperty('--tone',view==='one'?colors[idx]:colors[0]);
      btn.disabled=k==='alpha'&&!filled(compared);
      btn.textContent=(k==='alpha'?'估算 α':(hazel?readName(sample,k):legends[k]+' '+k));
      btn.setAttribute('aria-label',k==='alpha'?'估算叶片吸收率 α':(hazel?'方向半球'+legends[k]+'因子 '+readName(sample,k):legends[k]+'率 '+k));
      btn.title=btn.disabled?'该样品或本组有暂缓项，见下方说明':view==='one'?'选择曲线，至少保留一条':'选择对比量';
      press(btn,active);
    }
    const [low,high]=bounds;
    probe.min=nm.min=low;probe.max=nm.max=high;
    cursor=Math.max(low,Math.min(cursor,high));
    const est=view==='one'?channelSet.has('alpha'):q==='alpha';
    const which=view==='one' && channelSet.size===2?'反射与透射':legends[visibleKey()];
    $('lfScale').textContent=(est?'α = 1 − R − T · 表观估算':hazel?'方向–半球因子':'半球'+which)+' · 波长 (nm)';
    $('lfMeaning').textContent=teaching?'光量示意带沿用原假设，与叶片无关。':'单叶光学量 · 在「光子收支」中查看轨道估算';
    $('leafExport').title=view==='spread'?'导出组内每片叶的原始读数与合格估算':'导出当前窗口原始读数与合格估算';
    for(const btn of $('leafStageBands').children)press(btn,btn.dataset.key===band);
    updateNotice();
    if(!dock.hidden)window.AtlasReading.leaf({view,eligible:filled(compared),hazel});
    prepSeries();
    draw();
    $('lfStatus').textContent=sample.name+' '+sample.code+'，'+low+' 至 '+high+' 纳米，'+
      (filled(compared)?'可查看估算吸收率':$('lfCaution').textContent || $('lfSampleNotes').textContent);
  }
  function visibleKey(){return view==='one'?[...channelSet][0]:q;}
  function selection(){
    if(view!=='spread')return {filter:'none',all:compared,omitted:[]};
    const all=same(sample);
    return {filter:$('leafLimit').checked?'date_in_overview':$('leafEligible').checked?'alpha_eligible':'all',
      all,omitted:all.filter(s=>!compared.includes(s)).map(s=>s.code)};
  }
  function sync(selectedBand,mode,place,active){
    const changedPage=mode!==page;
    if(band!==selectedBand)$('leafEligible').checked=false;
    band=selectedBand;bounds=D.bands[band];context=place;teaching=active;
    if(changedPage && mode==='compare' && view==='one' && others(sample).length)view='pair';
    if(changedPage && page==='compare' && mode!=='compare' && view==='pair')view='one';
    page=mode;
    refresh();
  }
  for(const [key,range] of Object.entries(D.bands)){
    const b=document.createElement('button');
    b.dataset.key=key;b.textContent=range.join('–')+' nm';
    b.onclick=()=>changeBand(key);
    $('leafStageBands').append(b);
  }
  $('leafExpand').onclick=()=>{
    $('leafWide').append(bench);
    stage.showModal();stage.scrollTop=0;draw();$('leafShrink').focus({preventScroll:true});
  };
  $('leafShrink').onclick=()=>stage.close();
  stage.onclose=()=>{
    dock.append(bench);draw();
    $('leafExpand').focus({preventScroll:true});
  };
  stage.onclick=e=>{
    if(e.target!==stage)return;
    const box=stage.getBoundingClientRect();
    if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)stage.close();
  };

  function info(){
    const m=D.methods[sample.series], hazel=sample.series==='MERCIER1';
    const subset=selection();
    const included=view==='spread'?'<h3>本次变异范围</h3><p>'+compared.length+' / '+subset.all.length+
      ' 片。按样品编号统计，'+(hazel?'保留植株归属。日期筛选只检查是否落在 2023 年 7 月 5–10 日。':'原档案未给出可核实的独立植株数。')+
      '</p><p>已纳入 '+compared.map(s=>s.code).join('、')+'。</p>'+
      (subset.omitted.length?'<p>本次筛选未纳入 '+subset.omitted.join('、')+'。可取消筛选查看原始通道。</p>':''):'';
    const doi=(key,title)=>link('https://doi.org/'+key,title);
    const subjects=(view==='pair'?compared:[sample]).map(s=>{
      const meta=hazel?'description.csv':'Leaf Information.xlsx · Sample Data';
      const list=['R','T'].map(c=>s.files[c].file+(s.files[c].row?' 第 '+s.files[c].row+' 行':''));
      return '<h3>'+s.name+' · '+s.code+'</h3><p><i>'+s.taxon+'</i> · '+(hazel?'向轴面':'正面')+
        ' · '+dated(s)+(s.plant?' · '+s.plant:'')+'</p><p>'+meta+' 第 '+s.metaRow+' 行<br>'+list.join('<br>')+'</p>'+
        (s.flags.length?'<p>'+s.flags.map(f=>notes[f]).join(' ')+'</p>':'');
    }).join('');
    const methods=hazel?'<p>原数据为反射因子 DHRF、透射因子 DHTF。'+doi(m.method_reference,'同型号仪器的方法研究')+
      '使用过不同的入射角。未确认本组两个通道的几何可比性，故三窗均保留原值，不给出吸收率。</p>'+
      '<p>样品表与论文在部分日期上有出入。保留表内测量日和冲突标记，未据此推断时间变化。1 nm 为输出间隔。</p>':
      '<p>在同叶、同面和同轴的积分球数据上，用 α = 1 − R − T 估算表观吸收率。散射、端口损失与荧光等会引入偏差。任一通道或二者之和超出 0–1 时，保留异常原值，整个受影响窗口暂不提供 α。</p>';
    modal('生物光谱 · 测量与来源',
      window.AtlasReading.purpose('leaf')+
      '<p>'+doi(m.doi,m.title)+'　'+link(m.license,'CC BY 4.0')+'<br>'+doi(m.article,'方法论文 · '+m.section)+'</p>'+
      subjects+included+'<h3>'+m.device+'</h3><p>'+m.geometry+(m.geometry.endsWith('。')?'':'。')+
      m.calibration+'<br>'+m.axis+'。逐波长测量误差未报告。</p>'+methods+
      '<h3>读图与导出</h3><p>图中百分比按原值乘 100，未做峰值归一。滑动光标、按方向键或输入波长可逐点读取。红色短线标记所示曲线的负读数。单叶可多选通道，对比和变异每次选一个光学量。</p>'+
      '<p>样品按档案标签和同一仪器分组，正反面不重复计数。叶片光学量不能直接代表光合作用效率或生长。'+
      (view==='spread'?'当前组含 '+compared.length+' 个编号，色带反映所选叶片的极差，不代表总体分布或置信区间。':'')+
      '</p><p>CSV 按当前波段导出所选样品的原始无量纲小数及合格的估算值，含来源、许可、异常标记及变更说明。暂缓值留空。下载同种变异会包含当前组内各片叶。</p>');
  }
  $('leafSources').onclick=info;
  function save(){
    const [a,b]=bounds;
    const group=selection();
    const rows=[['sample','name','taxon','bush','face','date','date_kind','series','sample_flags','band','nm',
      'R_type','T_type','R_original','T_original','flags_at_nm','alpha_estimate','alpha_status','hold_reasons',
      'instrument','source_doi','attribution','license','changes','method','metadata_row','R_file','T_file',
      'R_row','T_row','R_sha256','T_sha256','geometry_note','calibration_note','resolution','point_uncertainty',
      'view','group_filter','selected_count','group_count','selection_anchor','version','source_title','source_url']];
    for(const s of compared) {
      const w=lines(s), m=D.methods[s.series], f=s.files;
      const mer=s.series==='MERCIER1';
      for(let n=a;n<=b;n++){
        const anomaly=Object.entries(w.invalid).filter(([,v])=>v.includes(n)).map(([k])=>k).join('|');
        rows.push([s.code,s.name,s.taxon,s.plant||'',mer?'adaxial':'front (non-b)',s.date,mer?'measured':'collected',
          s.series,s.flags.join('|'),band,n,...m.quantities,s.R[n-350],s.T[n-350],anomaly,w.alpha?.[n-a]??'',
          w.alpha?'apparent':'hold',w.hold.join('|'),m.device,m.doi,m.title,m.license,
          'Selected window, unchanged R and T'+(w.alpha?', derived alpha=1-R-T':''),w.alpha?D.formula:'',
          s.metaRow,f.R.file,f.T.file,f.R.row||'',f.T.row||'',f.R.sha256,f.T.sha256,m.geometry,m.calibration,m.axis,'not reported',
          view,group.filter,compared.length,group.all.length,sample.code,D.version,
          mer?'Leaf spectra of alder buckthorn, common hazel and European fly honeysuckle':'Leaf Optical Traits collected at the University of Saskatchewan (LOTUS)',
          'https://doi.org/'+m.doi]);
      }
    }
    const quote=v=>'"'+String(v).replaceAll('"','""')+'"';
    const csv='\ufeff'+rows.map(row=>row.map(quote).join(',')).join('\r\n')+'\r\n';
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));
    const aTag=document.createElement('a');
    aTag.href=url;
    const subset=$('leafLimit').checked?'-dates':$('leafEligible').checked?'-eligible':'-all';
    aTag.download='leaf-'+(view==='spread'?sample.anchor+'-group-'+compared.length+subset:compared.map(s=>s.code).join('-'))+'-'+a+'-'+b+'nm.csv';
    document.body.append(aTag);aTag.click();aTag.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
    $('lfStatus').textContent='已准备 '+(rows.length-1)+' 行光谱读数';
  }
  $('leafExport').onclick=save;
  return {sync,info,selected:()=>sample.code,selectForBudget:code=>{
    if(!db.has(code)||sample.code===code)return;
    $('leafLimit').checked=$('leafEligible').checked=false;
    choose(db.get(code));
  }};
};
