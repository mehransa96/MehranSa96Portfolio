/* Controlled, cold-cache comparison on identical HTTP gzip, CPU and network settings.
 * Run against two local directories, not against unrelated live network conditions. */
const {chromium}=require('playwright'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),a=require('node:assert/strict');
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.woff2':'font/woff2','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'};
function serve(dir){
 const root=path.resolve(dir),cache=new Map();
 const s=http.createServer((req,res)=>{
  try{
   const url=new URL(req.url,'http://localhost');
   const p=path.resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
   if(!p.startsWith(root+path.sep)||!fs.statSync(p).isFile()){res.writeHead(404).end();return;}
   const ext=path.extname(p),type=mime[ext]||'application/octet-stream';
   const gzip=/\bgzip\b/.test(req.headers['accept-encoding']||'')&&['.html','.js','.css','.svg'].includes(ext);
   const key=p+':'+gzip;
   if(!cache.has(key)){const raw=fs.readFileSync(p);cache.set(key,gzip?zlib.gzipSync(raw):raw);}
   const body=cache.get(key);
   res.writeHead(200,{'Content-Type':type,'Content-Length':body.length,'Cache-Control':'no-store',...(gzip?{'Content-Encoding':'gzip'}:{})});
   res.end(body);
  }catch{res.writeHead(404).end();}
 });
 return new Promise(resolve=>s.listen(0,'127.0.0.1',()=>resolve({s,url:'http://127.0.0.1:'+s.address().port})));
}
const rounds=Number(process.env.PERF_ROUNDS||3);
const downloadThroughput=Number(process.env.PERF_DOWNLOAD_BPS||200000);
const latency=Number(process.env.PERF_LATENCY_MS||120);
if(!Number.isFinite(latency)||latency<0||latency>2000)throw Error('Invalid PERF_LATENCY_MS');
if(!Number.isFinite(downloadThroughput)||downloadThroughput<10000)throw Error('Invalid PERF_DOWNLOAD_BPS');
if(!Number.isInteger(rounds)||rounds<3||rounds>15||rounds%2===0)throw Error('PERF_ROUNDS must be an odd integer from 3 to 15');
const median=arr=>arr.slice().sort((a,b)=>a-b)[Math.floor(arr.length/2)];
(async()=>{
 const baseline=await serve(process.argv[2]),candidate=await serve(process.argv[3]);
 const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox']});
 try{
  for(const pagePath of ['index.html?lang=fa','games.html?lang=fa']){
   const samples={before:[],after:[]};
   for(let i=0;i<rounds;i++)for(const [name,fixture] of (i%2===1?[['after',candidate],['before',baseline]]:[['before',baseline],['after',candidate]])){
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
    const p=await context.newPage(),cdp=await context.newCDPSession(p);
    await cdp.send('Network.enable');await cdp.send('Network.setCacheDisabled',{cacheDisabled:true});
    await cdp.send('Network.emulateNetworkConditions',{offline:false,latency,downloadThroughput,uploadThroughput:80000,connectionType:'cellular3g'});
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
    await p.addInitScript(()=>{window.__lcp=0;try{new PerformanceObserver(l=>{const x=l.getEntries().at(-1);if(x)window.__lcp=x.startTime;}).observe({type:'largest-contentful-paint',buffered:true});}catch{}});
    await p.goto(fixture.url+'/'+pagePath,{waitUntil:'load',timeout:60000});
    const isGame=pagePath.startsWith('games');
    await p.locator(isGame?'#board .tile':'#pjCards .pcard').first().waitFor({state:'attached'});
    await p.waitForFunction(()=>performance.getEntriesByType('navigation')[0].loadEventEnd>0);
    const sample=await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
      const nav=performance.getEntriesByType('navigation')[0],rs=performance.getEntriesByType('resource').filter(r=>r.startTime<=nav.loadEventEnd);
      const totals=rs.reduce((acc,r)=>acc+r.encodedBodySize,nav.encodedBodySize);
      resolve({fcp:Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime||0),dcl:Math.round(nav.domContentLoadedEventEnd),load:Math.round(nav.loadEventEnd),encoded:totals,requests:rs.length+1,lcp:Math.round(window.__lcp||0)});
    }))));
    a.ok(sample.fcp>0&&sample.dcl>0&&sample.load>0);
    samples[name].push(sample);await context.close();
   }
   const summarize=list=>Object.fromEntries(Object.keys(list[0]).map(k=>[k,median(list.map(x=>x[k]))]));
   const before=summarize(samples.before),after=summarize(samples.after);
   const unbundled=!fs.readFileSync(path.join(process.argv[2],pagePath.split('?')[0]),'utf8').includes('.bundle.');
   console.log('PERF '+JSON.stringify({page:pagePath,downloadThroughput,latency,before,after,samples}));
   if(unbundled){a.ok(after.requests<before.requests,'initial resource requests must decrease');a.ok(after.encoded<before.encoded,'initial encoded bytes must decrease');}
   else {a.ok(after.requests<=before.requests+2,'resource budget regression');a.ok(after.encoded<=before.encoded*1.12,'encoded size budget regression');}


   // This migration specifically targets substantially lower transfer volume.
   if(!fs.existsSync(path.join(process.argv[2],'assets/fonts/core-fonts.json'))&&fs.existsSync(path.join(process.argv[3],'assets/fonts/core-fonts.json')))a.ok(after.encoded<before.encoded*.92,'expected at least 8% fewer initial bytes with core fonts');
  }
 }finally{await browser.close();baseline.s.close();candidate.s.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
