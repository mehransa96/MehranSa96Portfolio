import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../deploy/portfolio.mjs';
const BASE='https://gmtec.ir';
const ORIGIN='https://mehransa96.github.io/MehranSa96Portfolio';
const req=(path,opts)=>new Request(BASE+path,opts);
const html=(body='public HTML',headers={})=>new Response(body,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'max-age=600',Vary:'Accept-Encoding',...headers}});
async function fixture(fn){
  const origFetch=globalThis.fetch,origCaches=globalThis.caches;
  let map=new Map(),pending=[],calls=[],origin=()=>html(),failCache=false;
  const ctx={waitUntil(p){pending.push(p)}};
  globalThis.caches={default:{async match(r){if(failCache)throw Error('cache miss');return map.get(r.url)?.clone()},async put(r,res){if(failCache)throw Error('cache offline');map.set(r.url,res.clone())}}};
  globalThis.fetch=async(url,options)=>{calls.push({url,options});return origin(url,options)};
  const run=async(path,opts)=>{const r=await worker.fetch(req(path,opts),null,ctx);await Promise.all(pending);pending=[];return r};
  try{await fn({run,calls,ctx,map,setOrigin(fn){origin=fn},setFailCache(v){failCache=v},newPop(){map=new Map()}})}
  finally{globalThis.fetch=origFetch;if(origCaches===undefined)delete globalThis.caches;else globalThis.caches=origCaches}
}
test('www forwards to apex with original path and query',async()=>{
 const r=await worker.fetch(new Request('https://www.gmtec.ir/games.html?lang=en'));assert.equal(r.status,301);assert.equal(r.headers.get('location'),BASE+'/games.html?lang=en');
});
test('public static origin is canonical; unknown paths and queries unchanged',async()=>fixture(async({run,calls,setOrigin})=>{
 setOrigin(url=>url.endsWith('/ai-news.html')?new Response('missing',{status:404}):html(url));
 assert.equal(await(await run('/games.html?lang=en')).text(),ORIGIN+'/games.html');
 assert.equal(await(await run('/games.html?unknown=value')).text(),ORIGIN+'/games.html?unknown=value');
 assert.equal((await run('/ai-news.html')).status,404);
 assert.equal(calls.length,3);
}));
test('mutations refused',async()=>{assert.equal((await worker.fetch(req('/',{method:'POST'}))).status,405)});
test('29 equivalent public navigation variants require just two origin fetches per warm PoP',async()=>fixture(async({run,calls,newPop})=>{
 const paths=['/','/index.html','/?lang=fa','/?lang=en','/index.html?lang=fa','/index.html?lang=en','/games.html','/games.html?lang=fa','/games.html?lang=en'];
 for(const game of ['merge','memory','ttt','bird']){
  paths.push('/games.html?game='+game);
  for(const lang of ['fa','en'])paths.push('/games.html?lang='+lang+'&game='+game,'/games.html?game='+game+'&lang='+lang);
 }
 assert.equal(paths.length,29);
 for(let pop=0;pop<3;pop++){
  newPop();const start=calls.length;
  let misses=0;
  for(const path of paths){const r=await run(path);if(r.headers.get('X-GMTec-Cache')==='MISS')misses++;else assert.equal(r.headers.get('X-GMTec-Cache'),'HIT');assert.equal(await r.text(),'public HTML');}
  assert.equal(calls.length-start,2);assert.equal(misses,2);
 }
 assert.equal(calls.length,6);
}));
test('private, conditional, reload, range and invalid query requests never reuse normalized page cache',async()=>fixture(async({run,calls})=>{
 await run('/games.html?lang=fa&game=bird');
 const requests=[{headers:{Authorization:'Bearer example'}},{headers:{Cookie:'user=demo'}},{headers:{Range:'bytes=0-30'}},{headers:{'Cache-Control':'no-cache'}},{headers:{'Cache-Control':'no-store'}},{headers:{'Cache-Control':'max-age=0'}},{headers:{'If-None-Match':'x'}},{headers:{'If-Match':'x'}},{headers:{'If-Modified-Since':'x'}},{headers:{'If-Unmodified-Since':'x'}},{headers:{'If-Range':'x'}},{headers:{Pragma:'no-cache'}},{method:'HEAD'}];
 for(const opts of requests){const r=await run('/games.html?lang=fa&game=bird',opts);assert.equal(r.headers.get('X-GMTec-Cache'),null);assert.equal(calls.at(-1).url,ORIGIN+'/games.html?lang=fa&game=bird');}
 for(const path of ['/games.html?unknown=value','/games.html?lang=en&lang=fa','/games.html?game=bad','/?game=bird','/?lang=EN']){
  const r=await run(path);assert.equal(r.headers.get('X-GMTec-Cache'),null);assert.equal(calls.at(-1).url,ORIGIN+path);
 }
 assert.equal(calls.length,1+requests.length+5);
}));
test('cache errors fail open; no private, uncacheable, erroneous or unexpected media stored',async()=>fixture(async({run,setOrigin,setFailCache,calls})=>{
 setFailCache(true);assert.equal(await(await run('/')).text(),'public HTML');setFailCache(false);
 for(const [status,headers] of [[404,{}],[500,{}],[200,{'Set-Cookie':'x=y'}],[200,{'Cache-Control':'private'}],[200,{'Cache-Control':'no-store'}],[200,{'Cache-Control':'no-cache'}],[200,{Vary:'Cookie'}],[200,{Vary:'*'}],[200,{'Content-Type':'application/json'}]]){
  setOrigin(()=>new Response('result',{status,headers:{'Content-Type':'text/html',...headers}}));
  const r=await run('/');assert.equal(r.status,status);assert.equal(r.headers.get('X-GMTec-Cache'),null);
 }
 setOrigin(()=>html('fresh'));assert.equal(await(await run('/')).text(),'fresh');assert.equal(calls.length,11);
}));
test('verified content-addressed bundles and fonts are cached at edge, ordinary images and mutable resources are not',async()=>fixture(async({run,calls,setOrigin})=>{
 const js='/js/games.bundle.abcdef0123456789.js',css='/css/games.bundle.abcdef0123456789.css',font='/assets/fonts/vazirmatn-latin.core.0123456789abcdef.woff2';
 setOrigin(url=>new Response('asset',{headers:{'Content-Type':url.endsWith('.woff2')?'font/woff2':url.endsWith('.css')?'text/css':'application/javascript','Cache-Control':'max-age=600'}}));
 for(const p of [js,css,font]){
  let r=await run(p);assert.equal(r.headers.get('X-GMTec-Asset-Cache'),'MISS');assert.equal(r.headers.get('Cache-Control'),'public, max-age=31536000, immutable');
  r=await run(p);assert.equal(r.headers.get('X-GMTec-Asset-Cache'),'HIT');assert.match(r.headers.get('Cache-Control'),/^public, max-age=\d+, immutable$/);assert.equal(await r.text(),'asset');
 }
 assert.equal(calls.length,3);
 for(const p of ['/js/games.js','/assets/fonts/vazirmatn-latin.woff2','/assets/logo-small.webp',js+'?x=1']){
  let r=await run(p);assert.equal(r.headers.get('X-GMTec-Asset-Cache'),null);assert.equal(r.headers.get('Cache-Control'),'max-age=600');
 }
 for(const opts of [{headers:{Range:'bytes=0-30'}},{headers:{Cookie:'x=y'}},{headers:{'Cache-Control':'no-cache'}},{headers:{'If-None-Match':'x'}},{method:'HEAD'}]){
  const r=await run(js,opts);assert.equal(r.headers.get('X-GMTec-Asset-Cache'),null);
 }
 assert.equal(calls.length,12);
}));
test('expired or invalid stored metadata never gives stale HTML or resets browser TTL',async()=>fixture(async({run,map,setOrigin,calls})=>{
 setOrigin(()=>html('fresh'));
 for(const stored of [Date.now()-61000,0,Date.now()+60000]){
  map.set(BASE+'/index.html',html('stale',{'X-GMTec-Stored-At':String(stored),'Cache-Control':'public, max-age=14400'}));
  const r=await run('/?lang=en');assert.equal(await r.text(),'fresh');assert.equal(r.headers.get('X-GMTec-Cache'),'MISS');assert.equal(r.headers.get('Cache-Control'),'public, max-age=60');
 }
 map.set(BASE+'/index.html',html('warm',{'X-GMTec-Stored-At':String(Date.now()-30000),'Cache-Control':'public, max-age=14400'}));
 const r=await run('/index.html?lang=fa');assert.equal(r.headers.get('X-GMTec-Cache'),'HIT');assert.ok(Number(r.headers.get('Cache-Control').split('=')[1])<=30);assert.equal(calls.length,3);
}));
test('fingerprinted requests with wrong MIME, private responses, range status or non-200 do not cache',async()=>fixture(async({run,setOrigin})=>{
 const path='/js/games.bundle.abcdef0123456789.js';
 for(const [status,headers] of [[404,{}],[206,{}],[200,{'Content-Type':'text/html'}],[200,{'Cache-Control':'private'}],[200,{'Set-Cookie':'x=y'}],[200,{Vary:'Authorization'}]]){
  setOrigin(()=>new Response('r',{status,headers:{'Content-Type':'application/javascript',...headers}}));
  const r=await run(path);assert.equal(r.headers.get('X-GMTec-Asset-Cache'),null);
 }
}));
