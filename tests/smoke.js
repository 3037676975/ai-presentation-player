// Runs only when the Windows host is started with --smoke-test.
(async () => {
  const assert=(condition, message)=>{if (!condition) throw new Error(message)};
  try {
    assert(document.querySelectorAll('.thumb').length===3, 'missing thumbnails');
    assert($('stage').clientWidth>200 && $('stage').clientHeight>140, 'invalid viewport');
    await $('stage').querySelector('img').decode();
    assert($('stage').querySelector('img').naturalWidth>500, 'cover not loaded');
    $('next').click();
    assert($('pos').textContent.startsWith('2'), 'next');
    $('tips').click();
    assert(!$('stage').querySelector('.hint'),'hints not disabled');
    $('tips').click();
    slideCache.get(current()).querySelector('.story button').click();
    assert($('pos').textContent.startsWith('3'), 'interactive hotspot');
    $('catalog').click();
    $('panel').querySelector('.thumb').click();
    assert(at===0 && !$('modal').open,'catalog');
    $('next').click();$('prev').click();
    assert(at===0,'previous');
    assert(slideCache.get(current()).querySelectorAll('.hotspot').length===2,'duplicate dots');
    await play();
    assert(showing && document.body.classList.contains('showing'), 'slide show');
    assert(!$('transport') && getComputedStyle($('next')).visibility==='hidden','presentation controls visible');
    keyAction('ArrowRight');
    assert(at===1,'presentation navigation');
    keyAction('Escape');
    assert(!showing,'exit presentation');
    assert(getComputedStyle($('next')).visibility==='visible','preview pager did not return');
    go(0);
    $('edit').click();
    const title='展示 & 测试 <标签>';
    $('panel').querySelector('input').value=title;
    $('panel').querySelector('.primary').click();
    assert($('title').textContent===title,'rename');
    const html=deckHTML();
    const out=new DOMParser().parseFromString(html,'text/html');
    assert(JSON.parse(out.querySelector('#deck').textContent).title===title,'export data');
    assert(out.querySelectorAll('script').length===3,'export scripts');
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
    const image=await new Promise(resolve=>{
      const c=document.createElement('canvas');c.width=300;c.height=180;
      c.toBlob(resolve,'image/png');
    });
    await loadFiles([new File([image],'图片.png',{type:'image/png'})],-2);
    assert(current().kind==='image'&&deck.pages.length===2,'image import');
    const saved=new File([html],'导出.html',{type:'text/html'});
    await loadFiles([saved],-3);
    assert(deck.pages.length===3&&current().kind==='cover','export round trip');
    // Minimal deflated OOXML fixture with the order 2,1 to catch sorting by filename.
    const fixture = Uint8Array.from(atob('UEsDBBQAAAAIANsOk13Nq1ExagAAAKsAAAAUAAAAcHB0L3ByZXNlbnRhdGlvbi54bWyzKbAqKEotTs0rSSzJzM9TqMjNySu2KrBVKi3KsypQgvKLIPwiJTubAqvinBTPFJ/iEjhbocgqM8VWqcgzxUhJH4uoIUhUH0NjcJVCcoWtkqGRoaWRgYGBkkJypa2SmYWpBYgD0YHsNDsAUEsDBBQAAAAIANsOk12MIIPVQgAAAIcAAAAfAAAAcHB0L19yZWxzL3ByZXNlbnRhdGlvbi54bWwucmVsc7MJSs1JLMnMzyvOyCwotrNB5ip4ptgqFXmmGCophCQWpaeW2CoV52SmpBbrgylDvYrcHCV97HqMsOsxgunRR7UXAFBLAwQUAAAACADbDpNdENhg1YwAAADiAAAAFQAAAHBwdC9zbGlkZXMvc2xpZGUxLnhtbLMpsCrOSVGoyM3JK7YqsFUqLcqzKlCC8hMh/EQlO5sCq+TgnBQQXVwQUpSaCmGByLyy4IKAIggLQhdkKJRUFqTaKpVkluSkKunb2ejDJPWR1RcDaX0Qo6TCKT+l0s4m0aoARBSBiBK7l4taXizvMLTRB3FAZBGYLACbAtOiD3GGPsJd+jCn6oO9ZgcAUEsDBBQAAAAIANsOk117KS+PjAAAAOIAAAAVAAAAcHB0L3NsaWRlcy9zbGlkZTIueG1ssymwKs5JUajIzckrtiqwVSotyrMqUILyEyH8RCU7mwKr5OCcFBBdXBBSlJoKYYHIvLLggoAiCAtCF2QolFQWpNoqlWSW5KQq6dvZ6MMk9ZHVFwNpfRCjpMIpP6XSzibRqgBEFIGIEruXi1peLO8wstEHcUBkEZgsAJsC06IPcYY+wl36MKfqg71mBwBQSwECFAMUAAAACADbDpNdzatRMWoAAACrAAAAFAAAAAAAAAAAAAAAgAEAAAAAcHB0L3ByZXNlbnRhdGlvbi54bWxQSwECFAMUAAAACADbDpNdjCCD1UIAAACHAAAAHwAAAAAAAAAAAAAAgAGcAAAAcHB0L19yZWxzL3ByZXNlbnRhdGlvbi54bWwucmVsc1BLAQIUAxQAAAAIANsOk10Q2GDVjAAAAOIAAAAVAAAAAAAAAAAAAACAARsBAABwcHQvc2xpZGVzL3NsaWRlMS54bWxQSwECFAMUAAAACADbDpNdeykvj4wAAADiAAAAFQAAAAAAAAAAAAAAgAHaAQAAcHB0L3NsaWRlcy9zbGlkZTIueG1sUEsFBgAAAAAEAAQAFQEAAJkCAAAAAA=='),c=>c.charCodeAt(0));
    await loadFiles([new File([fixture],'基础.pptx')],-3);
    assert(deck.pages.length===2&&current().name==='预览2'&&deck.pages[1].name==='预览1','PPTX slide order');
    assert(current().src.startsWith('data:image/'),'PPTX image');
    document.body.dataset.testResult='passed';
  } catch(e) {document.body.dataset.testResult='failed: '+e.message+' '+e.stack}
})();
