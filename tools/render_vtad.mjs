// Render unlit equidistant cylindrical planet materials from NASA VTAD and NASA/JPL-Caltech
// public 3D models listed in sources.json. Preserve the original PNG if the
// model already uses a single cylindrical map. Longitude zero is an arbitrary
// display orientation. These visual textures do not measure reflectance.
//
// Usage: node render_vtad.mjs path/to/glbs path/to/output
// Use the URLs and SHA-256 values in sources.json, and name each GLB after its
// key, e.g. earth.glb. Dependencies: Node.js and FFmpeg with libwebp.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

const sources = JSON.parse(readFileSync(new URL('./sources.json', import.meta.url)));
const [folder, output] = process.argv.slice(2);
if (!folder || !output) throw Error('Supply the source and output directories.');
mkdirSync(output, {recursive:true});

const tau = 2*Math.PI;
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross = (a,b) => [
  a[1]*b[2]-a[2]*b[1],
  a[2]*b[0]-a[0]*b[2],
  a[0]*b[1]-a[1]*b[0]
];

function readGlb(path, expected) {
  const bytes = readFileSync(path);
  if (createHash('sha256').update(bytes).digest('hex')!==expected) throw Error('Unexpected GLB '+path);
  const end = 20 + bytes.readUInt32LE(12);
  const model = JSON.parse(bytes.subarray(20,end).toString());
  function stream(viewIndex) {
    const view = model.bufferViews[viewIndex];
    const start = end+8+(view.byteOffset||0);
    return bytes.subarray(start,start+view.byteLength);
  }
  function array(index, type) {
    const descriptor = model.accessors[index];
    const raw = stream(descriptor.bufferView);
    // These exact release models store non-interleaved arrays at offset 0.
    if (descriptor.byteOffset || model.bufferViews[descriptor.bufferView].byteStride) throw Error('Layout');
    return new type(raw.buffer,raw.byteOffset,raw.byteLength/type.BYTES_PER_ELEMENT);
  }
  // The body is the first mesh in these files. Saturn's rings have
  // separate geometry and are illuminated in the application.
  const primitive = model.meshes[0].primitives[0];
  const mat = model.materials[primitive.material].pbrMetallicRoughness;
  const image = model.images[model.textures[mat.baseColorTexture.index].source];
  if (image.mimeType!=='image/png') throw Error('Expected embedded PNG');
  return {
    colour:stream(image.bufferView),
    position:array(primitive.attributes.POSITION,Float32Array),
    uv:array(primitive.attributes.TEXCOORD_0,Float32Array),
    indices:array(primitive.indices,Uint16Array)
  };
}

function codec(input,args) {
  return execFileSync('ffmpeg',['-v','error','-nostdin',...args,'pipe:1'],{input,maxBuffer:64*1024*1024});
}

function render({colour,position,uv,indices}, width=2048) {
  const height=width/2;
  const tw=colour.readUInt32BE(16), th=colour.readUInt32BE(20);
  const rgb=codec(colour,['-i','pipe:0','-pix_fmt','rgb24','-f','rawvideo']);
  const surface=Buffer.alloc(width*height*3);
  const hit=new Uint8Array(width*height);
  // Normalise the ellipsoid's three semiaxes so the renderer can apply the
  // axial flattening independently of the colour lookup.
  const axes=[0,0,0];
  for (let i=0;i<position.length;i++) axes[i%3]=Math.max(axes[i%3],Math.abs(position[i]));
  const vertices=Array.from({length:position.length/3},(_,i)=>
    axes.map((scale,k)=>position[3*i+k]/scale));
  const longitude=Array.from({length:width},(_,i)=>tau*((i+.5)/width-.5));
  const sx=longitude.map(Math.sin), sz=longitude.map(Math.cos);
  for (let face=0;face<indices.length;face+=3) {
    const ia=indices[face], ib=indices[face+1], ic=indices[face+2];
    const a=vertices[ia], b=vertices[ib], c=vertices[ic];
    const bc=cross(b,c), ca=cross(c,a), ab=cross(a,b);
    const det=dot(a,bc);
    if (Math.abs(det)<1e-10) continue;
    // Only cast rays through the spherical cap enclosing this triangle.
    const sum=a.map((v,k)=>v+b[k]+c[k]);
    const center=sum.map(v=>v/Math.hypot(...sum));
    const minCos=Math.min(...[a,b,c].map(v=>dot(center,v)/Math.hypot(...v)))-1e-8;
    const radius=Math.acos(minCos), lat=Math.asin(center[1]);
    const column=width*(.5+Math.atan2(center[0],center[2])/tau)-.5;
    const top=Math.max(0,Math.floor(height*(.5-(lat+radius)/Math.PI)-.5));
    const bottom=Math.min(height-1,Math.ceil(height*(.5-(lat-radius)/Math.PI)-.5));
    for (let row=top;row<=bottom;row++) {
      const angle=Math.PI*(.5-(row+.5)/height);
      const y=Math.sin(angle), r=Math.cos(angle);
      const limit=(minCos-center[1]*y)/(r*Math.cos(lat));
      const half=width*Math.acos(Math.max(-1,Math.min(1,limit)))/tau;
      for (let i=Math.floor(column-half);i<=column+half+1;i++) {
        const x=(i+width)%width;
        const target=row*width+x;
        if (hit[target]) continue;
        const ray=[sx[x]*r,y,sz[x]*r];
        // Solve [a b c] q = ray, then normalise q to obtain barycentric
        // coordinates of the intersection on the actual model triangle.
        const qa=dot(ray,bc)/det;
        const qb=dot(ray,ca)/det;
        const qc=dot(ray,ab)/det;
        if (Math.min(qa,qb,qc)<-1e-6) continue;
        const total=qa+qb+qc;
        const u=(qa*uv[2*ia]+qb*uv[2*ib]+qc*uv[2*ic])/total;
        const v=(qa*uv[2*ia+1]+qb*uv[2*ib+1]+qc*uv[2*ic+1])/total;
        const tx=Math.max(0,Math.min(tw-1,u*tw-.5));
        const ty=Math.max(0,Math.min(th-1,v*th-.5));
        const ix=Math.floor(tx), iy=Math.floor(ty);
        const dx=tx-ix, dy=ty-iy;
        const ax=(iy*tw+ix)*3, bx=(iy*tw+Math.min(ix+1,tw-1))*3;
        const step=iy===th-1?0:tw*3;
        for (let k=0;k<3;k++) {
          const lo=rgb[ax+k]*(1-dx)+rgb[bx+k]*dx;
          const hi=rgb[ax+k+step]*(1-dx)+rgb[bx+k+step]*dx;
          surface[target*3+k]=Math.round(lo*(1-dy)+hi*dy);
        }
        hit[target]=1;
      }
    }
  }
  const missing=hit.length-hit.reduce((a,b)=>a+b,0);
  if (missing) throw Error('Uncovered rays: '+missing);
  return codec(surface,['-f','rawvideo','-pix_fmt','rgb24','-s',width+'x'+height,
    '-i','pipe:0','-frames:v','1','-c:v','libwebp','-quality','95','-f','webp']);
}

for (const [name,source] of Object.entries(sources)) {
  const asset=readGlb(join(folder,name+'.glb'),source.sha256);
  const cylindrical=source.layout==='cylindrical';
  const file=name+(cylindrical?'.png':'.webp');
  const material=cylindrical ? asset.colour : render(asset,source.width);
  writeFileSync(join(output,file),material);
  console.log(file,material.length,createHash('sha256').update(material).digest('hex'));
}
