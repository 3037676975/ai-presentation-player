'use strict';
// This function runs in an opaque-origin iframe. It must be self-contained.
function slideRuntime(preview,handlesNavigation,wheelDelta,fonts) {
  if(fonts){
    // Only accept the embedding document's response. The buffer is cloned
    // into this opaque origin, never fetched over the network.
    const receive=e=>{
      if(e.source!==parent||!Array.isArray(e.data?.playerFaces))return;
      window.removeEventListener('message',receive);
      for(const f of e.data.playerFaces){
        try{document.fonts.add(new FontFace(f.family,f.bytes,{weight:f.weight,style:f.style}))}catch{}
      }
      document.fonts.ready.then(()=>parent.postMessage({facesReady:true},'*'));
    };
    window.addEventListener('message',receive);
    parent.postMessage({needFaces:true},'*');
  }
  if(!preview){
    window.addEventListener('contextmenu',e=>{
      if(!presenting||!active)return;
      e.preventDefault();e.stopImmediatePropagation();
      parent.postMessage({showMenu:true,x:e.clientX/innerWidth,y:e.clientY/innerHeight},'*');
    },true);
    window.addEventListener('keydown',e=>{
      if(active&&e.altKey&&e.key==='F5'){
        e.preventDefault();parent.postMessage({playerKey:'Alt+F5'},'*');
      }
    },true);
  }
  let presenting=false, active=false, hints=false, root, pending=false;
  const controls='button:not(:disabled),[role="button"],a[href],[onclick],[data-hotspot]';
  function mark() {
    pending=false;
    if (!root) return;
    root.replaceChildren();
    if (!active || !hints || document.querySelector('dialog[open]')) return;
    const marks=document.createDocumentFragment();
    for (const node of document.querySelectorAll(controls)) {
      if (node.closest('[hidden],[inert],[aria-hidden="true"],[aria-disabled="true"]')) continue;
      const r=node.getBoundingClientRect(), style=getComputedStyle(node);
      if (style.visibility!=='visible' || style.pointerEvents==='none' || r.width<8 || r.height<8 ||
          r.right<=0 || r.bottom<=0 || r.left>=innerWidth || r.top>=innerHeight) continue;
      const empty=!node.textContent.trim();
      const x=empty?r.left+r.width/2:r.right-5;
      const y=empty?r.top+r.height/2:r.top+5;
      const dot=document.createElement('span');
      dot.dataset.playerMarker='';
      dot.style.cssText='all:initial;position:fixed;display:block;pointer-events:auto;cursor:pointer;box-sizing:border-box;width:clamp(11px,1.05vw,17px);aspect-ratio:1;border-radius:50%;background:#28c99f;border:2px solid white;box-shadow:0 0 0 4px #28c99f52,0 2px 7px #092e2599;transform:translate(-50%,-50%);';
      dot.style.left=Math.min(innerWidth-10,Math.max(10,x))+'px';
      dot.style.top=Math.min(innerHeight-10,Math.max(10,y))+'px';
      dot.title=node.getAttribute('aria-label')||node.title||node.textContent.trim().slice(0,42)||'点击交互';
      dot.onclick=e=>{e.stopPropagation();node.click()};
      marks.append(dot);
      if (marks.childElementCount>=60) break;
    }
    root.append(marks);
  }
  function schedule() {
    if (!pending && root) {pending=true;requestAnimationFrame(mark)}
  }
  const quiet=e=>{
    if ((preview || !active) && e.target instanceof HTMLMediaElement) e.target.pause();
  };
  document.addEventListener('play',quiet,true);
  if (preview) {
    document.addEventListener('DOMContentLoaded',()=>{
      const style=document.createElement('style');
      style.textContent='html,body{overflow:hidden!important}*,*::before,*::after{transition:none!important;animation-duration:1ms!important;animation-iteration-count:1!important}';
      document.head.append(style);
      document.body.inert=true;
    });
    return;
  }
  window.addEventListener('message',e=>{
    if (e.source!==parent || e.data?.type!=='player-state') return;
    active=e.data.active; hints=e.data.hints;presenting=e.data.showing;
    if (!active) document.querySelectorAll('audio,video').forEach(m=>m.pause());
    schedule();
  });
  window.addEventListener('wheel',e=>{
    if(!active) return;
    const delta=wheelDelta(e);
    if(delta) {e.preventDefault();parent.postMessage({playerWheel:delta},'*')}
  },{passive:false});
  window.addEventListener('load',()=>{
    root=document.createElement('div');
    root.style.cssText='all:initial;position:fixed;inset:0;z-index:2147483646;pointer-events:none;';
    document.body.append(root);
    new MutationObserver(records=>{
      if (active && hints && records.some(rec=>!root.contains(rec.target))) schedule();
    }).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class','open','hidden','disabled','aria-hidden']});
    new ResizeObserver(schedule).observe(document.body);
    window.addEventListener('resize',schedule);
    document.addEventListener('scroll',schedule,true);
    document.addEventListener('transitionend',schedule,true);
    document.fonts.ready.then(schedule);
    schedule();
  });
  function typing(e) {
    return e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) ||
      !!document.querySelector('dialog[open]');
  }
  window.addEventListener('keydown',e=>{
    if (!active || typing(e) || e.metaKey || e.altKey) return;
    let key=e.key;
    if (presenting && e.ctrlKey && /^[apbw]$/i.test(key)) {
      key=/^[ap]$/i.test(key)?'Ctrl+'+key.toLowerCase():key;
    } else if(e.ctrlKey || !['h','H','F5'].includes(key)) return;
    if(key==='F5' && e.shiftKey)key='Shift+F5';
    e.preventDefault();e.stopImmediatePropagation();
    if(!e.repeat)parent.postMessage({playerKey:key},'*');
  },true);
  window.addEventListener('keydown',e=>{
    if (!active || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || typing(e) ||
        ([' ','Enter'].includes(e.key) && e.target.matches?.(controls+':focus-visible'))) return;
    if (['ArrowLeft','ArrowUp','ArrowRight','ArrowDown','PageUp','PageDown','Escape',' ','Home','End','g','G','?'].includes(e.key) ||
        (presenting && (/^[0-9bwenp]$/i.test(e.key) || ['Enter','Backspace'].includes(e.key)))) {
      e.preventDefault();
      if(!e.repeat || !/^[bwe]$/i.test(e.key)) parent.postMessage({playerKey:e.key},'*');
    }
  });
  // Pages with a playerKey bridge already own their click navigation.
  if (!handlesNavigation) window.addEventListener('click',e=>{
    if (!active || e.defaultPrevented || e.button!==0 || e.altKey || e.metaKey || e.ctrlKey ||
        e.target.closest(controls+',input,textarea,select,label,summary,dialog,video,audio,canvas,[contenteditable]') ||
        document.querySelector('dialog[open]') || !getSelection().isCollapsed) return;
    if (getComputedStyle(e.target).cursor!=='pointer') parent.postMessage({playerBlankClick:true},'*');
  });
}
const sharedFaces=new WeakMap();
function fontBuffers(fonts){
  if(sharedFaces.has(fonts))return sharedFaces.get(fonts);
  const result=[];
  for(const f of fonts){
    try{
      const raw=atob(f.data),bytes=new Uint8Array(raw.length);
      for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
      result.push({family:f.family,weight:f.weight,style:f.style,bytes});
    }catch{}
  }
  sharedFaces.set(fonts,result);return result;
}
window.addEventListener('message',e=>{
  if(!e.data?.needFaces&&!e.data?.facesReady)return;
  const frame=[...document.querySelectorAll('iframe')].find(f=>f.contentWindow===e.source);
  if(!frame?.faces)return;
  if(e.data.needFaces)e.source.postMessage({playerFaces:fontBuffers(frame.faces)},'*');
  else frame.fontDone();
});
function htmlFrame(p,preview=false) {
  const frame=el('iframe',preview?'mini-frame':'slide');
  frame.title=p.name+(preview?' 页面缩略图':'');
  frame.setAttribute('sandbox','allow-scripts');
  frame.referrerPolicy='no-referrer';
  if (preview) {frame.inert=true;frame.tabIndex=-1}
  const csp="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'";
  // Keep the closing tag out of the enclosing offline player's script.
  const handlesNavigation=p.src.includes('playerKey');
  // Also repair previously exported copies of our decks, keeping the user's file intact.
  let html=p.src;
  const sample=html.includes('window.ShuPosters=')||html.includes('window.citrusSources=');
  // Old Citrus files defaulted to a low-resolution comparison overlay. Upgrade
  // the frame copy only, including cached recent documents from version 0.3.0.
  if (sample && html.includes("toggleMode(params.get('mode')!=='build')")) {
    html=html.replace("toggleMode(params.get('mode')!=='build')","toggleMode(false)");
    if (html.includes('const clean=true'))
      html=html.replace(/window\.citrusSources=\[[^\]]*\](?=<\/script>)/,'window.citrusSources=[]');
  }
  if (sample && html.includes('window.ShuPosters=')){
    html=html.replace('Math.min(shell.clientWidth/w,shell.clientHeight/h)',
      "((clean||state.contains('full')) && Math.abs(shell.clientWidth/shell.clientHeight-16/9)<.01 ? Math.max : Math.min)(shell.clientWidth/w,shell.clientHeight/h)")
      .replace('见证中华文明<br>多元一体','见证<span style="white-space:nowrap">中华文明</span>多元一体');
  }
  const style=String(/* EXAMPLE_STYLES */);
  let extraStyle='';
  if (sample && !html.includes(style)) {
    if (html.includes("<style id='player-example-style'>"))
      html=html.replace(/<style id='player-example-style'>[\s\S]*?<\/style>/,"<style id='player-example-style'>"+style+"</style>");
    else extraStyle='<style>'+style+'</style>';
  }
  if(p.fonts?.length){
    frame.faces=p.fonts;
    frame.faceReady=new Promise(resolve=>{frame.fontDone=resolve;setTimeout(resolve,4000)});
  }
  frame.srcdoc='<!doctype html><meta charset=utf-8><meta http-equiv="Content-Security-Policy" content="'+csp+'">'+
    extraStyle+'<script>('+slideRuntime.toString()+')('+preview+','+handlesNavigation+','+wheelDelta.toString()+','+Boolean(frame.faces)+')<'+'/script>'+html;
  return frame;
}
function sendState(layer) {
  const f=layer.querySelector('iframe');
  f?.contentWindow?.postMessage({type:'player-state',showing,active:!layer.inert && !$('shell').hidden,hints:visibleHints()},'*');
}
const scaledPreviews=new ResizeObserver(entries=>{
  for(const e of entries) {
    const frame=e.target.querySelector('iframe');
    if (frame && e.contentRect.width) frame.style.transform='scale('+(e.contentRect.width/1280)+')';
  }
});
// Keep recently scrolled PPTX thumbnails mounted, even while presenting.
const parked=new Map();
function forgetPreview(target){
  parked.delete(target);
  scaledPreviews.unobserve(target);
  target.querySelector('iframe')?.remove();
}
const visiblePreviews=new IntersectionObserver(entries=>{
  for (const {target,isIntersecting} of entries) {
    if (!target.isConnected) continue;
    const frame=target.querySelector('iframe');
    if (!isIntersecting) {
      if(!frame)continue;
      if(!target.page?.fonts){forgetPreview(target);continue}
      parked.set(target,target.page.src.length);
      let size=0;
      for(const bytes of parked.values())size+=bytes;
      while(parked.size>12||size>96*1024*1024){
        const oldest=parked.keys().next().value;
        size-=parked.get(oldest);forgetPreview(oldest);
      }
      continue;
    }
    parked.delete(target);
    if (!frame && target.page) {
      const f=htmlFrame(target.page,true);
      f.style.height=Math.round(1280/target.page.ratio)+'px';
      f.style.transform='scale('+(target.clientWidth/1280)+')';
      target.prepend(f);
      scaledPreviews.observe(target);
    }
  }
});
function releasePreviews(container) {
  for (const n of container.querySelectorAll('.html-mini')) {
    visiblePreviews.unobserve(n);forgetPreview(n);
    n.replaceChildren();delete n.page;
  }
}
