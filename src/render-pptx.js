'use strict';
// Keep PPTX import completely inside the player. PptxCore is the tree-shaken
// MIT-licensed PPTXjs renderer. Imported slides reuse our existing HTML player.
const pptxPages=(()=>{
  const all=(node,key)=>Array.from(node?.getElementsByTagNameNS('*',key)||[]);
  const first=(node,key)=>node?.getElementsByTagNameNS('*',key)[0];
  const child=(node,key)=>node && Array.from(node.children).find(n=>n.localName===key);
  const attr=(node,k)=>node?.getAttribute(k)||'';
  const xml=(pkg,path)=>{
    const input=pkg.text(path);
    return input?new DOMParser().parseFromString(input,'application/xml'):null;
  };
  const idOf=node=>attr(first(node,'cNvPr'),'id');
  const getPh=shape=>first(shape,'ph');
  const nameOf=shape=>all(shape,'t').map(n=>n.textContent).join('').trim();
  function related(pkg,file,kind){
    const folder=file.slice(0,file.lastIndexOf('/')+1);
    const r=xml(pkg,folder+'_rels/'+file.slice(folder.length)+'.rels');
    const link=all(r,'Relationship').find(n=>attr(n,'Type').endsWith('/'+kind) && attr(n,'TargetMode')!=='External');
    if(!link)return '';
    const url=new URL(attr(link,'Target'),'https://package.invalid/'+folder);
    return url.origin==='https://package.invalid'?decodeURIComponent(url.pathname.slice(1)):'';
  }
  function inherited(doc,shape,byType=false){
    const ph=getPh(shape);
    if(!ph)return;
    const shapes=all(doc,'sp').filter(n=>getPh(n));
    const type=attr(ph,'type')||'obj',idx=attr(ph,'idx')||'0';
    if(!byType){
      const match=shapes.find(n=>(attr(getPh(n),'idx')||'0')===idx);
      if(match)return match;
    }
    return shapes.find(n=>attr(getPh(n),'type')===type);
  }
  // The upstream renderer reads Latin faces even for Chinese runs. Resolve
  // East Asian faces from the run, paragraph, placeholders and the Han theme.
  function runInfo(shape,layout,master,theme){
    const layoutSp=inherited(layout,shape),masterSp=inherited(master,layoutSp||shape,true);
    const ph=attr(getPh(shape),'type')||attr(getPh(layoutSp),'type');
    const title=ph==='title'||ph==='ctrTitle';
    const category=title?'titleStyle':ph==='body'||ph==='obj'?'bodyStyle':'otherStyle';
    const body=child(shape,'txBody'),runs=[];
    for(const para of all(body,'p')){
      const pp=child(para,'pPr'),level='lvl'+(1+Number(attr(pp,'lvl')))+'pPr';
      const inheritedStyle=[pp,...[body,layoutSp,masterSp].map(n=>child(first(n,'lstStyle'),level)),
        child(first(master,category),level)].map(n=>child(n,'defRPr'));
      for(const run of Array.from(para.children).filter(n=>['r','fld'].includes(n.localName))){
        let text=first(run,'t')?.textContent;
        if(!text)continue;
        const style=[child(run,'rPr'),...inheritedStyle];
        const pick=k=>style.map(n=>attr(n,k)).find(Boolean);
        const face=k=>style.map(n=>attr(child(n,k),'typeface')).find(Boolean);
        const ea=face('ea'),latin=face('latin');
        const font=first(theme,ea?.startsWith('+mj')||(!ea&&title)?'majorFont':'minorFont');
        const hans=all(font,'font').find(n=>attr(n,'script')==='Hans');
        const chinese=/[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]/.test(text);
        const family=chinese?((ea&&!ea.startsWith('+')&&ea) || (!ea&&latin&&!latin.startsWith('+')&&latin) ||
          attr(hans,'typeface') || attr(child(font,'ea'),'typeface')):latin;
        const sz=Number(pick('sz')),scale=Number(attr(first(body,'normAutofit'),'fontScale')||100000)/100000;
        runs.push({text,family,bold:pick('b'),chinese,size:sz*scale/75});
      }
    }
    return runs;
  }
  function formatRuns(root,shape,layout,master,theme){
    const metadata=runInfo(shape,layout,master,theme);
    if(!metadata.length)return;
    const props=first(shape,'bodyPr'),inheritedPr=first(inherited(layout,shape),'bodyPr');
    const inset=(side,def)=>Number(attr(props,side)||attr(inheritedPr,side)||def)/9525;
    if(shape.localName==='sp')root.style.padding=[inset('tIns',45720),inset('rIns',91440),inset('bIns',45720),inset('lIns',91440)].map(n=>n+'px').join(' ');
    for(const para of root.querySelectorAll('.slide-prgrph')){
      para.style.width='100%';
      if(para.childElementCount===1 && para.firstElementChild.localName==='div'){
        para.firstElementChild.style.width='100%';
        if(attr(props,'wrap')==='none')
          for(const span of para.querySelectorAll('span.text-block'))span.style.whiteSpace='pre';
      }
    }
    const spans=root.querySelectorAll('span.text-block');
    spans.forEach((span,i)=>{
      const info=metadata[i];
      if(!info)return;
      const {family,bold,chinese,size}=info;
      const font=family && !family.startsWith('+') ? family.replace(/["'\\;{}<>]/g,'').slice(0,100):'';
      if(chinese){
        const isSerif=/明朝|宋|仿宋|楷|Ming|SimSun|Serif|KaiTi/i.test(font);
        span.style.fontFamily=(font?'"'+font+'",':'')+(isSerif?'"SimSun","Noto Serif CJK SC","Microsoft YaHei","Noto Sans CJK SC",system-ui,serif':'"Microsoft YaHei","Noto Sans CJK SC",system-ui,sans-serif');
      }
      if(size>0 && size<2000)span.style.fontSize=size+'px';
      const heavy=/Heavy|Black|特黑|大黑|超粗|极粗|粗黑|重黑/i.test(font);
      if(heavy)span.style.fontWeight='900';
      else if(/^(1|true)$/.test(bold)||/Bold|中黑|粗体/i.test(font))span.style.fontWeight='700';
      else if(bold!=null||chinese)span.style.fontWeight='400';
      if(chinese){
        span.lang='zh-CN';
        span.style.lineHeight='1.16';
        const wrapper=span.closest('.slide-prgrph');
        if(wrapper && !wrapper.style.fontSize){
          wrapper.style.fontSize=span.style.fontSize.endsWith('px')?span.style.fontSize:'16px';
          wrapper.style.fontWeight='400';
        }
      }
    });
  }
  function formatTables(root,doc,theme){
    for(const frame of all(doc,'graphicFrame')){
      const table=first(frame,'tbl'),id=idOf(frame);
      if(!table||!/^\d+$/.test(id)) continue;
      const target=root.querySelector('[data-shape-id="'+id+'"] table');
      if(!target)continue;
      const rows=all(table,'tr');
      for(const cell of target.querySelectorAll('td')){
        const [row,col]=cell.getAttribute('data-row')?.split(',').map(Number) || [cell.parentElement.rowIndex,cell.cellIndex];
        const tc=all(rows[row],'tc')[col];
        if(tc)formatRuns(cell,tc,null,null,theme);
        for(const line of cell.querySelectorAll('.slide-prgrph > div')){
          line.style.height='auto';
          line.style.minWidth='0';
        }
      }
    }
  }
  function fallbackFonts(root){
    // Also cover runs emitted directly from the master and SVG chart labels.
    for(const node of root.querySelectorAll('.text-block,svg text,svg tspan')){
      const family=node.style.fontFamily || node.getAttribute('font-family') || '';
      if(/(^|,)\s*(sans-serif|serif|monospace|system-ui)\s*$/i.test(family))continue;
      node.style.fontFamily=(family&&family!=='inherit'?family+',':'')+'"Microsoft YaHei","Noto Sans CJK SC",system-ui,sans-serif';
      if(node.style.fontWeight==='inherit' && /[\u3400-\u9fff]/.test(node.textContent))
        node.style.fontWeight='400';
    }
  }
  // PPTXjs handles translation and rotation. Also apply the child coordinate
  // scale for resized groups, including groups nested inside another group.
  function scaleGroups(root,doc){
    const groups=all(doc,'grpSp');
    for(const group of groups){
      const xf=first(child(group,'grpSpPr'),'xfrm');
      const ext=child(xf,'ext'),ch=child(xf,'chExt'),off=child(xf,'chOff');
      const sx=+attr(ext,'cx')/+attr(ch,'cx'),sy=+attr(ext,'cy')/+attr(ch,'cy');
      if(!(sx>0&&sy>0&&isFinite(sx)&&isFinite(sy))||(sx===1&&sy===1))continue;
      const key=idOf(group);
      if(!/^\d+$/.test(key))continue;
      const box=root.querySelector('[data-shape-id="'+key+'"] > .group');
      if(!box)continue;
      const rotated=!!Number(attr(xf,'rot'));
      const layer=document.createElement('div');
      layer.style.cssText='position:absolute;inset:0;transform-origin:'+(rotated?'0 0':+attr(off,'x')/9525+'px '+ +attr(off,'y')/9525+'px')+';transform:scale('+sx+','+sy+')';
      layer.append(...box.childNodes);box.append(layer);
    }
  }
  // JPEG/PNG in a picture frame can be cropped or translucent. Coordinates
  // are relative to the uncropped image, in 100,000ths of its two dimensions.
  function formatPictures(root,doc){
    const pics=all(doc,'pic');
    for(const pic of pics){
      const key=idOf(pic);
      if(!/^\d+$/.test(key))continue;
      const image=root.querySelector('[data-shape-id="'+key+'"] > .content > img');
      if(!image)continue;
      const box=image.parentElement;
      const crop=first(pic,'srcRect'),xf=first(pic,'xfrm');
      const edge=k=>Number(attr(crop,k))/1e5;
      const l=edge('l'),t=edge('t'),w=1-l-edge('r'),h=1-t-edge('b');
      if(crop&&w>0&&h>0){
        box.style.overflow='hidden';
        Object.assign(image.style,{position:'absolute',left:(-100*l/w)+'%',top:(-100*t/h)+'%',width:(100/w)+'%',height:(100/h)+'%'});
      }
      if(attr(first(pic,'prstGeom'),'prst')==='ellipse'){box.style.borderRadius='50%';box.style.overflow='hidden'}
      if(attr(xf,'flipH')==='1')box.style.transform+=' scaleX(-1)';
      if(attr(xf,'flipV')==='1')box.style.transform+=' scaleY(-1)';
      const alpha=attr(first(pic,'alphaModFix'),'amt');
      if(alpha!=='')box.style.opacity=String(Math.min(1,Math.max(0,Number(alpha)/1e5)));
    }
  }
  function cleanSlide(markup){
    const temp=document.createElement('template');
    temp.innerHTML=markup;
    const root=temp.content.firstElementChild;
    if(!root?.classList.contains('slide'))throw Error('页面生成失败');
    // Never activate imported markup in the application document.
    const allowed=new Set(('div span p br table thead tbody tfoot tr td th colgroup col ol ul li b em i strong u sub sup img a svg image g path use defs lineargradient radialgradient stop clippath mask pattern marker filter fegaussianblur feoffset fecolormatrix feblend femerge femergenode fecomposite feflood rect ellipse circle line polygon polyline text tspan title desc').split(' '));
    for(const node of [root,...root.querySelectorAll('*')]){
      if(!allowed.has(node.localName.toLowerCase())){node.remove();continue}
      for(const a of [...node.attributes]){
        if(/^on|^srcdoc$|^srcset$|^action$|^target$|^formaction$|^ping$/i.test(a.name)
            || (/^(src|(?:xlink:)?href)$/i.test(a.name)&&!/^data:image\/[a-z0-9.+-]+;base64,|^#[\w.-]+$/i.test(a.value)))
          node.removeAttribute(a.name);
      }
    }
    return root;
  }
  function pageHtml(root,w,h,css){
    // An image fill's alpha belongs to the background alone. Keep content
    // opaque and isolate master/layout z-order from slide objects.
    const bg=root.querySelector(':scope > [class^="slide-background-"]');
    if(bg){
      if(bg.style.backgroundImage){
        const image=bg.ownerDocument.createElement('div');
        image.style.cssText='position:absolute;inset:0;background:'+bg.style.background+';background-size:'+(bg.style.backgroundSize||'100% 100%')+';opacity:'+(bg.style.opacity||1);
        bg.style.removeProperty('background');bg.style.removeProperty('opacity');
        bg.prepend(image);
      }
      const layer=bg.ownerDocument.createElement('div');
      layer.style.cssText='position:absolute;inset:0;isolation:isolate';
      for(const child of [...bg.children])if(child.classList.contains('pptx-shape'))layer.append(child);
      if(layer.children.length){bg.style.isolation='isolate';root.append(layer)}
    }
    const styles=PptxCore.BASE_CSS+'\n'+css+'\nhtml,body{margin:0;overflow:hidden;background:white}.pptxjs{position:absolute;transform-origin:0 0;top:0;left:0;font-family:"Microsoft YaHei","Noto Sans CJK SC",system-ui,sans-serif}.pptxjs .slide{margin:0;display:block}.pptxjs .text-block{font-weight:400}.pptxjs .content{box-sizing:border-box}';
    // Let the browser scale the complete page atomically. A newly attached
    // iframe may initially report zero height, particularly on first import.
    // A viewBox follows the stage without a resize script or timing dependency.
    return '<meta http-equiv="Content-Security-Policy" content="script-src \'none\'; object-src \'none\'; connect-src \'none\'; frame-src \'none\'">'+
      '<style>'+styles.replace(/</g,'\\3c ')+'html,body{height:100%;width:100%}</style>'+
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' '+h+'" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" style="display:block">'+
      '<foreignObject x="0" y="0" width="'+w+'" height="'+h+'"><div xmlns="http://www.w3.org/1999/xhtml" class="pptxjs" lang="zh-CN" style="width:'+w+'px;height:'+h+'px">'+
      root.outerHTML+'</div></foreignObject></svg>';
  }
  return async function render(file,progress){
    const pkg=PptxCore.PptxPackage.fromBytes(await file.arrayBuffer(),{maxEntries:12000,maxUncompressedSize:240*1024*1024});
    const slides=PptxCore.listSlides(pkg);
    if(!slides.length)return basicPptx(file,progress);
    if(slides.length>150)throw Error('PPTX 最多支持 150 页。');
    const pages=[],cache=new Map();
    function part(path){if(!path)return null;if(!cache.has(path))cache.set(path,xml(pkg,path));return cache.get(path)}
    let bytes=0,fallback;
    for(const info of slides){
      progress(info.number);
      if(info.number%3===1)await new Promise(resolve=>setTimeout(resolve,0));
      const doc=xml(pkg,info.file);
      const layoutPath=related(pkg,info.file,'slideLayout'),masterPath=layoutPath&&related(pkg,layoutPath,'slideMaster');
      const layout=part(layoutPath),master=part(masterPath),theme=part(masterPath&&related(pkg,masterPath,'theme'));
      const {width,height,css,slides:[slide]}=PptxCore.renderPresentation(pkg,{
        themeProcess:true,mediaProcess:false,externalMedia:false,slides:[info.number]
      });
      if(width<1||height<1||width/height<.2||width/height>5)throw Error('不支持此幻灯片尺寸。');
      if(slide.error){
        fallback??=await basicPptx(file,progress);
        if(!fallback[info.number-1])throw Error('第 '+info.number+' 页无法渲染。');
        pages.push(fallback[info.number-1]);continue;
      }
      const root=cleanSlide(slide.html);
      scaleGroups(root,doc);
      formatPictures(root,doc);
      let name='';
      const nodes=new Map([...root.querySelectorAll('.pptx-shape .content[_id]')].map(n=>[n.getAttribute('_id'),n]));
      for(const shape of all(doc,'sp')){
        const target=nodes.get(idOf(shape));
        if(target)formatRuns(target,shape,layout,master,theme);
        if(!name&&['title','ctrTitle'].includes(attr(getPh(shape),'type')))name=nameOf(shape).slice(0,30);
      }
      formatTables(root,doc,theme);
      fallbackFonts(root);
      const src=pageHtml(root,width,height,css);
      if((bytes+=src.length)>120*1024*1024)throw Error('预览数据过大，请分批导入。');
      pages.push({name:name||'第 '+info.number+' 页',kind:'html',src,ratio:width/height});
    }
    return pages;
  };
})();
async function readPptx(file,progress){
  try{return await pptxPages(file,progress)}
  catch(error){
    if(error instanceof Error&&/[\u4e00-\u9fff]/.test(error.message))throw error;
    console.warn('PPTX',error.message);
    return basicPptx(file,progress);
  }
}
