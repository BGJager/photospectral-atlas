'use strict';
// The orbital field can span fractions of an AU to 100 AU. Dimensionless
// display radii and a field-dependent cap keep the inner orbits reachable.
window.atlasMotion = (() => {
  function zoomLimit(state,scale) {
    if (state.map) return 2.6;
    if (state.aligned || state.host==='alphaA' || state.host==='alphaB') return 3.35;
    const selected=state.sceneBodies.find(body=>body.id===state.picked);
    const radius=selected ? scale.bodyRadius(selected) : scale.central;
    const ring=(selected || state.parent)?.id==='saturn';
    const solar=state.host==='sun' && !state.parent;
    const fieldLimit=solar && state.linear ? 6*scale.limit : state.physical ? 72 : 16;
    // Keep the lock point in view even when the model has no measured radius.
    const bodyLimit=radius>0 ? (ring ? .12 : .26)/radius : fieldLimit;
    return Math.max(1.6,Math.min(fieldLimit,bodyLimit));
  }

  // Continue the same wheel gesture beyond the orbital view. A very small
  // disc gets more travel than a resolved star without requiring hundreds
  // of wheel steps to bridge the AU-to-km scale difference.
  function approachSpan(state,scale,limit) {
    const selected=state.sceneBodies.find(body=>body.id===state.picked);
    const radius=selected ? scale.bodyRadius(selected) : scale.central;
    const apparent=Math.max(1e-6,limit*radius);
    return Math.min(2.45,.86+.23*Math.max(0,Math.log(.45/apparent)));
  }

  // A short, capped tail follows a one-pointer drag. Integrate the exact
  // exponential so total travel does not depend on the display refresh rate.
  function createInertia() {
    let vx=0, vy=0, last=0, moving=false;
    function stop() {
      vx=vy=last=0;
      moving=false;
    }
    function sample(dx,dy,time,previousTime) {
      const dt=Math.max(4,time-previousTime);
      const mix=1-Math.exp(-dt/26);
      vx+=(dx/dt-vx)*mix;
      vy+=(dy/dt-vy)*mix;
      last=time;
    }
    function release(time) {
      const pause=Math.max(0,time-last);
      const speed=Math.hypot(vx,vy);
      if (pause>82 || speed<.045) return stop();
      const gain=Math.min(.34,.32/speed)*Math.exp(-pause/44);
      vx*=gain;
      vy*=gain;
      last=time;
      moving=true;
    }
    function advance(time,rotate) {
      if (!moving) return;
      const elapsed=Math.max(0,time-last);
      if (elapsed>180) return stop();
      const decayTime=105;
      const decay=Math.exp(-elapsed/decayTime);
      const travel=decayTime*(1-decay);
      rotate(vx*travel,vy*travel);
      vx*=decay;
      vy*=decay;
      last=time;
      if (Math.hypot(vx,vy)<.009) stop();
    }
    return {stop,sample,release,advance,get moving(){return moving;}};
  }
  return {zoomLimit,approachSpan,createInertia};
})();
