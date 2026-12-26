// Deterministic hosted output. The original source and offline export stay intact.
import {cpSync, mkdirSync, readFileSync, writeFileSync, readdirSync, existsSync, copyFileSync} from 'node:fs';
import {join, resolve, dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {transformSync} from 'esbuild';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const groups={
  portfolioCSS:['css/fonts.css','css/main.css','css/studio.css'],
  portfolioJS:['js/knot.js','js/hero.js','js/projects-data.js','js/visuals.js','js/main.js'],
  sceneJS:['vendor/three.min.js','js/core3d.js'],
  gamesCSS:['css/fonts.css','css/games.css'],
  gamesJS:['js/game-engine.js','js/games.js']
};
const semicolon='\n;\n';
function bundle(site,out,files,label,ext){
  const source=files.map(file=>readFileSync(join(site,file),'utf8')).join(ext==='js'?semicolon:'\n');
  // Use a syntax-aware minifier, not regexes. The vendor scene is already
  // minified and re-minifying it increases compressed transfer size.
  // Preserve legal comments and non-ASCII site copy; do not rename public properties.
  const code=label==='scene'?source:transformSync(source,{
    loader:ext,minifyWhitespace:true,minifyIdentifiers:ext==='js',
    legalComments:'inline',charset:'utf8'
  }).code;
  const hash=createHash('sha256').update(code).digest('hex').slice(0,16);
  const relative=(ext==='js'?'js/':'css/')+label+'.bundle.'+hash+'.'+ext;
  writeFileSync(join(out,relative),code);
  return relative;
}
export function buildHosted(site,out,previous){
  site=resolve(site);out=resolve(out);
  if(site===out||out.startsWith(site+'/'))throw Error('Output must be separate from source');
  mkdirSync(out,{recursive:true});cpSync(site,out,{recursive:true});
  // Hosted pages use the compact common-glyph faces; full original glyphs remain as fallback.
  const hostedCSS=files=>files.map(file=>file==='css/fonts.css'?'css/fonts-core.css':file);
  const pCSS=bundle(site,out,hostedCSS(groups.portfolioCSS),'portfolio','css');
  const pJS=bundle(site,out,groups.portfolioJS,'portfolio','js');
  const scene=bundle(site,out,groups.sceneJS,'scene','js');
  const gCSS=bundle(site,out,hostedCSS(groups.gamesCSS),'games','css');
  const gJS=bundle(site,out,groups.gamesJS,'games','js');
  for(const [page,css,js,cssFiles,jsFiles] of [
    ['index.html',pCSS,pJS,groups.portfolioCSS,groups.portfolioJS],
    ['games.html',gCSS,gJS,groups.gamesCSS,groups.gamesJS]
  ]){
    let html=readFileSync(join(site,page),'utf8');
    let cssN=0,jsN=0;
    // HTML contains the essential UI code and complete design. A high-latency
    // or lossy connection cannot leave a blank/unplayable page solely because
    // a separate CSS/JS request stalled. Keep the hashed files for old pages.
    const inlineCSS=readFileSync(join(out,css),'utf8').replaceAll('../assets/','assets/');
    const inlineJS=readFileSync(join(out,js),'utf8');
    if(/<\/style/i.test(inlineCSS)||/<\/script/i.test(inlineJS))throw Error('Unsafe inline shell: '+page);
    html=html.replace(/<link rel="stylesheet" href="([^"]+)">/g,(match,src)=>{
      if(!cssFiles.includes(src.split('?')[0]))return match;
      return cssN++===0?'<style data-hosted-shell="'+css+'">'+inlineCSS+'</style>':'';
    });
    html=html.replace(/<script src="([^"]+)" defer><\/script>/g,(match,src)=>{
      if(!jsFiles.includes(src.split('?')[0]))return match;
      jsN++;return '';
    });
    if(cssN!==cssFiles.length||jsN!==jsFiles.length)throw Error('Unexpected source dependency list: '+page);
    // Deferred source scripts previously ran after parsing. Preserve that
    // ordering and execute once when all static markup is available.
    html=html.replace('</body>',()=>'<script data-hosted-shell="'+js+'">document.addEventListener("DOMContentLoaded",function(){\n'+inlineJS+'\n},{once:true});</script>\n</body>');
    if(page==='index.html')html=html.replace('<html lang="fa" dir="rtl">','<html lang="fa" dir="rtl" data-webgl-src="'+scene+'">');
    html=html.replace(/<link rel="preload"[^>]*as="font"[^>]*>\s*/g,'');
    // The inline stylesheet is discovered before the body and can request
    // the compact faces itself. Avoid preloads competing with the streamed
    // HTML (which now contains the interactive code) on very slow links.
    // The drawer avatar is 68 CSS pixels. Serve pixel-identical lossless
    // downsampled derivatives at 1x/2x; preserve original for higher densities
    // and the full-sized About portrait. Offline export remains untouched.
    if(page==='index.html')html=html.replace('<img src="assets/portrait.webp" alt="" width="64" height="64"', '<img src="assets/portrait.webp" srcset="assets/portrait-avatar-68.webp 68w, assets/portrait-avatar-136.webp 136w, assets/portrait.webp 484w" sizes="68px" alt="" width="64" height="64"');
    // The WebP derivative is pixel-identical to the existing PNG. Keep the
    // PNG as the favicon and a fallback for clients without WebP support.
    html=html.replace(/<img\b[^>]*\bsrc="assets\/logo-small\.png"[^>]*>/g,img=>'<picture><source type="image/webp" srcset="assets/logo-small.webp">'+img+'</picture>');
    writeFileSync(join(out,page),html);
  }
  // Retain the last deployment's content-addressed resources: cached HTML may still reference them.
  if(previous)for(const dir of ['css','js']){
    const old=join(previous,dir);if(!existsSync(old))continue;
    for(const name of readdirSync(old)){
      if(!/^[a-z]+\.bundle\.[a-f0-9]{16}\.(?:js|css)$/.test(name))continue;
      const dest=join(out,dir,name);if(!existsSync(dest))copyFileSync(join(old,name),dest);
    }
  }
  if(previous){
    const old=join(previous,'assets/fonts');
    if(existsSync(old))for(const name of readdirSync(old)){
      if(!/^[a-z0-9-]+\.core\.[a-f0-9]{16}\.woff2$/.test(name))continue;
      const dest=join(out,'assets/fonts',name);if(!existsSync(dest))copyFileSync(join(old,name),dest);
    }
  }
  return {pCSS,pJS,scene,gCSS,gJS};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  console.log(JSON.stringify(buildHosted(process.argv[2]||join(root,'site'),process.argv[3]||join(root,'_site'),process.argv[4]),null,2));
}
