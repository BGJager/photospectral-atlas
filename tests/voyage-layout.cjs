'use strict';
const {run,open,result,mark,record,assert}=require('./voyage-test-kit.cjs');
const views=[[320,680],[360,740],[375,812],[390,844],[412,915],[480,780],[600,800],[768,1024],[820,760],[821,720],[844,390],[910,720],[1024,720],[1141,741],[1279,760],[1280,720],[1280,800],[1366,768],[1440,900],[1536,864],[1920,1080]];
const measure=async(p,label)=>{
 const r=await p.evaluate(label=>{
  const $=s=>document.querySelector(s);
  const visible=n=>n&&n.getClientRects().length&&getComputedStyle(n).visibility==='visible';
  const hit=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>2&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>2;
  const issues=[];
  const labelWidth=t=>t?.scrollWidth-t?.clientWidth;
  const group=(selectors,brief=false)=>{
    const q=selectors.split(' ').filter(s=>visible($(s)));
    for(const [i,v] of q.entries()){
      const n=$(v),rect=n.getBoundingClientRect();
      if(rect.left<-.5||rect.right>innerWidth+.5)issues.push('edge '+v);
      if(n.scrollWidth>n.clientWidth+2&&n.clientWidth&&!['#systemName','#ncView','#ncList'].includes(v))issues.push('wide '+v+' '+n.scrollWidth+'/'+n.clientWidth);
      if(!brief)for(const s of q.slice(i+1))if(hit(rect,$(s).getBoundingClientRect()))issues.push('hit '+v+' '+s);
    }
  };
  if(document.documentElement.scrollWidth>innerWidth+1)issues.push('page wide');
  group('.brand nav .utilities');group('#voyageNews #spaceMode #explore #compareMode #researchToggle #refs #full');
  const study=visible($('#studyPanel'));
  if(study){
    group('#studySkyTab #studyLeafTab #studyBudgetTab #studyAbout #studyClose');
    group('#studyPanel #ncGate #vxStudy .vxModels #vxBody #vxFocus #vxWaterStudy .vxReference .vxCompare .vxCompareBlock .vxLine',true);
    if(visible($('#vxStudy'))){
      const gate=$('#ncGate');
      if(gate.getBoundingClientRect().bottom>innerHeight+2||gate.scrollHeight>gate.clientHeight+2&&getComputedStyle(gate).overflowY!=='auto')issues.push('study vertical');
    }
  }
  if(!study||innerWidth>=1280){
    group('#vxLook #vxEvidence #vxWater #quickHost #vxOrbitNote #planetInfo #systemName #factsLine #backMap #ncFinder #tripControls #coordinateTools #gesture #scaleBox #sunBearing #sunTools #simulation #mapList');
    group('#vxReturn #mapHelp #scaleMode #align #ncWide #toSolarSystem');
    group('#ncView #ncSheet #vxRoutes',true);
    if(visible($('#vxWater'))&&label.includes('picked')){
      const h=probe.hosts[probe.state.host];
      const hostRect=$('#starDetail').getBoundingClientRect();
      for(const q of ['#planetInfo','#vxRoutes','#vxOrbitNote'])if(visible($(q))&&hit($(q).getBoundingClientRect(),hostRect))issues.push('host covered '+q);
      if(h.planets.length===0)issues.push('empty orbit');
    }
    if(label.startsWith('local')){
      const f=chartRenderer.rendered(),rect=$('#scene').getBoundingClientRect();
      const c=f.points.find(v=>v.id==='sun');
      if(!c)issues.push('Sun absent');
      else{
        const x=c.x+rect.left,y=c.y+rect.top;const point={left:x-8,right:x+8,top:y-8,bottom:y+8};
        for(const q of ['#coordinateTools','#sunTools','#sunBearing','#scaleBox','#mapList','#systemName','#factsLine','#studyPanel'])if(visible($(q))&&hit(point,$(q).getBoundingClientRect()))issues.push('Sun covered '+q);
      }
    }
  }
  return {width:innerWidth,height:innerHeight,label,issues};
 },label);
 result.views.push(r);if(r.issues.length)result.issues.push(r);
};
run(async b=>{
 result.views=[];result.issues=[];
 const {p,settle,capture}=await open(b);
 const click=async s=>{await p.evaluate(q=>document.querySelector(q).click(),s);await settle()};
 const sizes=async(label)=>{
  for(const [width,height]of views){
    await p.setViewportSize({width,height});await settle();await measure(p,label);
    if((width===320||width===1280||width===844)&&(!label.includes('study')||width!==844))await capture(label+'-'+width+'x'+height,width<=820);
  }
  mark(label);record();
 };
 await click('#voyageNews');await click('[data-visit=v-c56]');await click('#vxWater');
 await sizes('teegarden');
 await p.evaluate(()=>testAtlas.locateOrbit('v-c56','c'));await settle();await sizes('teegarden-picked');
 await click('#researchToggle');await sizes('teegarden-study-picked');
 await click('#studyClose');await click('#vxLook');await sizes('local');
 await click('#researchToggle');await sizes('local-study');
 await click('#studyClose');await click('#ncFinder');await sizes('local-list');
 await click('#vxReturn');await click('#voyageNews');await click('[data-visit=v-c203]');
 await p.evaluate(()=>testAtlas.locateOrbit('v-c203','g'));await settle();await sizes('hd-picked');
 await click('#researchToggle');await click('.vxCompareBlock summary');await sizes('hd-study-picked');
 await click('#studyClose');await click('#vxLook');await sizes('local-hd');
 await click('#ncFinder');await click('#ncFast [data-host=trappist1]');await sizes('core-trappist');
 await click('#vxLook');await sizes('local-external');
 await click('#ncFinder');await click('#ncFast [data-host=alphaA]');await sizes('core-binary');
 await click('#backMap');await click('#ncFinder');await click('#ncFast [data-host=proxima]');await sizes('core-proxima');
 await p.close();
 console.log(result.issues.slice(0,3));
 assert.equal(result.issues.length,0);
});
