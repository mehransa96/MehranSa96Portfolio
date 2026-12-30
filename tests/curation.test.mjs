import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const src = fs.readFileSync('site/js/projects-data.js','utf8');
const html = fs.readFileSync('site/index.html','utf8');
const app = fs.readFileSync('site/js/main.js','utf8');
const visuals = fs.readFileSync('site/js/visuals.js','utf8');
const window = {dispatchEvent(){}};
vm.runInNewContext(src,{window,CustomEvent:class {}});
const {FA,EN} = window.__PORTFOLIO_DATA;
const allowed = new Set([
 'https://github.com/mehransa96/Rahkaran-Monitor-MehranSa',
 'https://github.com/mehransa96/Rahkaran-Monitor-MehranSa/actions/runs/38798622136',
 'https://github.com/mehransa96/GMTask/releases/tag/v2.0.0',
 'https://github.com/mehransa96/GMTask/actions/runs/52500799681',
 'https://github.com/mehransa96/MehranSa96Portfolio',
 'https://gmtec.ir/games.html',
 'https://github.com/mehransa96/Hanita-androidapp/releases/tag/v1.6.0'
]);
test('nine distinct bilingual project cards in curated order and four featured',()=>{
  const order = [27,25,26,6,28,15,29,30,16];
  for (const lang of [FA,EN]) {
    assert.deepEqual(Array.from(lang,p=>p.id),order);
    assert.equal(new Set(lang.map(p=>p.id)).size,9);
    assert.equal(lang.filter(p=>p.featured).length,4);
    for(const p of lang){
      assert.ok(p.title && p.sum && p.badge && p.val && p.visual);
      assert.ok(p.stack.length);
      for(const l of [p.link,p.evidenceLink,p.demoLink].filter(Boolean))assert.ok(allowed.has(l),l);
    }
  }
});
test('actual release and honest prototype badges, no links to private repositories',()=>{
  const g = EN.find(p=>p.id===25);
  assert.match(g.badge,/2\.0\.0.*Released/);
  assert.match(g.val,/cloud sync is not enabled/);
  assert.match(EN.find(p=>p.id===27).val,/public installer.*not been established/);
  for(const id of [26,6,28,16])assert.match(EN.find(p=>p.id===id).badge,/Private prototype/);
  assert.match(EN.find(p=>p.id===29).val,/CI failures/);
  assert.match(EN.find(p=>p.id===30).val,/new-mail event still needs/);
});
test('unsubstantiated and duplicate project claims removed; synthetic schemas only',()=>{
  const combined=[src,html,app,visuals].join('\n');
  for(const term of ['freellmapi','site-recon','FIN3.Voucher','GNR.Party','۳٬۴۲۸','۴۰٬۷۸۷','3,428','40,787','8 YEARS IN PRODUCTION','Senior Software Engineer','CEH CERTIFIED','19 PROJECTS','gmtec@dotmail.com','GMTecMailArchiveBot'])assert.ok(!combined.includes(term),term);
  assert.match(html,/9 SELECTED PROJECTS/);
  assert.match(html,/FEATURED · 04/);
  assert.match(html,/ERP Technical Support Specialist/);
  assert.match(visuals,/Demo\.Orders/);
});
test('personal interests are a distinct bilingual, lightweight section',()=>{
  const section=html.match(/<section[^>]*id="interests"[\s\S]*?<\/section>/)?.[0];
  assert.ok(section);
  assert.equal((section.match(/class="tile interest-card"/g)||[]).length,3);
  for(const id of ['interest-print','interest-automation','interest-infra']){
    assert.ok(section.includes('id="'+id+'"'));
    assert.ok(app.includes("['"+id+"'"));
  }
  assert.ok(section.includes('data-l="fa"')&&section.includes('data-l="en"'));
  assert.ok(!/<(?:img|script|iframe|video)\b/.test(section));
  assert.equal((html.match(/href="#interests"/g)||[]).length,2);
  assert.equal(FA.length,9);
  assert.equal(EN.length,9);
  assert.ok(!html.includes('مهندس ارشد نرم‌افزار'));
});
