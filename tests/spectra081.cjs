'use strict';
// node tests/spectra081.cjs [path/to/offline/index.html]
// Runs with an isolated, offline Chromium context. No user profile or remote data required.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const entry=pathToFileURL(resolve(process.argv[2] || 'offline/index.html')).href;

// Read the source archive independently of the page and its chart functions.
const source=readFileSync(resolve(__dirname,'../dist/spectra.js'),'utf8');
const spectra=JSON.parse(source.slice(source.indexOf('{'),source.lastIndexOf('}')+1));
const stars=['sun','proxima','trappist1'];
const names={sun:'太阳',proxima:'比邻星',trappist1:'TRAPPIST-1'};
const edges=[400,500,600,700,750];
const columns=['star','node_K','logg_cgs','model_MH_dex','lower_nm','upper_nm',
  'fraction_of_400_750nm_photons','source_url','source_column'];
function bins(id,bands) {
  const {photons}=spectra[id];
  assert.equal(photons.length,350);
  if (!bands) return photons.map((v,i)=>[400+i,401+i,v]);
  // Assign each bin by its centre, accumulating from the red end.
  const totals=edges.slice(1).map((hi,i)=>[edges[i],hi,0]);
  for (let i=349;i>=0;i--) totals.find(([,hi])=>400.5+i<hi)[2]+=photons[i];
  return totals;
}

async function run() {
  const channel=process.env.ATLAS_CHANNEL||'chrome';
  const browser=await chromium.launch({channel,headless:true,args:['--disable-background-networking']});
  try {
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce',
      offline:true,acceptDownloads:true});
    page.setDefaultTimeout(6000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.stack));
    page.on('requestfailed',r=>errors.push(r.url().slice(0,128)));
    page.on('console',m=>{
      if (m.type()==='error' || m.text().includes('Unable to load globe material')) errors.push(m.text());
    });
    const click=s=>page.locator(s).click();
    const chooser=id=>'#chooser [data-star="'+id+'"]';
    const legend=id=>'#legend [data-series="'+id+'"]';
    const plot=page.locator('#plot');
    const selected=()=>page.locator('#legend [data-series][aria-pressed=true]')
      .evaluateAll(nodes=>nodes.map(n=>n.dataset.series).sort());
    let csvCount=0,rowCount=0,layouts=0;

    async function fit(label) {
      await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
      const clipped=await page.evaluate(()=>{
        const width=document.documentElement.clientWidth;
        const issues=document.documentElement.scrollWidth>width+1 ? ['document'] : [];
        for(const el of document.querySelectorAll(
          'header button,#panel,#plot,#bandArea,#chooser button,#legend [data-series],#download,#lineView,#bandsView')) {
          const r=el.getBoundingClientRect();
          if (r.width && (r.left < -1 || r.right > width+1 || el.scrollWidth>el.clientWidth+2)) {
            issues.push([el.id || el.dataset.series || el.dataset.star,r.left,r.right,el.scrollWidth,el.clientWidth]);
          }
        }
        return issues;
      });
      assert.deepEqual(clipped,[],label+' at '+page.viewportSize().width+' px: '+JSON.stringify(clipped));
      layouts++;
      assert.deepEqual(errors,[]);
    }

    async function checkView(ids,bands) {
      await click(bands?'#bandsView':'#lineView');
      assert.equal(await plot.isVisible(),!bands);
      assert.equal(await page.locator('#bandArea').isVisible(),bands);
      await fit(ids.join(',')+(bands?' bands':' line'));
      if (bands) {
        const text=await page.locator('#bandArea').innerText();
        for (const id of ids) for (const [lo,hi,f] of bins(id,true)) {
          assert.ok(text.includes((100*f).toFixed(2)+'%'),id+' '+lo+'–'+hi+' nm share missing');
        }
      }
      const [download]=await Promise.all([page.waitForEvent('download'),click('#download')]);
      assert.match(download.suggestedFilename(),/\.csv$/);
      const chunks=[];
      for await (const chunk of await download.createReadStream()) chunks.push(chunk);
      const lines=Buffer.concat(chunks).toString('utf8').trim().split(/\r?\n/);
      assert.deepEqual(lines.shift().split(','),columns);
      assert.equal(lines.length,ids.length*(bands?4:350));
      let index=0;
      for (const id of ids) {
        const s=spectra[id];
        let sum=0;
        for (const [lo,hi,f] of bins(id,bands)) {
          const cells=lines[index++].split(',');
          const [value]=cells.splice(6,1);
          assert.deepEqual(cells,[id,s.node,s.logg,s.metallicity,lo,hi,s.url,s.column].map(String));
          assert.ok(value && Math.abs(Number(value)-f)<1e-14,id+' '+lo+'–'+hi+' nm CSV mismatch');
          sum+=Number(value);
        }
        assert.ok(Math.abs(sum-1)<1e-12,id+' CSV is not normalized');
      }
      rowCount+=lines.length;
      csvCount++;
    }

    async function checkCursor(ids) {
      const wave=async()=>Number(await plot.getAttribute('aria-valuenow'));
      async function check(value) {
        assert.equal(await wave(),value);
        const text=await plot.getAttribute('aria-valuetext');
        for (const id of ids) {
          const share=(100*spectra[id].photons[value-400.5]).toFixed(4)+'%';
          assert.ok(text.includes(names[id]) && text.includes(share),id+' '+value+' nm: '+text);
        }
      }
      await plot.scrollIntoViewIfNeeded();
      const {width,height}=await plot.boundingBox();
      const at=x=>({position:{x:width*x,y:height/2}});
      await plot.hover(at(.35));
      const first=await wave();
      assert.ok(first>400 && first<650);
      await check(first);
      await plot.click(at(.35));
      await plot.hover(at(.8));
      await check(first);
      await plot.press('Escape');
      await plot.hover(at(.75));
      assert.ok(await wave()>first);
      await check(await wave());
      for (const [key,value] of [['Home',400.5],['ArrowLeft',400.5],['ArrowRight',401.5],
        ['Shift+ArrowRight',411.5],['End',749.5],['ArrowRight',749.5],['Shift+ArrowLeft',739.5]]) {
        await plot.press(key);
        await check(value);
      }
      await plot.press('Escape');
    }

    await page.goto(entry);
    await click('#explore');
    for (const id of stars) {
      await click(chooser(id));
      assert.equal(await page.locator(chooser(id)).getAttribute('aria-pressed'),'true');
      const far=(bins(id,true)[3][2]*100).toFixed(2)+'%';
      assert.equal(await page.textContent('#farValue'),far);
      await checkView([id],false);
      await checkCursor([id]);
      await checkView([id],true);
    }
    await click('#catalogue');
    await page.locator('#details button').filter({hasText:names.proxima}).first().click();
    assert.ok(!await page.locator('#details').isVisible());
    assert.equal(await page.locator(chooser('proxima')).getAttribute('aria-pressed'),'true');
    await click('#lineView');
    await click('#compareMode');
    assert.deepEqual(await selected(),stars.slice().sort());
    for (const id of stars) {
      const far=(bins(id,true)[3][2]*100).toFixed(2)+'%';
      assert.equal(await page.textContent(legend(id)+' strong'),far);
    }
    await checkView(stars,false);
    await checkCursor(stars);
    await checkView(stars,true);
    await click(legend('sun'));
    await checkView(['proxima','trappist1'],true);
    await click(legend('trappist1'));
    assert.deepEqual(await selected(),['proxima']);
    if (await page.locator(legend('proxima')).isEnabled()) await click(legend('proxima'));
    assert.deepEqual(await selected(),['proxima']);
    await checkView(['proxima'],false);
    await click('#explore');
    await click('#compareMode');
    assert.deepEqual(await selected(),['proxima']);
    // A change of orbit host must not turn a hidden comparison curve back on.
    await click('#spaceMode');
    await click('#quickHost [data-host="sun"]');
    await click('#explore');
    await click('#compareMode');
    assert.deepEqual(await selected(),['proxima']);
    await click(legend('sun'));
    await checkView(['sun','proxima'],false);
    await click(legend('trappist1'));
    for (const width of [820,390,320]) {
      await page.setViewportSize({width,height:844});
      await click('#lineView');
      await fit('comparison');
      if (width===390) await checkCursor(stars);
      await click('#bandsView');
      await fit('comparison bands');
      await click('#explore');
      await click(chooser('trappist1'));
      await fit('single bands');
      await click('#lineView');
      await fit('single line');
      await click('#compareMode');
      // The comparison tab should remember bands even after using line on the single-star tab.
      assert.ok(await page.locator('#bandArea').isVisible());
      assert.deepEqual(await selected(),stars.slice().sort());
    }
    await click('#explore');
    await click('#spaceMode');
    assert.ok(await page.locator('#universe').isVisible());
    assert.equal(await page.locator('#systemName').innerText(),names.trappist1);
    await click('#backMap');
    await click('#ncFinder');
    await click('#mapList [data-host="barnard"]');
    await click('#explore');
    assert.ok(await page.locator('#absolute').isVisible());
    assert.equal(await page.textContent('#starName'),'巴纳德星');
    await click('#spaceMode');
    await click('#backMap');
    await click('#ncFinder');
    await click('#mapList [data-host="alphaA"]');
    await click('#explore');
    assert.ok(await page.locator('#availableStars').isVisible());
    await click('#dismiss');
    assert.ok(await page.locator('#universe').isVisible());
    assert.equal(await page.textContent('#systemName'),'半人马座 α A');
    await click('#compareMode');
    await click('#spaceMode');
    assert.equal(await page.textContent('#systemName'),'半人马座 α A');
    await click('#explore');
    await click('#availableStars button:nth-child(2)');
    assert.equal(await page.textContent('#starName'),'比邻星');
    if(await page.locator('#absolute').isVisible())await click('#toHistory');
    await click('#zoomIn');
    assert.equal(await page.textContent('#zoomReset'),'1.2×');
    await click('#zoomReset');
    assert.equal(await page.textContent('#zoomReset'),'1.0×');
    await click('#refs');
    assert.match(await page.textContent('#detailTitle'),/0\.7\.3/);
    await click('#dismiss');
    assert.deepEqual(errors,[]);
    console.log(channel,browser.version(),{csvCount,rowCount,layouts},'spectral checks passed');
  } finally {
    await browser.close();
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
