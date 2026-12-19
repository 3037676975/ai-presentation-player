'use strict';
const $ = id => document.getElementById(id);
const art = {cover:'@art/cover.webp',land:'@art/land.webp',bird:'@art/bird.webp'};
const initial = document.documentElement.cloneNode(true);
let deck = JSON.parse($('deck').textContent);
let at = 0, showing = false, hints = true, showHints = false, dirty = false, busy = false;
const slideCache = new Map();
let warmTimer;
let autoTimer, toastTimer, menuAnchor, wasFull = false, replaceIndex = -1;
const visibleHints = () => showing ? showHints : hints;
const current = () => deck.pages[at];
const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
};
function button(label, fn, cls) {
  const b = el('button',cls,label);
  b.onclick = fn;
  return b;
}
document.querySelectorAll('[data-icon]').forEach(b => {
  const ns = 'http://www.w3.org/2000/svg';
  const icon = document.createElementNS(ns,'svg'), use = document.createElementNS(ns,'use');
  icon.classList.add('icon'); icon.setAttribute('aria-hidden','true');
  use.setAttribute('href','#i-' + b.dataset.icon);
  icon.append(use); b.prepend(icon);
});
function toast(message, duration=2750) {
  clearTimeout(toastTimer);
  $('toast').textContent = message;
  $('toast').classList.add('visible');
  toastTimer = setTimeout(() => $('toast').classList.remove('visible'),duration);
}
function thumbnail(p, i) {
  const b = button('', () => { closeDialog(); go(i); }, 'thumb');
  const image = el('span','mini');
  const pic = art[p.kind] || (p.kind === 'image' && p.src);
  if (pic) image.style.backgroundImage = 'url("' + pic + '")';
  else if (p.kind === 'html') {
    image.classList.add('html-mini');
    image.style.aspectRatio=String(p.ratio);
    image.page=p;
    visiblePreviews.observe(image);
  }
  else image.textContent = 'HTML';
  image.append(el('em','',String(i+1).padStart(2,'0')));
  b.append(image,el('strong','',p.name));
  b.title = p.name;
  b.setAttribute('aria-current',i===at?'page':'false');
  b.classList.toggle('selected',i===at);
  return b;
}
function refresh(target=0) {
  previousPage=-1;painted=null;
  clearTimeout(warmTimer);
  releasePreviews($('thumbs'));
  slideCache.clear();
  $('stage').replaceChildren();
  $('title').textContent = deck.title;
  $('title').title = deck.title;
  document.title = deck.title + ' · AI 演示实验室';
  $('count').textContent = deck.pages.length + ' 页';
  $('thumbs').replaceChildren(...deck.pages.map(thumbnail));
  go(target,true);
}
function story(p) {
  const second = p.kind === 'land';
  const div = el('article','story');
  const ill = el('div', second?'landscape':'detail');
  ill.style.backgroundImage = 'url("' + art.cover + '")';
  const headline = second?'在古蜀，读懂一座城':'凝视青铜面具';
  const explain = second?'从草木掩映的遗址，到成组出土的青铜器。沿着鸭子河畔的线索，走近古蜀人的生活与信仰。':'宽阔的双耳、上挑的眼角、棱角清晰的鼻梁。试着沿轮廓看一圈，找出面具和真实人脸的差别。';
  const action = button(second?'看看面具  →':'观察细节  ＋', () => {
    if (second) {
      const index = deck.pages.findIndex(item => item.kind==='bird');
      if (index>=0) return go(index);
    }
    panel('面具的眼睛');
    para('把视线放在双眼和眉弓上。突出的眼部与压低的眉线，让平面的轮廓有了强烈的空间感。');
    actions(button('返回画面',closeDialog,'primary'));
  },visibleHints()?'hint':'');
  div.append(ill,el('label','',second?'古蜀文明   /   遗址':'古蜀文明   /   器物'),el('h3','',headline),el('p','',explain),action);
  return div;
}
function createSlide(p) {
  if (slideCache.has(p)) return slideCache.get(p);
  const layer=el('div','slide-layer');
  let content;
  if (p.kind==='html') {
    content=htmlFrame(p);
    content.onload=()=>sendState(layer);
  } else if (p.kind==='land'||p.kind==='bird') {
    content=story(p); content.classList.add('slide');
  } else {
    content=el('img',p.kind==='cover'?'slide cover':'slide');
    content.src=p.kind==='cover'?art.cover:p.src;
    content.alt=p.name; content.draggable=false;
  }
  layer.inert=true;
  layer.ready=new Promise(done=>{
    if(!['IFRAME','IMG'].includes(content.tagName))return done();
    content.addEventListener('load',done,{once:true});
    content.addEventListener('error',done,{once:true});
    if(content.tagName==='IMG'&&content.complete)done();
  }).then(()=>content.faceReady).then(()=>{layer.loaded=true});
  layer.append(content);
  slideCache.set(p,layer);
  return layer;
}
let previousPage=-1,painted=null;
function primeAdjacent(){
  clearTimeout(warmTimer);
  // Keep the current frame and a bounded working set. Prefer recent jumps.
  const budget=110*1024*1024;
  const limit=current().fonts?7:3;
  let used=0,kept=0;
  for(const [page,layer] of [...slideCache].reverse()){
    const bytes=page.src?.length||0;
    if(layer!==painted&&page!==current()&&(kept>=limit||used+bytes>budget)){
      layer.remove();slideCache.delete(page);
    }else{used+=bytes;kept++}
  }
  const index=at;
  const queue=[index+1,index-1];
  function warm(){
    if(index!==at||!queue.length)return;
    const page=deck.pages[queue.shift()];
    if(page&&!slideCache.has(page)&&used+(page.src?.length||0)<=budget){
      if(slideCache.size>=limit){
        const victim=[...slideCache].find(([p,l])=>p!==current()&&l!==painted&&Math.abs(deck.pages.indexOf(p)-at)>1);
        if(!victim)return;
        victim[1].remove();slideCache.delete(victim[0]);
      }
      used+=page.src?.length||0;
      $('stage').append(createSlide(page));
    }
    if(queue.length)warmTimer=setTimeout(warm,24);
  }
  warmTimer=setTimeout(warm,65);
}
function reveal(layer){
  if(!layer.isConnected||layer.inert)return;
  if(painted&&painted!==layer)painted.classList.remove('hold');
  painted=layer;
  layer.classList.remove('pending','hold');
  layout();
}
function layout() {
  if(!deck || $('shell').hidden || !current()) return;
  const box = $('viewport'), stage = $('stage');
  const ratio = current().kind==='html' && current().src.includes('window.ShuPosters=') ? 16/9 : current().ratio || 16/9;
  const width = box.clientWidth, height = box.clientHeight;
  const factor = Math.min(width, height*ratio);
  stage.style.width = factor + 'px';
  stage.style.height = (factor/ratio) + 'px';
  box.style.justifyContent = factor>width+1 ? 'flex-start':'center';
  box.style.alignItems = factor/ratio>height+1 ? 'flex-start':'center';
  box.style.overflow = 'hidden';
}
let importing=null;
function go(i, force=false) {
  if(importing&&i===deck.pages.length&&i<importing.total){
    importing.advance=true;return;
  }
  if(importing)importing.advance=false;
  if (i<0 || i>=deck.pages.length) {
    if (autoTimer) stopAuto();
    if (showing) return;
    toast(i<0?'已经是第一页':'已经是最后一页',1450); return;
  }
  if (at===i && !force) {layout();return;}
  // Move keyboard focus out of a page before hiding its frame. Otherwise
  // rapid Esc or arrow presses may still be delivered to the old document.
  if (showing || $('stage').contains(document.activeElement))
    $('viewport').focus({preventScroll:true});
  if(!force)previousPage=at;
  resetZoom();dismissTools();
  at=i;savePosition();if(modifying)syncDraft();
  const pageNo = (at+1)+' / '+deck.pages.length;
  for (const id of ['pos','page']) $(id).textContent = pageNo;
  for (const [idx,b] of Array.from($('thumbs').children).entries()) {
    b.classList.toggle('selected',idx===at);
    b.setAttribute('aria-current',idx===at?'page':'false');
    if (idx===at) { const r=b.getBoundingClientRect(), box=$('thumbs').getBoundingClientRect(); if(r.top<box.top||r.bottom>box.bottom)b.scrollIntoView({block:'nearest'}); }
  }
  const slide = createSlide(current());
  slideCache.delete(current());slideCache.set(current(),slide);
  if(!painted)layout();
  const waiting=painted&&painted!==slide&&!slide.loaded;
  if(waiting)painted.classList.add('hold');
  slide.classList.toggle('pending',!!waiting);
  for (const layer of $('stage').querySelectorAll(':scope > .slide-layer')) {
    if (layer===slide || layer.inert) continue;
    layer.inert=true;
    layer.classList.remove('transition');
    sendState(layer);
  }
  slide.inert=false;
  if (!slide.isConnected) $('stage').append(slide);
  sendState(slide);
  if(waiting){
    slide.ready.then(()=>requestAnimationFrame(()=>reveal(slide)));
    setTimeout(()=>reveal(slide),4000);
  }else reveal(slide);
  updateSpeaker();
  if (current().kind==='cover' && !slide.querySelector('.hotspot')) {
    for (const [kind,region,label] of [['bird','mask','查看青铜面具'],['land','museum','探索古蜀文明']]) {
      const idx=deck.pages.findIndex(item=>item.kind===kind);
      if (idx<0) continue;
      const spot=button('',()=>go(idx),'hotspot '+region);
      spot.setAttribute('aria-label',label);
      spot.dataset.caption=label+'  →';
      spot.append(el('span','hotspot-dot'));
      slide.append(spot);
    }
  }
  drawOverlay();
  primeAdjacent();
  $('viewport').scrollTo(0,0);
}
const prev = () => go(at-1), next = () => go(at+1);
new ResizeObserver(layout).observe($('viewport'));
function stopAuto() { clearInterval(autoTimer); autoTimer=null; }
let fullscreenRequest=Promise.resolve(),enteringFullscreen=false;
async function play(automatic=false) {
  if (showing || !deck || $('shell').hidden) return;
  if(modifying)setModify(false);
  if(importing)importing.played=true;else recordPlay();
  wasFull = !!document.fullscreenElement;
  closeMenu();
  clearTimeout(toastTimer);$('toast').classList.remove('visible');
  startedAt=Date.now();showing=true;showHints=false;document.body.classList.add('showing');
  syncHints();
  document.querySelectorAll('header,aside,footer').forEach(a=>a.inert=true);
  $('viewport').focus({preventScroll:true});
  layout();
  $('viewport').scrollTo(0,0);
  if (automatic) autoTimer = setInterval(next,6000);
  if (!wasFull) {
    try {
      enteringFullscreen=true;
      fullscreenRequest=document.documentElement.requestFullscreen();
      await fullscreenRequest;
      // Esc can be received while WebView2 is still entering full screen.
      if(!showing&&document.fullscreenElement)await document.exitFullscreen();
    }
    catch { /* Continue in borderless presentation mode inside this window. */ }
    finally {enteringFullscreen=false}
  }
}
function stop() {
  if (!showing) return;
  closeSpeaker();dismissTools();resetZoom();laser=false;eraser=false;showing=false;stopAuto();resetPresentation();syncHints();
  document.body.classList.remove('showing');
  document.querySelectorAll('header,aside,footer').forEach(a=>a.inert=false);
  // Don't accept a shelf click while the native window is still resizing.
  const shelf=$('myFiles');
  shelf.disabled=true;
  const restore=()=>requestAnimationFrame(()=>requestAnimationFrame(()=>{shelf.disabled=false}));
  (document.fullscreenElement ? document.exitFullscreen().catch(()=>{}) : fullscreenRequest.catch(()=>{})).then(async()=>{
    if(!showing&&document.fullscreenElement)await new Promise(done=>setTimeout(done,90));
  }).then(restore,restore);
  setTimeout(()=>{shelf.disabled=false},800);
  $('viewport').scrollTo(0,0);
  layout();
}
document.addEventListener('fullscreenchange',()=>{
  // An exit event can arrive after the user has already restarted with F5.
  if (!document.fullscreenElement && showing && !enteringFullscreen) stop();
  requestAnimationFrame(layout);
  $('full').querySelector('span').textContent=document.fullscreenElement?'退出全屏':'全屏预览';
  layout();
});
$('curtain').onclick=()=>screenColor();
$('viewport').addEventListener('wheel',viewportWheel,{passive:false});
$('stage').onclick=e=>{
  if (showing && !e.target.closest('button,iframe')) {
    const x=e.clientX-$('stage').getBoundingClientRect().left;
    x<$('stage').clientWidth*.22 ? prev():next();
  }
};
let touch;
$('stage').ontouchstart=e=>{ touch=e.touches[0].clientX };
$('stage').ontouchend=e=>{
  const dx=e.changedTouches[0].clientX-touch;
  if (Math.abs(dx)>65) {e.preventDefault(); dx>0?prev():next();}
};
function closeDialog() { $('modal').close(); }
$('modal').addEventListener('close',()=>{if(!$('modal').open) {releasePreviews($('panel'));$('panel').replaceChildren()}});
function panel(title) {
  stopAuto(); closeMenu();
  $('modal').querySelector('h2').textContent=title;
  releasePreviews($('panel'));
  $('panel').replaceChildren();
  if (!$('modal').open) $('modal').showModal();
}
function para(text) { $('panel').append(el('p','',text)); }
function actions(...buttons) { const row=el('div','actions'); row.append(...buttons); $('panel').append(row); }
function confirmAction(title,text,yes,fn) {
  panel(title); para(text);
  actions(button('取消',closeDialog),button(yes,()=>{closeDialog();fn()},'primary'));
}
function catalog() {
  panel(showing?'页面目录':'页面管理');
  if(!showing){
    const manage=button('编辑页面与备注',edit,'outline');manage.id='edit';
    manage.disabled=busy;$('panel').append(manage);
  }
  $('panel').append(...deck.pages.map(thumbnail));
  $('panel').querySelector('.selected').scrollIntoView({block:'nearest'});
}
function edit() {
  if (busy) return;
  // Keep content strings shared. Mutations affect only this dialog until applied.
  const draft=deck.pages.map(p=>{const copy={...p};if(work.has(p))work.set(copy,work.get(p));return copy});
  let index=at, loading=false;
  panel('编辑页面与备注');
  const editor=el('div','editor');
  const info=el('div','edit-info');
  const rows=el('div','page-list');
  const field=(text,value,tag='input')=>{
    const label=el('label','',text), input=el(tag);
    input.maxLength=tag==='input'?80:1000;
    input.value=value;
    label.append(input);info.append(label);return input;
  };
  const title=field('演示名称',deck.title);
  const name=field('页面名称',current().name);
  const notes=field('讲解备注',current().notes||'','textarea');
  notes.rows=3;notes.placeholder='仅在预览时查看';
  const bar=el('div','tabs');
  const status=el('p','edit-status','修改仅在应用后生效，另存为 HTML 可保留修改。');
  status.role='status';
  const savePage=()=>{
    draft[index].name=name.value.trim()||draft[index].name;
    draft[index].notes=notes.value.trim();
  };
  const select=(i)=>{
    if (loading || i===index) return;
    savePage();index=i;render();
  };
  const move=delta=>{
    savePage();
    const target=index+delta;
    if (!draft[target]) return;
    draft.splice(target,0,draft.splice(index,1)[0]);
    index=target;render();
  };
  const earlier=button('上移',()=>move(-1)), later=button('下移',()=>move(1));
  const picker=el('input');picker.type='file';picker.accept=$('picker').accept;picker.hidden=true;
  const replace=button('替换此页',()=>{picker.value='';picker.click()});
  picker.onchange=async()=>{
    if (!picker.files.length || loading) return;
    savePage();loading=true;
    status.textContent='正在读取替换文件…';
    for (const b of editor.parentNode.querySelectorAll('button:not(.cancel)')) b.disabled=true;
    try {
      const {pages}=await parseFiles([...picker.files]);
      if (pages.length!==1) throw Error('请选择单页文件。多页演示可用「更多 → 追加页面」。');
      draft[index]={...pages[0],notes:draft[index].notes};
      status.textContent='已替换第 '+(index+1)+' 页，点击应用后生效。';
    } catch(e) {status.textContent=e.message||'无法读取文件'}
    finally {
      loading=false;
      if (editor.isConnected && $('modal').open) {
        for(const b of editor.parentNode.querySelectorAll('button')) b.disabled=false;
        render();
      }
    }
  };
  const remove=button('删除此页',()=>{
    if (draft.length<2) return;
    const removed=draft.splice(index,1)[0];
    const position=index;
    index=Math.min(index,draft.length-1);
    render();
    status.replaceChildren('已删除「'+removed.name+'」 ',button('撤销',()=>{
      savePage();draft.splice(position,0,removed);index=position;render();
      status.textContent='已撤销删除。';
    },'undo'));
  },'danger');
  bar.append(earlier,later,replace,remove,picker);
  info.append(bar);
  editor.append(rows,info);
  $('panel').append(editor,status);
  const apply=exportFile=>{
    if (loading) return;
    savePage();
    deck={title:title.value.trim()||deck.title,pages:draft};
    dirty=true;markEdited();
    closeDialog();refresh(index);
    if (exportFile) saveDeck();
    else toast('已应用修改，可通过「分享」另存为 HTML');
  };
  actions(button('取消',closeDialog,'cancel'),button('另存为 HTML',()=>apply(true)),button('应用修改',()=>apply(false),'primary'));
  function render() {
    name.value=draft[index].name;
    notes.value=draft[index].notes||'';
    earlier.disabled=index===0;later.disabled=index===draft.length-1;
    remove.disabled=draft.length===1;
    rows.replaceChildren(...draft.map((p,i)=>{
      const row=button('',()=>select(i),'page-row');
      row.title=p.name;row.setAttribute('aria-current',i===index?'page':'false');
      row.append(el('small','',String(i+1).padStart(2,'0')),el('span','',p.name));
      return row;
    }));
    rows.children[index].scrollIntoView({block:'nearest'});
  }
  name.oninput=()=>{rows.children[index].lastElementChild.textContent=name.value.trim()||draft[index].name};
  render();
  title.focus({preventScroll:true});
}
function deckHTML() {
  const doc=initial.cloneNode(true);
  const manifest=doc.ownerDocument.createElement('script');
  manifest.type='application/json';manifest.id='html-presentation-manifest';
  const file={...deck,format:'open-html-presentation',formatVersion:'1.0.0'};
  const sets=[];
  file.pages=deck.pages.map(p=>{
    if(!p.fonts?.length)return p;
    if(!sets.includes(p.fonts))sets.push(p.fonts);
    return {...p,fonts:undefined,fontSet:sets.indexOf(p.fonts)};
  });
  if(sets.length)file.fontSets=sets;
  manifest.textContent=JSON.stringify({format:file.format,formatVersion:file.formatVersion,
    title:file.title,creator:'AI 演示实验室',entry:'self-contained-html',deckId:'deck',
    packaging:{singleFile:true,assetsEmbedded:true,externalRuntimeDependencies:[]},
    player:{embedded:true},content:{pages:file.pages.length,interactive:file.pages.some(p=>p.kind!=='image'),supportsOffline:true}
  }).replace(/</g,'\\u003c');
  doc.querySelector('#deck').before(manifest);
  doc.querySelector('#deck').textContent=JSON.stringify(file).replace(/</g,'\\u003c');
  doc.querySelector('title').textContent=deck.title;
  return '<!doctype html>\n' + doc.outerHTML;
}
function saveDeck() {
  if(busy)return toast('页面仍在加载，请稍后导出');
  const blob=new Blob([deckHTML()],{type:'text/html;charset=utf-8'});
  const url=URL.createObjectURL(blob), link=el('a');
  link.href=url;
  link.download=(deck.title.replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').trim()||'演示')+'.html';
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),120000);closeDialog();
}
function share() {
  if(busy)return toast('页面仍在加载，请稍后分享');
  panel('分享演示');
  para(deck.title+' · '+deck.pages.length+' 页');
  para('将播放器、当前页面和备注合成一个 HTML 文件。收件人可用新版 Edge 或 Chrome 离线打开。');
  if (deck.pages.some(p=>p.kind==='html')) para('包含交互脚本，请只分享你信任的页面。');
  actions(button('取消',closeDialog),button('导出离线演示',saveDeck,'primary'));
}
function help() {
  panel('操作指南');
  for (const [label,key] of [['选择演示文件','Ctrl + O'],['下一页','滚轮向下 / → / 空格 / Enter / N'],['上一页','滚轮向上 / ← / 退格 / P'],['首尾页','Home  /  End'],['从第一页放映','F5'],['从当前页放映','Shift + F5'],['跳转到指定页','数字 + Enter'],['黑屏 / 白屏','B / W'],['画笔 / 指针','Ctrl + P / Ctrl + A'],['清除本页笔迹','E'],['退出放映','Esc'],['交互圆点','H'],['页面目录','G'],['导出离线演示','Ctrl + S']]) {
    const row=el('div','row');row.append(el('span','',label),el('kbd','',key));$('panel').append(row);
  }
  para('在预览画面或放映画面上滚动鼠标滚轮即可翻页。放映时按 B 或 W 临时遮屏，再按一次恢复。笔迹在退出放映时清除。');
  para('可多选图片或自包含 HTML，支持导入本播放器导出的多页演示。交互 HTML 在隔离窗口内运行，外部依赖需要提前内嵌。请使用可信文件。');
  para('PPTX 由内置的 PPTXjs 离线渲染。支持母版、分组和中文字体。缺少原字体时会替换，复杂图表可能有差异，原生动画和音视频暂不播放。');
  para('AI 演示实验室 · Windows 播放器 0.5.1');
}
function closeMenu() {
  $('menu').hidden=true;
  if(menuAnchor) menuAnchor.setAttribute('aria-expanded','false');
  menuAnchor=null;
}
function menu(id,items) {
  const anchor=$(id), node=$('menu');
  if (menuAnchor===anchor) return closeMenu();
  closeMenu();menuAnchor=anchor;anchor.setAttribute('aria-expanded','true');
  node.replaceChildren();
  for (const [label,fn,hint] of items) {
    const b=button(label,()=>{closeMenu();fn()});
    if (hint) b.append(el('small','',hint));
    node.append(b);
  }
  node.hidden=false;
  const r=anchor.getBoundingClientRect();
  node.style.left=Math.max(8,Math.min(innerWidth-node.offsetWidth-8,r.right-node.offsetWidth))+'px';
  node.style.top=(r.bottom+10)+'px';
  node.firstElementChild.focus({preventScroll:true});
}
document.addEventListener('pointerdown',e=>{
  if (menuAnchor && !menuAnchor.contains(e.target) && !$('menu').contains(e.target)) closeMenu();
});
window.addEventListener('resize',closeMenu);
$('more').onclick=()=>menu('more',[
  ['追加页面',()=>pick(-2)], ['自动放映',()=>play(true),'6 秒/页'],
  ['讲解备注',()=>{panel('讲解备注');para(current().notes||'尚未填写。可在「页面管理」中添加备注。')}],
  ['操作指南',help,'?']
]);
function syncHints() {
  const on=visibleHints();
  $('tips').setAttribute('aria-checked',String(hints));
  $('stage').classList.toggle('no-hints',!on);
  $('stage').querySelectorAll('.story button').forEach(b=>b.classList.toggle('hint',on));
  for (const layer of slideCache.values()) sendState(layer);
}
function toggleHints() {
  if (showing) showHints=!showHints;
  else hints=!hints;
  syncHints();
}
$('tips').onclick=toggleHints;
$('full').onclick=async()=>{
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch { toast('暂时无法进入全屏预览'); }
};
$('play').onclick=()=>play();$('share').onclick=share;
$('prev').onclick=prev;$('next').onclick=next;$('page').onclick=$('catalog').onclick=catalog;
document.querySelector('[data-do=close]').onclick=closeDialog;
function keyAction(key) {
  if ($('modal').open || $('shell').hidden) return false;
  if(key==='Alt+F5'){openSpeaker();return true}
  if (presentationKey(key)) return true;
  if (menuAnchor && key==='Escape') {closeMenu();return true}
  const action=({__proto__:null,ArrowLeft:prev,ArrowUp:prev,PageUp:prev,ArrowRight:next,ArrowDown:next,PageDown:next,
    ' ':next,Home:()=>go(0),End:()=>go(deck.pages.length-1),Escape:()=>{if(showing) stop();else if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})},F5:()=>{if(!showing){go(0);play()}},'Shift+F5':()=>play(),h:toggleHints,H:toggleHints,g:catalog,G:catalog,'?':help})[key];
  if (typeof action==='function') {action();return true}
  return false;
}
document.addEventListener('keydown',e=>{
  if(e.target.closest?.('#composer')){if(e.key==='Escape')setModify(false);return}
  if(e.altKey&&e.key==='F5'&&deck&&!$('shell').hidden){e.preventDefault();openSpeaker();return}
  if (toolsPanel&&e.key==='Enter')return;
  if (e.defaultPrevented || $('modal').open || e.altKey) return;
  if ($('shell').hidden) {
    if (e.key==='Escape' && deck) $('backToDeck').click();
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase()==='o') {e.preventDefault();pick()}
    return;
  }
  if (e.ctrlKey || e.metaKey) {
    if (showing && e.ctrlKey && /^[apbw]$/i.test(e.key)) {
      e.preventDefault();
      if (!e.repeat) keyAction(/^[ap]$/i.test(e.key)?'Ctrl+'+e.key.toLowerCase():e.key);
      return;
    }
    if (!showing && ['o','s'].includes(e.key.toLowerCase())) {
      e.preventDefault();e.key.toLowerCase()==='o'?pick():share();
    }
    return;
  }
  if (e.key===' ' && e.target.matches('button:focus-visible') && !showing) return;
  if (e.repeat && /^[hbwe]$/i.test(e.key)) return;
  if (keyAction(e.key==='F5' && e.shiftKey?'Shift+F5':e.key)) e.preventDefault();
});
window.addEventListener('message',e=>{
  if ($('shell').hidden) return;
  const frame=slideCache.get(current())?.querySelector('iframe');
  if (!frame || e.source!==frame.contentWindow || !$('curtain').hidden || penMode) return;
  if(showing&&e.data?.showMenu&&Number.isFinite(e.data.x)&&Number.isFinite(e.data.y)){
    const r=frame.getBoundingClientRect();
    showTools(r.left+r.width*e.data.x,r.top+r.height*e.data.y);return;
  }
  if (Number.isFinite(e.data?.playerWheel)) {turnWheel(e.data.playerWheel);return}
  if (showing && !$('modal').open && e.data?.playerBlankClick) {next();return}
  const key=e.data?.playerKey;
  if(typeof key==='string' && (['Alt+F5','ArrowLeft','ArrowUp','ArrowRight','ArrowDown','PageUp','PageDown','Escape',' ','F5','Shift+F5','Home','End','g','G','h','H','?','Enter','Backspace','Ctrl+p','Ctrl+a'].includes(key) || /^[bwenp0-9]$/i.test(key)))
    keyAction(key);
});
function pick(target=-1) {
  if (busy) return;
  replaceIndex=target;$('picker').value='';$('picker').click();
}
$('import').onclick=()=>pick();
$('picker').onchange=e=>loadFiles([...e.target.files],replaceIndex);
for(const type of ['dragenter','dragover','dragleave','drop']) document.addEventListener(type,e=>{
  e.preventDefault();
  if (type==='dragleave' && e.relatedTarget) return;
  $('drop').hidden=(type==='drop'||type==='dragleave'||showing||$('modal').open);
  if (type==='drop'&&!showing&&!$('modal').open) loadFiles([...e.dataTransfer.files],-1);
});
function dataURL(blob) {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader(); reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(new Error('读取文件失败'));reader.readAsDataURL(blob);
  });
}
async function parseFiles(files) {
  if (files.length>150 || files.reduce((v,f)=>v+f.size,0)>100*1024*1024)
    throw Error('每次最多导入 150 个文件，合计不超过 100 MB。');
    const pages=[];let ppt=false, savedTitle='';
    for (const file of files) {
      const name=file.name.replace(/\.[^.]+$/,'');
      if (/\.pptx$/i.test(file.name)) {
        toast('正在读取 PPTX…',120000);
        const slides=await readPptx(file,n=>toast('正在排版 · 第 '+n+' 页',120000));
        if(slides.some(s=>s.kind==='image')) pages.basic=true;
        pages.push(...slides);
        ppt=true;
      } else if (/\.html?$/i.test(file.name)) {
        const src=await file.text();
        const xml=new DOMParser().parseFromString(src,'text/html');
        const saved=xml.querySelector('script#deck[type="application/json"]');
        if (saved && saved.textContent.trim()!=='null') {
          const data=JSON.parse(saved.textContent);
          validate(data);
          if (files.length===1 && typeof data.title==='string') savedTitle=data.title.trim().slice(0,80);
          pages.push(...data.pages);
        } else pages.push({kind:'html',name,src,ratio:16/9});
      } else if (/\.(png|jpe?g|webp|gif)$/i.test(file.name)) {
        const src=await dataURL(file),img=new Image();img.src=src;await img.decode();
        pages.push({kind:'image',name,src,ratio:img.naturalWidth/img.naturalHeight});
      } else throw new Error('请导入 HTML、PPTX、PNG、JPG、WebP 或 GIF 文件。');
    }
    if (!pages.length) throw new Error('没有找到可预览的页面。');
    return {pages,ppt,savedTitle};
}
async function streamPptx(file,target){
  const adding=target===-2||target>=0;
  const base=adding?deck.pages.length-(target>=0?1:0):0;
  const origin=adding?null:{id:library?await fingerprint([file]):null,type:'PPTX',filename:file.name};
  let count=0;
  const emit=async(page,total)=>{
    if(base+total>200)throw Error('单个演示最多支持 200 页。');
    if(!count){
      importing={total:base+total};
      if(!adding)setDeck({title:file.name.slice(0,-5),pages:[page]},origin);
      else{
        const start=target>=0?target:base;
        deck.pages.splice(start,target>=0?1:0,page);
        dirty=true;markEdited();refresh(start);
      }
      clearTimeout(toastTimer);$('toast').classList.remove('visible');
    }else{
      const i=target>=0?target+count:deck.pages.length;
      deck.pages.splice(i,0,page);
      if(i===deck.pages.length-1)$('thumbs').append(thumbnail(page,i));
      else{
        // Only the suffix changes indices when replacing a slide.
        if(at>=i)at++;
        const thumbs=$('thumbs');
        for(const b of [...thumbs.children].slice(i)){releasePreviews(b);b.remove()}
        for(let j=i;j<deck.pages.length;j++)thumbs.append(thumbnail(deck.pages[j],j));
      }
      if(importing.advance)go(i);
    }
    count++;
    if(count===at+2){primeAdjacent();updateSpeaker()}
    $('count').textContent=(base+count)+' / '+(base+total)+' 页';
    for(const id of ['pos','page'])$(id).textContent=(at+1)+' / '+(base+total);
    // Return control to the browser between pages, also when minimized.
    if(count===1&&total>1){
      const frame=slideCache.get(current())?.querySelector('iframe');
      if(frame)await new Promise(done=>{
        const timer=setTimeout(done,1400);
        slideCache.get(current()).ready.then(()=>{clearTimeout(timer);done()});
      });
    }
    if(count<total)await new Promise(done=>setTimeout(done,count===1?40:16));
  };
  try{
    const pages=await readPptx(file,()=>{},emit);
    if(!count)for(const p of pages)await emit(p,pages.length);
    if(!showing)toast(pages.some(p=>p.kind==='image')?'部分页面使用简化预览':'PPTX 已导入 · '+count+' 页',1900);
  }catch(err){
    if(!count)throw err;
    dirty=true;markEdited();
    toast('已打开前 '+count+' 页，后续页面加载失败。'+err.message,6000);
  }finally{
    const state=importing;importing=null;
    if(state){
      $('count').textContent=deck.pages.length+' 页';
      for(const id of ['pos','page'])$(id).textContent=(at+1)+' / '+deck.pages.length;
      if(state.played&&count+base===state.total)recordPlay();
    }
  }
}
async function loadFiles(files,target) {
  if (!files.length || busy) return;
  if (target===-1 && dirty) return confirmAction('替换当前演示','当前修改将被替换，请先导出需要保留的内容。','继续导入',()=>loadFiles(files,-3));
  busy=true;
  try {
    toast('正在读取本地文件…',120000);
    if(files.length===1&&/\.pptx$/i.test(files[0].name)&&files[0].size<=100*1024*1024)
      return await streamPptx(files[0],target);
    const {pages,ppt,savedTitle}=await parseFiles(files);
    if(pages.length+(target===-2||target>=0?deck.pages.length-(target>=0?1:0):0)>200)
      throw new Error('单个演示最多支持 200 页。');
    let start=0;
    if (target===-2) {start=deck.pages.length;deck.pages.push(...pages);dirty=true}
    else if (target>=0) {start=target;deck.pages.splice(target,1,...pages);dirty=true}
    else {
      const filename=files[0].name;
      const type=files.length>1?'组合':ppt?'PPTX':/\.html?$/i.test(filename)?'HTML':'图片';
      const id=library?await fingerprint(files):null;
      setDeck({title:savedTitle||filename.replace(/\.[^.]+$/,'')||'新演示',pages},
        {id,type,filename:files.length>1?filename+' 等 '+files.length+' 个文件':filename});
    }
    if (target===-2 || target>=0) {markEdited();refresh(start)}
    toast(ppt&&pages.basic?'已使用简化预览，部分内容可能缺失。':ppt?'PPTX 已导入 · '+pages.length+' 页 · 静态放映':'已导入 '+pages.length+' 页',ppt?6000:1900);
  } catch(err) {toast(err.message||'无法读取文件',4800)}
  finally {busy=false}
}
function validate(data) {
  const fail=()=>{throw new Error('演示文件格式有误，请重新导出。')};
  if (data?.format!=null && data.format!=='open-html-presentation') fail();
  if (data?.formatVersion!=null && !/^1\.\d+\.\d+$/.test(data.formatVersion))
    throw new Error('此文件的格式版本暂不受支持，请使用 1.x 版本。');
  if (!Array.isArray(data?.pages)||!data.pages.length||data.pages.length>200) fail();
  for(const p of data.pages) {
    if (!p||typeof p.name!=='string'||(p.notes!=null && typeof p.notes!=='string')||!(p.ratio>0&&Number.isFinite(p.ratio))||
        !['image','html','cover','land','bird'].includes(p.kind)) fail();
    if(p.fontSet!=null){
      if(!Number.isInteger(p.fontSet)||!Array.isArray(data.fontSets?.[p.fontSet]))fail();
      p.fonts=data.fontSets[p.fontSet];delete p.fontSet;
    }
    if(p.fonts!=null&&!Array.isArray(p.fonts))fail();
    if (p.kind==='html'&&typeof p.src!=='string') fail();
    if (p.kind==='image'&&!/^data:image\/(png|jpeg|gif|webp);base64,[a-z0-9+/=]+$/i.test(p.src)) fail();
  }
}
// Session-only drafts. Never serialize reference images or prompts into the presentation.
const work=new WeakMap();
let modifying=false,task='visual';
function activeDraft(){
  const page=current();
  if(!work.has(page))work.set(page,{});
  return work.get(page)[task]??={text:'',scope:0,undo:[],history:[]};
}
function syncDraft(){
  const d=activeDraft(),visual=task==='visual';
  $('visual').setAttribute('aria-pressed',visual);
  $('motion').setAttribute('aria-pressed',!visual);
  $('modeInfo').textContent=visual?'效果图设计':'HTML 复刻与动画';
  $('requestText').placeholder=visual?'描述想要的画面，或上传参考图…':'例如，点击青铜面具，淡入文物介绍卡片…';
  $('requestText').value=d.text;
  $('scope').selectedIndex=d.scope;
  $('attachment').hidden=!d.file;
  const img=$('attachment').querySelector('img');
  if(img.src)URL.revokeObjectURL(img.src);
  img.removeAttribute('src');
  if(d.file)img.src=URL.createObjectURL(d.file);
  $('attach').querySelector('span').textContent=d.file?'替换图片':visual?'上传参考图':'添加素材';
  $('undoPrompt').disabled=!d.undo.length;
}
function setModify(on){
  modifying=on;
  $('shell').classList.toggle('modifying',on);
  $('previewMode').setAttribute('aria-pressed',!on);
  $('modifyMode').setAttribute('aria-pressed',on);
  $('composer').hidden=$('modeInfo').hidden=!on;
  if(on)syncDraft();
  requestAnimationFrame(layout);
}
$('previewMode').onclick=()=>setModify(false);
$('modifyMode').onclick=()=>setModify(true);
for(const t of ['visual','motion'])$(t).onclick=()=>{task=t;syncDraft();$('requestText').focus()};
$('requestText').oninput=e=>{
  const d=activeDraft();
  if(!e.isComposing){d.undo.push(d.text);if(d.undo.length>50)d.undo.shift()}
  d.text=e.target.value;$('undoPrompt').disabled=!d.undo.length;
};
$('scope').onchange=e=>activeDraft().scope=e.target.selectedIndex;
$('undoPrompt').onclick=()=>{const d=activeDraft();d.text=d.undo.pop()??d.text;syncDraft()};
$('attach').onclick=()=>$('reference').click();
$('reference').onchange=e=>{
  const file=e.target.files[0];e.target.value='';
  if(!file)return;
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>10*1024*1024)return toast('请选择 10 MB 以内的 PNG、JPG 或 WebP 图片');
  activeDraft().file=file;syncDraft();
};
$('attachment').onclick=()=>{delete activeDraft().file;syncDraft()};
$('voice').onclick=()=>toast('语音识别尚未接入，请先输入文字');
$('sendDraft').onclick=()=>{
  const d=activeDraft();
  if(!d.text.trim()&&!d.file){$('requestText').focus();return toast('请输入修改要求或添加图片')}
  d.history.unshift({text:d.text,scope:d.scope,file:d.file});
  d.history.length=Math.min(10,d.history.length);
  toast('已保存到本次会话，未调用 AI，画面保持不变');
};
$('drafts').onclick=()=>{
  const d=activeDraft();
  panel('历史记录 · '+(task==='visual'?'视觉设计':'交互动画'));
  para('第 '+(at+1)+' 页 · 仅保留本次会话最近 10 条草稿，点击可恢复。');
  if(!d.history.length)para('暂无草稿，点击输入框右下角的箭头保存。');
  for(const entry of d.history){
    $('panel').append(button((entry.scope?'全部页面':'仅当前页')+' · '+(entry.text||entry.file.name),()=>{
      d.undo.push(d.text);Object.assign(d,entry);closeDialog();syncDraft();
    },'draft-entry'));
  }
};

if(window.speakerHost)startReceiver();else{
initFiles();
if (deck) {validate(deck);showWorkspace();refresh()}
else startPlayer();

}
