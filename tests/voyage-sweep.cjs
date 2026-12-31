'use strict';
const {run,open,assert,mark,record,result}=require('./voyage-test-kit.cjs');
run(async b=>{
 const {p,click}=await open(b,1440,900);
 await click('#backMap');
 await click('#researchToggle');
 const report=await p.evaluate(async()=>{
  const $=s=>document.querySelector(s),check=(v,m)=>{if(!v)throw Error(m)};
  const {state}=probe,N=NearbyIndex,V=AtlasVoyage;
  const count={orbits:0,systems:0,hosts:0,blocked:0,blankClimate:0,portraits:0,observer:0,viewClicks:0};
  const missed=[],systems=new Set();
  const inspect=o=>{
    if($('#mapList').hidden)$('#ncFinder').click();
    const q=$('#ncSearch');q.value=N.normCode(o);q.dispatchEvent(new Event('input',{bubbles:true}));
    q.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
    check($('.ncTitle h2')?.textContent===o.display,'star card '+o.id);
  };
  const painted=()=>new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));
  for(const o of N.objects.values()){
   if(o.scene||!o.obj||o.obj>=1000)continue;
   const valid=o.planets.filter(p=>p.a>0&&p.days>0);
   if(!o.planets.length)continue;
   inspect(o);
   for(const q of o.planets.filter(q=>!(q.a>0&&q.days>0))){
    const sel=$('.ncSectionTitle select');sel.value=q.name;sel.dispatchEvent(new Event('change'));
    check(!$('.ncPlanetBody .ncGo'),'a or P missing '+q.name);count.blocked++;
   }
   if(!valid.length){check(!$('#ncSheet .ncGo'),'no valid scene'+o.id);continue;}
   systems.add(o.sid);count.hosts++;
   const host=V.named(N.destination(o));check(host,'unregistered '+o.id);
   $('#ncSheet > .ncGo').click();
   await renderPair();
   const present=testAtlas.studyContext();
   check(present.voyage===o.id&&!present.inMap,'wrong system '+o.id);
   check($('#systemName').textContent===host.name,'host label '+o.id);
   check([...document.querySelectorAll('#planetStrip button')].map(b=>b.getAttribute('aria-label')).join('|')===valid.slice().sort((a,b)=>a.a-b.a).map(v=>v.name).join('|'),'PS mismatch '+o.id);
   check(!$('#ncGate').hidden&&$('.rsScroll').hidden&&$('#bioPanel').hidden,'no accidental photons '+o.id);
   check(!$('#vxStudy').hidden&&$('#vxStudy').dataset.id===host.id,'research route '+o.id);
   check(!!$('.vxReference')===Boolean(o.refOnly),'1 au isolation '+o.id);
   check(!$('#vxWater').hidden===Boolean(V.waterInput(host.id)),'climate scope '+o.id);
   if(!V.waterInput(host.id))count.blankClimate++;
   check([...document.querySelectorAll('#planetStrip img')].every(v=>v.complete&&v.naturalWidth>0),'art '+o.id);
   for(const q of valid){
    const letter=q.name.split(' ').at(-1);
    testAtlas.locateOrbit(host.id,letter);
    await painted();
    const key=o.id+'/'+q.name;
    check(testAtlas.studyContext().objectName===q.name,'planet '+key);
    check($('#planetInfo h2').textContent===q.name,'card '+key);
    check($('#vxBody').selectedOptions[0].textContent===q.name,'study '+key);
    check($('#planetInfo').textContent.includes(q.a+' AU')&&$('#planetInfo').textContent.includes(q.days+' 天'),'units '+key);
    check(!$('#planetInfo').textContent.match(/undefined|NaN|null/) && !$('#vxStudy').textContent.match(/undefined|NaN|null/),'missing '+key);
    const strip=$('#planetStrip [aria-pressed=true]');check(strip&&strip.dataset.id===letter,'selected '+key);
    const marker=[...document.querySelectorAll('#markers button')].find(m=>m.getAttribute('aria-label')==='查看'+q.name);
    check(marker,'missing label '+key);
    if(!marker.getClientRects().length)missed.push(key);
    else check(!/NaN|Infinity/.test(marker.style.cssText),'nonfinite '+key);
    count.orbits++;
   }
   if(count.hosts%7===1){
    $('#bodyPortrait').click();await painted();
    check(state.inspecting&&!/undefined|NaN|null/.test($('#bodyPanel').textContent),'planet portrait '+o.id);
    $('#portraitStrip button').click();await painted();
    check(!/undefined|NaN|null/.test($('#bodyPanel').textContent)&&$('#bodyPanel').textContent.includes(host.name),'stellar portrait '+o.id);
    $('#exitPortrait').click();await painted();count.portraits+=2;
   }
   $('#vxLook').click();await renderPair();
   const observer=state.near.observer();check(observer?.here.id===o.id,'observer '+o.id);
   const sol=chartRenderer.rendered().points.find(x=>x.id==='sun');
   const canvas=$('#scene');check(sol&&Math.abs(sol.x-canvas.clientWidth/2)<1.25&&Math.abs(sol.y-canvas.clientHeight/2)<1.25,'solar centre '+o.id);
   check($('#vxStudy').textContent.includes('太阳方向'),'observer study '+o.id);
   check(!$('.vxReference')&&!$('.vxHZ'),'prior star left behind '+o.id);
   count.observer++;
   $('#backMap').click();await painted();
   check(state.map&&!state.near.observer()&&!cameraAPI.atSun(),'return chart '+o.id);
  }
  count.systems=systems.size;
  $('#studyClose').click();
  // Every available origin reachable by number. In reduced motion the same display frame
  // can complete multiple state changes without GUI sampling each intermediate transition.
  for(const o of N.objects.values()){
   if(!V.eligible(o))continue;
   inspect(o);$('.ncLook').click();
   const v=state.near.observer();
   check(v&&v.here.id===o.id&&v.home.id==='sun','viewpoint identity '+o.id);
   check(!v.rays.has(o.id)&&[...v.rays.values()].every(x=>x.pc>0),'origin excluded '+o.id);
   if(count.viewClicks%16===0){
    await renderPair();
    const f=chartRenderer.rendered();
    check(f.points.some(t=>t.id==='sun')&&f.points.every(t=>t.system!==o.sid),'sky points '+o.id);
    check(getComputedStyle($('#spaceSky')).display==='none','no backdrop');
   }
   count.viewClicks++;
   $('#backMap').click();
   check(!state.near.observer(),'observer reset');
  }
  return {count,missed};
 });
 Object.assign(result,report);record();
 assert.deepEqual(report.count,{orbits:108,hosts:57,systems:56,blocked:6,blankClimate:54,observer:57,portraits:18,viewClicks:457});
 mark('All hosts and orbit labels, all 457 observation origins, 18 portrait samples, unadmitted entries');
 console.log('markers not painted at sampled phase',report.missed);
 await p.close();
});
