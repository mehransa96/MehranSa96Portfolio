const HTML_PATHS=new Set(['/', '/index.html', '/games.html']);
const FINGERPRINTED_FONT=/^\/assets\/fonts\/[a-z0-9-]+\.core\.[a-f0-9]{16}\.woff2$/;
const FINGERPRINTED=/^\/(?:js|css)\/(?:portfolio|games|scene)\.bundle\.[a-f0-9]{16}\.(?:js|css)$/;
const PAGE_TTL=60, ASSET_TTL=31536000;

function publicGet(request){
  if(request.method!=='GET')return false;
  for(const h of ['Authorization','Cookie','Range','If-None-Match','If-Modified-Since','If-Match','If-Unmodified-Since','If-Range']){
    if(request.headers.has(h))return false;
  }
  return !/(?:no-cache|no-store|max-age\s*=\s*0)/i.test(request.headers.get('Cache-Control')||'')&&
         !/no-cache/i.test(request.headers.get('Pragma')||'');
}
// Both hosted pages are locale-independent byte-for-byte. The browser reads
// language and game from location.search/localStorage. Only normalize the
// exact public allowlist; preserve every other request and query unchanged.
function pageKey(request,url){
  if(!publicGet(request)||!HTML_PATHS.has(url.pathname))return null;
  const seen=new Set();
  for(const [k,v] of url.searchParams){
    if(seen.has(k))return null;
    seen.add(k);
    if(k==='lang'&&['fa','en'].includes(v))continue;
    if(k==='game'&&url.pathname==='/games.html'&&['merge','memory','ttt','bird'].includes(v))continue;
    return null;
  }
  const key=new URL(url);
  key.pathname=url.pathname==='/games.html'?'/games.html':'/index.html';
  key.search='';
  return key;
}
function assetType(path){
  if(FINGERPRINTED_FONT.test(path))return /font\/woff2/i;
  if(FINGERPRINTED.test(path))return path.endsWith('.css')?/text\/css/i:/javascript|ecmascript/i;
  return null;
}
function publicResponse(response,type){
  return response.status===200&&type.test(response.headers.get('Content-Type')||'')&&
    !response.headers.has('Set-Cookie')&&
    !/(?:private|no-store|no-cache|max-age\s*=\s*0)/i.test(response.headers.get('Cache-Control')||'')&&
    (response.headers.get('Vary')||'').split(',').every(v=>!v.trim()||v.trim().toLowerCase()==='accept-encoding');
}
function copyResponse(response,changes){
  const headers=new Headers(response.headers);
  for(const [key,val] of Object.entries(changes))headers.set(key,val);
  return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}
function cacheControl(ttl,immutable){
  return 'public, max-age='+ttl+(immutable?', immutable':'');
}
export default {
  async fetch(request,env,ctx) {
    const url=new URL(request.url);
    if(url.hostname!=='gmtec.ir'||url.protocol!=='https:'){
      return Response.redirect('https://gmtec.ir'+url.pathname+url.search,301);
    }
    if(!['GET','HEAD'].includes(request.method)){
      return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}});
    }
    const page=pageKey(request,url);
    const asset=!url.search&&publicGet(request)?assetType(url.pathname):null;
    const cache=ctx&&(page||asset)?globalThis.caches?.default:null;
    const key=cache?new Request((page||url).href):null;
    const ttl=asset?ASSET_TTL:PAGE_TTL;
    const marker=asset?'X-GMTec-Asset-Cache':'X-GMTec-Cache';
    const expectedType=asset||/text\/html/i;
    if(key){
      try{
        const hit=await cache.match(key);
        if(hit&&publicResponse(hit,expectedType)){
          const stored=Number(hit.headers.get('X-GMTec-Stored-At')||0),age=Date.now()-stored;
          if(stored>0&&age>=0&&age<ttl*1000){
            const remaining=Math.max(1,Math.floor((ttl*1000-age)/1000));
            return copyResponse(hit,{'Cache-Control':cacheControl(remaining,!!asset),[marker]:'HIT'});
          }
        }
      }catch{/* cache unavailable: fetch the origin normally */}
    }
    const upstream=new URL('https://mehransa96.github.io/MehranSa96Portfolio/');
    // Fetch the same canonical public representation on a miss. The browser
    // still sees its original URL, so language switches and game deep-links work.
    upstream.pathname+=(page||url).pathname.slice(1);
    upstream.search=(page||url).search;
    const headers=new Headers();
    for(const h of ['If-None-Match','If-Modified-Since','If-Match','If-Unmodified-Since','If-Range','Range','Cache-Control','Pragma']){
      if(request.headers.has(h))headers.set(h,request.headers.get(h));
    }
    const response=await fetch(upstream.href,{method:request.method,headers,redirect:'manual'});
    if(response.status>=300&&response.status<400&&response.status!==304){
      return new Response('Origin configuration error',{status:502});
    }
    if((page||asset)&&publicResponse(response,expectedType)){
      const changes={'Cache-Control':cacheControl(ttl,!!asset)};
      if(key){
        changes[marker]='MISS';
        changes['X-GMTec-Stored-At']=String(Date.now());
      }
      const out=copyResponse(response,changes);
      if(key)try{ctx.waitUntil(cache.put(key,out.clone()).catch(()=>{}));}catch{/* fail open */}
      return out;
    }
    return response;
  }
};
