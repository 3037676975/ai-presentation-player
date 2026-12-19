// Runs only when the Windows host is started with --smoke-test.
(async () => {
  const assert=(condition, message)=>{if (!condition) throw new Error(message)};
  try {
    if (window.verifyRestart) {
      assert(!$('files').hidden && !$('welcome'), 'startup repeated on relaunch');
      const rows=await historyList();
      assert(rows.length===1 && rows[0].at===1 && !rows[0].sample,'relaunch did not restore progress');
      await resume(rows[0]);
      assert(deck?.pages.length===3 && at===1 && current().name==='Page1','relaunch did not restore the original HTML');
      await forget();
      document.body.dataset.testResult='passed';return;
    }
    if ($('files').hidden) {
      assert(source?.sample==='Sanxingdui' && at===0 && !showing,'first run example');
      for(let n=0;n<60 && $('welcome');n++) await new Promise(resolve=>setTimeout(resolve,50));
      assert(!$('welcome'),'intro did not finish');
      $('myFiles').click();
    }
    assert(!$('files').hidden && $('examples').children.length===2,'files home and two examples');
    assert(!document.querySelector('.offline'),'obsolete offline label');
    await forget();
    openExample('Citrus');
    assert(deck.pages.length===4 && current().kind==='html','Citrus bundled deck');
    openExample('Sanxingdui');
    assert(document.querySelectorAll('.thumb').length===3 && current().kind==='html', 'Sanxingdui bundled deck');
    assert($('stage').clientWidth>200 && $('stage').clientHeight>140, 'invalid viewport');
    $('next').click();
    assert($('pos').textContent.startsWith('2'), 'next');
    $('catalog').click();
    $('panel').querySelector('.thumb').click();
    assert(at===0 && !$('modal').open,'catalog');
    $('next').click();$('prev').click();
    assert(at===0,'previous');
    await play();
    assert(showing && document.body.classList.contains('showing'), 'slide show');
    assert(!$('transport') && getComputedStyle($('next')).visibility==='hidden','presentation controls visible');
    keyAction('ArrowRight');
    assert(at===1,'presentation navigation');
    keyAction('Escape');
    assert(!showing,'exit presentation');
    assert(getComputedStyle($('next')).visibility==='visible','preview pager did not return');
    await pendingHistory;
    let entries=await historyList();
    assert(entries.length===1 && entries[0].at===1 && !localFallback.size, 'persistent recent position');
    $('myFiles').click();
    await resume(entries[0]);
    assert(at===1 && deck.pages.length===3, 'resume');
    await forget();
    assert(!(await historyList()).length, 'clear history');
    const testPages=Array.from({length:3},(_,i)=>new File(['<p>Test '+i+'</p>'],'Page'+i+'.html'));
    await loadFiles(testPages,-3);
    $('edit').click();
    assert(!$('fit') && $('panel').querySelectorAll('.page-row').length===3,'page management');
    $('panel').querySelectorAll('.tabs button')[1].click();
    $('panel').querySelector('.cancel').click();
    assert(at===0 && !dirty && current().name==='Page0','cancel moved page');
    $('edit').click();
    const title='展示 & 测试 <标签>';
    $('panel').querySelector('input').value=title;
    $('panel').querySelector('.primary').click();
    assert($('title').textContent===title,'rename');
    const html=deckHTML();
    const out=new DOMParser().parseFromString(html,'text/html');
    assert(JSON.parse(out.querySelector('#deck').textContent).title===title,'export data');
    assert(out.querySelectorAll('script').length===4 && !out.querySelector('#bundled'),'no example payload on export');
    assert(JSON.parse(out.querySelector('#html-presentation-manifest').textContent).content.pages===3,'manifest');
    dirty=false;
    const seen=new Set();
    window.addEventListener('message',e=>{if(e.data==='rendered')seen.add(e.source)});
    const dynamic='<button>HTML slide</button><script>parent.postMessage("rendered","*")<'+'/script>';
    await loadFiles([new File([dynamic],'互动.html',{type:'text/html'})],-1);
    const frame=$('stage').querySelector('iframe');
    const safe=f=>f && f.sandbox.length===1 && f.sandbox.contains('allow-scripts');
    assert(safe(frame),'HTML sandbox');
    for(let n=0;n<100 && seen.size<2;n++) await new Promise(resolve=>setTimeout(resolve,40));
    const htmlThumb=$('thumbs').querySelector('.html-mini iframe');
    assert(safe(htmlThumb) && htmlThumb.inert,'isolated HTML thumbnail preview');
    assert(seen.has(frame.contentWindow) && seen.has(htmlThumb.contentWindow),'scripts in slide and thumbnail');
    await play();stop();await pendingHistory;
    entries=await historyList();
    assert(entries.length===1 && !entries[0].sample && !localFallback.size,'stored local file');
    await resume(entries[0]);
    assert(current().src===dynamic,'reopened HTML bytes');
    await forget();
    const image=await new Promise(resolve=>{
      const c=document.createElement('canvas');c.width=300;c.height=180;
      c.toBlob(resolve,'image/png');
    });
    await loadFiles([new File([image],'图片.png',{type:'image/png'})],-2);
    assert(current().kind==='image'&&deck.pages.length===2,'image import');
    const saved=new File([html],'导出.html',{type:'text/html'});
    await loadFiles([saved],-3);
    assert(deck.pages.length===3&&current().name==='Page0','export round trip');
    // Minimal deflated OOXML fixture with the order 2,1 to catch sorting by filename.
    const fixture = Uint8Array.from(atob('UEsDBBQAAAAIANsOk13Nq1ExagAAAKsAAAAUAAAAcHB0L3ByZXNlbnRhdGlvbi54bWyzKbAqKEotTs0rSSzJzM9TqMjNySu2KrBVKi3KsypQgvKLIPwiJTubAqvinBTPFJ/iEjhbocgqM8VWqcgzxUhJH4uoIUhUH0NjcJVCcoWtkqGRoaWRgYGBkkJypa2SmYWpBYgD0YHsNDsAUEsDBBQAAAAIANsOk12MIIPVQgAAAIcAAAAfAAAAcHB0L19yZWxzL3ByZXNlbnRhdGlvbi54bWwucmVsc7MJSs1JLMnMzyvOyCwotrNB5ip4ptgqFXmmGCophCQWpaeW2CoV52SmpBbrgylDvYrcHCV97HqMsOsxgunRR7UXAFBLAwQUAAAACADbDpNdENhg1YwAAADiAAAAFQAAAHBwdC9zbGlkZXMvc2xpZGUxLnhtbLMpsCrOSVGoyM3JK7YqsFUqLcqzKlCC8hMh/EQlO5sCq+TgnBQQXVwQUpSaCmGByLyy4IKAIggLQhdkKJRUFqTaKpVkluSkKunb2ejDJPWR1RcDaX0Qo6TCKT+l0s4m0aoARBSBiBK7l4taXizvMLTRB3FAZBGYLACbAtOiD3GGPsJd+jCn6oO9ZgcAUEsDBBQAAAAIANsOk117KS+PjAAAAOIAAAAVAAAAcHB0L3NsaWRlcy9zbGlkZTIueG1ssymwKs5JUajIzckrtiqwVSotyrMqUILyEyH8RCU7mwKr5OCcFBBdXBBSlJoKYYHIvLLggoAiCAtCF2QolFQWpNoqlWSW5KQq6dvZ6MMk9ZHVFwNpfRCjpMIpP6XSzibRqgBEFIGIEruXi1peLO8wstEHcUBkEZgsAJsC06IPcYY+wl36MKfqg71mBwBQSwECFAMUAAAACADbDpNdzatRMWoAAACrAAAAFAAAAAAAAAAAAAAAgAEAAAAAcHB0L3ByZXNlbnRhdGlvbi54bWxQSwECFAMUAAAACADbDpNdjCCD1UIAAACHAAAAHwAAAAAAAAAAAAAAgAGcAAAAcHB0L19yZWxzL3ByZXNlbnRhdGlvbi54bWwucmVsc1BLAQIUAxQAAAAIANsOk10Q2GDVjAAAAOIAAAAVAAAAAAAAAAAAAACAARsBAABwcHQvc2xpZGVzL3NsaWRlMS54bWxQSwECFAMUAAAACADbDpNdeykvj4wAAADiAAAAFQAAAAAAAAAAAAAAgAHaAQAAcHB0L3NsaWRlcy9zbGlkZTIueG1sUEsFBgAAAAAEAAQAFQEAAJkCAAAAAA=='),c=>c.charCodeAt(0));
    // Simulate PowerPoint's ordered PNG replies without requiring Office on the CI runner.
    const png=await dataURL(new File([image],'render.png',{type:'image/png'}));
    const host=new EventTarget();
    const picked=new File([fixture],'sample.pptx');
    host.postMessageWithAdditionalObjects=(request,files)=>{
      assert(files.length===1 && files[0]===picked,'file capability');
      for(const msg of ['slide|1|2|2560|1440|'+png.split(',')[1],'slide|2|2|2560|1440|'+png.split(',')[1],'done'])
        host.dispatchEvent(new MessageEvent('message',{data:request+'|'+msg}));
    };
    const office=await officePages(picked,()=>{},host);
    assert(office?.length===2 && office.every(p=>p.src===png && p.ratio===16/9),'Office PNG messages');
    host.postMessageWithAdditionalObjects=request=>host.dispatchEvent(new MessageEvent('message',{data:request+'|failed'}));
    assert(await officePages(picked,()=>{},host)===null,'Office failure fallback');
    await loadFiles([new File([fixture],'基础.pptx')],-3);
    assert(deck.pages.length===2&&current().name==='预览2'&&deck.pages[1].name==='预览1','PPTX slide order');
    assert(current().src.startsWith('data:image/'),'PPTX image');
    await loadFiles([saved],-3);
    await play();
    $('viewport').dispatchEvent(new WheelEvent('wheel',{deltaY:120,cancelable:true}));
    assert(at===1,'wheel next in native player');
    $('viewport').dispatchEvent(new WheelEvent('wheel',{deltaY:-120,cancelable:true}));
    assert(at===0,'wheel previous in native player');
    keyAction('2');keyAction('Enter');
    assert(at===1,'jump in native player');
    stop();
    await pendingHistory;
    assert((await historyList())[0]?.at===1,'did not save last position');
    document.body.dataset.testResult='passed';
  } catch(e) {document.body.dataset.testResult='failed: '+e.message+' '+e.stack}
})();
