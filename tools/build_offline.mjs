// Run from any directory with Node 20+. The site also works from file://
// when image data read back by canvas comes from the page's own data URLs.
import {readFileSync,writeFileSync,cpSync,mkdirSync,readdirSync} from 'node:fs';
import {resolve,join,extname,basename} from 'node:path';
import {fileURLToPath} from 'node:url';

const src=fileURLToPath(new URL('../dist/',import.meta.url));
const destination=resolve(process.argv[2] || 'offline');
const textures={};
for (const file of readdirSync(join(src,'materials')).sort()) {
  const ext=extname(file);
  const format={'.jpg':'jpeg','.png':'png','.webp':'webp'}[ext];
  if (!format) continue;
  const bytes=readFileSync(join(src,'materials',file));
  textures[basename(file,ext)]='data:image/'+format+';base64,'+bytes.toString('base64');
}
for (const id of 'cdefgh') {
  if (!textures['trappist1-'+id]) throw Error('Build the TRAPPIST-1 c–h textures first. See README.');
}
const entry=readFileSync(join(src,'index.html'),'utf8');
const start='<script defer src="profiles.js">';
if (!entry.includes(start)) throw Error('Missing scripts in index.html');
mkdirSync(destination); // Only write to a new directory.
for (const name of readdirSync(src)) {
  if (name==='index.html' || name==='materials') continue;
  cpSync(join(src,name),join(destination,name),{recursive:true,errorOnExist:true,force:false});
}
writeFileSync(join(destination,'offline.js'),'window.ATLAS_MAPS='+JSON.stringify(textures)+';\n',{flag:'wx'});
writeFileSync(join(destination,'index.html'),entry.replace(start,
  '<script defer src="offline.js"></script>\n  '+start),{flag:'wx'});
console.log('Offline entry:',join(destination,'index.html'),Object.keys(textures).length,'textures');
