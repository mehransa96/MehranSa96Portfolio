const HTML_PATHS=new Set(['/', '/index.html', '/games.html']);
const FINGERPRINTED_FONT=/^\/assets\/fonts\/[a-z0-9-]+\.core\.[a-f0-9]{16}\.woff2$/;
const FINGERPRINTED=/^\/(?:js|css)\/(?:portfolio|games|scene)\.bundle\.[a-f0-9]{16}\.(?:js|css)$/;

// The portfolio is static and locale/game selection is client-side. Keep exact
// allowed query URLs separate; never cache arbitrary queries or private requests.
function canCachePage(request,url){
  if(request.method!=='GET'||!HTML_PATHS.has(url.pathname))return false;
  for(const h of ['Authorization','Cookie','Range','If-None-Match','If-Modified-Since','If-Range']){
    if(request.headers.has(h))return false;
  }
  if(/(?:no-cache|no-store|max-age\s*=\s*0)/i.test(request.headers.get('Cache-Control')||'')||
     /no-cache/i.test(request.headers.get('Pragma')||''))return false;
  const seen=new Set();
  for(const [k,v] of url.searchParams){
    if(seen.has(k))return false;
    seen.add(k);
    if(k==='lang'&&['fa','en'].includes(v))continue;
    if(k==='game'&&url.pathname==='/games.html'&&['merge','memory','ttt','bird'].includes(v))continue;
    return false;
  }
  return true;
}
function copyResponse(response,changes){
  const headers=new Headers(response.headers);
  for(const [key,val] of Object.entries(changes))headers.set(key,val);
  return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}
export default {
  async fetch(request,env,ctx) {
    const url = new URL(request.url);
    if (url.hostname !== 'gmtec.ir' || url.protocol !== 'https:') {
      return Response.redirect('https://gmtec.ir' + url.pathname + url.search, 301);
    }
    if (!['GET', 'HEAD'].includes(request.method)) {
      return new Response(null, {status: 405, headers:{Allow:'GET, HEAD'}});
    }
    const cache=ctx&&canCachePage(request,url)?globalThis.caches?.default:null;
    const cacheKey=cache?new Request(url.href):null;
    if(cacheKey){
      try{
        const hit=await cache.match(cacheKey);
        if(hit){
          const stored=Number(hit.headers.get('X-GMTec-Stored-At')||0),age=Date.now()-stored;
          if(stored>0&&age>=0&&age<60000){
            const remaining=Math.max(1,Math.floor((60000-age)/1000));
            // Cloudflare's cache layer can rewrite the Browser Cache TTL.
            // Reassert freshness on the outgoing response, not just at put().
            return copyResponse(hit,{'Cache-Control':'public, max-age='+remaining,'X-GMTec-Cache':'HIT'});
          }
        }
      }catch{/* fail open to the origin; cache is never required for availability */}
    }
    const upstream = new URL('https://mehransa96.github.io/MehranSa96Portfolio/');
    upstream.pathname += url.pathname.slice(1);
    upstream.search = url.search;
    const headers = new Headers();
    for (const key of ['If-None-Match','If-Modified-Since','Range']) {
      if (request.headers.has(key)) headers.set(key, request.headers.get(key));
    }
    const response = await fetch(upstream.href,{method:request.method,headers,redirect:'manual'});
    if (response.status >= 300 && response.status < 400 && response.status !== 304) {
      return new Response('Origin configuration error', {status:502});
    }
    const type=response.headers.get('Content-Type')||'';
    const publicResponse=response.status===200&&!response.headers.has('Set-Cookie')&&!/private|no-store/i.test(response.headers.get('Cache-Control')||'');
    if(cacheKey&&publicResponse&&type.includes('text/html')){
      const page=copyResponse(response,{'Cache-Control':'public, max-age=60','X-GMTec-Cache':'MISS','X-GMTec-Stored-At':String(Date.now())});
      try{ctx.waitUntil(cache.put(cacheKey,page.clone()).catch(()=>{}));}catch{/* cache unavailable; serve normally */}
      return page;
    }
    const immutableBundle=FINGERPRINTED.test(url.pathname)&&(url.pathname.endsWith('.css')?type.includes('text/css'):/javascript|ecmascript/.test(type));
    const immutableFont=FINGERPRINTED_FONT.test(url.pathname)&&type.includes('font/woff2');
    if(publicResponse&&request.method==='GET'&&!url.search&&(immutableBundle||immutableFont)){
      return copyResponse(response,{'Cache-Control':'public, max-age=31536000, immutable'});
    }
    return response;
  }
};
