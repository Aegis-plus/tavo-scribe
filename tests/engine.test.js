const test = require('node:test'); const assert = require('node:assert/strict'); const vm = require('vm'); const fs = require('fs'); const path = require('path');
const { makeTavo } = require('./fake.js');
const ROOT = path.join(__dirname, '../plugin/');
const SRC = fs.readFileSync(ROOT + 'entry.js', 'utf8');
const cat = (l) => JSON.parse(fs.readFileSync(ROOT + 'locales/' + l + '.json', 'utf8'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function start(opts) {
  const f = makeTavo(Object.assign({ catalogs: { en: cat('en') } }, opts));
  let state; f.tavo.plugin.on('scribe-state', (s) => { state = s; });
  vm.runInNewContext(SRC, { tavo: f.tavo, setTimeout, clearTimeout, console });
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
