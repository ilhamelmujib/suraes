// The chat history (sessions.js): a session is saved only with a turn, read back the
// same, listed newest first, deleted; a bad id or a missing folder is refused; the
// answer's pieces are kept as one; the transcript keeps the last turns that fit.

import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { SessionStore, newSession, titleOf, compact, transcript, validId } = require('../sessions.js');

const dir = path.join(mkdtempSync(path.join(tmpdir(), 'sessions-')), 'chat-sessions');

// no folder: refused at once, not later as "storagePath undefined"
assert.throws(() => new SessionStore(undefined), /no folder/);

const store = new SessionStore(dir);
assert.deepEqual(store.list(), [], 'the folder is made on the first save');

// a new session has an id at once, and is not written while it has no turn
const a = newSession('/m/qwen.gguf');
assert.ok(validId(a.id));
assert.equal(store.save(a), false);
assert.deepEqual(store.list(), []);

a.title = titleOf('  Fix the\n failing   test ');
assert.equal(a.title, 'Fix the failing test');
a.turns.push({
  text: 'Fix the failing test',
  context: 'fib.sur',
  images: [{ mime: 'image/png', data: 'iVBOR', name: 'shot.png' }],
  events: compact([
    { type: 'thinking', text: 'a' },
    { type: 'thinking', text: 'b' },
    { type: 'piece', text: 'The loop ' },
    { type: 'piece', text: 'stops early.' },
    { type: 'tool', name: 'hermes', verb: 'Read', title: 'fib.sur' },
    { type: 'piece', text: ' Fixed.' },
    { type: 'done', seconds: 1 },
  ]),
});
assert.deepEqual(
  a.turns[0].events.map((e) => [e.type, e.text]),
  [['thinking', 'ab'], ['piece', 'The loop stops early.'], ['tool', undefined], ['piece', ' Fixed.'], ['done', undefined]],
);
assert.equal(store.save(a), true);
assert.ok(!readdirSync(dir).some((n) => n.endsWith('.tmp')), 'no file is left half written');
assert.deepEqual(store.load(a.id), a);

// newest first
const b = newSession('hermes');
b.title = 'Second';
b.turns.push({ text: 'hi', events: [{ type: 'piece', text: 'hello' }, { type: 'done', seconds: 1 }] });
b.updated = new Date(Date.now() + 1000).toISOString();
store.save(b);
assert.deepEqual(store.list().map((x) => [x.title, x.turns]), [['Second', 1], ['Fix the failing test', 1]]);

// not a session: ignored, not an error
writeFileSync(path.join(dir, 'broken.json'), '{');
assert.equal(store.list().length, 2);
assert.equal(store.load('../../etc/passwd'), undefined);
assert.throws(() => store.file('../x'), /not a session id/);

// the transcript: the last turns that fit
const t = transcript(a, 1000);
assert.ok(t.startsWith('User: Fix the failing test\nAssistant: The loop stops early. Fixed.'));
const long = newSession();
for (let i = 0; i < 10; i++) long.turns.push({ text: `q${i}`, events: [{ type: 'piece', text: 'x'.repeat(100) }] });
const short = transcript(long, 400);
assert.ok(short.includes('q9') && !short.includes('q0'), 'the last turns are kept');
assert.ok(short.length <= 400);

// titles
assert.equal(titleOf(''), 'Images');
assert.equal(titleOf('x'.repeat(80)).length, 60);

assert.equal(store.delete(a.id), true);
assert.equal(store.load(a.id), undefined);
assert.equal(store.list().length, 1);

console.log('sessions: ok');
