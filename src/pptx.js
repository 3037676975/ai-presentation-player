'use strict';
// WebView2 transports a File capability, never an untrusted pathname. Keep
// importing via the local OOXML renderer when PowerPoint cannot be used.
async function officePages(file,progress,host=globalThis.chrome?.webview) {
  if(!host?.postMessageWithAdditionalObjects) return null;
  const key='pptx:'+Array.from(crypto.getRandomValues(new Uint8Array(12)),v=>v.toString(16).padStart(2,'0')).join('');
  return new Promise(resolve=>{
    const pages=[];
    let expected=0,timer,closed=false,chain=Promise.resolve(),total=0;
    function finish(result){
      if(closed)return;
      closed=true;clearTimeout(timer);host.removeEventListener('message',receive);resolve(result);
    }
    function arm(){clearTimeout(timer);timer=setTimeout(()=>finish(null),30000)}
    async function consume(message){
      if(closed)return;
      const [,kind,num,count,width,height,payload]=message.split('|');
      if(kind==='done')return finish(expected && pages.length===expected ? pages : null);
      if(kind!=='slide' || +num!==pages.length+1 || !Number.isInteger(+count) || +count<1 || +count>150 ||
          (expected && expected!==+count) || +num>+count || !(+width>0 && +height>0) ||
          !payload?.startsWith('iVBORw0KGgo')) return finish(null);
      expected=+count;
      progress(+num,expected);
      let src='data:image/png;base64,'+payload;
      if(src.length>Math.min(5600000,Math.floor(114*1024*1024/expected))){
        const img=new Image();
        img.src=src;await img.decode();
        const raster=document.createElement('canvas');
        raster.width=img.naturalWidth;raster.height=img.naturalHeight;
        raster.getContext('2d').drawImage(img,0,0);
        src=raster.toDataURL('image/webp',.97);
        raster.width=raster.height=0;
      }
      if((total+=src.length)>120*1024*1024) return finish(null);
      pages.push({name:'第 '+num+' 页',kind:'image',ratio:+width/+height,src});
    }
    function receive(event){
      if(typeof event.data!=='string'||!event.data.startsWith(key+'|'))return;
      arm();
      chain=chain.then(()=>consume(event.data)).catch(()=>finish(null));
    }
    host.addEventListener('message',receive);
    try{arm();host.postMessageWithAdditionalObjects(key,[file])}catch{finish(null)}
  });
}

// Compact, offline OOXML preview. We read only presentation parts and embedded raster pictures.
async function archive(file) {
  const bytes=new Uint8Array(await file.arrayBuffer()), view=new DataView(bytes.buffer);
  const u16=p=>view.getUint16(p,true),u32=p=>view.getUint32(p,true);
  const decode=new TextDecoder(), entries=new Map();
  const bad=()=>{throw new Error('无法解析 PPTX。请使用未加密的标准 .pptx 文件。')};
  let end=bytes.length-22,used=0;
  while(end>=Math.max(0,bytes.length-65557)&&u32(end)!==0x06054b50) end--;
  if(end<Math.max(0,bytes.length-65557)) bad();
  const count=u16(end+10);
  if(count>12000)bad();
  let offset=u32(end+16);
  for(let i=0;i<count;i++) {
    if (u32(offset)!==0x02014b50 || u16(offset+8)&1) bad();
    const n=u16(offset+28),name=decode.decode(bytes.slice(offset+46,offset+46+n));
    entries.set(name,{how:u16(offset+10),packed:u32(offset+20),size:u32(offset+24),start:u32(offset+42)});
    offset+=46+n+u16(offset+30)+u16(offset+32);
  }
  return async path=>{
    const entry=entries.get(path);if(!entry)return null;
    const {how,packed,size,start}=entry;
    if(size>32*1024*1024||(used+=size)>240*1024*1024)throw new Error('PPTX 解压后过大，请分批导入。');
    if(u32(start)!==0x04034b50)bad();
    const begin=start+30+u16(start+26)+u16(start+28);
    if(begin+packed>bytes.length)bad();
    const raw=bytes.subarray(begin,begin+packed);
    if(how===0&&size===packed)return raw;
    if(how!==8)bad();
    let stream;
    try{stream=new DecompressionStream('deflate-raw')}catch{throw new Error('请更新 WebView2 或 Edge 后再打开 PPTX。')}
    const reader=new Blob([raw]).stream().pipeThrough(stream).getReader();
    const out=new Uint8Array(size);let pos=0;
    for(;;){
      const {value,done}=await reader.read();
      if(done)break;
      if(pos+value.length>size){reader.cancel();bad()}
      out.set(value,pos);pos+=value.length;
    }
    if(pos!==size)bad();
    return out;
  };
}
async function readPptx(file,progress) {
  const get=await archive(file);
  const all=(n,key)=>n?Array.from(n.getElementsByTagNameNS('*',key)):[];
  const one=(n,key)=>n?.getElementsByTagNameNS('*',key)[0];
  const child=(n,key)=>n&&[...n.children].find(c=>c.localName===key);
  const str=(n,key)=>n?.getAttribute(key)||'';
  const num=(n,key,fallback=0)=>Number(str(n,key)||fallback);
  const id=n=>n?.getAttribute('r:id') || n?.getAttribute('r:embed');
  const xml=async path=>{
    const bytes=await get(path);if(!bytes)return null;
    const d=new DOMParser().parseFromString(new TextDecoder().decode(bytes),'application/xml');
    if(one(d,'parsererror'))throw new Error('PPTX 内容格式错误');
    return d;
  };
  async function rels(path){
    const dir=path.slice(0,path.lastIndexOf('/')+1),base=path.slice(dir.length);
    const doc=await xml(dir+'_rels/'+base+'.rels'),map=new Map();
    for(const rel of all(doc,'Relationship')){
      if(str(rel,'TargetMode')==='External')continue;
      const target=str(rel,'Target'), resolved=new URL(target,'https://pptx.invalid/'+dir);
      if(resolved.origin==='https://pptx.invalid')map.set(str(rel,'Id'),decodeURIComponent(resolved.pathname.slice(1)));
    }
    return map;
  }
  const pres='ppt/presentation.xml',doc=await xml(pres),links=await rels(pres);
  const slides=all(doc,'sldId').map(n=>links.get(id(n))).filter(Boolean);
  if(!slides.length||slides.length>150)throw new Error('PPTX 需包含 1 至 150 页。');
  const sz=one(doc,'sldSz'),w=num(sz,'cx',12192000),h=num(sz,'cy',6858000);
  if(w/h<.2||w/h>5||!(w>0&&h>0))throw new Error('不支持此幻灯片尺寸。');
  const colors={tx1:'20272d',tx2:'354653',bg1:'FFFFFF',bg2:'F0F2F6',dk1:'000000',lt1:'FFFFFF'};
  const scheme=one(await xml('ppt/theme/theme1.xml'),'clrScheme');
  for(const c of scheme?.children||[])colors[c.localName]=str(c.firstElementChild,'lastClr')||str(c.firstElementChild,'val');
  function color(fill,def) {
    const c=str(one(fill,'srgbClr'),'val')||colors[str(one(fill,'schemeClr'),'val')];
    return /^[a-f\d]{6}$/i.test(c)?'#'+c:def;
  }
  const canvas=document.createElement('canvas');
  canvas.width=1600;canvas.height=Math.round(1600*h/w);
  if(canvas.height>2300){canvas.height=2300;canvas.width=Math.round(2300*w/h)}
  const g=canvas.getContext('2d'), scale=canvas.width/w;
  const images=new Map(),pages=[];
  async function image(path) {
    if(!path||!/\.(png|jpg|jpeg|gif|webp|bmp)$/i.test(path))return null;
    if(images.has(path))return images.get(path);
    const data=await get(path);if(!data)return null;
    try{
      const bitmap=await createImageBitmap(new Blob([data]));
      if(images.size>=8){
        const key=images.keys().next().value;images.get(key).close();images.delete(key);
      }
      images.set(path,bitmap);return bitmap;
    }catch{return null}
  }
  function drawText(body,x,y,width,height,isTitle) {
    const props=one(body,'bodyPr'), margin=num(props,'lIns',91440)*scale;
    const maxWidth=Math.max(1,width-margin-num(props,'rIns',91440)*scale);
    const lines=[];
    for(const p of all(body,'p')){
      const text=all(p,'t').map(n=>n.textContent).join('');
      const r=one(p,'rPr')||one(p,'defRPr'), pp=one(p,'pPr');
      const size=num(r,'sz',isTitle?3400:2000)*127*scale;
      const font=(str(r,'b')==='1'||isTitle?'bold ':'')+Math.max(2,size)+'px "Microsoft YaHei","Noto Sans CJK SC",sans-serif';
      g.font=font;
      const style={font,size,align:str(pp,'algn')||(isTitle?'ctr':'l'),fill:color(one(r,'solidFill'),'#1d2a32')};
      let buf='';
      for(const ch of text){
        if(buf&&g.measureText(buf+ch).width>maxWidth){lines.push({...style,text:buf});buf=''}
        buf+=ch;
      }
      lines.push({...style,text:buf});
    }
    const total=lines.reduce((v,l)=>v+l.size*1.22,0), anchor=str(props,'anchor');
    let top=y+(anchor==='ctr'||isTitle?(height-total)/2:anchor==='b'?height-total:45720*scale);
    for(const line of lines){
      g.font=line.font;g.fillStyle=line.fill;g.textBaseline='top';
      const extra=maxWidth-g.measureText(line.text).width;
      g.fillText(line.text,x+margin+(line.align==='ctr'?extra/2:line.align==='r'?extra:0),top);
      top+=line.size*1.22;
    }
  }
  let estimate=0;
  for (const path of slides){
    progress(pages.length+1);
    const s=await xml(path), rel=await rels(path),tree=one(s,'spTree');
    if(!tree)throw new Error('有幻灯片无法解析。');
    g.fillStyle=color(one(one(s,'bg'),'solidFill'),'#ffffff');
    g.fillRect(0,0,canvas.width,canvas.height);
    const back=await image(rel.get(id(one(one(s,'bg'),'blip'))));
    if(back)g.drawImage(back,0,0,canvas.width,canvas.height);
    let name='第 '+(pages.length+1)+' 页';
    for(const shape of tree.children){
      if(!['sp','pic','cxnSp'].includes(shape.localName))continue;
      const prop=one(shape,'spPr'),xf=one(prop,'xfrm'),off=one(xf,'off'),ext=one(xf,'ext');
      const ph=str(one(shape,'ph'),'type'),title=['title','ctrTitle'].includes(ph);
      const x=num(off,'x',w*.06)*scale,y=num(off,'y',h*(ph==='ctrTitle'?.33:title?.06:.25))*scale;
      const width=num(ext,'cx',w*.88)*scale,height=num(ext,'cy',h*(title?.18:.65))*scale;
      g.save();
      const cx=x+width/2,cy=y+height/2;
      g.translate(cx,cy);g.rotate(num(xf,'rot')/60000*Math.PI/180);g.translate(-cx,-cy);
      const fill=child(prop,'solidFill'),line=child(prop,'ln');
      if(fill||child(line,'solidFill')){
        g.beginPath();
        if(str(one(prop,'prstGeom'),'prst')==='ellipse')g.ellipse(cx,cy,width/2,height/2,0,0,Math.PI*2);
        else g.rect(x,y,width,height);
        if(fill){g.fillStyle=color(fill,'#ddd');g.fill()}
        if(child(line,'solidFill')){g.strokeStyle=color(child(line,'solidFill'),'#444');g.lineWidth=num(line,'w',9525)*scale;g.stroke()}
      }
      const pic=await image(rel.get(id(one(shape,'blip'))));
      if(pic){
        const crop=one(shape,'srcRect'),l=num(crop,'l')/1e5,t=num(crop,'t')/1e5;
        g.drawImage(pic,l*pic.width,t*pic.height,(1-l-num(crop,'r')/1e5)*pic.width,
          (1-t-num(crop,'b')/1e5)*pic.height,x,y,width,height);
      }
      const body=one(shape,'txBody');
      if(body){
        if(title)name=all(body,'t').map(n=>n.textContent).join('').slice(0,30)||name;
        drawText(body,x,y,width,height,title);
      }
      g.restore();
    }
    const src=canvas.toDataURL('image/webp',.94);
    if((estimate+=src.length)>120*1024*1024)throw new Error('预览数据过大，请分批导入。');
    pages.push({name,src,kind:'image',ratio:w/h});
  }
  for(const img of images.values())img.close();
  return pages;
}
