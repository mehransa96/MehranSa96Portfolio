import worker,{parse,valid} from './worker.mjs'
import proxy from './portfolio.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {test} from 'node:test'
const rss=(host='openai.com',time=Date.now())=>'<item><link>https://'+host+'/article/</link><title>Testing</title><description><![CDATA[<p>A new AI tool announced yesterday for software teams</p>]]></description><pubDate>'+new Date(time).toUTCString()+'</pubDate></item>'
const draft={kind:'news',en:['title example','test text '.repeat(5),'body '.repeat(10)],fa:['عنوان خبر','خبر تازه '.repeat(6),'متن تست '.repeat(10)],art:'glass sculpture'}
const req=(p='',method='GET')=>new Request('https://gmtec.ir/'+p,{method})
test('ingest only fresh official links',()=>{
 const data=parse(rss()+rss('fake.example')+rss('openai.com',Date.now()-400000000)+rss('openai.com',Date.now()+60000),['OpenAI','','openai.com'],Date.now())
 assert.equal(data.length,1)
 assert.equal(data[0].url,'https://openai.com/article')
})
test('reject markup, missing translation and empty headlines',()=>{
 assert(valid(draft))
 for(const s of ['<script>test</script>','abcd',''])assert(!valid({...draft,en:[s,...draft.en.slice(1)]}))
 assert(!valid({...draft,fa:draft.en}))
 assert(!valid({...draft,fa:['عنوان خبر以前',...draft.fa.slice(1)]}))
})
test('mocked generation and review, duplicate suppression and public read-only API',async()=>{
 let db={},env={DB:{get:async k=>db[k]?JSON.parse(db[k]):null,put:async(k,v)=>db[k]=v},AI:{run:async(m,x)=>x.prompt?{image:'/9j/'+ 'a'.repeat(3200)}:{response:resp.length%2===0?resp.shift():JSON.stringify(resp.shift())}}}
 let resp=[{indices:[0]},draft,{ok:false},{indices:[0,0]},draft,{ok:true}]
 global.fetch=async()=>new Response(rss())
 await worker.scheduled({},env)
 assert.equal(db.posts,undefined)
 await worker.scheduled({},env)
 assert.equal(JSON.parse(db.posts).length,1)
 await worker.scheduled({},env)
 assert.equal(JSON.parse(db.last).state,'already published')
 assert.equal((await worker.fetch(req('ai-news-api','POST'),env)).status,405)
 assert.equal((await worker.fetch(req('ai-news-api/last'),env)).status,404)
 assert.equal((await (await worker.fetch(req('ai-news-api'),env)).json()).length,1)
})
test('navigation fallback is idempotent and only serves expected static files',async()=>{
 const page=fs.readFileSync('site/index.html','utf8')
 for(const original of [page,'<nav aria-label="Primary"></nav><nav aria-label="Mobile"></nav></body>']){
  global.fetch=async()=>new Response(original)
  const html=await (await proxy.fetch(req(),{})).text()
  assert.equal(html.match(/href="ai-news.html"/g).length,2)
 }
 global.fetch=async()=>new Response(null,{status:404})
 const env={NEWS:{get:async k=>k}}
 assert.equal(await (await proxy.fetch(req('ai-news.html'),env)).text(),'static-ai-news.html')
 assert.equal((await proxy.fetch(req('last'),env)).status,404)
})
