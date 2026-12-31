'use strict';
// Coordinates follow the neighbourhood: X = RA 0, Y = north, Z = RA 90.
// Only the flight uses the map's display radius. At the Sun a star is a ray.
window.AtlasSunView=(()=>{
  const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
  const blend=(a,b,t)=>a+(b-a)*t;
  const deg=Math.PI/180,tau=2*Math.PI,extent=104;
  const smooth=x=>x*x*(3-2*x);
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  const bearing=(a,b,t)=>a+wrap(b-a)*t;
  const pose=(ra,dec)=>({azimuth:wrap(-Math.PI/2-ra),tilt:-dec});
  const direction=v=>({ra:(((-Math.PI/2-v.azimuth)%tau)+tau)%tau,dec:-v.tilt});
  const fov=zoom=>2*Math.atan(Math.tan(extent*deg*.5)/zoom)/deg;

  function frame({view,roll,cx,cy,width,height,unit,progress,zoom}){
    const t=progress,range=5*(1-t)**3;
    const longSide=Math.max(width,height);
    const focal=longSide*.5*zoom/Math.tan(extent*deg*.5);
    const lens=range*unit+t*focal;
    const sa=Math.sin(view.azimuth),ca=Math.cos(view.azimuth),st=Math.sin(view.tilt),ct=Math.cos(view.tilt);
    const sr=Math.sin(roll),cr=Math.cos(roll);
    function point(x,y,z){
      const along=sa*x+ca*z,across=ca*x-sa*z;
      const depth=along*ct+y*st,front=range-depth;
      if(!(front>1e-8))return null;
      const down=along*st-y*ct;
      const scale=lens/front;
      return {x:cx+(across*cr-down*sr)*scale,y:cy+(across*sr+down*cr)*scale,depth,
        perspective:blend(clamp(range/front,.72,1.48),1,t)};
    }
    return {cx,cy,view,roll,range,point,focal,progress:t,zoom,fov:fov(zoom),direction:direction(view)};
  }

  function create(){
    let active=false,phase=0,look={azimuth:0,tilt:0},aim=null,mag=1,target=1,grid=false;
    const max=4;
    const current=()=>({azimuth:look.azimuth,tilt:look.tilt});
    const turn=point=>{
      if(!active||!point||!(point.pc>0))return false;
      aim=pose(point.ra,point.dec);target=1;
      return true;
    };
    function clear(){
      active=false;phase=0;mag=target=1;aim=null;grid=false;
    }
    function enter(camera,point){
      if(phase===0){
        look={azimuth:camera.azimuth,tilt:camera.tilt};
        mag=target=1;aim=null;
      }
      active=true;
      turn(point);
    }
    function leave(){active=false;aim=null;target=1;}
    function step(dt,reduced){
      const d=reduced?1:Math.min(60,Math.max(0,dt))/660;
      phase=clamp(phase+(active?d:-d),0,1);
      if(!phase&&!active){mag=target=1;return;}
      const ease=reduced?1:1-Math.exp(-dt/112);
      if(aim){
        const yaw=wrap(aim.azimuth-look.azimuth),pitch=aim.tilt-look.tilt;
        if(reduced||Math.hypot(yaw,pitch)<.0003){look=aim;aim=null;}
        else {look.azimuth=wrap(look.azimuth+yaw*ease);look.tilt+=pitch*ease;}
      }
      mag=Math.exp(blend(Math.log(mag),Math.log(target),ease));
      if(Math.abs(mag-target)<.001)mag=target;
    }
    function spin(dx,dy){
      aim=null;
      // A sky drag carries the stars with the pointer, matching the map at entry.
      look.azimuth=wrap(look.azimuth+dx);
      look.tilt=clamp(look.tilt-dy,-Math.PI/2,Math.PI/2);
    }
    function magnify(factor){
      if(factor>1&&phase<1)return;
      target=clamp(target*factor,1,max);
    }
    function snapshot(camera){
      const t=smooth(phase);
      return {azimuth:bearing(camera.azimuth,look.azimuth,t),tilt:blend(camera.tilt,look.tilt,t)};
    }
    return {enter,leave,clear,step,turn,spin,magnify,snapshot,
      home:camera=>{aim={azimuth:camera.azimuth,tilt:camera.tilt};target=1;},
      toggleGrid:()=>{grid=!grid;},
      get grid(){return grid;},get active(){return active;},get progress(){return smooth(phase);},
      get moving(){return (active?phase<1:phase>0)||!!aim||mag!==target;},
      get mag(){return mag;},get wide(){return target<=1.000001;},
      get maxed(){return target>=max;},get look(){return current();}};
  }
  return {frame,create,direction,pose,fov,wrap,deg,extent};
})();

// Optional equatorial graticule. Sample only directions in the forward hemisphere.
window.AtlasSunView.graticule=function(c,lens,w,h){
  const rad=Math.PI/180;
  function line(sweep,low,high,fixed){
    let prev=false;
    c.beginPath();
    for(let i=low;i<=high;i++){
      const ra=(sweep?i:fixed)*rad,dec=(sweep?fixed:i)*rad;
      const p=lens.point(Math.cos(ra)*Math.cos(dec),Math.sin(dec),Math.sin(ra)*Math.cos(dec));
      if(!p||p.x<-.5*w||p.y<-.5*h||p.x>1.5*w||p.y>1.5*h){prev=false;continue;}
      if(prev)c.lineTo(p.x,p.y);else c.moveTo(p.x,p.y);
      prev=true;
    }
    c.strokeStyle=sweep&&!fixed?'#efc6877a':'#93bfdf38';c.lineWidth= .85;c.stroke();
  }
  c.save();
  for(let d=-60;d<=60;d+=30)line(true,0,360,d);
  for(let a=0;a<360;a+=30)line(false,-90,90,a);
  c.restore();
};
