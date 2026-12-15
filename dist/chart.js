// Render the archive's 1 nm photon shares. All values stay in fractions until display.
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const plot = byId('plot');
  const tip = byId('tooltip');
  const canvas = byId('graph');
  const bands = [
    {lo:400, hi:500, name:'蓝紫光', color:'#8193ff'},
    {lo:500, hi:600, name:'绿黄光', color:'#66dbb3'},
    {lo:600, hi:700, name:'橙红光', color:'#ffab58'},
    {lo:700, hi:750, name:'远红光', color:'#fa5b68'}
  ];
  const palette = [
    [400,'#aa79ff'], [441,'#687bff'], [470,'#569eff'], [492,'#5de1f2'],
    [522,'#6ee393'], [555,'#badc65'], [581,'#f9db5c'], [615,'#ff9c42'],
    [661,'#ff6540'], [700,'#ff4250'], [750,'#d63a68']
  ];
  const percent = (fraction, digits=2) => (fraction*100).toFixed(digits)+'%';
  const bandShare = (star, band) => star.photons.slice(band.lo-400, band.hi-400).reduce((a,b)=>a+b,0);
  let series = [];
  let mode = 'line';
  let cursor = 280;
  let pinned = false;
  let bounds;
  let comparison = false;

  function prepareCanvas() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2.5);
    const width = plot.clientWidth;
    const height = plot.clientHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const ctx = canvas.getContext('2d');
    ctx.scale(ratio, ratio);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    return {ctx, width, height};
  }

  function draw() {
    if (!plot.clientWidth || !series.length || mode !== 'line') return;
    const {ctx, width, height} = prepareCanvas();
    const small = width < 600;
    const top = 13;
    const left = small ? 44 : 55;
    const right = width - (small ? 11 : 20);
    const bottom = height - 32;
    bounds = {left, right};
    const highest = Math.max(...series.map(item => Math.max(...item.photons)));
    const ceiling = [0.004,0.016,0.032].find(value => value >= highest) || highest*1.04;
    const xAt = wave => left + (right-left)*(wave-400)/350;
    const yAt = fraction => bottom - fraction/ceiling*(bottom-top);
    const gradient = ctx.createLinearGradient(left,0,right,0);
    palette.forEach(([wave, color]) => gradient.addColorStop((wave-400)/350,color));
    ctx.font = '12px "SFMono-Regular",Consolas,monospace';
    ctx.fillStyle = '#9daabb';
    ctx.lineWidth = 1;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    for(let i=0; i<=4; i++) {
      const y = yAt(ceiling*i/4);
      ctx.fillText(percent(ceiling*i/4,1),left-10,y);
      ctx.strokeStyle = '#a4bde422';
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(right, y);
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.setLineDash([3,5]);
    for(let wave=400; wave<=750; wave+=50) {
      const x = xAt(wave);
      ctx.strokeStyle = wave===700 ? '#ffffff50' : '#a4bde425';
      ctx.beginPath();
      ctx.moveTo(x,top);
      ctx.lineTo(x,bottom);
      ctx.stroke();
      ctx.fillText(wave,x,bottom+22);
    }
    ctx.setLineDash([]);
    for (const star of series) {
      const line = new Path2D();
      star.photons.forEach((value, i) => line.lineTo(xAt(i+400.5),yAt(value)));
      if (!comparison) {
        const under = new Path2D(line);
        under.lineTo(xAt(749.5),bottom);
        under.lineTo(xAt(400.5),bottom);
        under.closePath();
        ctx.save();
        ctx.clip(under);
        ctx.fillStyle = gradient;
        ctx.globalAlpha = .27;
        ctx.fillRect(left,top,right-left,bottom-top);
        const shade = ctx.createLinearGradient(0,top,0,bottom);
        shade.addColorStop(0,'#090f1800');
        shade.addColorStop(1,'#090f18e0');
        ctx.globalAlpha = 1;
        ctx.fillStyle = shade;
        ctx.fillRect(left,top,right-left,bottom-top);
        ctx.restore();
      }
      ctx.strokeStyle = comparison ? star.color : gradient;
      ctx.lineWidth = small ? 1.5 : 2;
      ctx.stroke(line);
    }
    ctx.fillStyle = gradient;
    ctx.fillRect(left, bottom+2, right-left, 4);
    if (tip.hidden) return;
    const x = xAt(cursor+400.5);
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#ffffffb3';
    ctx.beginPath();
    ctx.moveTo(x,top);
    ctx.lineTo(x,bottom);
    ctx.stroke();
    const wave = (cursor+400)+'–'+(cursor+401)+' nm';
    tip.innerHTML = '<b>'+wave+'</b>';
    const readouts = [];
    for (const star of series) {
      const value = star.photons[cursor];
      ctx.fillStyle = comparison ? star.color : gradient;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x,yAt(value),4,0,Math.PI*2);
      ctx.fill();
      ctx.stroke();
      const label = percent(value,4);
      readouts.push(star.name+' '+label);
      tip.innerHTML += '<p><i class="swatch" style="--key:'+star.color+'"></i>'+star.name+'<span>'+label+'</span></p>';
    }
    plot.setAttribute('aria-valuenow',cursor+400.5);
    plot.setAttribute('aria-valuetext',wave+' '+readouts.join('，'));
    const offset = x > width*.58 ? x-tip.offsetWidth-14 : x+14;
    tip.style.left = Math.max(0,Math.min(offset,width-tip.offsetWidth))+'px';
    tip.style.top = top+'px';
  }

  function showBands() {
    byId('bandArea').replaceChildren();
    for (const star of series) {
      const row = document.createElement('div');
      row.className = 'bandRow';
      const shares = bands.map(band => bandShare(star,band));
      const track = shares.map((value,i)=>'<div style="--key:'+bands[i].color+';width:'+value*100+'%"></div>');
      const values = shares.map((value,i)=>{
        const band = bands[i];
        return '<div><i class="swatch" style="--key:'+band.color+'"></i>'+band.name+
          ' · '+band.lo+'–'+band.hi+'<span>'+percent(value)+'</span></div>';
      });
      row.innerHTML = '<p><b>'+star.name+'</b><small>'+star.node+' K</small></p>'+
        '<div class="track">'+track.join('')+'</div><div class="bandData">'+values.join('')+'</div>';
      byId('bandArea').append(row);
    }
  }

  function render(items, isComparison, view) {
    series = items;
    comparison = isComparison;
    mode = view;
    pinned = false;
    tip.hidden = true;
    const line = mode==='line';
    byId('lineArea').hidden = !line;
    byId('bandArea').hidden = line;
    byId('lineView').setAttribute('aria-pressed',line);
    byId('bandsView').setAttribute('aria-pressed',!line);
    byId('chartTitle').textContent = line ? '相对光子光谱' : '光子波段占比';
    const node = series.length===1 ? '  ·  模型 '+series[0].node+' K' : '';
    byId('model').textContent = 'PHOENIX / BT-Settl  ·  数据 v0.3'+node;
    byId('unit').textContent = line ? '波长 (nm)  ·  每 1 nm 占 400–750 nm 总光子数的比例' : '各波段占 400–750 nm 总光子数的比例，波长单位 nm';
    if (line) draw();
    else showBands();
  }

  function selectAt(event) {
    if (!bounds) return;
    const x = event.clientX - plot.getBoundingClientRect().left;
    cursor = Math.max(0,Math.min(349,Math.floor(350*(x-bounds.left)/(bounds.right-bounds.left))));
    tip.hidden = false;
    draw();
  }
  plot.addEventListener('pointermove', event => {
    if (!pinned || event.pointerType==='touch') selectAt(event);
  });
  plot.addEventListener('pointerleave',event=>{
    if (!pinned && event.pointerType!=='touch') {
      tip.hidden = true;
      draw();
    }
  });
  plot.addEventListener('click',event=>{
    pinned = !pinned || event.pointerType==='touch';
    selectAt(event);
  });
  function clearCursor() {
    pinned = false;
    tip.hidden = true;
    draw();
  }
  plot.addEventListener('blur',clearCursor);
  document.addEventListener('pointerdown',e=>{
    if (!plot.contains(e.target) && !tip.hidden) clearCursor();
  });
  plot.addEventListener('focus',()=>{
    if (plot.matches(':focus-visible')) {
      tip.hidden = false;
      draw();
    }
  });
  plot.addEventListener('keydown',event=>{
    const step = event.shiftKey ? 10 : 1;
    const keys = {ArrowLeft:cursor-step,ArrowRight:cursor+step,Home:0,End:349};
    if (event.key==='Escape') clearCursor();
    if (!(event.key in keys)) return;
    event.preventDefault();
    cursor = Math.max(0,Math.min(349,keys[event.key]));
    tip.hidden = false;
    draw();
  });
  new ResizeObserver(draw).observe(plot);

  function download() {
    const header = ['star','node_K','logg_cgs','model_MH_dex','lower_nm','upper_nm','fraction_of_400_750nm_photons','source_url','source_column'];
    const rows = [header];
    for (const star of series) {
      const add = (lo,hi,value) => rows.push([star.id,star.node,star.logg,star.metallicity,lo,hi,value,star.url,star.column]);
      if (mode==='line') star.photons.forEach((f,i)=>add(400+i,401+i,f));
      else bands.forEach(band=>add(band.lo,band.hi,bandShare(star,band)));
    }
    const file = new Blob([rows.map(row=>row.join(',')).join('\r\n')+'\r\n'],{type:'text/csv;charset=utf-8'});
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = 'atlas-'+series.map(star=>star.id).join('-')+'-'+mode+'-v0.3.csv';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1500);
  }
  byId('download').addEventListener('click',download);
  window.renderSpectrum = render;
})();
