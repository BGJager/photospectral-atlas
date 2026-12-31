'use strict';
// Optional browser check: node tests/preview.cjs path/to/offline/index.html [screenshots]
// Playwright and Chrome must already be available. Never reuse a browser profile.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const {mkdirSync}=require('node:fs');
const file=pathToFileURL(resolve(process.argv[2] || 'offline/index.html')).href;
const screenshots=process.argv[3];
if (screenshots) mkdirSync(screenshots,{recursive:true});

async function run() {
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking']});
  try {
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce',offline:true});
    // Independently rasterize the centreline of the heliocentric paths
    // and check the actual composited satellite layer, including edge-on.
    await page.addInitScript(()=>{
      const original=CanvasRenderingContext2D.prototype.stroke;
      window.inkChecks=[];
      CanvasRenderingContext2D.prototype.stroke=function(path) {
        if (!window.checkInk || this.globalCompositeOperation!=='destination-out' || !path) {
          return original.apply(this,arguments);
        }
        window.checkInk=false;
        const {width:w,height:h}=this.canvas;
        const scratch=document.createElement('canvas');
        scratch.width=w; scratch.height=h;
        const ctx=scratch.getContext('2d');
        ctx.setTransform(this.getTransform());
        ctx.lineWidth=1.2;
        ctx.stroke(path);
        const mask=ctx.getImageData(0,0,w,h).data;
        const count=()=>{
          const rgba=this.getImageData(0,0,w,h).data;
          let visible=0,crossings=0;
          for (let i=3;i<rgba.length;i+=4) {
            if (!rgba[i]) continue;
            visible++;
            if(mask[i]) crossings++;
          }
          return {visible,crossings};
        };
        const before=count();
        original.call(this,path);
        window.inkChecks.push({before,after:count()});
      };
    });
    const errors=[];
    page.on('pageerror',err=>errors.push(err.stack));
    page.on('console',msg=>{
      if (msg.type()==='error' || msg.text().includes('Unable to load globe material')) errors.push(msg.text());
    });
    page.on('requestfailed',request=>errors.push(request.url().slice(0,145)));
    page.setDefaultTimeout(4500);
    const click=selector=>page.locator(selector).click();
    const snap=async name=>{
      await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
      if (screenshots) await page.screenshot({path:resolve(screenshots,name+'.png')});
      assert.deepEqual(errors,[]);
    };
    const visible=selector=>page.locator(selector).isVisible();
    const zoomOut=async n=>{for(let i=0;i<n;i++) await click('#farther');};
    const guides='#skyDirections';
    async function checkGuides(name) {
      await snap(name);
      const ids=await page.locator('#skyDirections button:visible').evaluateAll(buttons=>buttons.map(b=>{
        const rect=b.getBoundingClientRect();
        const hit=document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2);
        return [b.dataset.destination,b.contains(hit) ? 'ok':hit?.id || hit?.className];
      }));
      console.log(name,ids);
      assert.equal(ids.length,6);
      assert.ok(ids.every(a=>a[1]==='ok'));
    }
    console.log('Chrome',browser.version());
    await page.goto(file);
    await page.waitForTimeout(480);
    await snap('overview');
    assert.equal(await visible(guides),false);
    await zoomOut(4);
    await checkGuides('neighbours');
    await click('#skyDirections [data-destination="barnard"]');
    assert.equal(await page.textContent('#systemName'),'巴纳德星');
    await zoomOut(4);
    await checkGuides('barnard');
    await click('#skyDirections [data-destination="alphaA"]');
    await zoomOut(4);
    await checkGuides('alpha');
    await click('#skyDirections [data-destination="sun"]');
    await click('#home');
    await page.evaluate(()=>{window.checkInk=true;});
    await click('#lookDown');
    await snap('overhead');
    await page.evaluate(()=>{window.checkInk=true;});
    await click('#planeAngle');
    await snap('edge');
    await click('#home');
    for (const range of ['inner','outer','planets']) {
      await click('[data-range="'+range+'"]');
      await snap(range);
    }
    await click('#planetStrip [data-id="jupiter"]');
    for (let i=0;i<11;i++) await click('#nearer');
    await snap('moons');
    await page.locator('.marker[aria-label="查看木卫三"]').dblclick();
    await snap('ganymede');
    assert.match(await page.locator('#scene').getAttribute('aria-label'),/木卫三特写/);
    await click('#exitPortrait');
    await click('#home');
    await click('#scaleMode');
    await click('.scaleChoices button:nth-child(2)');
    await click('#planetStrip [data-id="jupiter"]');
    for(let i=0;i<9;i++) await click('#nearer');
    await snap('jupiter');
    await page.evaluate(()=>{window.checkInk=true;});
    await click('#lookDown');
    await snap('linear-overhead');
    await click('#lookDown');
    const checks=await page.evaluate(()=>window.inkChecks);
    console.log('Ink masks',checks);
    assert.equal(checks.length,3);
    assert.ok(checks.every(c=>c.before.crossings>0 && c.after.crossings===0 && c.after.visible>0));
    await page.locator('#planetStrip [data-id="jupiter"]').dblclick();
    await snap('jupiter-focus');
    assert.ok(await visible('#exitPortrait'));
    await click('#exitPortrait');
    await click('#home');
    await click('#scaleMode');
    await click('.scaleChoices button:nth-child(3)');
    await snap('physical');
    await click('#satelliteMenu');
    await click('#moonMenu button:nth-child(3)');
    await zoomOut(4);
    await snap('local');
    assert.equal(await visible(guides),false);
    await click('#backMap');
    await click('#backMap');
    await snap('starmap');
    assert.equal(await visible(guides),false);
    await click('#ncFinder');
    await click('#mapList [data-host="trappist1"]');
    await page.waitForTimeout(450);
    await snap('trappist');
    await click('#quickHost [data-host="sun"]');
    await click('#home');
    await click('#scaleMode');
    await click('.scaleChoices button:nth-child(1)');
    await click('#bandToggle');
    await snap('band');
    await click('#bandToggle');
    await page.setViewportSize({width:390,height:844});
    await zoomOut(4);
    await checkGuides('phone');
    await click('#clearSky');
    await snap('minimal');
    assert.equal(await visible(guides),false);
    await click('#clearSky');
    await zoomOut(2);
    await snap('phone-map');
    assert.ok(await visible('#ncFinder'));await click('#ncFinder');
    assert.ok(await visible('#mapList'));
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.setViewportSize({width:1280,height:768});
    await click('#backMap');
    await page.waitForTimeout(520);
    await page.locator('#planetStrip [data-id="earth"]').dblclick();
    await page.waitForTimeout(1050);
    await snap('earth-flight');
    assert.ok(await visible('#exitPortrait'));
    await click('#exitPortrait');
    await page.waitForTimeout(1020);
    await page.locator('#scene').focus();
    for (let i=0;i<4;i++) await page.keyboard.press('-');
    await page.waitForTimeout(700);
    await checkGuides('desktop-motion');
    await page.keyboard.press('ArrowLeft');
    await snap('rotated');
    await click('#run');
    await page.waitForTimeout(360);
    await click('#run');
    assert.notEqual(await page.textContent('#elapsed'),'+0.00 天');
    await snap('clock');
    console.log('Browser checks passed');
  } finally {
    await browser.close();
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
