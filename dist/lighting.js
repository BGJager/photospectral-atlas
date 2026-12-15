// Lighting for the illustrated globes. The contact between day and night
// follows the viewing geometry. Brightness is artistic and has no flux units.
'use strict';
window.createGlobePainter = function createGlobePainter(size) {
  const mask = document.createElement('canvas');
  mask.width = mask.height = size;
  const ctx = mask.getContext('2d');
  const pixels = ctx.createImageData(size,size);
  const nz = new Float32Array(size*size);
  const axis = Float32Array.from({length:size}, (_, i)=>(2*i+1)/size-1);
  for (let row=0;row<size;row++) {
    for (let col=0;col<size;col++) {
      const depth2=1-axis[row]**2-axis[col]**2;
      const i=row*size+col;
      nz[i]=depth2<0 ? -1 : Math.sqrt(depth2);
      pixels.data[i*4]=2;
      pixels.data[i*4+1]=4;
      pixels.data[i*4+2]=9;
    }
  }
  return function paintGlobe(out,image,art,x,y,r,bearing,cosPhase) {
    if (!image.naturalWidth) return;
    const sinPhase=Math.sqrt(Math.max(0,1-cosPhase*cosPhase));
    const lx=sinPhase*Math.cos(bearing);
    const ly=sinPhase*Math.sin(bearing);
    const darkness=size>128 ? .96 : .87;
    for (let row=0;row<size;row++) {
      for (let col=0;col<size;col++) {
        const i=row*size+col;
        if (nz[i]<0) continue;
        const light=axis[col]*lx+axis[row]*ly+nz[i]*cosPhase;
        pixels.data[i*4+3]=255*darkness*(1-Math.sqrt(Math.max(0,light)));
      }
    }
    ctx.putImageData(pixels,0,0);
    const half=r/(art==='saturn' ? .40 : .9);
    out.drawImage(image,x-half,y-half,2*half,2*half);
    out.drawImage(mask,x-r,y-r,2*r,2*r);
    // Keep the illuminated limb readable over a bright orbit or colour band.
    out.save();
    const rim=out.createLinearGradient(x-lx*r,y-ly*r,x+lx*r,y+ly*r);
    rim.addColorStop(0,'#a2bce52a');
    rim.addColorStop(.6,'#fff1cf55');
    rim.addColorStop(1,'#fff6ddd9');
    out.strokeStyle=rim;
    out.lineWidth=Math.max(.7,r*.007);
    out.beginPath();
    out.arc(x,y,r,0,2*Math.PI);
    out.stroke();
    out.restore();
  };
};
