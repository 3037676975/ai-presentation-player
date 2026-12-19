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
      assert.ok(await f.locator('.slide:not([hidden])').first().evaluate(slide=>{
        const after=getComputedStyle(slide,'::after');
        return !document.body.classList.contains('reference') && !slide.querySelector('.paper') &&
          after.display==='none' && after.boxShadow==='none' && getComputedStyle(slide).borderRadius==='0px';
      }),'comparison bitmap or decorative stroke covered the live composition');
    };
    await page.locator('#welcome').waitFor({state:'detached'});
    assert.ok(await page.evaluate(()=>source?.sample==='Sanxingdui' && at===0 && !showing));
    await checkPicture(live);
    await page.screenshot({path:'test-out/Startup.png'});
    await page.click('#myFiles');
    await page.waitForSelector('.empty-history');
    assert.equal(await page.locator('.example-card').count(),2);
    const posters=async()=>{
      const cards=page.locator('.example-cover');
      assert.equal(await cards.count(),2);
      assert.ok(await cards.evaluateAll(async images=>{
        await Promise.all(images.map(i=>i.decode()));
        return images.every(i=>i.naturalWidth>400 && i.naturalHeight>220);
      }));
    };
    await posters();
    await page.screenshot({path:'test-out/MyFiles.png'});
    await page.click('[data-example=Citrus]');
    await checkPicture(live);
    assert.equal(await page.locator('#thumbs .thumb').count(),4);
    await page.locator('#thumbs .thumb').nth(2).click();
    await checkPicture(live);
    await live.locator('.causes .headline').waitFor();
    await live.locator('body').evaluate(el=>el.ownerDocument.fonts.ready.then(()=>true));
    for(const [width,height] of [[760,610],[1024,700],[1366,768],[1484,908]]){
      await page.setViewportSize({width,height});
      const fits=await page.locator('#thumbs strong').evaluateAll(labels=>labels.every(s=>
        s.scrollWidth<=s.clientWidth+1 && s.clientWidth>0 &&
        s.clientHeight<=parseFloat(getComputedStyle(s).lineHeight)+1));
      assert.ok(fits,'sidebar wrapped or clipped at '+width);
    }
    await page.screenshot({path:'test-out/Citrus-detail.png',animations:'disabled'});
    await page.setViewportSize({width:1920,height:1080});
    await page.click('#play');
    await page.waitForFunction(()=>showing && !!document.fullscreenElement);
    await dots.first().waitFor({state:'hidden'});
    await checkPicture(live);
    await page.screenshot({path:'test-out/Citrus-detail-full.png',animations:'disabled'});
    await live.locator('.causes [data-info=grading]').click();
    await live.locator('#sheet[open]').waitFor();
    await live.locator('#sheet .close').click();
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>!showing && !document.fullscreenElement);
    await page.setViewportSize({width:1440,height:900});
    await page.click('#myFiles');
    await page.waitForSelector('.recent-open');
    await page.click('#clearHistory');await page.click('#panel .primary');
    await page.waitForSelector('.empty-history');
    console.log('First open, single-line titles, rebuilt Citrus text, interactive dialog and borderless full screen passed');
    await page.click('[data-example=Sanxingdui]');
    await checkPicture(live);
    await page.click('#catalog');await page.click('#edit');
    await page.fill('.editor input:not([hidden]) >> nth=0','仅草稿');
    await page.getByText('下移',{exact:true}).click();
    await page.getByText('删除此页',{exact:true}).click();
    await page.locator('#panel').getByText('撤销',{exact:true}).click();
    assert.equal(await page.locator('.page-row').count(),3);
    await page.screenshot({path:'test-out/Editor.png'});
    await page.click('.cancel');
    assert.ok(await page.evaluate(()=>deck.title!=='仅草稿' && !dirty && current().kind==='html' && at===0));
    await page.click('#catalog');await page.click('#edit');
    await page.setInputFiles('.editor input[type=file]',{name:'替换测试.html',mimeType:'text/html',buffer:Buffer.from('<h1>Example</h1>')});
    await page.waitForSelector('.edit-status:has-text("已替换")');
    await page.click('#panel .primary');
    assert.ok(await page.evaluate(()=>current().kind==='html' && current().name==='替换测试' && deck.pages.length===3));
    await page.reload();
    await page.click('[data-example=Sanxingdui]');
    await page.click('#full');
    await page.waitForFunction(()=>!!document.fullscreenElement && !showing);
    assert.ok(await page.locator('#next').isVisible());
    await page.click('#full');
    await page.waitForFunction(()=>!document.fullscreenElement);
    // Check real wheel events inside both sandboxed pages and the parent player.
    await checkPicture(live);
    await page.mouse.move(862,425);
    await page.mouse.wheel(0,120);
    await page.waitForFunction(()=>at===1);
    await checkPicture(live);
    await page.mouse.wheel(0,-120);
    await page.waitForFunction(()=>at===0);
    await page.click('#next');
    await page.keyboard.press('Shift+F5');
    await page.waitForFunction(()=>showing && !!document.fullscreenElement && at===1);
    await checkPicture(live);
    await page.mouse.move(665,469);
    await page.mouse.wheel(0,120);
    await page.waitForFunction(()=>at===2);
    await checkPicture(live);
    await page.mouse.wheel(0,-120);
    await page.waitForFunction(()=>at===1);
    await page.keyboard.press('b');
    await page.waitForFunction(()=>!$('curtain').hidden && $('curtain').dataset.color==='black');
    await page.keyboard.press('w');
    await page.waitForFunction(()=>!$('curtain').hidden && $('curtain').dataset.color==='white');
    await page.keyboard.press('w');
    await page.waitForFunction(()=>$('curtain').hidden);
    await page.keyboard.press('3');
    await page.keyboard.press('Enter');
    await page.waitForFunction(()=>at===2);
    await page.keyboard.press('Backspace');
    await page.waitForFunction(()=>at===1);
    await page.keyboard.press('Control+p');
    await page.waitForSelector('.ink-sheet.drawing');
    await page.waitForFunction(()=>document.elementFromPoint(435,300)?.closest('.ink-sheet.drawing')!=null);
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
    await page.mouse.move(435,300);await page.mouse.down();
    await page.mouse.move(710,433,{steps:10});await page.mouse.up();
    assert.equal(await page.locator('.ink-sheet path').count(),1);
    assert.equal(await page.evaluate(()=>at),1);
    await page.keyboard.press('Control+a');
    await page.keyboard.press('n');await page.waitForFunction(()=>at===2);
    await page.keyboard.press('p');await page.waitForFunction(()=>at===1);
    assert.equal(await page.locator('.ink-sheet path').count(),1);
    await page.keyboard.press('e');
    assert.equal(await page.locator('.ink-sheet').count(),0);
    await page.keyboard.press('Escape');await page.waitForFunction(()=>!showing && !document.fullscreenElement);
    // Check both steady state and an early Escape during the native transition.
    await page.keyboard.press('F5');
    await page.waitForFunction(()=>showing && at===0 && !!document.fullscreenElement);
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>!showing && !document.fullscreenElement);
    await page.locator('#play').evaluate(async button=>{
      const pending=play();
      keyAction('Escape');
      await pending;
      if(showing || document.fullscreenElement) throw Error('Early Escape left the preview fullscreen');
    });
    await page.click('#myFiles');await page.waitForSelector('.recent-open');
    await page.click('#clearHistory');await page.click('#panel .primary');
    await page.waitForSelector('.empty-history');
    const scrollable='<div style="height:240px;overflow:auto" id="local"><p style="height:1500px">scroll here</p></div>';
    await page.setInputFiles('#picker',[
      {name:'scroll.html',mimeType:'text/html',buffer:Buffer.from(scrollable)},
      {name:'other.html',mimeType:'text/html',buffer:Buffer.from('<p>Next</p>')}
    ]);
    await page.waitForFunction(()=>!busy && deck.pages.length===2);
    await live.locator('#local').hover();
    await page.mouse.wheel(0,120);
    await live.locator('#local').evaluate(async el=>{
      for(let i=0;i<60 && el.scrollTop===0;i++) await new Promise(resolve=>requestAnimationFrame(resolve));
      if(!el.scrollTop)throw Error('local scrolling did not work');
    });
    assert.equal(await page.evaluate(()=>at),0);
    await page.click('#catalog');await page.mouse.wheel(0,120);
    assert.equal(await page.evaluate(()=>at),0);
    await page.keyboard.press('Escape');await page.waitForFunction(()=>!$('modal').open);
    console.log('Wheel, local scroll, F5, Shift+F5, jump, blank screen and pen passed');
    for(const [name,count] of [['Sanxingdui',3],['Citrus',4]]) {
      await page.setInputFiles('#picker','examples/output/'+name+'.html');
      await page.waitForFunction(n=>!busy && !source.sample && deck.pages.length===n && current().kind==='html',count);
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
    await page.evaluate(()=>pendingHistory);
    await page.reload();
    await page.waitForSelector('.recent-open');
    assert.equal(await page.locator('.recent-open').count(),2);
    await posters();
    await page.screenshot({path:'test-out/Recent.png'});
    await page.setViewportSize({width:760,height:630});
    await page.screenshot({path:'test-out/Compact.png'});
    await page.setViewportSize({width:1440,height:900});
    await page.locator('.recent-open').first().click();
    await page.waitForFunction(()=>deck?.pages.length===4 && at===1);
    await checkPicture(live);
    await page.click('#play');await page.waitForFunction(()=>showing);
    await page.keyboard.press('Escape');await page.waitForFunction(()=>!showing);
    await page.click('#myFiles');
    await page.waitForSelector('.recent-open');
    assert.equal(await page.locator('.recent-open').count(),2,'duplicate record');
    await page.locator('.remove-recent').first().click();
    await page.waitForFunction(()=>document.querySelectorAll('.recent-line').length===1);
    await page.click('#clearHistory');await page.click('#panel .primary');
    await page.waitForSelector('.empty-history');
    await page.reload();await page.waitForSelector('.empty-history');
    assert.equal(await page.locator('.example-card').count(),2);
    await page.click('[data-example=Sanxingdui]');
    const exported=await page.evaluate(()=>deckHTML());
    assert.ok(!exported.includes('id="bundled"') && !exported.includes('等 2 个文件'));
    require('node:fs').writeFileSync('test-out/roundtrip.html',exported);
    await page.goto(pathToFileURL(path.resolve('test-out/roundtrip.html')).href);
    await checkPicture(live);
    assert.equal(await page.locator('#thumbs .thumb').count(),3);
    assert.equal(await page.locator('#myFiles').isVisible(),false);
    await page.setViewportSize({width:1920,height:1080});
    await page.click('#play');
    await page.waitForFunction(()=>showing && !!document.fullscreenElement);
    await page.mouse.move(5,5);
    for(let index=0;index<3;index++){
      if(index) await page.keyboard.press('ArrowRight');
      await page.waitForFunction(n=>at===n,index);
      await checkPicture(live);
      const slide=live.locator('.slide:not([hidden])');
      await slide.evaluate(async e=>{await e.ownerDocument.fonts.ready});
      await page.screenshot({path:'test-out/Shu'+(index+1)+'.png',animations:'disabled'});
      const problems=await slide.evaluate(s=>{
        const issues=[];
        const bounds=el=>el.getBoundingClientRect();
        const center=el=>bounds(el).left+bounds(el).width/2;
        const rect=sel=>bounds(s.querySelector(sel));
        const centerDiff=(a,b)=>Math.abs(center(s.querySelector(a))-center(s.querySelector(b)));
        const inside=(sel,outer)=>{for(const node of s.querySelectorAll(sel)){
          const p=bounds(node.closest(outer)),r=bounds(node);
          if(r.left<p.left-1 || r.right>p.right+1 || r.bottom>p.bottom+1 ||
            node.scrollWidth>node.clientWidth+1) issues.push(sel+' overflow');
        }};
        const page=bounds(s);
        if(page.left>1 || page.top>1 || page.right<innerWidth-1 || page.bottom<innerHeight-1 ||
            Math.abs(innerWidth/innerHeight-16/9)>.005) issues.push('full-screen coverage');
        if(s.classList.contains('cover')){
          if(centerDiff('.cover-title','.motto')>1 || rect('.cover-title').bottom>rect('.motto').top)
            issues.push('cover alignment');
        }else if(s.classList.contains('history')){
          if(rect('.intro').right>rect('.mask').left-8 || rect('.intro').bottom>rect('.archives').top-5 ||
            rect('.intro').top<=rect('h2').bottom) issues.push('intro collision');
          if(centerDiff('.scroll','.scroll .label')>1) issues.push('label center');
          inside('.timeline b,.timeline span,.scroll span','button');
          for(const b of s.querySelectorAll('.timeline button')) {
            if(bounds(b.querySelector('b')).bottom>bounds(b.querySelector('span')).top) issues.push('year collision');
          }
        }else{
          inside('.relics span','.relics button');
          if(centerDiff('h1','.short')>1 || rect('h1').bottom>=rect('.short').top) issues.push('gallery title');
          for(const b of s.querySelectorAll('.relics button'))
            if(bounds(b.querySelector('.label')).bottom>=bounds(b.querySelector('span')).top) issues.push('relic collision');
        }
        return issues;
      });
      assert.deepEqual(problems,[],'Sanxingdui page '+(index+1)+' '+problems.join(', '));
    }
    console.log('Sanxingdui 3 pages: headings, mask clearance, archive columns and four captions passed');
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>!showing && !document.fullscreenElement);
    await page.setViewportSize({width:1440,height:900});
    await page.goto(pathToFileURL(path.resolve('examples/output/Citrus.html')).href);
    assert.equal(await page.locator('body.reference').count(),0);
    await page.click('#refMode');
    assert.equal(await page.locator('body.reference').count(),1);
    await page.click('#builtMode');
    assert.equal(await page.locator('body.reference').count(),0);
    assert.deepEqual(errors,[]);
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
