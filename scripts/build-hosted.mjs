// Deterministic hosted output. The original source and offline export stay intact.
import {cpSync, mkdirSync, readFileSync, writeFileSync, readdirSync, existsSync, copyFileSync} from 'node:fs';
import {join, resolve, dirname} from 'node:path';
import {createHash} from 'node:crypto';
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
  const code=files.map(file=>readFileSync(join(site,file),'utf8')).join(ext==='js'?semicolon:'\n');
  const hash=createHash('sha256').update(code).digest('hex').slice(0,16);
  const relative=(ext==='js'?'js/':'css/')+label+'.bundle.'+hash+'.'+ext;
  writeFileSync(join(out,relative),code);
  return relative;
}
export function buildHosted(site,out,previous){
  site=resolve(site);out=resolve(out);
  if(site===out||out.startsWith(site+'/'))throw Error('Output must be separate from source');
  mkdirSync(out,{recursive:true});cpSync(site,out,{recursive:true});
  const pCSS=bundle(site,out,groups.portfolioCSS,'portfolio','css');
  const pJS=bundle(site,out,groups.portfolioJS,'portfolio','js');
  const scene=bundle(site,out,groups.sceneJS,'scene','js');
  const gCSS=bundle(site,out,groups.gamesCSS,'games','css');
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
  return {pCSS,pJS,scene,gCSS,gJS};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  console.log(JSON.stringify(buildHosted(process.argv[2]||join(root,'site'),process.argv[3]||join(root,'_site'),process.argv[4]),null,2));
}
