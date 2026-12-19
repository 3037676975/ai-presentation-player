const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const fs=require('node:fs');
const fixture=require('./fixture.cjs');
(async()=>{
  const browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH,args:['--disable-gpu']}:{channel:'chrome'});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:720}});
    page.setDefaultTimeout(9000);
    const errors=[],outside=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.on('request',r=>{if(/^https?:/.test(r.url()))outside.push(r.url())});
    const player=pathToFileURL('.cache/Lite.html').href;
    await page.goto(player);
    assert.equal(await page.locator('#examples:visible').count(),0);
    fs.mkdirSync('test-out',{recursive:true});
    await page.screenshot({path:'test-out/Lite.png'});
    const [picker]=await Promise.all([page.waitForEvent('filechooser'),page.click('.lite-drop')]);
    await picker.setFiles({name:'layout.pptx',mimeType:'application/vnd.openxmlformats-officedocument.presentationml.presentation',buffer:fixture});
    await page.waitForFunction(()=>deck && deck.pages.length===2 && !busy);
    assert.deepEqual(await page.evaluate(()=>deck.pages.map(p=>[p.name,p.kind])),[['中文标题2','html'],['中文标题1','html']]);
    fs.mkdirSync('test-out',{recursive:true});
    const live=page.frameLocator('#stage .slide-layer:not([inert]) iframe');
    const check=async()=>{
      const picture=await live.locator('[data-shape-id="4"] img').evaluate(async img=>{
        await img.decode();
        return [img.style.width,img.style.left,img.parentElement.style.opacity];
      });
      assert.deepEqual(picture,['125%','-12.5%','0.8']);
      const cell=live.getByText('表格单元格',{exact:true});
      await cell.evaluate(n=>n.ownerDocument.fonts.ready.then(()=>true));
      await page.waitForTimeout(180);
      await page.screenshot({path:'test-out/Cell.png'});
      console.log('CJK table',await cell.evaluate(n=>[n.innerText,n.outerHTML.slice(0,450),getComputedStyle(n).font,n.getBoundingClientRect().width,innerWidth,innerHeight,
        ...[n.closest('table'),n.closest('.slide'),n.closest('.pptxjs')].map(v=>[v?.offsetWidth,v?.getBoundingClientRect().width,v?.getBoundingClientRect().height])]));
      await cell.waitFor({state:'visible'});
      const fallback=await cell.evaluate(n=>getComputedStyle(n).fontFamily);
      assert.match(fallback,/SimSun/);assert.match(fallback,/serif/);
      await live.locator('.group .text-block').waitFor();
      const state=await live.locator('.group .text-block').evaluate(n=>{
        const s=getComputedStyle(n),r=n.closest('.content').getBoundingClientRect();
        const img=[...document.querySelectorAll('div')].find(d=>d.style.backgroundImage.startsWith('url("data:image/'));
        return {weight:s.fontWeight,font:s.fontFamily,size:s.fontSize,opacity:img?.style.opacity,
          x:r.x/innerWidth,w:r.width/innerWidth,text:n.textContent};
      });
      assert.equal(state.weight,'700');assert.match(state.font,/Microsoft YaHei/);assert.equal(state.size,'40px');
      assert.equal(state.text,'中文标题2');assert.equal(state.opacity,'0.25');
      assert.ok(Math.abs(state.x-.075)<.004 && Math.abs(state.w-.75)<.004,JSON.stringify(state));
    };
    await check();
    await page.click('#modifyMode');
    await page.fill('#requestText','请把标题移动到左侧');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Space');
    await page.keyboard.press('Backspace');
    assert.equal(await page.evaluate(()=>at),0);
    await page.setInputFiles('#reference','src/art/cloud.png');
    await page.click('#sendDraft');
    await page.click('#motion');
    assert.equal(await page.inputValue('#requestText'),'');
    await page.fill('#requestText','点击标题时淡入详细介绍');
    await page.click('#voice');
    assert.match(await page.innerText('#toast'),/未接入/);
    await page.click('#visual');
    await page.fill('#requestText','测试撤销');
    await page.click('#drafts');
    await page.click('.draft-entry');
    assert.match(await page.inputValue('#requestText'),/移动到左侧/);
    assert.equal(await page.evaluate(()=>deckHTML().includes('请把标题移动到左侧')),false);
    for(const [width,height] of [[760,610],[1024,700],[1440,900]]){
      await page.setViewportSize({width,height});
      await page.waitForTimeout(160);
      assert.ok(await page.evaluate(()=>[...document.querySelectorAll('.compose-row,header,.heading')].every(n=>n.scrollWidth<=n.clientWidth+1)&&$('stage').getBoundingClientRect().bottom<=$('composer').getBoundingClientRect().top+1));
    }
    await page.screenshot({path:'test-out/Modify.png'});
    await page.click('#previewMode');
    await page.click('#catalog');await page.click('#edit');
    await page.click('.cancel');
    await page.click('#modifyMode');
    await page.setViewportSize({width:1280,height:720});
    await page.click('#play');
    assert.equal(await page.isVisible('#composer'),false);
    await page.waitForFunction(()=>showing);
    await page.waitForTimeout(400);await check();
    await page.screenshot({path:'test-out/PPTX.png'});
    await page.mouse.click(600,330,{button:'right'});
    await page.locator('.show-tools button').filter({hasText:'演示者视图'}).click();
    await page.waitForSelector('#speaker');
    assert.equal(await page.locator('#sp-notes').innerText(),'演讲备注2');
    assert.ok(await page.locator('#sp-next iframe').evaluate(f=>f.getBoundingClientRect().width<innerWidth*.4));
    await page.locator('.sp-bar button').nth(1).click();
    assert.equal(await page.locator('#sp-notes').innerText(),'演讲备注1');
    await page.locator('.sp-bar button').filter({hasText:'关闭视图'}).click();
    await page.evaluate(()=>go(0));
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(()=>at===1);
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>!showing);
    await page.evaluate(()=>go(0));
    const data=await page.evaluate(()=>deckHTML());
    fs.writeFileSync('.cache/export-test.html',data);
    await page.goto(pathToFileURL('.cache/export-test.html').href);
    await check();
    assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
    console.log('Lite: offline PPTX order, master opacity, CJK weight and table fonts, group bounds, playback and HTML export passed.');
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
