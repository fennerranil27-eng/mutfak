// Haftalık Mutfak duman testleri: node tests/smoke.js
// Uygulamayı yerel bir sunucudan açar, dış ağı keser ve temel akışları dener.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const SITE = process.env.SITE_DIR || path.join(__dirname, '..', 'site');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };

// index.html'in betik bloğuna, iç duruma erişmek için bir test kancası eklenir
function serve() {
  return new Promise(res => {
    const srv = http.createServer((req, rsp) => {
      let f = decodeURIComponent(req.url.split('?')[0].split('#')[0]);
      if (f === '/') f = '/index.html';
      const fp = path.join(SITE, path.normalize(f));
      if (!fp.startsWith(SITE) || !fs.existsSync(fp)) { rsp.writeHead(404); return rsp.end(); }
      let body = fs.readFileSync(fp);
      if (f === '/index.html') {
        const s = body.toString('utf8'), i = s.lastIndexOf('}\n</script>');
        body = s.slice(0, i) + 'window.__e=s=>eval(s);\n' + s.slice(i);
      }
      rsp.writeHead(200, { 'Content-Type': TYPES[path.extname(fp)] || 'application/octet-stream' });
      rsp.end(body);
    }).listen(0, () => res(srv));
  });
}

let failed = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) failed++; };

(async () => {
  const srv = await serve(), base = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch();
  const page = async (hash = '') => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 } });
    const p = await c.newPage();
    p.errs = []; p.alerts = [];
    p.on('pageerror', e => p.errs.push(e.message));
    p.on('dialog', d => { p.alerts.push(d.message()); d.dismiss(); });
    await p.route(u => !u.href.startsWith(base), r => r.abort());
    await p.goto(base + 'index.html' + hash);
    await p.waitForTimeout(500);
    p.ev = s => p.evaluate(s => __e(s), s);
    return p;
  };

  console.log('Menü ve sekmeler');
  const p = await page();
  await p.ev(`(async()=>{S.onb=1;S.people=3;S.budget=2500;S.menu=await generateAsync();save();hideOnb();renderAll()})()`);
  const st = JSON.parse(await p.ev(`JSON.stringify({n:S.menu.length,slots:slots().length,valid:S.menu.every(x=>RB[x.r]),cost:cost(S.menu)})`));
  ok(st.n === st.slots && st.valid, `menü tüm öğünleri dolduruyor (${st.n} öğün)`);
  ok(st.cost > 0 && st.cost < 2500 * 1.5, `tahmini fiş makul (₺${Math.round(st.cost)})`);
  for (const t of ['menu', 'liste', 'butce', 'marketler', 'ayarlar']) {
    await p.evaluate(t => { location.hash = '#' + t }, t); await p.waitForTimeout(250);
    const txt = await p.evaluate(t => document.getElementById('p-' + t).innerText.trim().length, t);
    ok(txt > 0, `${t} sekmesi çiziliyor`);
  }

  console.log('Alışveriş listesi');
  await p.evaluate(() => { location.hash = '#liste' }); await p.waitForTimeout(200);
  const before = await p.textContent('#lsum');
  await p.click('#list input[type=checkbox]'); await p.waitForTimeout(150);
  const after = await p.textContent('#lsum');
  ok(/1 alındı/.test(after) && before !== after, 'işaretleyince sayaç güncelleniyor');
  await p.reload(); await p.waitForTimeout(500);
  ok(await p.ev(`Object.keys(S.bought).length`) === 1, 'işaret yeniden açılışta korunuyor');

  console.log('Saklama');
  await p.ev(`S.live={at:Date.now(),loc:S.loc.label,d:{},c:{}};save()`);
  await p.reload(); await p.waitForTimeout(500);
  ok(await p.ev(`!!(S.live&&S.live.d)`), 'güncel fiyatlar geri yükleniyor');
  ok(await p.evaluate(() => !('live' in JSON.parse(localStorage.getItem('haftalik-mutfak-web-1')))), 'güncel fiyatlar ana kayıtta değil');
  ok(p.errs.length === 0, 'sayfa hatası yok' + (p.errs.length ? ': ' + p.errs.join(' | ') : ''));

  console.log('Paylaşım bağlantısı');
  const evil = '<img src=x onerror=alert(1)>';
  const pay = { v: 1, app: 'hm', kind: 'menu', at: 0, s: { people: evil, budget: evil, plan: evil, loc: { lat: 40, lon: 33, label: evil },
    weeks: [{ id: '"><img src=x onerror=alert(2)>', wk: evil, people: evil, cost: 1, menu: [{ d: 0, s: 'a', r: 'zz' }] }],
    menu: [{ d: evil, s: 'a', r: 'x' }, { d: 1, s: 'q', r: 'y' }] } };
  const q = await page('#al=j' + Buffer.from(JSON.stringify(pay)).toString('base64url'));
  ok(await q.ev(`!!IMP`), 'bağlantı içe aktarma ekranını açıyor');
  await q.ev(`applyImp()`); await q.waitForTimeout(4000);
  const s2 = JSON.parse(await q.ev(`JSON.stringify({people:S.people,budget:S.budget,plan:S.plan,weeks:S.weeks,n:S.menu&&S.menu.length,slots:slots().length})`));
  ok(typeof s2.people === 'number' && typeof s2.budget === 'number' && s2.plan in { sade: 1, klasik: 1, sofra: 1 }, 'sayılar ve seçenekler doğrulanıyor');
  ok(!s2.weeks, 'menü dışı alanlar alınmıyor');
  ok(s2.n === s2.slots, 'geçersiz öğünler atılıp menü yeniden hazırlanıyor');
  ok(q.alerts.length === 0, 'betik çalışmıyor (XSS yok)');
  ok(q.errs.length === 0, 'sayfa hatası yok' + (q.errs.length ? ': ' + q.errs.join(' | ') : ''));

  await b.close(); srv.close();
  console.log(failed ? `\n${failed} test başarısız` : '\nTüm testler geçti');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
