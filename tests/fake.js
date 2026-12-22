// Fake `tavo` used by the Node tests and the browser test.
function makeTavo(opts) {
  const o = Object.assign({ config: {}, locale: 'en', replies: [], connected: true }, opts);
  const copy = (x) => (x === undefined ? undefined : x === null ? null : JSON.parse(JSON.stringify(x)));
  const db = o.db || {
    character: { 12: { id: 12, name: 'Alice', avatar: 'chara/a.png', description: 'Alice is {{char}}. She likes tea.\nShe hates rain. <% if (x) { %>hi<% } %>', firstMes: 'Hello {{user}}.', personality: 'Kind', tags: ['guide'], alternateGreetings: ['Yo'], creationDate: '2026-01-01', secretField: 'keep me' } },
    persona: { 5: { id: 5, name: 'Colin', description: 'A detective.', active: true } },
    lorebook: { 3: { id: 3, name: 'City', entries: [
      { identifier: 'aaaaaaaa-1', name: 'Fog', content: 'Thick fog.', enabled: true, strategy: 'keyword', keywords: ['fog'], secondaryKeywords: [], probability: 100, odd: 1 },
      { identifier: 'bbbbbbbb-2', name: 'Port', content: 'Old port.', enabled: true, strategy: 'keyword', keywords: ['port'], secondaryKeywords: [] },
      { identifier: 'cccccccc-3', name: 'Law', content: 'No magic.', enabled: true, strategy: 'constant', keywords: [], secondaryKeywords: [] }] } },
    chat: { 1: { id: 1, name: 'At the Inn', characters: [{ id: 12, name: 'Alice' }], persona: { id: 5, name: 'Colin' }, lorebooks: [{ id: 3, name: 'City' }], overrideScenario: '' } },
    messages: [{ id: 1, characterId: 12, role: 'assistant', content: 'Welcome {{user}}' }, { id: 2, role: 'user', content: 'Hi' }],
  };
  let nextId = 100;
  const files = o.files || {};
  const handlers = {}; const log = { prompts: [], options: [], writes: [], toasts: [], urls: [] };
  const api = (type) => ({
    all: async () => Object.values(db[type]).map((x) => ({ id: x.id, name: x.name, entries: Array.isArray(x.entries) ? x.entries.length : undefined })),
    get: async (id) => copy(db[type][id]) || null,
    find: async (name) => copy(Object.values(db[type]).filter((x) => x.name === name)),
    create: async (x) => { if (o.decline) return null; const id = nextId++; db[type][id] = Object.assign(copy(x), { id }); log.writes.push(['create', type, id]); return id; },
    // Replaces the whole object: the strictest reading of the docs.
    update: async (x) => { if (o.decline) return null; db[type][x.id] = copy(x); log.writes.push(['update', type, copy(x)]); return x.id; },
    delete: async (id) => { if (o.decline) return null; delete db[type][id]; log.writes.push(['delete', type, id]); return id; },
  });
  const emit = (name, data) => { const d = copy(data); setTimeout(() => (handlers[name] || []).slice().forEach((h) => h(d)), 0); };
  const i18nHandlers = [];
  const i18n = { get locale() { return o.locale; }, onChange: (f) => { i18nHandlers.push(f); return () => {}; },
    t: (k, p) => { const c = (o.catalogs || {})[o.locale] || {}; if (!(k in c)) (log.missing = log.missing || new Set()).add(k); return (c[k] === undefined ? k : c[k]).replace(/\{(\w+)\}/g, (m, n) => (p && n in p ? p[n] : m)); } };
  const tavo = {
    plugin: { i18n, emit, on: (n, h) => { (handlers[n] = handlers[n] || []).push(h); return () => {}; },
      onInputAction: (id, h) => { handlers['inputActions:' + id] = [h]; }, onSidebarAction: (id, h) => { handlers['sidebar:' + id] = [h]; },
      config: { get: (k) => (k in o.config ? o.config[k] : null) } },
    character: api('character'), persona: api('persona'), lorebook: api('lorebook'),
    chat: { current: async () => copy(db.chat[1]), get: async (id) => copy(db.chat[id]) || null,
      update: async (p) => { if (o.decline) return null; const c = db.chat[p.id]; const pick = (t, id) => ({ id, name: db[t][id].name });
        if ('persona' in p) c.persona = pick('persona', p.persona); if (p.lorebooks) c.lorebooks = p.lorebooks.map((i) => pick('lorebook', i));
        if (p.characters) c.characters = p.characters.map((i) => pick('character', i)); if ('name' in p) c.name = p.name; if ('overrideScenario' in p) c.overrideScenario = p.overrideScenario;
        log.writes.push(['update', 'chat', copy(p)]); return p.id; } },
    message: { count: async () => db.messages.length, find: async ([a, b]) => copy(db.messages.slice(a, b + 1)) },
    text: { isAvailable: async () => o.connected, generate: async (p, opt) => { log.prompts.push(p); log.options.push(opt); if (o.delay) await new Promise((r) => setTimeout(r, o.delay));
      const r = o.replies.shift(); if (r instanceof Error) throw r; if (typeof r === 'function') return r(p); return r === undefined ? '' : r; } },
    file: { save: async (n, c) => { files[n] = c; return 'files/global/' + n; }, load: async (n) => (n in files ? files[n] : null), delete: async (n) => { delete files[n]; } },
    utils: { toast: (x) => log.toasts.push(x), openUrl: async (u) => { log.urls.push(u); } },
    ui: { getInsets: () => ({ topSafe: 24, topBar: 64, bottomInput: 72, bottomSafe: 16 }), onInsetsChanged: () => () => {} },
  };
  return { tavo, db, files, log, opts: o, handlers, setLocale: (l) => { o.locale = l; i18nHandlers.forEach((f) => f()); } };
}
if (typeof module !== 'undefined') module.exports = { makeTavo };
