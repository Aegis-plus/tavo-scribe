const test = require('node:test'); const assert = require('node:assert/strict'); const vm = require('vm'); const fs = require('fs'); const path = require('path');
const { makeTavo } = require('./fake.js');
const ROOT = path.join(__dirname, '../plugin/');
const SRC = fs.readFileSync(ROOT + 'entry.js', 'utf8');
const cat = (l) => JSON.parse(fs.readFileSync(ROOT + 'locales/' + l + '.json', 'utf8'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function start(opts) {
  const f = makeTavo(Object.assign({ catalogs: { en: cat('en') } }, opts));
  let state; f.tavo.plugin.on('scribe-state', (s) => { state = s; });
  vm.runInNewContext(SRC, { tavo: f.tavo, setTimeout, clearTimeout, console, AbortController, fetch: opts && opts.fetch });
  await wait(15);
  f.cmd = async (c, d) => { f.tavo.plugin.emit('scribe-cmd', Object.assign({ c }, d)); await wait(5); for (let i = 0; i < 400 && (state.busy || JSON.stringify(state).includes('"saving"')); i++) await wait(5); await wait(10); return state; };
  f.cards = () => state.items.flatMap((x) => (x.parts || []).filter((p) => p.k === 'card').map((p) => p.card));
  Object.defineProperty(f, 'state', { get: () => state });
  return f;
}
const tool = (name, body) => `<tool name="${name}">${body}</tool>`;
const arg = (n, v) => `<arg name="${n}">${v}</arg>`;

test('create character: prose, quotes, macros, <START>, saved with id', async () => {
  const f = await start({ replies: ['<think>hmm <tool name="x"></think>Here she is.\n```xml\n' + tool('create', arg('type', 'character') + arg('name', 'Mira') + arg('first_mes', '\n"Hi," she said to \u27E6user\u27E7.\n\nRain.\n') + arg('tags', 'witch, sea') + arg('mesExample', '<START>\n\u27E6user\u27E7: Yo\n\u27E6char\u27E7: "No."') + arg('alternateGreetings', 'One') + arg('alternateGreetings', 'Two')) + '\n```'] });
  await f.cmd('send', { text: 'a witch, use {{char}}' });
  const [c] = f.cards();
  assert.equal(c.fields.firstMes, '"Hi," she said to {{user}}.\n\nRain.');
  assert.equal(c.fields.mesExample, '<START>\n{{user}}: Yo\n{{char}}: "No."');
  assert.deepEqual([c.fields.tags, c.fields.alternateGreetings], [['witch', 'sea'], ['One', 'Two']]);
  assert.equal(f.state.items[1].parts[0].text, 'Here she is.');
  assert.equal(f.state.canRetry, false);
  assert.equal(f.log.writes.length, 0, 'nothing is written before approval');
  assert.ok(!f.log.prompts[0].includes('{{') && f.log.prompts[0].includes('\u27E6char\u27E7'));
  await f.cmd('save', { id: c.id });
  assert.equal(f.cards()[0].status, 'saved'); assert.equal(f.db.character[100].name, 'Mira');
  f.opts.replies.push('ok'); await f.cmd('send', { text: 'thanks' });
  assert.match(f.log.prompts[1], /new id 100/);
  await f.cmd('save', { id: c.id }); assert.equal(f.log.writes.length, 1, 'no double save');
});

test('read then edit keeps every other field, undo restores', async () => {
  const f = await start({ replies: [tool('get', arg('type', 'character') + arg('target', 'alice')),
    'Done.' + tool('update', arg('type', 'character') + arg('target', '12') + '<edit field="description"><find>likes tea</find><with>loves coffee</with></edit>' + arg('addAlternateGreeting', 'Hey'))] });
  const before = JSON.parse(JSON.stringify(f.db.character[12]));
  await f.cmd('send', { text: 'edit alice' });
  assert.ok(f.log.prompts[1].includes('Alice is \u27E6char\u27E7. She likes tea.') && f.log.prompts[1].includes('\u27EA% if (x)') && !f.log.prompts[1].includes('<%'));
  await f.cmd('save', { id: 'p1' });
  const now = f.db.character[12];
  assert.equal(now.description, before.description.replace('likes tea', 'loves coffee'));
  assert.deepEqual([now.secretField, now.avatar, now.alternateGreetings, now.firstMes], ['keep me', 'chara/a.png', ['Yo', 'Hey'], before.firstMes]);
  await f.cmd('undo', { id: 'p1' });
  delete before.creationDate; assert.deepEqual(f.db.character[12], before);
});

test('conflict asks first, save anyway keeps unrelated changes', async () => {
  const f = await start({ replies: [tool('update', arg('type', 'character') + arg('target', '12') + arg('personality', 'Cold'))] });
  await f.cmd('send', { text: 'x' });
  f.db.character[12].personality = 'Funny'; f.db.character[12].nickname = 'Al';
  await f.cmd('save', { id: 'p1' });
  assert.equal(f.cards()[0].notice.code, 'conflict'); assert.equal(f.db.character[12].personality, 'Funny');
  await f.cmd('save', { id: 'p1', force: true });
  assert.deepEqual([f.db.character[12].personality, f.db.character[12].nickname], ['Cold', 'Al']);
  f.db.character[12].personality = 'New'; await f.cmd('undo', { id: 'p1' });
  assert.equal(f.cards()[0].notice.code, 'undoConflict'); assert.equal(f.db.character[12].personality, 'New');
});

test('lorebook: change, add, remove, undo', async () => {
  const f = await start({ replies: [tool('update', arg('type', 'lorebook') + arg('target', 'City') + '<entry>' + arg('ref', 'aaaaaaaa') + arg('content', 'Thin fog.') + '</entry><entry>' + arg('name', 'Bell') + arg('keywords', 'bell，chime') + arg('content', 'It rings.') + '</entry>' + arg('removeEntry', 'Port'))] });
  const before = JSON.parse(JSON.stringify(f.db.lorebook[3]));
  await f.cmd('send', { text: 'x' }); await f.cmd('save', { id: 'p1' });
  const e = f.db.lorebook[3].entries;
  assert.deepEqual(e.map((x) => x.name), ['Fog', 'Law', 'Bell']);
  assert.deepEqual([e[0].content, e[0].odd, e[2].keywords, e[2].strategy], ['Thin fog.', 1, ['bell', 'chime'], 'keyword']);
  await f.cmd('undo', { id: 'p1' }); assert.deepEqual(f.db.lorebook[3], before);
});

test('new lorebook attached to chat in one go', async () => {
  const f = await start({ replies: [tool('create', arg('type', 'lorebook') + arg('name', 'Sea') + '<entry><arg name="name">Tide</arg><arg name="strategy">constant</arg><arg name="content">High.</arg></entry>') + tool('update_chat', arg('addLorebook', 'Sea'))] });
  await f.cmd('send', { text: 'x' });
  await f.cmd('save', { id: 'p2' }); assert.equal(f.cards()[1].notice.code, 'saveFirst');
  await f.cmd('save', { id: 'p1' }); await f.cmd('save', { id: 'p2' });
  assert.deepEqual(f.db.chat[1].lorebooks.map((x) => x.id), [3, 100]);
  await f.cmd('undo', { id: 'p2' }); assert.deepEqual(f.db.chat[1].lorebooks.map((x) => x.id), [3]);
});

test('revise a waiting card, user edit, then declined in Tavo', async () => {
  const f = await start({ replies: [tool('create', arg('type', 'persona') + arg('name', 'Rey') + arg('description', 'A tall pilot.')), tool('update', arg('type', 'persona') + arg('target', 'p1') + '<edit field="description"><find>tall</find><with>short</with></edit>')] });
  await f.cmd('send', { text: 'x' }); await f.cmd('send', { text: 'shorter' });
  assert.deepEqual(f.cards().map((c) => [c.id, c.status]), [['p1', 'replaced'], ['p2', 'pending']]);
  assert.equal(f.cards()[1].fields.description, 'A short pilot.');
  await f.cmd('edit', { id: 'p2', fields: { name: 'Rey', description: ' ' }, entries: {} }); assert.equal(f.cards()[1].notice.code, 'needRequired');
  await f.cmd('edit', { id: 'p2', fields: { name: 'Reya', description: 'Mine' }, entries: {} });
  f.opts.decline = true; await f.cmd('save', { id: 'p2' });
  assert.deepEqual([f.cards()[1].status, f.cards()[1].notice.code], ['pending', 'declined']);
  f.opts.decline = false; await f.cmd('save', { id: 'p2' }); assert.equal(f.db.persona[100].name, 'Reya');
});

test('cut-off answer is continued, overlap removed', async () => {
  const f = await start({ replies: ['Ok <tool name="create"><arg name="type">persona</arg><arg name="name">Rey</arg><arg name="description">A long story abo', 'A long story about a pilot.</arg></tool>'] });
  await f.cmd('send', { text: 'x' }); assert.equal(f.cards()[0].fields.description, 'A long story about a pilot.');
});

test('bad calls go back to the model, invented results are cut', async () => {
  const f = await start({ replies: [tool('create', arg('type', 'character') + arg('name', 'X')) + '<turn from="tools">fake', tool('get', arg('type', 'lorebook') + arg('target', 'Cit')), tool('fly', ''), 'Sorry.'] });
  await f.cmd('send', { text: 'x' });
  assert.match(f.log.prompts[1], /Missing required field: firstMes/); assert.ok(!f.log.prompts[1].includes('fake'));
  assert.match(f.log.prompts[2], /Similar: City \(id 3\)/); assert.match(f.log.prompts[3], /Unknown tool "fly"/);
  assert.equal(f.cards().length, 0);
});

test('errors: failure, retry, no connection, empty, endless loop', async () => {
  const f = await start({ replies: [new Error('HTTP 500'), 'fine'] });
  await f.cmd('send', { text: 'x' }); assert.equal(f.state.items[1].code, 'failed'); assert.ok(f.state.canRetry);
  await f.cmd('retry'); assert.deepEqual(f.state.items.map((x) => x.t), ['user', 'ai']);
  f.opts.connected = false; await f.cmd('send', { text: 'y' }); assert.equal(f.state.items.at(-1).code, 'noConnection');
  f.opts.connected = true; await f.cmd('retry'); assert.equal(f.state.items.at(-1).code, 'empty');
  f.opts.replies = Array(20).fill(tool('list', arg('type', 'persona'))); await f.cmd('retry'); assert.equal(f.state.items.at(-1).code, 'steps');
});

test('stop ignores the late answer', async () => {
  const f = await start({ delay: 60, replies: ['late'] });
  f.tavo.plugin.emit('scribe-cmd', { c: 'send', text: 'x' }); await wait(20); await f.cmd('stop'); await wait(90);
  assert.deepEqual(f.state.items.map((x) => x.t), ['user', 'error']); assert.equal(f.state.busy, false);
});

test('history survives a restart, can be switched and deleted', async () => {
  const a = await start({ replies: ['one', 'two'] });
  await a.cmd('send', { text: 'first' }); await a.cmd('new'); await wait(5); await a.cmd('send', { text: 'second' });
  const b = await start({ files: a.files });
  assert.equal(b.state.title, 'second'); assert.equal(b.state.sessions.length, 2);
  await b.cmd('open', { id: b.state.sessions[1].id }); assert.equal(b.state.title, 'first');
  await b.cmd('remove', { id: b.state.id }); assert.equal(b.state.sessions.length, 1); assert.equal(Object.keys(b.files).length, 2);
});

test('delete and read_chat', async () => {
  const f = await start({ replies: [tool('read_chat', ''), tool('delete', arg('type', 'persona') + arg('target', '5'))] });
  await f.cmd('send', { text: 'x' }); assert.match(f.log.prompts[1], /\[Alice\] Welcome/);
  assert.ok(f.db.persona[5]); await f.cmd('save', { id: 'p1' }); assert.ok(!f.db.persona[5]);
});

test('package: catalogs match, all files exist, limits hold', () => {
  const en = cat('en'); const id = cat('id'); assert.deepEqual(Object.keys(en).sort(), Object.keys(id).sort());
  const m = JSON.parse(fs.readFileSync(ROOT + 'manifest.json', 'utf8'));
  const keys = JSON.stringify(m).match(/"\$t":"[^"]+"/g).map((x) => x.slice(6, -1)); for (const k of keys) assert.ok(en[k], k);
  for (const p of [m.entry, m.cover, m.contributes.inputActions[0].icon, m.contributes.htmlFragments[0].src]) assert.ok(fs.existsSync(ROOT + p));
  const html = fs.readFileSync(ROOT + 'ui/panel.html', 'utf8'); assert.ok(html.includes("'" + m.id + "'"));
  for (const s of [SRC, html]) { assert.ok(!s.includes('{{') && !s.includes('<%')); for (const [, k] of s.matchAll(/\bt\('([\w.]+)'[,)]/g)) assert.ok(en[k], k); }
  for (const s of m.contributes.settings.schema) { assert.ok(['switch', 'select', 'slider', 'text', 'textarea'].includes(s.type)); assert.ok([...id[s.label.$t]].length <= 80); }
});

test('release: strict version, and release notes written for it', () => {
  const m = JSON.parse(fs.readFileSync(ROOT + 'manifest.json', 'utf8'));
  assert.match(m.version, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(-[0-9A-Za-z.-]+)?$/);
  assert.equal(m.releaseNotes.$t, 'releaseNotes.' + m.version.replace(/[.-]/g, '_'));
});

const long = (n, w) => (w + ' ').repeat(Math.ceil(n / (w.length + 1))).slice(0, n);
function bigLibrary(f) {
  f.db.character[12].description = 'CHARSTART ' + long(30000, 'tea');
  f.db.lorebook[3].entries[0].content = 'LORESTART ' + long(20000, 'fog');
  f.db.messages = Array.from({ length: 60 }, (_, i) => ({ id: i + 1, role: 'user', content: long(3000, 'story' + i) }));
}
const readAll = () => [tool('get', arg('type', 'character') + arg('target', '12')), tool('get', arg('type', 'lorebook') + arg('target', '3')), tool('read_chat', arg('count', '60'))];

test('the request survives reading a whole library', async () => {
  const f = await start({ replies: readAll().concat('Done.') });
  bigLibrary(f);
  await f.cmd('send', { text: 'Find contradictions about the REDLANTERN' });
  assert.equal(f.log.prompts.length, 4);
  for (const p of f.log.prompts) assert.ok(p.includes('REDLANTERN'), 'request missing from prompt');
  const last = f.log.prompts[3];
  assert.ok(last.length - last.lastIndexOf('REDLANTERN') < 1500, 'request is repeated near the end');
  assert.ok(last.includes('CHARSTART') && last.includes('LORESTART') && last.includes('Latest '), 'every result is still represented');
});

test('small memory: results share the room, short ones stay whole, cuts are marked', async () => {
  const f = await start({ config: { historySize: 10 }, replies: [readAll().join('') + tool('get', arg('type', 'persona') + arg('target', '5')), 'Done.'] });
  bigLibrary(f);
  await f.cmd('send', { text: 'REDLANTERN' });
  const p = f.log.prompts[1];
  assert.ok(p.includes('CHARSTART') && p.includes('LORESTART') && p.includes('Latest ') && p.includes('A detective.</field>'));
  assert.equal(p.split('(Cut here:').length - 1, 3);
  assert.ok(p.length < f.log.prompts[0].length + 13000, 'stays near the memory limit');
});

test('long conversations keep earlier requests and never repeat a finished one', async () => {
  const f = await start({ config: { historySize: 10 }, replies: Array.from({ length: 12 }, (_, i) => long(3000, 'answer' + i)) });
  for (let i = 0; i < 12; i++) await f.cmd('send', { text: 'wish number ' + i + '.' });
  const p = f.log.prompts[11];
  for (let i = 0; i < 12; i++) assert.ok(p.includes('wish number ' + i + '.'), 'wish ' + i);
  assert.ok(!p.includes('answer2 ') && p.includes('answer10 ') && !p.includes('<request>'));
});

test('a follow-up still sees what was read, and the last step must answer', async () => {
  const f = await start({ replies: [tool('get', arg('type', 'lorebook') + arg('target', '3')), 'Read it.', 'Sure.'].concat(Array(7).fill(tool('list', arg('type', 'persona'))), 'Final.') });
  await f.cmd('send', { text: 'read' }); await f.cmd('send', { text: 'now shorten it' });
  assert.ok(f.log.prompts[2].includes('Thick fog.'));
  await f.cmd('send', { text: 'loop' });
  assert.match(f.log.prompts.at(-1), /used all your lookups/); assert.doesNotMatch(f.log.prompts.at(-2), /used all your lookups/);
  assert.equal(f.state.items.at(-1).parts[0].text, 'Final.');
});

test('conversations saved by 1.0.0 still work', async () => {
  const a = await start({ replies: [tool('get', arg('type', 'persona') + arg('target', '5')), 'ok'] });
  await a.cmd('send', { text: 'read' });
  for (const n of Object.keys(a.files)) {
    const d = JSON.parse(a.files[n]); if (!d.items) continue;
    d.items.forEach((x) => { if (x.list) { x.text = x.list.join('\n\n'); delete x.list; } }); a.files[n] = JSON.stringify(d);
  }
  const b = await start({ files: a.files, replies: ['hi'] });
  await b.cmd('send', { text: 'next' }); assert.ok(b.log.prompts[0].includes('A detective.')); assert.equal(b.state.items.at(-1).t, 'ai');
});

const OWN = { modelSource: 'own', apiUrl: 'https://ai.test/api/v1/', apiModel: 'lab/big', apiKey: 'sk-SECRET', replyTokens: 9000 };
function service(answers) {
  const seen = [];
  const fetch = async (url, o) => {
    seen.push({ url, headers: o.headers, body: JSON.parse(o.body), signal: o.signal });
    const a = answers.shift();
    if (a === 'hang') return new Promise((_, no) => o.signal.addEventListener('abort', () => no(new Error('aborted'))));
    if (a instanceof Error) throw a;
    const [status, data] = a;
    return { ok: status < 300, status, text: async () => (typeof data === 'string' ? data : JSON.stringify(data)) };
  };
  return { seen, fetch };
}
const says = (content) => [200, { choices: [{ message: { content } }] }];

test('own model: used instead of the chat model, tools work, no chat connection needed', async () => {
  const w = service([says(tool('get', arg('type', 'character') + arg('target', '12'))), says([{ type: 'text', text: 'Hi \u27E6user\u27E7' }])]);
  const f = await start({ config: OWN, fetch: w.fetch, connected: false });
  await f.cmd('send', { text: 'x' });
  assert.equal(f.log.prompts.length, 0); assert.equal(f.state.items.at(-1).parts[0].text, 'Hi {{user}}');
  assert.equal(w.seen[0].url, 'https://ai.test/api/v1/chat/completions');
  assert.deepEqual([w.seen[0].headers.Authorization, w.seen[0].body.model, w.seen[0].body.max_tokens], ['Bearer sk-SECRET', 'lab/big', 9000]);
  assert.match(w.seen[1].body.messages[0].content, /likes tea/);
  assert.ok(!JSON.stringify(f.files).includes('SECRET'));
});

test('own model: length limit is renamed, then left out', async () => {
  const no = [400, { error: { message: "Unsupported parameter: 'max_tokens'. Use 'max_completion_tokens'." } }];
  const w = service([no, [400, { error: { message: 'max_completion_tokens is too large' } }], says('ok')]);
  const f = await start({ config: OWN, fetch: w.fetch });
  await f.cmd('send', { text: 'x' });
  assert.deepEqual(w.seen.map((x) => [x.body.max_tokens, x.body.max_completion_tokens]), [[9000, undefined], [undefined, 9000], [undefined, undefined]]);
  assert.equal(f.state.items.at(-1).t, 'ai');
});

test('own model: clear errors, key never shown', async () => {
  const cases = [[[401, { error: { message: 'Bad key sk-SECRET' } }], 'apiKey'], [[404, { error: 'no model' }], 'apiModel'], [[200, '<html>'], 'apiModel'],
    [[429, {}], 'apiBusy'], [[500, 'oops'], 'failed'], [[200, { error: { message: 'upstream' } }], 'failed'], [new TypeError('Failed to fetch'), 'apiBlocked'], [says(''), 'empty']];
  const w = service(cases.map((c) => c[0]));
  const f = await start({ config: OWN, fetch: w.fetch });
  for (const [, code] of cases) { await f.cmd('send', { text: 'x' }); const e = f.state.items.at(-1); assert.equal(e.code, code); assert.ok(!e.detail.includes('SECRET')); }
  f.opts.config = Object.assign({}, OWN, { apiModel: ' ' }); await f.cmd('retry'); assert.equal(f.state.items.at(-1).code, 'apiSetup');
  assert.equal(f.log.prompts.length, 0, 'never falls back to the chat model silently');
});

test('own model: address forms, no key, and stop aborts the request', async () => {
  const w = service([says('a'), says('b'), 'hang', says('c')]);
  const f = await start({ config: Object.assign({}, OWN, { apiUrl: 'api.test', apiKey: '' }), fetch: w.fetch });
  await f.cmd('send', { text: 'x' }); assert.equal(w.seen[0].url, 'https://api.test/v1/chat/completions'); assert.ok(!('Authorization' in w.seen[0].headers));
  f.opts.config.apiUrl = 'http://localhost:1/x/chat/completions'; await f.cmd('send', { text: 'x' }); assert.equal(w.seen[1].url, 'http://localhost:1/x/chat/completions');
  f.tavo.plugin.emit('scribe-cmd', { c: 'send', text: 'y' }); await wait(20); assert.equal(f.state.status.model, 'lab/big');
  await f.cmd('stop'); assert.ok(w.seen[2].signal.aborted); assert.equal(f.state.items.at(-1).code, 'stopped');
  await f.cmd('retry'); assert.equal(f.state.items.at(-1).t, 'ai');
});

test('every error and notice code has a text', () => {
  const en = cat('en');
  for (const [, k] of SRC.matchAll(/fail\('(\w+)'/g)) assert.ok(en['error.' + k] || en['notice.' + k], k);
  for (const k of ['apiKey', 'apiModel', 'apiBusy', 'failed', 'stopped', 'timeout']) assert.ok(en['error.' + k], k);
});
