import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,existsSync,rmSync,writeFileSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {buildHosted} from '../scripts/build-hosted.mjs';
test('hosted build embeds the complete CSS/JS shell, keeps correct hashes and previous assets',()=>{
 const base=mkdtempSync(join(tmpdir(),'gmtec-build-')),out=join(base,'out'),prev=join(base,'prev');
 try{
  mkdirSync(join(prev,'js'),{recursive:true});writeFileSync(join(prev,'js','games.bundle.0000000000000000.js'),'old release');
  const result=buildHosted('site',out,prev);
  for(const path of Object.values(result)){
   const hash=createHash('sha256').update(readFileSync(join(out,path))).digest('hex').slice(0,16);assert.ok(path.includes(hash));
  }
  const home=readFileSync(join(out,'index.html'),'utf8'),games=readFileSync(join(out,'games.html'),'utf8');
  assert.match(home,/data-webgl-src="js\/scene\.bundle\./);
  for(const [html,css,js] of [[home,result.pCSS,result.pJS],[games,result.gCSS,result.gJS]]){
   assert.equal((html.match(/rel="stylesheet"/g)||[]).length,0);
   assert.equal((html.match(/<script src="/g)||[]).length,0);
   assert.ok(html.includes('<style data-hosted-shell="'+css+'">'+readFileSync(join(out,css),'utf8').replaceAll('../assets/','assets/')+'</style>'));
   assert.ok(html.includes('<script data-hosted-shell="'+js+'">document.addEventListener("DOMContentLoaded",function(){\n'+readFileSync(join(out,js),'utf8')+'\n},{once:true});</script>'));
   assert.ok(!html.includes('url(../assets/'));
  }
  assert.match(home,/portrait-avatar-68\.webp 68w, assets\/portrait-avatar-136\.webp 136w, assets\/portrait\.webp 484w" sizes="68px"/);
  assert.match(home,/<img src="assets\/portrait\.webp" alt="مهران سبزعلی" width="484" height="484"/);
  for(const name of ['portrait-avatar-68.webp','portrait-avatar-136.webp'])assert.ok(readFileSync(join(out,'assets',name)).length<readFileSync(join(out,'assets/portrait.webp')).length);
  assert.match(home,/vazirmatn-arabic\.core\.[a-f0-9]{16}\.woff2/);assert.doesNotMatch(home,/rel="preload" as="script"/);
  for(const html of [home,games])assert.match(html,/srcset="assets\/logo-small\.webp"/);
  for(const css of [result.pCSS,result.gCSS])assert.match(readFileSync(join(out,css),'utf8'),/vazirmatn-arabic\.core\.[a-f0-9]{16}\.woff2/);
  const fontMap=JSON.parse(readFileSync(join(out,'assets/fonts/core-fonts.json'),'utf8'));
  for(const [name,file] of Object.entries(fontMap)){const b=readFileSync(join(out,file));assert.ok(file.includes(createHash('sha256').update(b).digest('hex').slice(0,16)));assert.ok(b.length<readFileSync(join(out,'assets/fonts',name)).length);}
  assert.ok(readFileSync(join(out,'assets/logo-small.webp')).length<readFileSync(join(out,'assets/logo-small.png')).length);
  assert.ok(existsSync(join(out,'js/games.bundle.0000000000000000.js')));assert.ok(existsSync(join(out,'js/games.js')));
  assert.ok(readFileSync('site/assets/logo-small.png').length<readFileSync('site/assets/logo.png').length*.3);
 }finally{rmSync(base,{recursive:true,force:true});}
});

test('hosted minification reduces compressed CSS/JS without touching the full WebGL scene',()=>{
 const base=mkdtempSync(join(tmpdir(),'gmtec-minify-'));
 try{
  const result=buildHosted('site',base);
  const groups={pCSS:['css/fonts-core.css','css/main.css','css/studio.css'],gCSS:['css/fonts-core.css','css/games.css'],pJS:['js/knot.js','js/hero.js','js/projects-data.js','js/visuals.js','js/main.js'],gJS:['js/game-engine.js','js/games.js'],scene:['vendor/three.min.js','js/core3d.js']};
  for(const [key,files] of Object.entries(groups)){
   const source=files.map(path=>readFileSync(join('site',path),'utf8')).join(key.endsWith('CSS')?'\n':'\n;\n');
   const output=readFileSync(join(base,result[key]),'utf8');
   if(key==='scene')assert.equal(output,source);
   else assert.ok(gzipSync(output).length<gzipSync(source).length*.98,key+' compressed bytes');
  }
 }finally{rmSync(base,{recursive:true,force:true});}
});
