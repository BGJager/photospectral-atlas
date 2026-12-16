// Decorative stars over the same Milky Way as the orbital view. The fine
// rings around the interactive disc are guides, not stellar measurements.
(() => {
  'use strict';
  const field=document.getElementById('field');
  const orbits=document.getElementById('orbits');
  const tau=Math.PI*2;
  function layer(canvas) {
    const {width:w,height:h}=canvas.getBoundingClientRect();
    const dpr=Math.min(2,window.devicePixelRatio||1);
    canvas.width=Math.round(w*dpr);
    canvas.height=Math.round(h*dpr);
    const ctx=canvas.getContext('2d');
    ctx.scale(dpr,dpr);
    return {ctx,w,h};
  }
  function sky() {
    if (!field.offsetWidth) return;
    const {ctx,w,h}=layer(field);
    let seed=1947;
    const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    for(let i=0;i<w*h/440;i++){
      const x=rand()*w,y=rand()*h,p=rand()**7;
      ctx.globalAlpha=.2+rand()*.4+p*.32;
      ctx.fillStyle=rand()>.73?'#ffe3b8':'#dae9ff';
      ctx.beginPath();
      ctx.arc(x,y,.28+p*.72,0,tau);
      ctx.fill();
      if(p>.87) {
        ctx.globalAlpha=.12;
        ctx.beginPath();
        ctx.arc(x,y,2.3,0,tau);
        ctx.fill();
      }
    }
  }
  function guide() {
    if (!orbits.offsetWidth) return;
    const {ctx,w,h}=layer(orbits);
    const size=document.getElementById('magnify').offsetWidth;
    ctx.translate(w/2,h/2);
    ctx.lineWidth=.8;
    const radius=size*.405;
    ctx.strokeStyle='#f9dcb439';
    ctx.beginPath();
    ctx.arc(0,0,radius,0,tau);
    ctx.stroke();
    for(let i=0;i<120;i++){
      const major=i%10===0;
      const cardinal=i%30===0;
      ctx.strokeStyle=cardinal?'#f4d1a9ba':major?'#f0d6b666':'#fae6d03b';
      ctx.beginPath();
      ctx.moveTo(radius+3,0);
      ctx.lineTo(radius+(cardinal?13:major?9:5),0);
      ctx.stroke();
      ctx.rotate(tau/120);
    }
    ctx.rotate(-.255);
    for (const [a,b,alpha] of [[.76,.226,.25],[.89,.287,.13]]) {
      ctx.beginPath();
      ctx.ellipse(0,0,a*size,b*size,0,0,tau);
      ctx.strokeStyle='rgba(239,214,183,'+alpha+')';
      ctx.stroke();
    }
  }
  new ResizeObserver(sky).observe(field);
  new ResizeObserver(guide).observe(orbits);
})();
