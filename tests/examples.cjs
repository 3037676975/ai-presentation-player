// Exercise real imports in an installed Chromium browser on the Windows runner.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try {
    const page=await browser.newPage({viewport:{width:1440,height:900}});
    page.setDefaultTimeout(12000);
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message.slice(0,250))});
    await page.goto(pathToFileURL(path.resolve('dist/Player.html')).href);
    const frame=selector=>page.frameLocator(selector);
    const live=frame('#stage .slide-layer:not([inert]) iframe');
    const dots=live.locator('[data-player-marker]');
    const checkPicture=async f=>{
      await f.locator('img[data-img]:visible').first().waitFor();
      const result=await f.locator('img[data-img]:visible').evaluateAll(async images=>{
        await Promise.allSettled(images.map(i=>i.decode()));
        return images.some(i=>i.naturalWidth>150 && i.naturalHeight>100);
      });
      assert.ok(result,'missing artwork');
    };
    for(const [name,count] of [['Sanxingdui',3],['Citrus',4]]) {
      await page.setInputFiles('#picker','examples/output/'+name+'.html');
      await page.waitForFunction(n=>deck.pages.length===n && current().kind==='html',count);
      await checkPicture(live);
      await checkPicture(frame('#thumbs .selected iframe'));
      await dots.first().waitFor();
      await page.click('#tips');
      await dots.first().waitFor({state:'hidden'});
      await page.click('#tips');
      await dots.first().waitFor();
      await page.screenshot({path:'test-out/'+name+'.png'});
      await page.click('#full');
      await page.waitForFunction(()=>!!document.fullscreenElement && showing);
      await page.waitForFunction(()=>slideCache.has(deck.pages[1]));
      await page.evaluate(()=>window.testNeighbor=slideCache.get(deck.pages[1]));
      await dots.first().click();
      await page.waitForFunction(()=>at===1);
      assert.ok(await page.evaluate(()=>window.testNeighbor===slideCache.get(current())));
      console.log('After interactive navigation',await page.evaluate(()=>[document.activeElement.tagName,document.activeElement.id,showing,!!document.fullscreenElement]));
      await page.keyboard.press('Escape');
      await page.waitForFunction(()=>!showing && !document.fullscreenElement);
      for(let n=1;n<count;n++) {
        if(n>1) await page.click('#next');
        await page.waitForFunction(i=>at===i,n);
        await checkPicture(live);
        await dots.first().waitFor();
        console.log(name,'page',n+1,'markers',await dots.count());
      }
      await page.click('#prev');
      assert.ok(await page.evaluate(()=>slideCache.size<=3));
    }
    assert.deepEqual(errors,[]);
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
