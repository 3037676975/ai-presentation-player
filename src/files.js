// Packaged examples live outside the saved deck, so exports never copy this library.
const bundled=document.getElementById('bundled');
const library=bundled ? JSON.parse(bundled.textContent) : null;
bundled?.remove();
const liteEdition=library && !library.templates.Sanxingdui;
const recentLimit=20;
let source=null, currentRecord=null, database, pendingHistory=Promise.resolve(), shelfVersion=0;
const localFallback=new Map();
function sampleDeck(id) {
  const template=library.templates[id];
  const pages=template.pages;
  return {...template,pages:pages.map(p=>({...p,src:p.src.replace(/@@([\w.-]+)@@/g,(_,key)=>library.assets[key])}))};
}
function openDB() {
  if (!database) database=new Promise((resolve,reject)=>{
    const request=indexedDB.open(liteEdition?'ai-presentation-player-lite':'ai-presentation-player-recent',1);
    request.onupgradeneeded=()=>{
      const db=request.result;
      db.createObjectStore('items',{keyPath:'id'});
      db.createObjectStore('copies');
    };
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>resolve(request.result);
  });
  return database;
}
async function transact(write,work) {
  const db=await openDB();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(['items','copies'],write?'readwrite':'readonly');
    const request=work(tx.objectStore('items'),tx.objectStore('copies'));
    tx.oncomplete=()=>resolve(request?.result);
    tx.onabort=()=>reject(tx.error);
  });
}
function storageWarning() {
  $('storageNote').hidden=false;
  $('storageNote').textContent='本机存储不可用或空间不足，部分记录仅在本次打开期间可用。';
}
function queueHistory(job) {
  pendingHistory=pendingHistory.then(job).catch(storageWarning);
  return pendingHistory;
}
async function historyList() {
  const map=new Map();
  try {
    const rows=await transact(false,items=>items.getAll());
    for(const row of rows) map.set(row.id,row);
  } catch {storageWarning()}
  for (const [id,v] of localFallback) map.set(id,v.row);
  return [...map.values()].sort((a,b)=>b.time-a.time);
}
async function forget(id) {
  await transact(true,(items,copies)=>{
    if(id) {items.delete(id);copies.delete(id)}
    else {items.clear();copies.clear()}
  }).catch(storageWarning);
  if(id) localFallback.delete(id);else localFallback.clear();
  if(!id || currentRecord?.id===id) currentRecord=null;
}
async function fingerprint(files) {
  // File names alone are ambiguous. Never store filesystem paths.
  if (!globalThis.crypto?.subtle) return 'local-'+Date.now()+'-'+Math.random();
  const digest=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),
    b=>b.toString(16).padStart(2,'0')).join('');
  const parts=[];
  for (const file of files) parts.push([file.name,await digest(await file.arrayBuffer())]);
  return 'file-'+await digest(new TextEncoder().encode(JSON.stringify(parts)));
}
function recordPlay() {
  if (!library || !source) return;
  const row={...source,title:deck.title,count:deck.pages.length,at,time:Date.now()};
  const snapshot=row.sample?null:{title:deck.title,pages:deck.pages.slice()};
  currentRecord=row;
  queueHistory(async()=>{
    try {
      await transact(true,(items,copies)=>{
        items.put(row);
        if (snapshot) copies.put(snapshot,row.id);
      });
      localFallback.delete(row.id);
    } catch {
      storageWarning();localFallback.set(row.id,{row,deck:snapshot});
    }
    const list=await historyList();
    for(const old of list.slice(recentLimit)) await forget(old.id);
  });
}
function savePosition() {
  if (!currentRecord || !showing) return;
  const row={...currentRecord,at};
  currentRecord=row;
  queueHistory(async()=>{
    const cached=localFallback.get(row.id);
    if (cached) cached.row=row;
    else await transact(true,items=>{
      const q=items.get(row.id);
      q.onsuccess=()=>{if(q.result?.time===row.time) items.put(row)};
    });
  });
}
function markEdited() {
  currentRecord=null;
  if (!source?.edited) source={id:'edit-'+Date.now()+'-'+Math.random(),type:'演示',edited:true};
}
function acceptOpen(action) {
  if (busy) return;
  if (!dirty) return action();
  confirmAction('打开其他演示','当前修改尚未另存。继续将替换预览中的内容。','继续打开',action);
}
function showWorkspace() {
  shelfVersion++;
  $('files').hidden=true;$('shell').hidden=false;
  if (deck) {
    layout();
    const active=slideCache.get(current());
    if (active) sendState(active);
  }
}
function setDeck(data,origin,start=0) {
  if(modifying)setModify(false);
  currentRecord=null;source=origin;dirty=false;deck=data;
  showWorkspace();refresh(Math.max(0,Math.min(start,data.pages.length-1)));
}
function openExample(id) {
  acceptOpen(()=>setDeck(sampleDeck(id),{id:'sample-'+id,sample:id,type:'HTML'}));
}
async function resume(row) {
  if(busy)return;
  busy=true;
  try {
    const data=row.sample?sampleDeck(row.sample):localFallback.get(row.id)?.deck ??
      await transact(false,(_,copies)=>copies.get(row.id));
    validate(data);
    setDeck(data,{id:row.id,sample:row.sample,type:row.type,edited:row.edited,filename:row.filename},row.at);
  } catch {toast('这条记录的本地副本不可用，请重新导入。')}
  finally {busy=false}
}
function fileDate(time) {
  const d=new Date(time), now=new Date();
  const today=d.toDateString()===now.toDateString();
  return (today?'今天':(d.getFullYear()===now.getFullYear()?'':d.getFullYear()+'/')+
    (d.getMonth()+1)+'/'+d.getDate())+' '+[d.getHours(),d.getMinutes()].map(n=>String(n).padStart(2,'0')).join(':');
}
async function renderHistory() {
  const version=++shelfVersion;
  await pendingHistory;
  const records=await historyList();
  if(version!==shelfVersion || $('files').hidden) return;
  $('clearHistory').hidden=!records.length;
  $('recent').replaceChildren();
  if (!records.length) {
    const empty=el('div','empty-history');
    empty.append(el('strong','','还没有播放记录'),el('span','','放映后可在这里继续上次的进度'));
    $('recent').append(empty);
  }
  for (const row of records) {
    const line=el('div','recent-line');
    const open=button('',()=>acceptOpen(()=>resume(row)),'recent-open');
    const badge=el('span','file-kind',row.type);
    const info=el('span','file-info');
    info.append(el('strong','',row.title),el('span','',row.sample?'演示案例':row.filename||'本机副本'));
    open.append(badge,info,el('span','progress-text','第 '+(row.at+1)+' / '+row.count+' 页'),
      el('time','',fileDate(row.time)),el('span','resume','继续查看'));
    open.title='从第 '+(row.at+1)+' 页打开「'+row.title+'」';
    const erase=button('×',async()=>{
      await queueHistory(()=>forget(row.id));await renderHistory();
    },'remove-recent');
    erase.title='移除记录和本地副本，保留原文件';
    erase.setAttribute('aria-label','移除「'+row.title+'」的播放记录');
    line.append(open,erase);$('recent').append(line);
  }
}
function showFiles() {
  if (!library || showing || busy) return;
  closeMenu();stopAuto();
  clearTimeout(toastTimer);$('toast').classList.remove('visible');
  $('files').hidden=false;$('shell').hidden=true;
  $('backToDeck').hidden=!deck;
  for (const layer of slideCache.values()) sendState(layer);
  if (!$('examples').children.length) for(const id of Object.keys(library.templates)){
    const sample=library.templates[id],count=sample.pages.length;
    const tile=button('',()=>openExample(id),'example-card');
    tile.dataset.example=id;
    const holder=el('img','example-cover');
    holder.src=library.posters[id];
    holder.alt='';
    holder.draggable=false;
    const label=el('span','example-label');
    label.append(el('strong','',sample.title),el('span','',count+' 页 · HTML'));
    tile.append(holder,label);$('examples').append(tile);
  }
  document.title='我的文件 · AI 演示实验室';
  $('files').scrollTop=0;
  renderHistory();
}
function initFiles(){
  if(!library){$('myFiles').hidden=true;return}
  if(liteEdition){
    $('examples').closest('.file-section').hidden=true;
    const drop=button('',()=>pick(),'lite-drop');
    const copy=el('span');
    copy.append(el('strong','','点击选择文件，或拖到这里'),el('small','','支持 PPTX、HTML 和图片'));
    drop.append(document.querySelector('#import .paper').cloneNode(true),copy);
    document.querySelector('.shelf-title').after(drop);
  }
  $('myFiles').onclick=showFiles;
  $('filesImport').onclick=()=>pick();
  $('backToDeck').onclick=()=>{
    showWorkspace();document.title=deck.title+' · AI 演示实验室';
  };
  $('clearHistory').onclick=()=>confirmAction('清空播放记录','移除本机的播放记录和缓存副本，保留原文件。','清空记录',async()=>{
    await queueHistory(()=>forget());await renderHistory();
  });
}

// Only the application receives a first-open tour. Exported decks open directly.
function startPlayer() {
  let firstRun=!liteEdition;
  const key='presentation.intro.seen';
  try { if(localStorage.getItem(key)) firstRun=false } catch {}
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const intro=el('div','welcome');
  intro.id='welcome';intro.setAttribute('role','status');
  intro.append(document.querySelector('#shell .brand').cloneNode(true));
  if(!reduce) document.body.append(intro);
  if(firstRun) openExample('Sanxingdui'); else showFiles();
  try { localStorage.setItem(key,'1') } catch {}
  if(reduce) return;

  // Decode the real first slide behind the logo. Allow immediate input and
  // bound the wait even on slow devices or a background tab.
  const frame=firstRun?slideCache.get(current())?.querySelector('iframe'):null;
  const skip=()=>{intro.remove();window.removeEventListener('keydown',skip,true)};
  window.addEventListener('keydown',skip,true);
  intro.addEventListener('click',skip);
  const delay=ms=>new Promise(done=>setTimeout(done,ms));
  const ready=!frame?Promise.resolve():new Promise(done=>frame.addEventListener('load',done,{once:true}));
  Promise.race([Promise.all([ready,delay(480)]),delay(1400)]).then(()=>{
    if (!intro.isConnected) return;
    intro.animate([{opacity:1},{opacity:0}],{duration:260,easing:'ease-out',fill:'forwards'}).finished.then(skip,skip);
  });
}
