'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const [entry,out,images]=process.argv.slice(2);
const channel=process.env.ATLAS_CHANNEL||'chrome';
const url=pathToFileURL(path.resolve(entry)).href;
const result={channel,status:'RUNNING',requests:[],errors:[],checks:[]};
const mark=s=>{result.checks.push(s);console.log('OK',s)};
const record=()=>fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(result,null,2)+'\n');
const want=images==='save';
const open=async(b,width=1320,height=820,touch=false,reduce=true)=>{
 const p=await b.newPage({offline:true,locale:'zh-CN',viewport:{width,height},hasTouch:touch,reducedMotion:reduce?'reduce':'no-preference',serviceWorkers:'block',acceptDownloads:true});
 p.setDefaultTimeout(9500);
 p.on('request',r=>{if(/^https?:/i.test(r.url()))result.requests.push(r.url().split('?')[0])});
 p.on('requestfailed',r=>{const m=r.url().split('/').at(-1);result.errors.push(m.slice(0,160))});
 p.on('pageerror',e=>{if(result.errors.length<10)result.errors.push(String(e.stack).slice(0,520))});
 p.on('console',m=>{if(m.type()==='error'&&result.errors.length<10)result.errors.push(m.text().slice(0,180))});
 // Keep probes in the test context only, never in offline or dist.
 await p.addInitScript(()=>{
  for(const [name,prop]of [['createScene','cameraAPI'],['createNeighbourRenderer','chartRenderer'],['createAtlas','testAtlas']]){
   Object.defineProperty(window,name,{configurable:true,set(fn){Object.defineProperty(window,name,{value:function(...args){
    const v=fn.apply(this,args);window[prop]=v;if(prop==='cameraAPI')window.probe=args[0];return v;
   },configurable:true,writable:true})}});
  }
  window.renderPair=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
 });
 await p.goto(url);await p.waitForFunction(()=>window.testAtlas&&window.probe&&document.querySelector('#systemName').textContent);
 const settle=()=>p.evaluate(()=>window.renderPair());
 const click=async q=>{if(touch)await p.tap(q);else await p.click(q);await settle()};
 const visible=s=>p.locator(s).isVisible();
 const text=s=>p.locator(s).first().innerText();
 const capture=async(file,full=false)=>{if(want){await p.mouse.move(0,0);await settle();await p.screenshot({path:path.join(out,file+'.png'),fullPage:full})}};
 const search=async t=>{
   if(!await visible('#ncSearch'))await click('#ncFinder');
   await p.fill('#ncSearch',t);await p.press('#ncSearch','Enter');await settle();
 };
 const download=async s=>{
   const [dl]=await Promise.all([p.waitForEvent('download'),click(s)]);
   const b=fs.readFileSync(await dl.path(),'utf8').replace(/^\uFEFF/,'').trim().split(/\r?\n/);
   const cells=line=>{
     const parsed=[];let field='',quoted=false;
     for(let j=0;j<line.length;j++){
       const c=line[j];
       if(c==='"'){
         if(quoted&&line[j+1]==='"'){field+='"';j++}else quoted=!quoted;
       }else if(c===','&&!quoted){parsed.push(field);field='';}
       else field+=c;
     }
     assert(!quoted);parsed.push(field);return parsed;
   };
   if(want)fs.writeFileSync(path.join(out,Date.now()+'-'+path.basename(dl.suggestedFilename())),b.join('\r\n'));
   const labels=cells(b.shift());
   return b.map(r=>{const fields=cells(r);assert.equal(fields.length,labels.length);return Object.fromEntries(fields.map((v,i)=>[labels[i],v]));});
 };
 await settle();return {p,text,click,search,visible,settle,capture,download};
};
async function run(f){
 fs.mkdirSync(out);
 let b;try{
  b=await chromium.launch({channel,headless:true,args:['--disable-background-networking','--disable-sync']});
  result.browser=b.version();
  await f(b);
  assert.deepEqual(result.requests,[]);assert.deepEqual(result.errors,[]);
  result.status='PASS';console.log('PASS',channel,result.checks.length);
 }catch(e){result.status='FAIL';result.failure=e.stack.slice(0,1200);console.error(result.failure);process.exitCode=1;}
 finally{record();await b?.close();}
}
module.exports={fs,path,assert,mark,record,result,open,run,out,want};
