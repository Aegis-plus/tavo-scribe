// Draws the icon, cover, banner, link preview and screenshots. Run: npm run art
// Screenshots use the real panel and engine with a fake Tavo and prepared answers.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const A = (n, v) => `<arg name="${n}">${v}</arg>`;
const T = (n, b) => `<tool name="${n}">${b}</tool>`;
const U = '\u27E6user\u27E7';

const CREATE = {
  ask: 'Buatkan penjaga mercusuar yang misterius, slow burn',
  replies: ['Ini **Mira**, penjaga mercusuar yang takut pada cahayanya sendiri. Kalau mau dia lebih hangat di awal, bilang saja.' +
    T('create', A('type', 'character') + A('name', 'Mira Tanjung') + A('tags', 'misteri, laut, slow burn') +
      A('description', 'Mira, 29 tahun, menjaga mercusuar tua di ujung tanjung. Ia mencatat setiap kapal dengan simpul tali, bukan tulisan, dan selalu menyebut laut dengan "dia". Tangannya penuh bekas luka tambang.\n\nSejak adiknya hilang tiga tahun lalu, ia tidak pernah tidur saat lampu menyala.') +
      A('personality', 'Tenang, keras kepala, lucu tanpa sengaja') +
      A('firstMes', `*Lampu mercusuar mati tepat saat kamu mengetuk.*\n\n"Kamu terlambat, ${U}. Dia sudah naik sampai anak tangga ketiga."`))],
};
const DIFF = {
  ask: 'Rapikan lorebook Kota Pelabuhan',
  replies: [T('get', A('type', 'lorebook') + A('target', 'Kota Pelabuhan')),
    'Entri kabut saya perjelas dan saya tambah lonceng, karena sering disebut di chat.' +
    T('update', A('type', 'lorebook') + A('target', '3') +
      `<entry>${A('ref', 'aaaaaaaa')}${A('keywords', 'kabut, malam, dermaga')}${A('content', 'Kabut tebal turun setiap malam pukul sepuluh. Tidak ada kapal yang berani berlayar sebelum lonceng berbunyi.')}</entry>` +
      `<entry>${A('name', 'Lonceng Karang')}${A('keywords', 'lonceng, bel')}${A('content', 'Berbunyi sekali tanda aman, dua kali tanda ada yang naik dari laut.')}</entry>`)],
};
const MANAGE = {
  ask: 'Pasang lorebook Kota Pelabuhan, pakai persona Raka',
  replies: ['Keduanya sudah ada di library. Ketuk Terapkan untuk memasangnya ke chat ini.' +
    T('update_chat', A('persona', 'Raka') + A('addLorebook', 'Kota Pelabuhan') + A('title', 'Malam di Tanjung')) +
    'Persona Raka juga saya sesuaikan dengan ceritanya.' +
    T('update', A('type', 'persona') + A('target', 'Raka') + `<edit field="description"><find>seorang pelaut</find><with>mantan pelaut yang takut laut</with></edit>`)],
};
const DB = {
  character: { 12: { id: 12, name: 'Mira', firstMes: 'Hai' } },
  persona: { 5: { id: 5, name: 'Raka', description: 'Raka seorang pelaut berusia 31 tahun yang mencari kapal ayahnya.' } },
  lorebook: { 3: { id: 3, name: 'Kota Pelabuhan', entries: [{ identifier: 'aaaaaaaa-1', name: 'Kabut', enabled: true, strategy: 'keyword', keywords: ['kabut'], secondaryKeywords: [],
    content: 'Kabut tebal turun setiap malam. Tidak ada kapal yang berani berlayar.' }] } },
  chat: { 1: { id: 1, name: 'Tanjung', characters: [{ id: 12, name: 'Mira' }], persona: null, lorebooks: [] } },
  messages: [],
};

// Small page-and-pencil mark for the + menu.
const mark = (size, color) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3.5h8.5L19 8v5M6 3.5v17h5M14.5 3.5V8H19M9 9h2.5M9 12.5h5M14 20.5l.6-2.6 5-5 2 2-5 5z"/></svg>`;

(async () => {
  const browser = await chromium.launch();
  async function draw(file, width, height, html, scale = 1) {
    const p = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
    await p.setContent(`<!doctype html><style>*{margin:0;box-sizing:border-box}body{width:${width}px;height:${height}px;overflow:hidden;font-family:Inter,system-ui,sans-serif}</style>${html}`);
    await p.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
    await p.screenshot({ path: path.join(ROOT, file), omitBackground: true });
    await p.close();
  }
  /** Runs one conversation. Returns the whole panel, or only the proposal card. */
  async function panel({ ask, replies }, dark, height, cardOnly) {
    const p = await browser.newPage({ viewport: { width: 390, height }, deviceScaleFactor: 2 });
    const opts = { replies, db: DB, locale: 'id', config: { theme: dark ? 'dark' : 'light' }, catalogs: { id: JSON.parse(read('plugin/locales/id.json')) } };
    await p.setContent(`<!doctype html><html lang="id"><style>body{margin:0}</style><body><script>${read('tests/fake.js')}; const F = makeTavo(${JSON.stringify(opts)}); var tavo = F.tavo;</script>${read('plugin/ui/panel.html')}<script>${read('plugin/entry.js')}</script></body></html>`);
    await p.waitForTimeout(80);
    await p.evaluate(() => F.handlers['inputActions:open'][0]());
    if (ask) {
      await p.fill('#scribe-input', ask);
      await p.click('#scribe-send');
      await p.waitForSelector('.sc-card');
      await p.evaluate(() => { document.activeElement.blur(); document.getElementById('scribe-scroll').scrollTop = 0; });
    }
    await p.waitForTimeout(80);
    const png = await (cardOnly ? p.locator('.sc-card').first().screenshot({ omitBackground: true }) : p.screenshot());
    await p.close();
    return 'data:image/png;base64,' + png.toString('base64');
  }

  await draw('plugin/icons/action.png', 128, 128, `<body style="display:grid;place-items:center">${mark(120, '#4d9cb5')}`);
  // The cover is a Scribe card: a title, a line taken out and a line put in.
  const bar = (w, h, c, extra = '') => `<div style="width:${w}px;height:${h}px;border-radius:${h / 2}px;background:${c};position:relative">${extra}</div>`;
  await draw('plugin/cover.png', 512, 512, `<body style="background:#17607a;display:grid;place-items:center">
    <div style="width:352px;height:352px;background:#fff;border-radius:40px;padding:0 44px;display:flex;flex-direction:column;justify-content:center;gap:32px">
      ${bar(168, 44, '#1b2327')}
      ${bar(264, 44, '#f3b9b3', '<i style="position:absolute;left:-12px;right:-12px;top:18px;height:8px;border-radius:4px;background:#a8322a"></i>')}
      ${bar(228, 44, '#5fc08a')}
    </div>`);

  const wideCard = await panel(DIFF, false, 1000, true);
  const tallCard = await panel(CREATE, true, 1200, true);
  const hero = (h, k) => `<body style="background:#17607a;color:#fff;position:relative">
    <div style="position:absolute;left:${72 * k}px;top:0;bottom:0;width:${480 * k}px;display:flex;flex-direction:column;justify-content:center">
      <div style="font-size:${104 * k}px;font-weight:700;letter-spacing:-.04em;line-height:1">Scribe</div>
      <div style="font-size:${30 * k}px;line-height:1.35;margin-top:${22 * k}px;color:#e0edf2">Buat karakter, persona, dan lorebook Tavo sambil ngobrol.</div>
    </div>
    <img src="${wideCard}" style="position:absolute;width:${312 * k}px;left:${584 * k}px;top:${(h - 332 * k) / 2}px">
    <img src="${tallCard}" style="position:absolute;width:${312 * k}px;left:${920 * k}px;top:${48 * k}px">`;
  await draw('docs/banner.png', 1280, 480, hero(480, 1), 2);
  await draw('docs/social-preview.png', 1280, 640, hero(640, 1));

  const shots = { buat: [CREATE, false], ubah: [DIFF, true], kelola: [MANAGE, false], mulai: [{ replies: [] }, true] };
  for (const [name, [talk, dark]] of Object.entries(shots)) {
    const src = await panel(talk, dark, 780);
    await draw(`docs/screen-${name}.png`, 390, 780, `<body><img src="${src}" style="display:block;width:390px;border-radius:20px">`, 2);
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
