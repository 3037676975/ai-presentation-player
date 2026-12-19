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
  if (!laser&&!eraser&&!penMode && !strokes.length) return;
  const layer=slideCache.get(page), ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');
  svg.classList.add('ink-sheet');
  svg.setAttribute('viewBox','0 0 1600 900');
  svg.setAttribute('preserveAspectRatio','none');
  const add=d=>{
    const line=document.createElementNS(ns,'path');
    line.setAttribute('d',d);svg.append(line);return line;
  };
  strokes.forEach(add);$('stage').append(svg);
  if(laser||eraser){
    svg.classList.add('drawing');svg.onclick=e=>e.stopPropagation();
    if(eraser){
      svg.onpointerdown=e=>{
        if(e.button!==0)return;
        const i=[...svg.children].indexOf(e.target);
        if(i>=0){strokes.splice(i,1);drawOverlay()}
      };
    }else{
      const dot=document.createElementNS(ns,'circle');dot.setAttribute('r','9');dot.style.fill='#ff3024';
      svg.style.cursor='none';svg.onpointermove=e=>{
        const r=svg.getBoundingClientRect();dot.setAttribute('cx',(e.clientX-r.left)*1600/r.width);
        dot.setAttribute('cy',(e.clientY-r.top)*900/r.height);svg.append(dot)
      };svg.onpointerleave=()=>dot.remove();
    }
    return;
  }
  if(!penMode)return;
  svg.classList.add('drawing');
  let line, pointer;
  const coords=e=>{
    const r=svg.getBoundingClientRect();
    return Math.round(1600*(e.clientX-r.left)/r.width)+' '+Math.round(900*(e.clientY-r.top)/r.height);
  };
  const begin=e=>{
    if(line)return;
    pointer=e.pointerId;
    try{svg.setPointerCapture(pointer)}catch{}
    const d='M'+coords(e)+'l.1 .1';
    line=add(d);strokes.push(d);drawings.set(page,strokes);
  };
  svg.onpointerdown=e=>{if(e.button===0)begin(e)};
  svg.onpointermove=e=>{
    if(!line&&(e.buttons&1))begin(e);
    if(!line || e.pointerId!==pointer)return;
    strokes[strokes.length-1]+='L'+coords(e);
    line.setAttribute('d',strokes[strokes.length-1]);
  };
  svg.onpointerup=svg.onpointercancel=svg.onlostpointercapture=e=>{if(e.pointerId===pointer) line=null};
  svg.onclick=svg.ontouchstart=svg.ontouchend=e=>e.stopPropagation();
}
function presentationKey(key) {
  if(!showing) return false;
  if (key==='Escape') {
    if(toolsPanel)dismissTools();else if(zoomed)resetZoom();else stop();return true
  }
  const lower=key.toLowerCase();
  if (lower==='b'||lower==='w') {screenColor(lower==='b'?'black':'white');return true}
  if (!$('curtain').hidden) {screenColor();return true}
  if (numberKey(key)) return true;
  if (key==='Ctrl+p'||key==='Ctrl+a') {
    laser=eraser=false;penMode=key==='Ctrl+p';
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

let toolsPanel,zoomed=false,laser=false,eraser=false;
function dismissTools(){
  toolsPanel?.remove();toolsPanel=null;
}
function resetZoom(){
  zoomed=false;
  $('stage').style.transform='';
  $('magnifier')?.remove();
}
function magnify(){
  resetZoom();stopAuto();zoomed=true;
  const glass=el('div');glass.id='magnifier';
  const stage=$('stage'),r=stage.getBoundingClientRect();
  glass.onpointermove=e=>stage.style.transformOrigin=((e.clientX-r.left)/r.width*100)+'% '+((e.clientY-r.top)/r.height*100)+'%';
  glass.onclick=resetZoom;
  stage.style.transformOrigin='center';stage.style.transform='scale(2)';
  $('viewport').append(glass);
}
function pointer(kind){
  resetZoom();stopAuto();
  penMode=kind==='pen';laser=kind==='laser';eraser=kind==='eraser';
  drawOverlay();$('viewport').focus();
}
function showTools(x,y,section=''){
  if(!showing||$('modal').open)return;
  stopAuto();dismissTools();
  const shield=toolsPanel=el('div','tool-shield'),box=el('div','show-tools');
  box.setAttribute('role','menu');
  shield.append(box);document.body.append(shield);
  shield.onclick=dismissTools;
  shield.oncontextmenu=e=>{e.preventDefault();dismissTools()};
  const sub=name=>()=>showTools(x,y,name);
  const rows=section==='笔'?[['返回','‹',sub('')],['普通指针','Ctrl A',()=>pointer('')],['激光笔','',()=>pointer('laser')],['画笔','Ctrl P',()=>pointer('pen')],['橡皮擦','',()=>pointer('eraser')],['清空本页笔迹','E',()=>presentationKey('e')]]:
    section==='屏'?[['返回','‹',sub('')],['黑屏','B',()=>screenColor('black')],['白屏','W',()=>screenColor('white')],['恢复画面','',()=>screenColor()]]:
    [['下一页','→',next,at+1>=deck.pages.length&&!importing],['上一页','←',prev,!at],['返回上次查看页','',()=>go(previousPage),previousPage<0],null,
    ['查看所有页面','G',catalog],[zoomed?'恢复大小':'局部放大','',zoomed?resetZoom:magnify],
    [speakerMode?'关闭演示者视图':'演示者视图','Alt F5',speakerMode?closeSpeaker:openSpeaker],null,
    ['屏幕','›',sub('屏')],['指针工具','›',sub('笔')],null,['结束放映','Esc',stop]];
  for(const row of rows){
    if(!row){box.append(el('hr'));continue}
    const [name,key,fn,disabled]=row;
    const b=button(name,e=>{e.stopPropagation();dismissTools();fn()});
    b.disabled=!!disabled;b.append(el('small','',key));box.append(b);
  }
  box.style.left=Math.max(6,Math.min(x,innerWidth-box.offsetWidth-6))+'px';
  box.style.top=Math.max(6,Math.min(y,innerHeight-box.offsetHeight-6))+'px';
  box.querySelector('button:enabled').focus({preventScroll:true});
}
document.addEventListener('contextmenu',e=>{
  if(showing&&!toolsPanel){e.preventDefault();showTools(e.clientX,e.clientY)}
});
let speakerMode='',startedAt=0,speakerTimer;
const hostBridge=location.hostname.endsWith('.presentation.invalid')&&window.chrome?.webview;
function closeSpeaker(){
  if(hostBridge&&speakerMode)hostBridge.postMessage('close');
  speakerMode='';clearInterval(speakerTimer);$('speaker')?.remove();
  document.body.classList.remove('rehearse');layout();
}
function openSpeaker(){
  if(!showing)play();
  if(speakerMode)return;
  if(hostBridge){speakerMode='opening';hostBridge.postMessage('open')}
  else rehearse();
}
function rehearse(){
  if(!showing)return;
  speakerMode='local';document.body.classList.add('rehearse');
  buildSpeaker(false);updateSpeaker();layout();
}
function command(action){
  if(!showing)return;
  if(action==='exit')stop();
  if(action==='close')closeSpeaker();
  if(action==='back')prev();
  if(action==='forward')next();
  if(action==='black')screenColor('black');
  if(action==='swap'&&hostBridge)hostBridge.postMessage('swap');
  if(action==='timer'){startedAt=Date.now();updateSpeaker()}
}
function buildSpeaker(remote){
  $('speaker')?.remove();clearInterval(speakerTimer);
  const root=el('div',remote?'remote':'local');root.id='speaker';
  const top=el('div','sp-top'),side=el('div','sp-side'),bar=el('div','sp-bar');
  for(const id of ['sp-page','sp-elapsed','sp-clock']){
    const label=el('span');label.id=id;top.append(label);
  }
  const make=id=>{const box=el('div','sp-slide');box.id=id;return box};
  const notes=el('div','sp-notes');notes.id='sp-notes';
  side.append(el('b','','下一页'),make('sp-next'),el('b','','讲解备注'),notes);
  root.append(top);if(remote)root.append(make('sp-live'));
  root.append(side,bar);
  const send=key=>remote?hostBridge.postMessage(key):command(key);
  for(const [label,key] of [['← 上一页','back'],['下一页 →','forward'],['黑屏','black'],['重置计时','timer'],['交换屏幕','swap'],['关闭视图','close'],['结束放映','exit']]){
    if(!remote&&key==='swap')continue;
    bar.append(button(label,()=>send(key)));
  }
  document.body.append(root);
  const tick=()=>{
    const t=Math.max(0,Math.floor((Date.now()-startedAt)/1000));
    $('sp-elapsed').textContent='已用 '+Math.floor(t/60)+':'+String(t%60).padStart(2,'0');
    $('sp-clock').textContent=new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'});
  };
  tick();speakerTimer=setInterval(tick,500);
}
function paintSpeaker(data){
  startedAt=data.start;
  $('sp-page').textContent='第 '+(data.index+1)+' / '+data.count+' 页';
  $('sp-notes').textContent=data.notes||'此页暂无讲解备注';
  for(const [id,page] of [['sp-live',data.live],['sp-next',data.next]]){
    const box=$(id);if(!box)continue;
    box.replaceChildren();
    if(!page){box.textContent='已是最后一页';continue}
    const node=page.kind==='html'?htmlFrame(page,true):el('img');
    if(node.tagName==='IMG')node.src=page.src||art[page.kind]||'';
    box.append(node);
  }
}
function updateSpeaker(){
  if(!showing||!['local','remote'].includes(speakerMode))return;
  const data={index:at,count:importing?.total||deck.pages.length,notes:current().notes,start:startedAt,next:deck.pages[at+1]};
  if(speakerMode==='local')paintSpeaker(data);
  else hostBridge.postMessage({...data,live:current()});
}
function startReceiver(){
  $('shell').hidden=true;$('files').hidden=true;startedAt=Date.now();buildSpeaker(true);
  hostBridge.addEventListener('message',e=>paintSpeaker(e.data));
  document.addEventListener('keydown',e=>{
    const key=({ArrowLeft:'back',ArrowRight:'forward',PageUp:'back',PageDown:'forward',Escape:'exit',' ':'forward',b:'black'})[e.key];
    if(key){e.preventDefault();hostBridge.postMessage(key)}
  });
  hostBridge.postMessage('ready');
}
if(hostBridge&&!window.speakerHost)hostBridge.addEventListener('message',e=>{
  if(!showing)return;
  if(e.data==='single'&&speakerMode==='opening'){
    // A duplicated projector is indistinguishable from one screen.
    if(confirm('当前只检测到一个独立屏幕。若正在复制投影，观众也会看到备注。进入单屏演练吗？'))rehearse();
    else speakerMode='';
  }
  else if(e.data==='ready'&&speakerMode==='opening'){speakerMode='remote';updateSpeaker()}
  else if(e.data==='closed')speakerMode='';
  else command(e.data);
});
