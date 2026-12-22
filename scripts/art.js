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
  ask: 'Make a mysterious lighthouse keeper, slow burn',
  replies: ['This is **Mira**, a lighthouse keeper who fears her own light. If you want her warmer at first, just say so.' +
    T('create', A('type', 'character') + A('name', 'Mira Vance') + A('tags', 'mystery, sea, slow burn') +
      A('description', 'Mira, 29, keeps the old lighthouse at the end of the cape. She records every ship with knots in a rope instead of writing, and always calls the sea "her". Her hands are covered in rope scars.\n\nSince her brother vanished three years ago, she never sleeps while the lamp is lit.') +
      A('personality', 'Calm, stubborn, funny without meaning to be') +
      A('firstMes', `*The lamp goes out the moment you knock.*\n\n"You're late, ${U}. She's already on the third step."`))],
};
const DIFF = {
  ask: 'Tidy up the Harbour City lorebook',
  replies: [T('get', A('type', 'lorebook') + A('target', 'Harbour City')),
    'I made the fog entry clearer and added the bell, since it comes up a lot in your chat.' +
    T('update', A('type', 'lorebook') + A('target', '3') +
      `<entry>${A('ref', 'aaaaaaaa')}${A('keywords', 'fog, night, docks')}${A('content', 'Thick fog rolls in every night at ten. No ship dares to sail before the bell rings.')}</entry>` +
      `<entry>${A('name', 'Reef Bell')}${A('keywords', 'bell, chime')}${A('content', 'Rings once when it is safe, twice when something has climbed out of the sea.')}</entry>`)],
};
const MANAGE = {
  ask: 'Add the Harbour City lorebook and use my persona Rowan',
  replies: ['Both are already in your library. Tap Apply to use them in this chat.' +
    T('update_chat', A('persona', 'Rowan') + A('addLorebook', 'Harbour City') + A('title', 'Night at the Cape')) +
    'I also adjusted Rowan to fit the story.' +
    T('update', A('type', 'persona') + A('target', 'Rowan') + `<edit field="description"><find>a sailor</find><with>a former sailor who fears the sea</with></edit>`)],
};
const DB = {
  character: { 12: { id: 12, name: 'Mira', firstMes: 'Hi' } },
  persona: { 5: { id: 5, name: 'Rowan', description: 'Rowan, 31, is a sailor searching for a ship that belonged to their father.' } },
  lorebook: { 3: { id: 3, name: 'Harbour City', entries: [{ identifier: 'aaaaaaaa-1', name: 'Fog', enabled: true, strategy: 'keyword', keywords: ['fog'], secondaryKeywords: [],
    content: 'Thick fog rolls in every night. No ship dares to sail.' }] } },
  chat: { 1: { id: 1, name: 'The Cape', characters: [{ id: 12, name: 'Mira' }], persona: null, lorebooks: [] } },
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
    const opts = { replies, db: DB, locale: 'en', config: { theme: dark ? 'dark' : 'light' }, catalogs: { en: JSON.parse(read('plugin/locales/en.json')) } };
    await p.setContent(`<!doctype html><html lang="en"><style>body{margin:0}</style><body><script>${read('tests/fake.js')}; const F = makeTavo(${JSON.stringify(opts)}); var tavo = F.tavo;</script>${read('plugin/ui/panel.html')}<script>${read('plugin/entry.js')}</script></body></html>`);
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
      <div style="font-size:${30 * k}px;line-height:1.35;margin-top:${22 * k}px;color:#e0edf2">Create Tavo characters, personas and lorebooks by chatting.</div>
    </div>
    <img src="${wideCard}" style="position:absolute;border-radius:${11 * k}px;width:${312 * k}px;left:${584 * k}px;top:${(h - 332 * k) / 2}px">
    <img src="${tallCard}" style="position:absolute;border-radius:${11 * k}px;width:${312 * k}px;left:${920 * k}px;top:${48 * k}px">`;
  await draw('docs/banner.png', 1280, 480, hero(480, 1), 2);
  await draw('docs/social-preview.png', 1280, 640, hero(640, 1));

  const shots = { create: [CREATE, false], edit: [DIFF, true], manage: [MANAGE, false], start: [{ replies: [] }, true] };
  for (const [name, [talk, dark]] of Object.entries(shots)) {
    const src = await panel(talk, dark, 780);
    await draw(`docs/screen-${name}.png`, 390, 780, `<body><img src="${src}" style="display:block;width:390px;border-radius:20px">`, 2);
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
