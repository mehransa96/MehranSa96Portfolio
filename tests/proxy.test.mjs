import test from 'node:test';import assert from 'node:assert/strict';import worker from '../deploy/portfolio.mjs';
test('www forwards to apex keeping path/query',async()=>{const r=await worker.fetch(new Request('https://www.gmtec.ir/games.html?lang=en'));assert.equal(r.status,301);assert.equal(r.headers.get('location'),'https://gmtec.ir/games.html?lang=en')});
test('proxy serves static site and no news fallback or mutation',async()=>{const original=globalThis.fetch;try{globalThis.fetch=async(url,opts)=>{assert.equal(url,'https://mehransa96.github.io/MehranSa96Portfolio/games.html?lang=en');assert.equal(opts.method,'GET');return new Response('test html');};assert.equal(await(await worker.fetch(new Request('https://gmtec.ir/games.html?lang=en'))).text(),'test html');globalThis.fetch=async()=>new Response('missing',{status:404});assert.equal((await worker.fetch(new Request('https://gmtec.ir/ai-news.html'))).status,404);}finally{globalThis.fetch=original;}});
test('mutations refused',async()=>{assert.equal((await worker.fetch(new Request('https://gmtec.ir/',{method:'POST'}))).status,405)});
test('public HTML cached for 60 seconds and locale/game keys kept separate',async()=>{
 const origFetch=globalThis.fetch,origCaches=globalThis.caches, map=new Map(),pending=[];let upstream=0;
 try{
  globalThis.caches={default:{async match(req){return map.get(req.url)?.clone()},async put(req,res){map.set(req.url,res.clone())}}};
  const ctx={waitUntil(p){pending.push(p)}};
  globalThis.fetch=async()=>{upstream++;return new Response('public HTML',{headers:{'Content-Type':'text/html; charset=utf-8'}})};
  const req=(path,opts)=>new Request('https://gmtec.ir'+path,opts);
  let r=await worker.fetch(req('/games.html?lang=fa&game=bird'),null,ctx);assert.equal(r.headers.get('X-GMTec-Cache'),'MISS');assert.equal(r.headers.get('Cache-Control'),'public, max-age=60');await Promise.all(pending);
  r=await worker.fetch(req('/games.html?lang=fa&game=bird'),null,ctx);assert.equal(r.headers.get('X-GMTec-Cache'),'HIT');assert.match(r.headers.get('Cache-Control'),/^public, max-age=(?:[1-5]?[0-9]|60)$/);assert.equal(await r.text(),'public HTML');assert.equal(upstream,1);
  await worker.fetch(req('/games.html?lang=en&game=bird'),null,ctx);assert.equal(upstream,2);
  for(const opts of [{headers:{Authorization:'Bearer example'}},{headers:{Cookie:'user=demo'}},{headers:{Range:'bytes=0-30'}},{headers:{'Cache-Control':'no-cache'}},{headers:{'If-None-Match':'x'}},{method:'HEAD'}]){
   await worker.fetch(req('/games.html?lang=fa&game=bird',opts),null,ctx);
  }
  assert.equal(upstream,8);
  await worker.fetch(req('/games.html?unknown=value'),null,ctx);assert.equal(upstream,9);
  assert.equal(map.has('https://gmtec.ir/games.html?unknown=value'),false);
 }finally{globalThis.fetch=origFetch;if(origCaches===undefined)delete globalThis.caches;else globalThis.caches=origCaches;}
});
test('cache errors fail open; never cache non-200, private or cookie responses',async()=>{
 const origFetch=globalThis.fetch,origCaches=globalThis.caches;let puts=0;
 try{
  globalThis.caches={default:{async match(){throw Error('offline cache')},async put(){puts++}}};
  const ctx={waitUntil(p){void p}};const req=new Request('https://gmtec.ir/');
  for(const [status,headers] of [[404,{}],[500,{}],[200,{'Set-Cookie':'x=y'}],[200,{'Cache-Control':'private'}]]){
   globalThis.fetch=async()=>new Response('result',{status,headers:{'Content-Type':'text/html',...headers}});
   const r=await worker.fetch(req,null,ctx);assert.equal(r.status,status);
  }
  assert.equal(puts,0);
 }finally{globalThis.fetch=origFetch;if(origCaches===undefined)delete globalThis.caches;else globalThis.caches=origCaches;}
});
test('only content-addressed bundles get immutable browser cache',async()=>{
 const orig=globalThis.fetch;
 try{
  globalThis.fetch=async()=>new Response('code',{headers:{'Content-Type':'application/javascript','Cache-Control':'max-age=600'}});
  const fetchPath=path=>worker.fetch(new Request('https://gmtec.ir'+path));
  assert.equal((await fetchPath('/js/games.bundle.abcdef0123456789.js')).headers.get('Cache-Control'),'public, max-age=31536000, immutable');
  assert.equal((await fetchPath('/js/games.js')).headers.get('Cache-Control'),'max-age=600');
  globalThis.fetch=async()=>new Response('font',{headers:{'Content-Type':'font/woff2','Cache-Control':'max-age=600'}});
  assert.equal((await fetchPath('/assets/fonts/vazirmatn-latin.core.0123456789abcdef.woff2')).headers.get('Cache-Control'),'public, max-age=31536000, immutable');
  assert.equal((await fetchPath('/assets/fonts/vazirmatn-latin.woff2')).headers.get('Cache-Control'),'max-age=600');
 }finally{globalThis.fetch=orig;}
});

test('stale edge entries never override short HTML freshness window',async()=>{
 const origFetch=globalThis.fetch,origCaches=globalThis.caches;
 try{
  globalThis.caches={default:{async match(){return new Response('stale',{headers:{'Cache-Control':'public, max-age=14400','X-GMTec-Stored-At':String(Date.now()-61000)}})},async put(){}}};
  globalThis.fetch=async()=>new Response('fresh',{headers:{'Content-Type':'text/html'}});
  const r=await worker.fetch(new Request('https://gmtec.ir/'),null,{waitUntil(p){void p}});
  assert.equal(await r.text(),'fresh');assert.equal(r.headers.get('X-GMTec-Cache'),'MISS');
 }finally{globalThis.fetch=origFetch;if(origCaches===undefined)delete globalThis.caches;else globalThis.caches=origCaches;}
});
