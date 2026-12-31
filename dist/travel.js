'use strict';
// Session-only tour of real catalogue IDs. The deck contains systems, never individual rows.
window.AtlasTravel=(()=>{
  function stops(index,mode){
    if(!['orbits','map'].includes(mode))throw new Error('Unknown travel scope');
    const result=[];
    for(const s of index.systems.values()){
      const members=index.getMembers(s).filter(o=>mode==='map'||index.destination(o));
      if(members.length)result.push({sid:s.id,members});
    }
    return result;
  }
  function deck(choices,random=Math.random){
    let left=[];
    const take=items=>items[Math.floor(random()*items.length)];
    return {next(current){
      let available=left.filter(s=>s.sid!==current);
      if(!available.length){
        left=choices.slice();
        available=left.filter(s=>s.sid!==current);
      }
      if(!available.length)return null;
      const stop=take(available);
      left.splice(left.indexOf(stop),1);
      return take(stop.members);
    }};
  }
  return {stops,deck};
})();

// The map and orbit controller own the actual scene changes. No synthetic orbits.
window.createTravel=function({index,here,goScene,goMap,onMenu}){
  const $=id=>document.getElementById(id);
  const panel=$('tripOptions'),main=$('tripGo'),toggle=$('tripMenu');
  const buttons=[...panel.querySelectorAll('[data-trip]')];
  const modes={orbits:'轨道场景',map:'整张星图'};
  const pools=Object.fromEntries(Object.keys(modes).map(mode=>[mode,window.AtlasTravel.stops(index,mode)]));
  const decks={};
  const history=[];
  let mode='orbits',last=null,position=0;
  function close(focus=false){
    panel.hidden=true;toggle.setAttribute('aria-expanded','false');
    if(focus)toggle.focus({preventScroll:true});
  }
  function sync(){
    const current=here(),active=history.length>0;
    const visible=current.map||active&&!current.local;
    $('tripControls').hidden=!visible;
    if(!visible)close();
    const sc=modes[mode];
    main.querySelector('span').textContent=active?'下一站':mode==='orbits'?'随机旅行':'星图漫游';
    main.title=(active?'下一站':'随机旅行')+' · '+sc;
    main.setAttribute('aria-label',main.title);
    toggle.title='旅行范围 · '+sc;
    toggle.setAttribute('aria-label',toggle.title);
    $('tripCount').textContent=active?'已到 '+position+' 站':'';
    buttons.forEach(b=>b.setAttribute('aria-pressed',String(mode===b.dataset.trip)));
    $('tripHistory').hidden=!active;
    $('tripPrev').disabled=history.length<2;
    $('tripLocal').hidden=!active||!current.map;
    $('tripLocalPrev').disabled=history.length<2;
    $('tripLocalNext').textContent=mode==='orbits'?'下一站 · 轨道':'下一站';
    $('tripInfo').textContent=mode==='map'?'按系统随机停靠并打开资料。范围含全部目录，不受筛选限制。':'从 62 个系统中逐轮抽取。多星系统再选一个可进入的分量。方向和初相位为示意。';
  }
  function arrive(stop){
    close();last=stop;
    if(stop.mode==='orbits')goScene(index.destination(stop.o));
    else goMap(stop.o);
    sync();
    const group=index.systems.get(stop.o.sid);
    const label=stop.mode==='orbits'?stop.o.display:index.groupName(group);
    $('tripStatus').textContent='第 '+position+' 站，'+label+'，'+modes[stop.mode]+'。'+
      (index.candidates(stop.o)?'候选，当前仅有目录资料。':'');
    if(stop.mode==='orbits')main.focus({preventScroll:true});
  }
  function next(){
    const current=here();
    const deck=decks[mode]??(decks[mode]=window.AtlasTravel.deck(pools[mode]));
    const skip=current.sid||last?.o.sid;
    let o=deck.next(skip);
    if(!o)return;
    const stop={o,mode};
    history.push(stop);
    if(history.length>356)history.shift();
    position++;
    arrive(stop);
  }
  main.onclick=next;
  $('tripLocalNext').onclick=next;
  $('tripLocalPrev').onclick=()=>$('tripPrev').click();
  $('tripLocalEnd').onclick=()=>{$('tripEnd').click();$('ncHide').focus({preventScroll:true});};
  $('tripPrev').onclick=()=>{
    if(history.length<2)return;
    history.pop();position--;
    const prev=history.at(-1);mode=prev.mode;arrive(prev);
  };
  $('tripEnd').onclick=()=>{
    history.length=0;position=0;last=null;
    for(const k of Object.keys(decks))delete decks[k];
    close();sync();$('tripStatus').textContent='旅行已结束，保留当前位置。';
    (here().map?main:$('backMap')).focus({preventScroll:true});
  };
  for(const b of buttons)b.onclick=()=>{
    mode=b.dataset.trip;sync();close();main.focus({preventScroll:true});
    $('tripStatus').textContent='下次旅行的范围，'+modes[mode];
  };
  toggle.onclick=()=>{
    if(!panel.hidden){close(true);return;}
    onMenu();sync();panel.hidden=false;toggle.setAttribute('aria-expanded','true');
    buttons.find(b=>b.dataset.trip===mode).focus({preventScroll:true});
  };
  document.addEventListener('pointerdown',e=>{
    if(!panel.hidden&&!panel.contains(e.target)&&!toggle.contains(e.target))close();
  },true);
  document.addEventListener('focusin',e=>{
    if(!panel.hidden&&!panel.contains(e.target)&&!toggle.contains(e.target))close();
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!panel.hidden){
      e.preventDefault();e.stopImmediatePropagation();close(true);
    }
  },true);
  return {sync,close};
};
