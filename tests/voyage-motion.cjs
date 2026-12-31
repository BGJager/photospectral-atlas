'use strict';
const {run,open,mark,result,assert}=require('./voyage-test-kit.cjs');
run(async b=>{
  const {p,click,search,settle,visible,text}=await open(b,1380,820,false,false);
  const wait=ms=>p.waitForTimeout(ms);
  const target=async(id,eps=1.5)=>{
    await p.waitForFunction(([id,eps])=>{
      const c=document.getElementById('scene'), f=chartRenderer.rendered(), s=f.points.find(k=>k.id===id);
      return s&&!f.moving&&Math.hypot(s.x-c.clientWidth/2,s.y-c.clientHeight/2)<eps;
    },[id,eps]);
  };
  const at=async ()=>p.evaluate(()=>({here:probe.state.near.observer()?.here.id,look:cameraAPI.atSun(),host:probe.state.host,map:probe.state.map,playing:probe.state.playing,days:probe.state.days,cam:cameraAPI.angles()}));
  await click('#voyageNews');await click('[data-visit=v-c91]');await wait(470);
  await click('#vxWater');await click('#planetStrip [data-id=c]');await wait(455);await click('#follow');await click('#run');
  const start=await at();await wait(340);const mid=await at();assert(start.playing&&mid.days>start.days);
  await click('#run');await wait(450);const stop=await at();
  await p.evaluate(()=>{let q=document.querySelector('#scrub');q.value=+q.min+.6*(q.max-q.min);q.dispatchEvent(new Event('input',{bubbles:true}));});
  await wait(140);assert.notEqual((await at()).days,stop.days);await click('#rewind');assert.equal((await at()).days,0);
  await click('#align');assert(await visible('#lineLegend'));assert(!await visible('#vxOrbitNote'));await click('#align');
  await click('#scaleMode');assert.equal(await p.locator('.scaleChoices button').count(),2);await click('.scaleChoices button:nth-child(2)');
  await click('#bodyPortrait');await wait(660);assert(await visible('#bodyPanel'));
  await click('#exitPortrait');await wait(600);
  mark('Original controls retain playback, follow, scrub, reset, alignment, linear scale and portrait');
  await click('#vxLook');await target('sun');
  const c=await p.locator('#scene').boundingBox();
  const x=c.x+c.width/2,y=c.y+c.height/2;
  const initial=await text('#vxScope');
  await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+224,y+38,{steps:12});await p.mouse.up();await wait(650);
  assert.notEqual(await text('#vxScope'),initial);
  await p.locator('#scene').press('0');await target('sun');
  await click('#nearer');await wait(750);assert.notEqual(await text('#zoomReadout'),'104°');
  await p.mouse.move(x+50,y+32);
  for(let i=0;i<12&&await p.locator('#universe').evaluate(e=>e.classList.contains('remoteSky'));i++){await p.mouse.wheel(0,220);await wait(120);}
  await wait(790);assert((await at()).map&&!(await at()).look);
  await click('#backMap');assert.equal((await at()).host,'v-c91');assert(!await visible('#ncFinder'));
  mark('Actual drag and inertial pan, sun lock, zoom, wheel exit and explicit orbit entry');
  await click('#backMap');await search('HD 260655');await click('#ncSheet .ncLook');await target('sun');
  assert.equal((await at()).here,'c539');
  const n=await text('#vxScope');assert(n.includes('19.')||n.includes('20.'));
  await click('#sunBearings button:nth-of-type(2)');
  await target(await p.getAttribute('#sunBearings button:nth-of-type(2)','data-sight'));
  await click('#ncFinder');await search('TRAPPIST-1');await click('.ncLook');await target('sun');
  assert.equal((await at()).here,'trappist1');assert.match(await text('#vxScope'),/区外参照.*20.00 pc/);
  await click('#researchToggle');await target('sun');await click('#studyClose');await target('sun');
  await p.evaluate(()=>{
    const v=probe.state.near.observer().home,turn=probe.state.near.sightline;
    probe.state.near.sightline=()=>({ra:v.ra+Math.PI,dec:-v.dec,pc:v.pc});
    cameraAPI.turnTo('sun');probe.state.near.sightline=turn;
  });
  await p.waitForFunction(()=>document.querySelector('.vxCompass.vxAway')&&document.getElementById('vxScope').textContent.includes('范围外'));
  await click('#sunBearings [data-sight=sun]');await target('sun');
  assert.equal(await p.locator('.vxAway').count(),0);
  mark('Reverse line of sight from the external reference misses 10 pc sphere, solar pointer recovers the centre');
  await click('#farther');await wait(950);assert(!(await at()).look);
  await click('#ncFinder');assert.equal(await p.inputValue('#ncSearch'),'HD 260655');
  await click('#ncClear');await search('GJ 725');assert.equal(await p.locator('.ncMember').count(),2);
  for(const id of ['c33','c34']){
    await click('[data-member='+id+']');await click('#ncSheet > .ncGo');await wait(500);
    assert.equal((await at()).host,'v-'+id);
    await click('#backMap');await search('GJ 725');
  }
  mark('Near-edge star, outside reference, variable dock width, restored filter and both planet hosts of GJ 725');
  await click('#ncClear');await search('蒂加登星');
  await click('.ncLook');await click('#vxReturn');await wait(760);
  assert.equal((await at()).host,'v-c56');assert(!(await at()).map&&!await visible('#sunTools'));
  await click('#vxLook');await click('#backMap');await wait(870);
  assert((await at()).map&&!await visible('#vxScope'));
  await click('#ncFinder');await click('#ncClear');await click('#ncHide');await click('#fromSun');await wait(1300);
  assert((await at()).look&&!(await at()).here);assert(await visible('#toSolarSystem'));assert(!await visible('#vxScope'));
  await click('#toSolarSystem');await wait(570);assert.equal((await at()).host,'sun');
  mark('Cancelled flight, local to solar camera, no residual per-observer layer');
  result.coverage=[initial,n];await p.close();
});
