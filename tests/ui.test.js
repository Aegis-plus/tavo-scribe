const { chromium } = require('playwright'); const fs = require('fs'); const assert = require('assert/strict'); const path = require('path');
const ROOT = path.join(__dirname, '../plugin/'); const OUT = process.argv[2] || require('os').tmpdir();
const read = (p) => fs.readFileSync(ROOT + p, 'utf8');
const A = (n, v) => `<arg name="${n}">${v}</arg>`; const T = (n, b) => `<tool name="${n}">${b}</tool>`;
const para = 'Mira menjaga mercusuar tua di ujung tanjung dan menghitung kapal dengan simpul tali. Dia bicara pelan, jarang menatap mata, dan selalu menyebut laut dengan "dia". ';
const replies = [
  'Ini **Mira**, penjaga mercusuar yang takut pada cahayanya sendiri. Yang bisa kamu ubah:\n\n- seberapa dingin dia di awal\n- rahasia tentang adiknya' + T('create', A('type', 'character') + A('name', 'Mira Tanjung') + A('tags', 'misteri, laut, slow burn') + A('description', (para.repeat(3) + '\n\n').repeat(2)) + A('personality', 'Tenang, keras kepala, diam-diam lucu') + A('firstMes', '*Lampu mercusuar mati tepat saat kamu mengetuk.*\n\n"Kamu terlambat, \u27E6user\u27E7. Dia sudah naik sampai tangga ketiga."')),
  T('get', A('type', 'lorebook') + A('target', 'City')),
  'Saya perjelas entri kabut, tambah lonceng, dan hapus entri pelabuhan.' + T('update', A('type', 'lorebook') + A('target', '3') + '<entry>' + A('ref', 'aaaaaaaa') + A('keywords', 'fog, kabut') + A('content', 'Thick grey fog arrives at ten.') + '</entry><entry>' + A('name', 'Lonceng') + A('keywords', 'lonceng, bel') + A('content', 'Berbunyi sekali sebelum badai.') + '</entry>' + A('removeEntry', 'Port')),
  T('delete', A('type', 'persona') + A('target', '5')) + T('update_chat', A('title', 'Malam di Tanjung')),
];
(async () => {
  const b = await chromium.launch(); const problems = [];
  const open = async (vp, dark, reps, config = {}, locale = 'id') => {
    const p = await b.newPage({ viewport: vp, deviceScaleFactor: 1 });
    p.on('pageerror', (e) => problems.push(e.message)); p.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
    const opts = { replies: reps, config, locale, delay: 30, catalogs: { en: JSON.parse(read('locales/en.json')), id: JSON.parse(read('locales/id.json')) } };
    const setup = `${fs.readFileSync(path.join(__dirname, 'fake.js'), 'utf8')}; const F = makeTavo(${JSON.stringify(opts)}); var tavo = F.tavo;`;
    // Host styles that leak into the page, as a chat theme might.
    await p.setContent(`<!doctype html><html lang="id"><head><meta name="viewport" content="width=device-width"><style>:root{--tavo-inset-top-bar:64px;--tavo-inset-bottom-safe:16px}body{margin:0;background:${dark ? '#111' : '#fff'}}button{text-transform:uppercase;letter-spacing:2px}.bar{height:64px;background:#888}</style></head><body><div class="bar">Tavo</div><div class="tavo-character-bubble-content" style="color:${dark ? '#eee' : '#222'}">Halo</div><script>${setup}</script>${read('ui/panel.html')}<script>${read('entry.js')}</script></body></html>`);
    await p.waitForTimeout(60); await p.evaluate(() => F.handlers['inputActions:open'][0]()); await p.waitForSelector('#scribe-root:not([hidden])'); await p.waitForTimeout(40);
    return p;
  };
  const send = async (p, text) => { await p.fill('#scribe-input', text); await p.click('#scribe-send'); await p.waitForTimeout(60); await p.waitForFunction(() => !document.querySelector('.sc-busy')); await p.waitForTimeout(50); };
  const shot = (p, n) => p.screenshot({ path: `${OUT}/${n}.png` });
  const phone = { width: 390, height: 844 };
  const p = await open(phone, false, replies.slice());
  await shot(p, '1-empty');
  await p.click('.sc-row'); assert.match(await p.inputValue('#scribe-input'), /Buatkan karakter/);
  await send(p, 'Buatkan karakter: penjaga mercusuar misterius'); await shot(p, '2-create');
  assert.ok(await p.getByText('"Kamu terlambat, {{user}}').count());
  await p.getByRole('button', { name: 'Edit' }).click(); await p.locator('label:has-text("Nama") textarea').first().fill(''); await p.getByRole('button', { name: 'Pakai editan' }).click(); await p.waitForTimeout(50);
  assert.equal(await p.locator('.sc-notice').count(), 1); assert.ok(await p.locator('.sc-card textarea').count() > 3, 'rejected edit stays open');
  await p.locator('label:has-text("Nama") textarea').first().fill('Mira Karang'); await shot(p, '3-edit');
  await p.getByRole('button', { name: 'Pakai editan' }).click(); await p.waitForTimeout(50);
  await p.getByRole('button', { name: 'Simpan', exact: true }).click(); await p.waitForTimeout(80);
  assert.equal(await p.evaluate(() => F.db.character[100].name), 'Mira Karang');
  await p.getByRole('button', { name: 'Buka editor' }).click(); assert.deepEqual(await p.evaluate(() => F.log.urls), ['tav://app/characters/100/edit']);
  await send(p, 'Rapikan lorebook City'); await shot(p, '4-diff');
  await send(p, 'Hapus persona Colin, ganti judul chat'); await p.evaluate(() => { const s = document.getElementById('scribe-scroll'); s.scrollTop = 1e6; }); await shot(p, '5-delete');
  await p.click('#scribe-history'); await p.waitForTimeout(30); await p.locator('.sc-past .sc-icon').first().click(); await shot(p, '6-history'); await p.click('#scribe-history');
  assert.equal(await p.evaluate(() => document.getElementById('scribe-root').scrollWidth), 390);
  const small = await p.evaluate(() => [...document.querySelectorAll('#scribe-root button')].filter((x) => x.offsetParent && x.offsetHeight < 32).length); assert.equal(small, 0);
  await p.evaluate(() => F.setLocale('en')); await p.waitForTimeout(40); assert.ok(await p.getByText('Change lorebook').count());
  assert.equal(await p.evaluate(() => F.log.missing && [...F.log.missing].join()), undefined);
  const d = await open(phone, true, [replies[2]]); await send(d, 'x'); await shot(d, '7-dark');
  const w = await open({ width: 1280, height: 800 }, false, [replies[0]]); await w.fill('#scribe-input', 'x'); await w.press('#scribe-input', 'Enter'); await w.waitForTimeout(200); await shot(w, '8-wide');
  assert.equal(await w.locator('.sc-card').count(), 1);
  const s = await open({ width: 320, height: 560 }, true, []); await s.evaluate(() => { F.opts.connected = false; }); await send(s, 'x'); await shot(s, '9-small');
  // Another model through a real HTTP server with CORS, as a web view would call it.
  let asked = '';
  const server = require('http').createServer((q, a) => {
    a.setHeader('Access-Control-Allow-Origin', '*'); a.setHeader('Access-Control-Allow-Headers', 'authorization,content-type');
    if (q.method === 'OPTIONS') { a.writeHead(204); a.end(); return; }
    let body = ''; q.on('data', (d) => { body += d; }); q.on('end', () => { asked = JSON.parse(body).model + ' ' + q.headers.authorization; a.end(JSON.stringify({ choices: [{ message: { content: 'Halo dari model lain' } }] })); });
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const own = { modelSource: 'own', apiUrl: `http://127.0.0.1:${server.address().port}/v1`, apiModel: 'lab/big', apiKey: 'k' };
  const o = await open(phone, false, [], own); await send(o, 'x'); assert.ok(await o.getByText('Halo dari model lain').count()); assert.equal(asked, 'lab/big Bearer k');
  await o.evaluate(() => { F.opts.config.apiModel = ''; }); await send(o, 'y'); await o.getByRole('button', { name: 'Buka pengaturan' }).click(); await shot(o, '10-own-model');
  assert.deepEqual(await o.evaluate(() => F.log.urls), ['tav://app/plugins/scribe.library-agent/settings']);
  server.close();
  assert.deepEqual(problems, []); console.log('ui ok'); await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
