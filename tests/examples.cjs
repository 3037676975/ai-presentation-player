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
    await page.click('#edit');
    await page.fill('.editor input:not([hidden]) >> nth=0','仅草稿');
    await page.getByText('下移',{exact:true}).click();
    await page.getByText('删除此页',{exact:true}).click();
    await page.getByText('撤销',{exact:true}).click();
    assert.equal(await page.locator('.page-row').count(),3);
    await page.screenshot({path:'test-out/Editor.png'});
    await page.click('.cancel');
    assert.ok(await page.evaluate(()=>deck.title!=='仅草稿' && !dirty && current().kind==='cover' && at===0));
    await page.click('#edit');
    await page.setInputFiles('.editor input[type=file]',{name:'替换测试.html',mimeType:'text/html',buffer:Buffer.from('<h1>Example</h1>')});
    await page.waitForSelector('.edit-status:has-text("已替换")');
    await page.click('#panel .primary');
    assert.ok(await page.evaluate(()=>current().kind==='html' && current().name==='替换测试' && deck.pages.length===3));
    await page.reload();
    await page.click('#full');
    await page.waitForFunction(()=>!!document.fullscreenElement && !showing);
    assert.ok(await page.locator('#next').isVisible());
    await page.click('#full');
    await page.waitForFunction(()=>!document.fullscreenElement);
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
      await page.click('#play');
      await page.waitForFunction(()=>!!document.fullscreenElement && showing);
      await page.mouse.move(715,890);
      await page.mouse.move(725,895);
      assert.equal(await page.locator('#viewport #transport, #viewport [data-do]').count(),0);
      assert.equal(await page.locator('#next').isVisible(),false);
      assert.equal(await page.locator('#toast').isVisible(),false);
      await dots.first().waitFor({state:'hidden'});
      await page.screenshot({path:'test-out/'+name+'-fullscreen.png'});
      await page.keyboard.press('h');
      await dots.first().waitFor();
      await page.waitForFunction(()=>slideCache.has(deck.pages[1]));
      await page.evaluate(()=>window.testNeighbor=slideCache.get(deck.pages[1]));
      await dots.first().click();
      await page.waitForFunction(()=>at===1);
      assert.ok(await page.evaluate(()=>window.testNeighbor===slideCache.get(current())));
      await page.keyboard.press('ArrowLeft');
      await page.waitForFunction(()=>at===0);
      await page.keyboard.press('Space');
      await page.waitForFunction(()=>at===1);
      await page.mouse.move(720,898);
      assert.equal(await page.locator('#next').isVisible(),false);
      await page.keyboard.press('h');
      await page.keyboard.press('End');
      await page.waitForFunction(()=>at===deck.pages.length-1);
      await checkPicture(live);
      await dots.first().waitFor({state:'hidden'});
      await page.screenshot({path:'test-out/'+name+'-last.png',animations:'disabled'});
      await page.keyboard.press('Home');
      await page.waitForFunction(()=>at===0);
      await page.keyboard.press('ArrowRight');
      await page.waitForFunction(()=>at===1);
      await page.keyboard.press('Escape');
      await page.waitForFunction(()=>!showing && !document.fullscreenElement);
      assert.ok(await page.locator('#next').isVisible());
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
