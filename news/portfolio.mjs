export default {
  async fetch(request,env) {
    const url = new URL(request.url);
    if (url.hostname !== 'gmtec.ir' || url.protocol !== 'https:') {
      return Response.redirect('https://gmtec.ir' + url.pathname + url.search, 301);
    }
    if (!['GET','HEAD'].includes(request.method)) {
      return new Response(null, {status:405, headers:{Allow:'GET, HEAD'}});
    }
    const upstream = new URL('https://mehransa96.github.io/MehranSa96Portfolio/');
    upstream.pathname += url.pathname.slice(1);
    upstream.search = url.search;
    const home = ['/', '/index.html','/standalone.html'].includes(url.pathname);
    const headers = new Headers();
    for (const key of ['If-None-Match','If-Modified-Since','Range']) {
      if (!home && request.headers.has(key)) headers.set(key,request.headers.get(key));
    }
    const response = await fetch(upstream.href,{method:request.method,headers,redirect:'manual'});
    if (response.status >= 300 && response.status < 400 && response.status !== 304) {
      return new Response('Origin configuration error', {status:502});
    }
    if(response.status===404 && ['/ai-news.html','/audio.webp','/sheet.webp'].includes(url.pathname)){
      const file=await env.NEWS.get('static-'+url.pathname.slice(1),'stream');
      if(file)return new Response(request.method==='HEAD'?null:file,{headers:{'Content-Type':url.pathname.endsWith('.html')?'text/html; charset=utf-8':'image/webp','Cache-Control':'public,max-age=120'}});
    }
    if(home && response.status===200 && request.method==='GET'){
      let html=await response.text();
      if(!html.includes('href="ai-news.html')){
        html=html.replace(/(<nav [^>]*aria-label="Primary"[^>]*>)/,'$1'+"        <a href=\"ai-news.html\" class=\"news-link\"><span data-l=\"fa\">اخبار هوش مصنوعی</span><span data-l=\"en\">AI News</span></a>")
          .replace(/(<nav [^>]*aria-label="Mobile"[^>]*>)/,'$1'+"      <a class=\"dr-row rpl news-link\" href=\"ai-news.html\" style=\"--i:4\">        <svg class=\"dr-ico\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path pathLength=\"1\" d=\"M3 4H21V20H3ZM7 9H17M7 13H17M7 16H12\"/></svg>        <span class=\"dr-row__t\"><span data-l=\"fa\">اخبار هوش مصنوعی</span><span data-l=\"en\">AI News</span></span>      </a>")
          .replace('</body>',"<script>\nfunction updateNewsLanguage(){document.querySelectorAll('a.news-link').forEach(a=>a.href='ai-news.html?lang='+document.documentElement.lang)}\nnew MutationObserver(updateNewsLanguage).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});\nupdateNewsLanguage();\n</script>\n"+'</body>');
      }
      const h=new Headers(response.headers);
      for(const k of ['content-length','content-encoding','etag','last-modified'])h.delete(k);
      return new Response(html,{headers:h});
    }
    return response;
  }
};
