const {chromium}=require('playwright'),a=require('node:assert/strict'),E=require('../site/js/game-engine.js');
(async()=>{const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox']});const base=process.env.BASE_URL||'http://127.0.0.1:8799';let errors=[];
for(const width of [360,768,1440]){
 const page=await browser.newPage({viewport:{width,height:900},hasTouch:width<700,isMobile:width<700});page.on('pageerror',e=>errors.push(e.message));
 // Known deck and initial tiles, reproducible tests.
 await page.addInitScript(()=>{Math.random=()=>0.3;});
 await page.goto(base+'/index.html?lang=fa');a.equal(await page.locator('.news-link').count(),0);
 const desktopGameLink=page.locator('.nav .games-link');
 if(await desktopGameLink.isVisible()){await desktopGameLink.click();}
 else{await page.locator('#menuBtn').click();await page.locator('#mmenu .games-link').click();}
 await page.waitForURL('**/games.html?lang=fa');
 a.equal(await page.locator('html').getAttribute('dir'),'rtl');
 a.equal(await page.locator('.tile').count(),16);
 a.equal(await page.locator('#stage-state').textContent(),'در حال بازی');
 a.equal(await page.locator('[data-dir="up"]').getAttribute('aria-label'),'بالا');
 a.equal(await page.locator('.choice.active').evaluate(el=>getComputedStyle(el).borderColor),'rgb(131, 247, 181)');
 a.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 const before=await page.locator('.tile').evaluateAll(es=>es.map(e=>Number(e.dataset.value)));
 const direction=['left','right','up','down'].find(x=>E.move2048(before,x).changed);
 if(width<700){await page.locator('[data-dir="'+direction+'"]').click();}else await page.keyboard.press({left:'ArrowLeft',right:'ArrowRight',up:'ArrowUp',down:'ArrowDown'}[direction]);
 const after=await page.locator('.tile').evaluateAll(es=>es.map(e=>Number(e.dataset.value)));a.notDeepEqual(after,before);
 await page.locator('[data-game="memory"]').click();
 a.equal(await page.locator('[data-game="merge"] .session-badge').isVisible(),true);
 await page.locator('[data-game="merge"]').click();
 a.deepEqual(await page.locator('.tile').evaluateAll(es=>es.map(e=>Number(e.dataset.value))),after);
 await page.locator('#undo').click();
 a.deepEqual(await page.locator('.tile').evaluateAll(es=>es.map(e=>Number(e.dataset.value))),before);
 a.equal(await page.locator('#undo').isEnabled(),false);
 await page.locator('#focus-mode').click();a.equal(await page.locator('.choices').isHidden(),true);
 a.equal(await page.locator('#focus-mode').getAttribute('aria-pressed'),'true');
 await page.keyboard.press('Escape');a.equal(await page.locator('.choices').isVisible(),true);
 a.equal(await page.locator('#focus-mode').getAttribute('aria-pressed'),'false');

 await page.locator('[data-game="memory"]').click();
 const deck=E.memoryDeck(()=>0.3);
 // Full win via known pairs.
 for(let v=0;v<8;v++){const pair=deck.map((n,i)=>n===v?i:-1).filter(i=>i>=0);for(const i of pair)await page.locator('[data-index="'+i+'"]').click();}
 a.equal(await page.locator('#stage-state').textContent(),'پیروزی');
 a.equal(await page.locator('.matched').count(),16);a.equal(await page.locator('#score').textContent(),'8');a.equal(await page.locator('#best').textContent(),'8');a.match(await page.locator('#progress-label').textContent(),/8 \/ 8/);
 a.equal(await page.locator('#round-result').isVisible(),true);a.match(await page.locator('#result-detail').textContent(),/8/);
 await page.locator('#replay').click();a.equal(await page.locator('#round-result').isHidden(),true);a.equal(await page.locator('.matched').count(),0);a.equal(await page.locator('#best').textContent(),'8');
 // Cancel pending mismatch by switching game.
 const other=deck.findIndex(v=>v!==deck[0]);await page.locator('[data-index="0"]').click();await page.locator('[data-index="'+other+'"]').click();
 await page.locator('[data-game="ttt"]').click();
 await page.locator('#difficulty').selectOption('expert');a.equal(await page.locator('#difficulty').inputValue(),'expert');
 await page.locator('[data-index="0"]').click();a.equal(await page.locator('.cell').count(),9);
 await page.locator('.cell[data-mark="O"]').waitFor({state:'visible'});
 a.equal(await page.locator('.cell').allTextContents().then(v=>v.filter(Boolean).length),2);await page.waitForTimeout(800);
 a.equal(await page.locator('.cell').count(),9);
 const tttRound=await page.locator('.cell').allTextContents();
 await page.locator('[data-game="memory"]').click();a.equal(await page.locator('#score').textContent(),'1');a.equal(await page.locator('.revealed').count(),0);
 await page.locator('[data-game="ttt"]').click();a.deepEqual(await page.locator('.cell').allTextContents(),tttRound);
 await page.locator('[data-index="0"]').focus();await page.keyboard.press('ArrowRight');a.equal(await page.evaluate(()=>document.activeElement.dataset.index),'1');
 for(let i=0;i<5;i++){
   if(await page.locator('#round-result').isVisible())break;
   const empty=page.locator('.cell[data-mark=""]:not([aria-disabled="true"])').first();
   if(!await empty.count())break;
   await empty.click();await page.waitForFunction(()=>document.querySelector('#cabinet').dataset.state!=='waiting');
 }
 a.equal(await page.locator('#round-result').isVisible(),true);
 a.equal(await page.locator('#win-line').isVisible(),await page.locator('.cell.win').count()===3);
 await page.locator('#replay').click();a.equal(await page.locator('.cell[data-mark=""]').count(),9);
 await page.locator('#language').click();a.equal(await page.locator('html').getAttribute('dir'),'ltr');a.equal(await page.locator('#game-title').textContent(),'Tic-Tac-Toe');
 await page.locator('[data-game="bird"]').click();
 a.equal(await page.locator('#game-title').textContent(),'Sky Flight');
 a.equal(await page.locator('#game-index').textContent(),'04 / 04');
 a.equal(await page.locator('#stage-state').textContent(),'Ready to fly');
 a.ok(await page.evaluate(()=>{const b=document.querySelector('#board').getBoundingClientRect(),s=document.querySelector('.arena').getBoundingClientRect();return b.left>=s.left&&b.right<=s.right&&b.width>=235;}));
 a.equal(await page.locator('.flight-scene').count(),1);
 a.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 if(width<700)await page.locator('#board').tap();else await page.keyboard.press('Space');
 await page.waitForTimeout(100);
 a.equal(await page.locator('.flight-overlay').isHidden(),true);
 a.equal(await page.locator('#stage-state').textContent(),'In flight');
 await page.locator('#bird-pause').click();a.equal(await page.locator('.flight-overlay strong').textContent(),'Paused');
 const pos=await page.locator('.flight-bird').getAttribute('transform');
 await page.locator('[data-game="merge"]').click();a.equal(await page.locator('[data-game="bird"] .session-badge').isVisible(),true);
 await page.locator('[data-game="bird"]').click();a.equal(await page.locator('.flight-overlay strong').textContent(),'Paused');
 await page.waitForTimeout(150);a.equal(await page.locator('.flight-bird').getAttribute('transform'),pos);
 await page.locator('#bird-pause').click();a.equal(await page.locator('.flight-overlay').isHidden(),true);
 await page.waitForTimeout(1600);a.equal(await page.locator('.flight-overlay strong').textContent(),'Flight over');
 await page.locator('#bird-flap').click();a.equal(await page.locator('.flight-overlay').isHidden(),true);
 await page.locator('#reset').click();a.equal(await page.locator('.flight-overlay strong').textContent(),'Ready to fly?');
 a.equal(await page.locator('#undo').isHidden(),true);
 await page.locator('#focus-mode').click();a.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.locator('#focus-mode').click();
 await page.screenshot({path:'/tmp/gmtec-bird-'+width+'.png',fullPage:true});
 await page.locator('[data-game="merge"]').click();
 if(width===360||width===1440)await page.screenshot({path:'/tmp/gmtec-games-'+width+'.png',fullPage:true});
 await page.locator('#footer-home').click();await page.waitForURL('**/index.html?lang=en');a.equal(await page.locator('html').getAttribute('lang'),'en');await page.close();console.log('PASS viewport',width);
}
const narrow=await browser.newPage({viewport:{width:320,height:720},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
narrow.on('pageerror',e=>errors.push(e.message));
await narrow.goto(base+'/games.html?lang=fa&game=bird');
a.equal(await narrow.locator('[data-game="bird"]').getAttribute('aria-pressed'),'true');
a.ok(await narrow.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
await narrow.locator('#focus-mode').click();a.equal(await narrow.locator('.choices').isHidden(),true);
a.ok(await narrow.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
a.ok(await narrow.locator('#board').evaluate(el=>{const r=el.getBoundingClientRect();return r.width>=235&&r.height>=285&&r.top>=0&&r.bottom<=innerHeight+1;}));
await narrow.locator('#bird-flap').tap();a.equal(await narrow.locator('.flight-overlay').isHidden(),true);
await narrow.locator('#bird-pause').tap();a.equal(await narrow.locator('.flight-overlay').isVisible(),true);
await narrow.screenshot({path:'/tmp/gmtec-bird-320-focus.png',fullPage:true});
await narrow.close();console.log('PASS viewport 320 / reduced motion / focus mode');
// Personal interests: distinct from the 9 professional cards, accessible via
// mobile menu and desktop nav, readable in both locales with no overflow.
for(const width of [320,390,880,1366]){
 const page=await browser.newPage({viewport:{width,height:844},isMobile:width<768,hasTouch:width<768,reducedMotion:'reduce'});
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base+'/index.html?lang=fa');
 a.equal(await page.locator('#interests .interest-card').count(),3);
 a.equal(await page.locator('.pcard').count(),9);
 if(await page.locator('.nav a[href="#interests"]').isVisible())await page.locator('.nav a[href="#interests"]').click();
 else {await page.locator('#menuBtn').click();await page.locator('#mmenu a[href="#interests"]').click();}
 await page.locator('#interests').scrollIntoViewIfNeeded();
 a.ok(await page.locator('#interestTitle [data-l="fa"]').isVisible());
 a.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 a.ok(await page.locator('.interest-card').evaluateAll(cards=>cards.every(el=>{const r=el.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1&&r.width>0})));
 if(width===390||width===1366)await page.locator('#interests').screenshot({path:'/tmp/gmtec-interests-'+width+'.png'});
 await page.locator('#langBtn').click();
 a.ok(await page.locator('#interestTitle [data-l="en"]').isVisible());
 a.ok(await page.locator('#interest-print h3 [data-l="en"]').isVisible());
 a.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
 await page.locator('[data-open-pal]:visible').first().click();
 await page.locator('#palInput').fill('3D printing');
 a.ok((await page.locator('#palList').innerText()).includes('3D printing FDM'));
 await page.locator('#palInput').press('Enter');
 await page.waitForFunction(()=>Math.abs(document.querySelector('#interest-print').getBoundingClientRect().top-88)<120);
 await page.close();
}
console.log('PASS interests: RTL/LTR, mobile drawer, desktop navigation, command palette, four widths');
const home=await browser.newPage({viewport:{width:1366,height:900}});
home.on('pageerror',e=>errors.push(e.message));
await home.goto(base+'/index.html?lang=fa');
a.equal(await home.locator('.fcard').count(),4);a.equal(await home.locator('.pcard').count(),9);
a.equal(await home.locator('#featCount').textContent(),'FEATURED · 04');
a.equal(await home.locator('.pcard__badge').count(),9);
a.equal(await home.locator('#archTabs [role="tab"]').count(),4);
a.ok((await home.locator('#pjCards').innerText()).includes('PowerVoice'));
a.ok(!(await home.locator('#pjCards').innerText()).includes('freellmapi'));
await home.locator('.pcard[data-pj="25"] .pcard__go').click();
await home.locator('#pjDet').waitFor({state:'visible'});
a.equal(await home.locator('#pjDet a[href="https://github.com/mehransa96/GMTask/releases/tag/v2.0.0"]').count(),1);
a.match(await home.locator('#pjDet').innerText(),/۲٫۰٫۰/);
await home.locator('#sheetClose').click();
// Featured SVGs use the same viewport-aware build as overview cards, not removal.
await home.locator('.fcard').first().scrollIntoViewIfNeeded();await home.locator('.fcard').first().locator('.vis').waitFor({state:'attached'});
await home.locator('.fcard').last().scrollIntoViewIfNeeded();await home.locator('.fcard').last().locator('.vis').waitFor({state:'attached'});
// Compare glyph advance widths against the full original fonts, and exercise
// the non-core Latin fallback. This confirms font substitution does not alter layout.
const fontChecks=await home.evaluate(async()=>{
 const cases=[['Vazirmatn','600','مهران','vazirmatn-arabic.woff2','300 700'],['Vazirmatn','600','Mehran','vazirmatn-latin.woff2','300 700'],['Vazirmatn','600','é','vazirmatn-latin.woff2','300 700'],['Readex Pro','600','پورتفولیو','readex-pro-arabic.woff2','300 700'],['Readex Pro','600','Portfolio','readex-pro-latin.woff2','300 700'],['Syne','600','GMTec','syne-latin.woff2','400 800'],['IBM Plex Mono','400','2048','ibm-plex-mono-400-latin.woff2','400'],['IBM Plex Mono','500','GAME ZONE','ibm-plex-mono-500-latin.woff2','500']];
 const ctx=document.createElement('canvas').getContext('2d'),out=[];
 for(let i=0;i<cases.length;i++){
  const [family,weight,text,file,range]=cases[i],alias='OriginalFont'+i;
  const original=new FontFace(alias,'url(assets/fonts/'+file+')',{weight:range});await original.load();document.fonts.add(original);
  await document.fonts.load(weight+' 32px "'+family+'"',text);
  ctx.font=weight+' 32px "'+alias+'"';const before=ctx.measureText(text).width;
  ctx.font=weight+' 32px "'+family+'"';const after=ctx.measureText(text).width;
  out.push({family,text,before,after});
 }
 return out;
});
for(const x of fontChecks)a.ok(Math.abs(x.before-x.after)<.2,JSON.stringify(x));
console.log('PASS core font metrics and full-font fallback');

a.ok(await home.locator('#knot').evaluate(el=>el.width>0&&el.height>0));
await home.locator('.pcard').first().scrollIntoViewIfNeeded();await home.locator('.pcard').first().locator('.vis').waitFor({state:'attached'});
await home.locator('.pcard').last().scrollIntoViewIfNeeded();await home.locator('.pcard').last().locator('.vis').waitFor({state:'attached'});
await home.locator('[data-filter="ai"]').click();a.ok(await home.locator('.pcard').count()<9);
await home.locator('.pcard__go').first().click();await home.locator('#pjDet').waitFor({state:'visible'});
await home.locator('#sheetClose').click();await home.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));await home.locator('#langBtn').click();a.equal(await home.locator('html').getAttribute('lang'),'en');
const sceneSrc=await home.locator('html').getAttribute('data-webgl-src');
if(sceneSrc){await home.locator('#heroSeg button').nth(1).click();await home.waitForFunction(src=>performance.getEntriesByType('resource').some(r=>r.name.endsWith(src)),sceneSrc);await home.waitForFunction(()=>!!window.THREE&&!!window.GMCore);console.log('PASS WebGL scene dependency loaded; renderer:',await home.evaluate(()=>!!window.__gmCore));}
await home.close();console.log('PASS portfolio features: project illustrations, filters, detail, language, canvas');
// Regression: no overlapping rotating labels on narrow screens, including
// automatic rotation, manual rapid switching, and locale changes mid-animation.
for(const width of [320,360,390,1366]){
 const rot=await browser.newPage({viewport:{width,height:844},hasTouch:width<768,isMobile:width<768});
 rot.on('pageerror',e=>errors.push(e.message));
 await rot.goto(base+'/index.html?lang=fa');
 const label=rot.locator('#heroRot .rot__w');
 a.equal(await label.count(),1);
 const fa=['هوش مصنوعی و LLM','امنیت و پایداری سامانه','پایگاه داده و SQL Server','یکپارچه‌سازی سامانه‌ها'];
 const en=['AI & LLM systems','Security & reliability','Databases & SQL Server','System integration'];
 // Track the actual automatic timer on one narrow viewport.
 if(width===360){
   await rot.waitForFunction(()=>document.documentElement.dataset.focus==='1',{},{timeout:16000});
   a.equal(await label.count(),1);a.equal(await label.textContent(),fa[1]);
 }
 for(const i of [2,3,0,1,3,2]){
   await rot.locator('[data-seg="'+i+'"]').click();
   a.equal(await label.count(),1);a.equal(await label.textContent(),fa[i]);
   a.ok(await label.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1&&r.width>0;}));
 }
 await rot.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));await rot.locator('#langBtn').click();await rot.waitForFunction(()=>document.documentElement.lang==='en');
 a.equal(await label.count(),1);a.equal(await label.textContent(),en[2]);
 await rot.locator('[data-seg="0"]').click();a.equal(await label.count(),1);a.equal(await label.textContent(),en[0]);
 await rot.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));await rot.locator('#langBtn').click();await rot.waitForFunction(()=>document.documentElement.lang==='fa');
 a.equal(await label.count(),1);a.equal(await label.textContent(),fa[0]);
 if(width===360)await rot.screenshot({path:'/tmp/gmtec-rotator-mobile-fixed.png'});
 await rot.close();console.log('PASS focus rotator: no overlapping labels at '+width+'px');
}
// Hosted drawer chooses the appropriately sized lossless avatar while the
// About section and high-density displays keep the original portrait.
for(const scale of [1,2,3]){
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:scale,isMobile:true,hasTouch:true});
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base+'/index.html?lang=fa');
 await page.locator('#menuBtn').click();
 await page.waitForFunction(()=>document.querySelector('.dr-ava img').naturalWidth>0);
 const actual=await page.locator('.dr-ava img').evaluate(el=>new URL(el.currentSrc).pathname.split('/').at(-1));
 a.equal(actual,scale===1?'portrait-avatar-68.webp':scale===2?'portrait-avatar-136.webp':'portrait.webp');
 await page.locator('#drawerClose').click();
 await page.locator('.ab__img img').scrollIntoViewIfNeeded();
 await page.waitForFunction(()=>document.querySelector('.ab__img img').naturalWidth===484);
 await page.close();
}
console.log('PASS responsive avatar, full portrait at 1x/2x/3x');
// Simulate a lossy tunnel that can deliver the HTML document but drops
// separate CSS, scripts, fonts and images. The essential interface must work
// without those requests; enhanced 3D/photographs/fonts can load when available.
const tunnel=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
tunnel.on('pageerror',e=>errors.push(e.message));
let blocked=0;
await tunnel.route('**/*',route=>{
 const type=route.request().resourceType();
 if(['stylesheet','script','font','image'].includes(type)){blocked++;return route.abort('failed');}
 return route.continue();
});
await tunnel.goto(base+'/index.html?lang=fa',{waitUntil:'domcontentloaded'});
await tunnel.locator('#pjCards .pcard').first().waitFor({state:'attached'});
a.ok(await tunnel.locator('#heroName').isVisible());
a.equal(await tunnel.locator('body').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(6, 10, 10)');
a.equal(await tunnel.locator('#pjCards .pcard').count(),9);
a.equal(await tunnel.locator('#interests .interest-card').count(),3);
await tunnel.locator('#menuBtn').click();
a.ok(await tunnel.locator('#mmenu .games-link').isVisible());
await tunnel.locator('#mmenu .games-link').click();
await tunnel.waitForURL('**/games.html?lang=fa');
a.equal(await tunnel.locator('#board .tile').count(),16);
await tunnel.locator('[data-game="memory"]').click();a.equal(await tunnel.locator('#board .cell').count(),16);
await tunnel.locator('[data-game="bird"]').click();a.equal(await tunnel.locator('#stage-state').textContent(),'آماده پرواز');
a.ok(await tunnel.locator('.flight-scene').isVisible());
await tunnel.locator('#bird-flap').click();a.ok(await tunnel.locator('.flight-overlay').isHidden());
a.ok(blocked>0,'fault injection must actually block requests');
await tunnel.close();
console.log('PASS lossy tunnel: inline design, projects, navigation and games with external assets blocked');
await browser.close();a.deepEqual(errors,[]);console.log('PASS browser console errors: 0');
})().catch(e=>{console.error(e);process.exit(1)});
