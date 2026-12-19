// Package only the PPTX parser and the HTML/SVG renderer. No editor, CDN or server.
const fs=require('node:fs');
const result=require('esbuild').buildSync({
  stdin:{contents:'export {PptxPackage,listSlides,renderPresentation,BASE_CSS} from "@meshesha/pptxjs";',resolveDir:__dirname},
  bundle:true,globalName:'PptxCore',minify:true,write:false,platform:'browser',
  target:'es2020',legalComments:'inline'
});
const licenses=['@meshesha/pptxjs','fflate'].map(id=>
  id+'\n'+fs.readFileSync('node_modules/'+id+'/LICENSE','utf8').replace(/\r/g,'')).join('\n');
const js=result.outputFiles[0].text;
if(/<\/script/i.test(js)||Buffer.byteLength(js)>310000)throw new Error('Review renderer before embedding');
fs.mkdirSync('.cache',{recursive:true});
fs.writeFileSync('.cache/pptx-core.js','/*!\n'+licenses+'\n*/\n'+js);
console.log('PPTX renderer:',Buffer.byteLength(js),'bytes');
// Generate an OOXML integration fixture for the Windows self-test only.
const smoke=fs.readFileSync('tests/smoke.js','utf8').replace('__TEST_PPTX__',require('./tests/fixture.cjs').toString('base64'));
fs.writeFileSync('.cache/smoke.js',smoke);
