export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (url.hostname !== 'gmtec.ir' || url.protocol !== 'https:') {
      return Response.redirect('https://gmtec.ir' + url.pathname + url.search, 301);
    }
    if (!['GET', 'HEAD'].includes(request.method)) {
      return new Response(null, {status: 405, headers:{Allow:'GET, HEAD'}});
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
    return response;
  }
};
