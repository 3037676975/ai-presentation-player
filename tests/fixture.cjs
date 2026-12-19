// Two slides stored in reverse order. Layout -> master -> translucent PNG.
// A resized group carries text whose Chinese and Latin fonts differ.
const {zipSync,strToU8}=require('fflate');
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const ns='xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="'+rel+'"';
const files={};
const part=(name,s)=>files[name]=strToU8(s);
function links(name,items){
  part(name,'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
    items.map(([kind,dst],i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/'+kind+'" Target="'+dst+'"/>').join('')+'</Relationships>');
}
const nv='<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>';
part('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/></Types>');
links('_rels/.rels',[['officeDocument','ppt/presentation.xml']]);
part('ppt/presentation.xml','<p:presentation '+ns+'><p:sldIdLst><p:sldId id="257" r:id="rId2"/><p:sldId id="256" r:id="rId1"/></p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/></p:presentation>');
links('ppt/_rels/presentation.xml.rels',[['slide','slides/slide1.xml'],['slide','slides/slide2.xml']]);
files['ppt/media/cloud.png']=require('node:fs').readFileSync('src/art/cloud.png');
const master='<p:bg><p:bgPr><a:blipFill><a:blip r:embed="rId1"><a:alphaModFix amt="25000"/></a:blip><a:stretch><a:fillRect/></a:stretch></a:blipFill></p:bgPr></p:bg>';
part('ppt/slideMasters/slideMaster1.xml','<p:sldMaster '+ns+'><p:cSld>'+master+'<p:spTree>'+nv+'</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1"/></p:sldMaster>');
links('ppt/slideMasters/_rels/slideMaster1.xml.rels',[['image','../media/cloud.png']]);
part('ppt/slideLayouts/slideLayout1.xml','<p:sldLayout '+ns+'><p:cSld><p:spTree>'+nv+'</p:spTree></p:cSld></p:sldLayout>');
links('ppt/slideLayouts/_rels/slideLayout1.xml.rels',[['slideMaster','../slideMasters/slideMaster1.xml']]);
for(const n of [1,2]){
  const g='<p:grpSp><p:nvGrpSpPr><p:cNvPr id="2" name="group"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>'+
    '<p:grpSpPr><a:xfrm><a:off x="914400" y="914400"/><a:ext cx="9144000" cy="914400"/><a:chOff x="0" y="0"/><a:chExt cx="4572000" cy="914400"/></a:xfrm></p:grpSpPr>';
  const text='<p:sp><p:nvSpPr><p:cNvPr id="3" name="Title"/><p:cNvSpPr txBox="1"/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>'+
    '<p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="4572000" cy="914400"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>'+
    '<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:pPr algn="ctr"/><a:r><a:rPr sz="3000" b="1"><a:solidFill><a:srgbClr val="711F1F"/></a:solidFill><a:latin typeface="Arial"/><a:ea typeface="Microsoft YaHei"/></a:rPr><a:t>中文标题'+n+'</a:t></a:r></a:p></p:txBody></p:sp>';
  const table='<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="5" name="table"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr>'+
    '<p:xfrm><a:off x="914400" y="3657600"/><a:ext cx="4572000" cy="914400"/></p:xfrm>'+
    '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr/><a:tblGrid><a:gridCol w="4572000"/></a:tblGrid>'+
    '<a:tr h="914400"><a:tc><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr sz="2000"><a:latin typeface="Unavailable Font"/><a:ea typeface="SimSun"/></a:rPr><a:t>表格单元格</a:t></a:r></a:p></a:txBody><a:tcPr/></a:tc></a:tr>'+
    '</a:tbl></a:graphicData></a:graphic></p:graphicFrame>';
  const pic='<p:pic><p:nvPicPr><p:cNvPr id="4" name="picture"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr>'+
    '<p:blipFill><a:blip r:embed="rId2"><a:alphaModFix amt="80000"/></a:blip><a:srcRect l="10000" r="10000"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>'+
    '<p:spPr><a:xfrm><a:off x="9144000" y="4572000"/><a:ext cx="1219200" cy="914400"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>';
  part('ppt/slides/slide'+n+'.xml','<p:sld '+ns+'><p:cSld><p:spTree>'+nv+g+text+'</p:grpSp>'+pic+table+'</p:spTree></p:cSld></p:sld>');
  part('ppt/notesSlides/notesSlide'+n+'.xml','<p:notes '+ns+'><p:cSld><p:spTree><p:sp><p:nvSpPr><p:nvPr><p:ph type="body"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>演讲备注'+n+'</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:notes>');
  links('ppt/slides/_rels/slide'+n+'.xml.rels',[['slideLayout','../slideLayouts/slideLayout1.xml'],['image','../media/cloud.png'],['notesSlide','../notesSlides/notesSlide'+n+'.xml']]);
}
module.exports=Buffer.from(zipSync(files));
