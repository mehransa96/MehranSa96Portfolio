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
  const fonts=JSON.parse(readFileSync(join(site,'assets/fonts/core-fonts.json'),'utf8'));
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
    html=html.replace(/<link rel="stylesheet" href="([^"]+)">/g,(match,src)=>{
      if(!cssFiles.includes(src.split('?')[0]))return match;
      return cssN++===0?'<link rel="stylesheet" href="'+css+'">':'';
    });
    html=html.replace(/<script src="([^"]+)" defer><\/script>/g,(match,src)=>{
      if(!jsFiles.includes(src.split('?')[0]))return match;
      return jsN++===0?'<script src="'+js+'" defer></script>':'';
    });
    if(cssN!==cssFiles.length||jsN!==jsFiles.length)throw Error('Unexpected source dependency list: '+page);
    if(page==='index.html')html=html.replace('<html lang="fa" dir="rtl">','<html lang="fa" dir="rtl" data-webgl-src="'+scene+'">');
    // Never preload a Persian face during an English visit. The early locale
    // script has already read the URL/storage; preload only the primary face.
    html=html.replace(/<link rel="preload"[^>]*as="font"[^>]*>\s*/g,'');
    const primary='<script data-hosted-only>(function(){var l=document.createElement("link");l.rel="preload";l.as="font";l.type="font/woff2";l.crossOrigin="anonymous";l.href=document.documentElement.lang==="en"?'+JSON.stringify(fonts['vazirmatn-latin.woff2'])+':'+JSON.stringify(fonts['vazirmatn-arabic.woff2'])+';document.head.appendChild(l)})();</script>';
    // The games script is already discovered in the head. Avoid preloading a
    // font ahead of it; the stylesheet discovers the compact faces itself.
    // The portfolio script is at the end of the document, so discover it
    // early alongside the stylesheet rather than waiting for the body parser.
    if(page==='index.html')html=html.replace('<link rel="stylesheet" href="'+css+'">','<link rel="stylesheet" href="'+css+'">\n<link rel="preload" as="script" href="'+js+'" fetchpriority="high">\n'+primary+'\n<link rel="preload" href="'+fonts['syne-latin.woff2']+'" as="font" type="font/woff2" crossorigin>');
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
