import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {buildHosted} from '../scripts/build-hosted.mjs';
test('hosted portfolio exposes both names, consistent identity and canonical crawl targets',()=>{
  const out=mkdtempSync(join(tmpdir(),'gmtec-seo-'));
  try {
    buildHosted('site',out);
    const read=p=>readFileSync(join(out,p),'utf8');
    const home=read('index.html'), games=read('games.html');
    const title=home.match(/<title>(.*?)<\/title>/)[1];
    for (const name of ['مهران سبزعلی','Mehran Sabzali']) {
      assert.ok(title.includes(name));
      assert.ok(home.match(/<meta name="description" content="([^"]+)"/)[1].includes(name));
      assert.ok(home.match(/<div class="ab__bio" data-l="fa">([\s\S]*?)<\/div>/)[1].includes(name));
      assert.ok(home.match(/<div class="ab__bio" data-l="en">([\s\S]*?)<\/div>/)[1].includes(name));
    }
    assert.match(home,/<link rel="canonical" href="https:\/\/gmtec\.ir\/">/);
    assert.match(games,/<link rel="canonical" href="https:\/\/gmtec\.ir\/games\.html">/);
    const graph=JSON.parse(home.match(/<script type="application\/ld\+json">\s*([\s\S]*?)<\/script>/)[1])['@graph'];
    const profile=graph.find(x=>x['@type']==='ProfilePage');
    assert.equal(profile.mainEntity.name,'Mehran Sabzali');
    assert.ok(profile.mainEntity.alternateName.includes('مهران سبزعلی'));
    assert.ok(profile.mainEntity.alternateName.includes('Mehran Sabzaali'));
    assert.equal(profile.mainEntity.url,'https://gmtec.ir/');
    assert.ok(profile.mainEntity.sameAs.includes('https://www.linkedin.com/in/mehran-sabzali/'));
    assert.match(read('robots.txt'),/Sitemap: https:\/\/gmtec\.ir\/sitemap\.xml/);
    assert.deepEqual([...read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(x=>x[1]),['https://gmtec.ir/','https://gmtec.ir/games.html']);
    assert.doesNotMatch(home,/<meta\s+name="robots"[^>]*noindex/i);
  } finally {rmSync(out,{recursive:true,force:true});}
});
