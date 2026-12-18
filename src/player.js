'use strict';
const $ = id => document.getElementById(id);
const art = {cover:'@art/cover.webp',land:'@art/land.webp',bird:'@art/bird.webp'};
const demo = () => ({
  title:'三星堆 · 古蜀文明',
  pages:[
    {kind:'cover',name:'封面',ratio:1192/655},
    {kind:'land',name:'文明探索',ratio:1192/655},
    {kind:'bird',name:'文物细览',ratio:1192/655}
  ]
});
const initial = document.documentElement.cloneNode(true);
let deck = JSON.parse($('deck').textContent) || demo();
let at = 0, mode = 'fit', showing = false, hints = true, dirty = false, busy = false;
const slideCache = new Map();
let warmTimer;
let autoTimer, toastTimer, hideTimer, menuAnchor, wasFull = false, replaceIndex = -1;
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
  },hints?'hint':'');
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
  layer.append(content);
  slideCache.set(p,layer);
  return layer;
}
function primeAdjacent() {
  // Retain adjacent slides with their DOM state, and release distant media.
  for (const [p,layer] of slideCache) {
    if (Math.abs(deck.pages.indexOf(p)-at)>1) {
      layer.remove();slideCache.delete(p);
    }
  }
  clearTimeout(warmTimer);
  warmTimer=setTimeout(()=>{
    for (const i of [at+1,at-1]) {
      const p=deck.pages[i];
      if (p && !slideCache.has(p)) $('stage').append(createSlide(p));
    }
  },90);
}
function layout() {
  const box = $('viewport'), stage = $('stage');
  const ratio = current().ratio || 16/9;
  const width = box.clientWidth, height = box.clientHeight;
  const factor = showing || mode==='fit' ? Math.min(width, height*ratio) : mode==='width' ? width : 1280;
  stage.style.width = factor + 'px';
  stage.style.height = (factor/ratio) + 'px';
  box.style.justifyContent = factor>width+1 ? 'flex-start':'center';
  box.style.alignItems = factor/ratio>height+1 ? 'flex-start':'center';
  box.style.overflow = (showing||mode==='fit')?'hidden':'auto';
}
function go(i, force=false) {
  if (i<0 || i>=deck.pages.length) {
    if (autoTimer) stopAuto();
    toast(i<0?'已经是第一页':'已经是最后一页',1450); return;
  }
  if (at===i && !force) {layout();return;}
  // Move keyboard focus out of a page before hiding its frame. Otherwise
  // rapid Esc or arrow presses may still be delivered to the old document.
  if (showing || $('stage').contains(document.activeElement))
    $('viewport').focus({preventScroll:true});
  at=i;
  const pageNo = (at+1)+' / '+deck.pages.length;
  for (const id of ['pos','page','presentPos']) $(id).textContent = pageNo;
  for (const [idx,b] of Array.from($('thumbs').children).entries()) {
    b.classList.toggle('selected',idx===at);
    b.setAttribute('aria-current',idx===at?'page':'false');
    if (idx===at) { const r=b.getBoundingClientRect(), box=$('thumbs').getBoundingClientRect(); if(r.top<box.top||r.bottom>box.bottom)b.scrollIntoView({block:'nearest'}); }
  }
  layout();
  const slide = createSlide(current());
  for (const layer of $('stage').children) {
    if (layer===slide || layer.inert) continue;
    layer.inert=true;
    layer.classList.remove('transition');
    sendState(layer);
  }
  slide.inert=false;
  if (!slide.isConnected) $('stage').append(slide);
  sendState(slide);
  if (!force) slide.classList.add('transition');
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
  primeAdjacent();
  $('viewport').scrollTo(0,0);
  if (showing) controls();
}
const prev = () => go(at-1), next = () => go(at+1);
new ResizeObserver(layout).observe($('viewport'));
function controls() {
  clearTimeout(hideTimer);
  document.body.classList.add('controls');
  hideTimer = setTimeout(()=>document.body.classList.remove('controls'),2300);
}
function stopAuto() { clearInterval(autoTimer); autoTimer=null; }
async function play(automatic=false) {
  if (showing) return;
  wasFull = !!document.fullscreenElement;
  showing=true; document.body.classList.add('showing');
  document.querySelectorAll('header,aside,footer').forEach(a=>a.inert=true);
  $('viewport').focus({preventScroll:true});
  controls(); layout();
  $('viewport').scrollTo(0,0);
  if (automatic) autoTimer = setInterval(next,6000);
  if (!wasFull) {
    try { await document.documentElement.requestFullscreen(); }
    catch { toast('窗口放映中，按 Esc 退出'); }
  }
}
function stop() {
  if (!showing) return;
  showing=false; stopAuto();
  document.body.classList.remove('showing','controls');
  document.querySelectorAll('header,aside,footer').forEach(a=>a.inert=false);
  if (!wasFull && document.fullscreenElement) document.exitFullscreen().catch(()=>{});
  $('viewport').scrollTo(0,0);
  layout();
}
document.addEventListener('fullscreenchange',()=>{
  if (!document.fullscreenElement && showing) stop();
  requestAnimationFrame(layout);
  $('full').querySelector('span').textContent=document.fullscreenElement?'退出全屏':'全屏';
  layout();
});
$('viewport').addEventListener('pointermove',()=>{if(showing) controls()});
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
$('modal').addEventListener('close',()=>{if(!$('modal').open) releasePreviews($('panel'))});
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
  panel('页面目录');
  $('panel').append(...deck.pages.map(thumbnail));
  $('panel').querySelector('.selected').scrollIntoView({block:'nearest'});
}
function edit() {
  panel('修改演示');
  const field=(text,value,tag='input')=>{
    const label=el('label','',text), input=el(tag);
    input.maxLength=tag==='input'?80:1000;input.value=value;
    label.append(input);$('panel').append(label);return input;
  };
  const title=field('演示名称',deck.title), name=field('第 '+(at+1)+' 页名称',current().name);
  const notes=field('讲解备注（仅预览时查看）',current().notes || '','textarea');
  const save=()=>{
    deck.title=title.value.trim()||deck.title;
    current().name=name.value.trim()||current().name;
    current().notes=notes.value.trim();
    dirty=true;
  };
  const row=el('div','tabs');
  for(const dir of [-1,1]) {
    const move=button(dir<0?'前移一页':'后移一页',()=>{
      save();
      const dest=at+dir;
      deck.pages.splice(dest,0,deck.pages.splice(at,1)[0]);
      refresh(dest);edit();
    });
    move.disabled=!deck.pages[at+dir];row.append(move);
  }
  const remove=button('删除此页',()=>confirmAction('删除此页','将从当前演示中移除这一页，原文件保持不变。','删除',()=>{
    deck.pages.splice(at,1);dirty=true;refresh(Math.min(at,deck.pages.length-1));
  }),'danger');
  remove.disabled=deck.pages.length<=1;
  row.append(button('替换此页',()=>{save();closeDialog();refresh(at);pick(at)}),remove);
  $('panel').append(row);
  para('编辑只影响本次演示。可通过「分享」保存为独立 HTML，保留名称、顺序和备注。');
  actions(button('取消',closeDialog),button('应用修改',()=>{save();closeDialog();refresh(at);toast('已应用修改，可通过分享导出')},'primary'));
}
function deckHTML() {
  const doc=initial.cloneNode(true);
  doc.querySelector('#deck').textContent=JSON.stringify(deck).replace(/</g,'\\u003c');
  doc.querySelector('title').textContent=deck.title;
  return '<!doctype html>\n' + doc.outerHTML;
}
function saveDeck() {
  const blob=new Blob([deckHTML()],{type:'text/html;charset=utf-8'});
  const url=URL.createObjectURL(blob), link=el('a');
  link.href=url;
  link.download=(deck.title.replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').trim()||'演示')+'.html';
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),120000);closeDialog();
}
function share() {
  panel('分享演示');
  para(deck.title+' · '+deck.pages.length+' 页');
  para('将播放器、当前页面和备注合成一个 HTML 文件。收件人可用新版 Edge 或 Chrome 离线打开。');
  if (deck.pages.some(p=>p.kind==='html')) para('包含交互脚本，请只分享你信任的页面。');
  actions(button('取消',closeDialog),button('导出离线演示',saveDeck,'primary'));
}
function help() {
  panel('操作指南');
  for (const [label,key] of [['选择演示文件','Ctrl + O'],['翻页','←  →  /  空格'],['首尾页','Home  /  End'],['开始放映','F5'],['退出放映','Esc'],['页面目录','G'],['导出离线演示','Ctrl + S']]) {
    const row=el('div','row');row.append(el('span','',label),el('kbd','',key));$('panel').append(row);
  }
  para('可多选图片或自包含 HTML，支持导入本播放器导出的多页演示。交互 HTML 在隔离窗口内运行，外部依赖需要提前内嵌。请使用可信文件。');
  para('PPTX 支持基础文字、图片和部分形状。排版、图表、音视频与动画可能缺失。精确展示请从 PowerPoint 导出 PNG 序列。');
  para('AI 演示实验室 · Windows 播放器 0.2.0');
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
  node.style.top=(id==='fit'?r.top-node.offsetHeight-12:r.bottom+10)+'px';
  node.firstElementChild.focus({preventScroll:true});
}
document.addEventListener('pointerdown',e=>{
  if (menuAnchor && !menuAnchor.contains(e.target) && !$('menu').contains(e.target)) closeMenu();
});
window.addEventListener('resize',closeMenu);
$('more').onclick=()=>menu('more',[
  ['追加页面',()=>pick(-2)], ['自动放映',()=>play(true),'6 秒/页'],
  ['讲解备注',()=>{panel('讲解备注');para(current().notes||'尚未填写。可在「修改演示」中添加备注。')}],
  ['打开内置示例',()=>confirmAction('打开内置示例','当前演示将被替换，请先导出需要保留的修改。','打开',()=>{dirty=false;deck=demo();refresh()})],
  ['操作指南',help,'?']
]);
$('fit').onclick=()=>menu('fit',[['fit','适应窗口'],['width','适应宽度'],['actual','原始尺寸']].map(([key,label])=>[
  label,()=>{mode=key;$('fit').querySelector('span').textContent=label;layout()},mode===key?'✓':''
]));
$('tips').onclick=()=>{
  hints=!hints;$('tips').setAttribute('aria-checked',String(hints));
  $('stage').classList.toggle('no-hints',!hints);
  $('stage').querySelectorAll('.story button').forEach(b=>b.classList.toggle('hint',hints));
  sendState(slideCache.get(current()));
  toast(hints?'点击画面中的绿色圆点进行交互':'已隐藏交互圆点',1400);
};
$('full').onclick=()=>{ if (showing) stop(); else play(); };
$('edit').onclick=edit;$('play').onclick=()=>play();$('share').onclick=share;
$('prev').onclick=prev;$('next').onclick=next;$('page').onclick=$('catalog').onclick=catalog;
document.querySelectorAll('[data-do]').forEach(b=>b.onclick=({prev,next,stop,catalog,close:closeDialog})[b.dataset.do]);
function keyAction(key) {
  if ($('modal').open) return false;
  if (menuAnchor && key==='Escape') {closeMenu();return true}
  const action=({__proto__:null,ArrowLeft:prev,ArrowUp:prev,PageUp:prev,ArrowRight:next,ArrowDown:next,PageDown:next,
    ' ':next,Home:()=>go(0),End:()=>go(deck.pages.length-1),Escape:stop,F5:()=>play(),g:catalog,G:catalog,'?':help})[key];
  if (typeof action==='function') {action();return true}
  return false;
}
document.addEventListener('keydown',e=>{
  if (e.defaultPrevented || $('modal').open || e.altKey) return;
  if (e.ctrlKey || e.metaKey) {
    if (!showing && ['o','s'].includes(e.key.toLowerCase())) {
      e.preventDefault();e.key.toLowerCase()==='o'?pick():share();
    }
    return;
  }
  if (e.key===' ' && e.target.matches('button:focus-visible') && !showing) return;
  if (keyAction(e.key)) e.preventDefault();
});
window.addEventListener('message',e=>{
  const frame=slideCache.get(current())?.querySelector('iframe');
  if (!frame || e.source!==frame.contentWindow) return;
  if (showing && e.data?.playerControls) controls();
  if (['ArrowLeft','ArrowUp','ArrowRight','ArrowDown','PageUp','PageDown','Escape',' ','F5','Home','End','g','G'].includes(e.data?.playerKey))
    keyAction(e.data.playerKey);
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
async function loadFiles(files,target) {
  if (!files.length || busy) return;
  if (target===-1 && dirty) return confirmAction('替换当前演示','当前修改将被替换，请先导出需要保留的内容。','继续导入',()=>loadFiles(files,-3));
  if (files.length>150 || files.reduce((v,f)=>v+f.size,0)>100*1024*1024)
    return toast('每次最多导入 150 个文件，合计不超过 100 MB。');
  busy=true;
  try {
    toast('正在读取本地文件…',120000);
    const pages=[];let ppt=false, savedTitle='';
    for (const file of files) {
      const name=file.name.replace(/\.[^.]+$/,'');
      if (/\.pptx$/i.test(file.name)) {
        pages.push(...await readPptx(file,n=>toast('正在解析 PPTX · 第 '+n+' 页',120000)));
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
    if(pages.length+(target===-2||target>=0?deck.pages.length-(target>=0?1:0):0)>200)
      throw new Error('单个演示最多支持 200 页。');
    let start=0;
    if (target===-2) {start=deck.pages.length;deck.pages.push(...pages);dirty=true}
    else if (target>=0) {start=target;deck.pages.splice(target,1,...pages);dirty=true}
    else {deck={title:savedTitle||files[0].name.replace(/\.[^.]+$/,'')||'新演示',pages};dirty=false}
    refresh(start);
    toast(ppt?'PPTX 基础预览 · 复杂版式、图表与动画可能缺失，建议核对各页。':'已导入 '+pages.length+' 页',ppt?6000:1900);
  } catch(err) {toast(err.message||'无法读取文件',4800)}
  finally {busy=false}
}
function validate(data) {
  const fail=()=>{throw new Error('演示文件格式有误，请重新导出。')};
  if (!Array.isArray(data?.pages)||!data.pages.length||data.pages.length>200) fail();
  for(const p of data.pages) {
    if (!p||typeof p.name!=='string'||!(p.ratio>0&&Number.isFinite(p.ratio))||
        !['image','html','cover','land','bird'].includes(p.kind)) fail();
    if (p.kind==='html'&&typeof p.src!=='string') fail();
    if (p.kind==='image'&&!/^data:image\/(png|jpeg|gif|webp);base64,[a-z0-9+/=]+$/i.test(p.src)) fail();
  }
}
refresh();
