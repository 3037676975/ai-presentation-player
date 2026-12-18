// Used by the top-level viewer and serialized into the sandboxed HTML slides.
function wheelDelta(e) {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey ||
      !e.deltaY || Math.abs(e.deltaX)>=Math.abs(e.deltaY) ||
      document.querySelector('dialog[open],[role=dialog]:not([hidden]):not([aria-hidden=true])')) return 0;
  for(const node of e.composedPath()) {
    if (!(node instanceof Element)) continue;
    if (node.matches('input,textarea,select,[contenteditable=true],[data-wheel-local],video,audio')) return 0;
    if ((node===document.scrollingElement || /^(auto|scroll|overlay)$/.test(getComputedStyle(node).overflowY)) &&
        node.scrollHeight>node.clientHeight+2 && !['hidden','clip'].includes(getComputedStyle(node).overflowY)) return 0;
  }
  return e.deltaY*(e.deltaMode===1?40:e.deltaMode===2?600:1);
}
let wheelLast=0, wheelTurn=0, wheelSum=0, wheelDirection=0;
function turnWheel(delta) {
  if(!Number.isFinite(delta) || !delta || !deck || $('shell').hidden || $('modal').open ||
      menuAnchor || !$('curtain').hidden) return;
  const time=performance.now(),direction=Math.sign(delta);
  const reverse=wheelDirection!==direction;
  const gap=time-wheelLast;
  wheelLast=time;wheelDirection=direction;
  if(reverse || gap>150) wheelSum=0;
  // Coalesce precision touchpad momentum, but respond to individual mouse notches.
  if(!reverse && gap<125 && (Math.abs(delta)<70 || time-wheelTurn<115) && wheelSum===0) return;
  wheelSum+=delta;
  if(Math.abs(wheelSum)<32) return;
  wheelSum=0;wheelTurn=time;
  direction>0?next():prev();
}
function viewportWheel(e) {
  if ($('shell').hidden || $('modal').open || menuAnchor) return;
  const delta=wheelDelta(e);
  if(delta) {e.preventDefault();turnWheel(delta)}
}
let pageDigits='',numberTimer;
function clearDigits(){
  clearTimeout(numberTimer);pageDigits='';$('jump').hidden=true;
}
function numberKey(key) {
  if (/^[0-9]$/.test(key)) {
    pageDigits=(pageDigits+key).slice(-3);
    $('jump').textContent='跳至第 '+pageDigits+' 页';
    $('jump').hidden=false;
    clearTimeout(numberTimer);numberTimer=setTimeout(clearDigits,3000);
    return true;
  }
  if(key==='Enter' && pageDigits) {
    const target=Number(pageDigits);clearDigits();
    if(target>=1 && target<=deck.pages.length) go(target-1);
    else {
      $('jump').textContent='请输入 1 至 '+deck.pages.length+' 的页码';
      $('jump').hidden=false;numberTimer=setTimeout(clearDigits,1500);
    }
    return true;
  }
  if(pageDigits) clearDigits();
  return false;
}
function screenColor(color) {
  const curtain=$('curtain');
  if(!color || (!curtain.hidden && color===curtain.dataset.color)) {
    curtain.hidden=true;curtain.dataset.color='';
  } else {
    stopAuto();clearDigits();curtain.dataset.color=color;curtain.style.backgroundColor=color;
    curtain.hidden=false;$('viewport').focus({preventScroll:true});
  }
}
let penMode=false;
const drawings=new Map();
function drawOverlay() {
  for (const old of document.querySelectorAll('.ink-sheet')) old.remove();
  if (!showing) return;
  const page=current(), strokes=drawings.get(page)||[];
  if (!penMode && !strokes.length) return;
  const layer=slideCache.get(page), ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');
  svg.classList.add('ink-sheet');
  svg.setAttribute('viewBox','0 0 1600 900');
  svg.setAttribute('preserveAspectRatio','none');
  const add=d=>{
    const line=document.createElementNS(ns,'path');
    line.setAttribute('d',d);svg.append(line);return line;
  };
  strokes.forEach(add);layer.append(svg);
  if(!penMode)return;
  svg.classList.add('drawing');
  let line, pointer;
  const coords=e=>{
    const r=svg.getBoundingClientRect();
    return Math.round(1600*(e.clientX-r.left)/r.width)+' '+Math.round(900*(e.clientY-r.top)/r.height);
  };
  svg.onpointerdown=e=>{
    if (e.button!==0 || line) return;
    svg.setPointerCapture(e.pointerId);pointer=e.pointerId;
    const d='M'+coords(e)+'l.1 .1';
    line=add(d);strokes.push(d);drawings.set(page,strokes);
  };
  svg.onpointermove=e=>{
    if(!line || e.pointerId!==pointer)return;
    strokes[strokes.length-1]+='L'+coords(e);
    line.setAttribute('d',strokes[strokes.length-1]);
  };
  svg.onpointerup=svg.onpointercancel=svg.onlostpointercapture=e=>{if(e.pointerId===pointer) line=null};
  svg.onclick=svg.ontouchstart=svg.ontouchend=e=>e.stopPropagation();
}
function presentationKey(key) {
  if(!showing) return false;
  if (key==='Escape') {stop();return true}
  const lower=key.toLowerCase();
  if (lower==='b'||lower==='w') {screenColor(lower==='b'?'black':'white');return true}
  if (!$('curtain').hidden) {screenColor();return true}
  if (numberKey(key)) return true;
  if (key==='Ctrl+p'||key==='Ctrl+a') {
    penMode=key==='Ctrl+p';
    if(penMode) stopAuto();
    $('viewport').focus({preventScroll:true});drawOverlay();return true;
  }
  if(lower==='e'){drawings.delete(current());drawOverlay();return true}
  if(key==='Enter'||lower==='n'){next();return true}
  if(key==='Backspace'||lower==='p'){prev();return true}
  return false;
}
function resetPresentation() {
  clearDigits();screenColor();drawings.clear();penMode=false;drawOverlay();
}
