// The chat panel's Hermes backend (src/agents/hermes-agent.ts) against a fake ACP agent
// (fake-acp.mjs): the session opens, a prompt's chunks, tool steps and edit request
// become the panel's events, an accepted edit answers with the allow option, a stop
// cancels the turn, and a new conversation opens a new session.

import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { HermesAgent as HermesProcess } from '../src/agents/hermes-agent.ts';
const fake = fileURLToPath(new URL('./fake-acp.mjs', import.meta.url));
chmodSync(fake, 0o755);
const project = realpathSync(mkdtempSync(path.join(tmpdir(), 'hermes-test-')));

function until(proc, done) {
  return new Promise((resolve, reject) => {
    const seen = [];
    const timer = setTimeout(() => reject(new Error('timeout: ' + JSON.stringify(seen))), 5000);
    const sub = proc.onEvent((e) => {
      seen.push(e);
      if (e.type === 'edit') proc.answer(e.id, { kind: 'accept' });
      if (done(e)) {
        clearTimeout(timer);
        sub.dispose();
        resolve(seen);
      }
    });
  });
}

const p = new HermesProcess(fake, project);
const opened = until(p, (e) => e.type === 'ready');
p.start();
const ready = (await opened).at(-1);
assert.equal(p.sessionId, 's1');
assert.deepEqual([ready.model, ready.modelId], ['hermes-combo', 'custom:9router:hermes-combo'], 'the model Hermes answers with');

// a turn
let turn = until(p, (e) => e.type === 'done');
assert.ok(p.send('hello'));
assert.ok(!p.send('again'), 'one message at a time');
let seen = await turn;
const types = seen.map((e) => e.type);
assert.deepEqual(types, ['thinking', 'tool', 'result', 'usage', 'edit', 'piece', 'done']);
const tool = seen[1];
assert.equal(tool.verb, 'Read');
assert.equal(tool.title, 'a.txt');
assert.equal(tool.path, 'src/a.txt', 'a path in full is named in the project');
assert.equal(tool.line, 3);
assert.equal(seen[2].text, 'one');
const edit = seen[4];
assert.deepEqual([seen[3].used, seen[3].size], [1234, 65536]);
assert.deepEqual([edit.path, edit.old, edit.new, edit.whole], ['a.txt', 'one\n', 'two\n', false]);
assert.equal(seen[5].text, 'answer:allow_once');
assert.equal(seen[6].used, 1234);
assert.equal(seen[6].stopped, false);

// stop
turn = until(p, (e) => e.type === 'done');
assert.ok(p.send('wait'));
p.stop();
seen = await turn;
assert.equal(seen.at(-1).stopped, true);

// a new conversation: a new session
p.reset();
await new Promise((r) => setTimeout(r, 300));
assert.equal(p.sessionId, 's2');

// an image goes in the prompt before the text
turn = until(p, (e) => e.type === 'done');
assert.ok(p.capabilities.images, 'the agent said it takes images');
assert.ok(p.send('look', [{ mime: 'image/png', data: 'iVBOR', name: 'a.png' }]));
seen = await turn;
assert.equal(seen.find((e) => e.type === 'piece').text, 'saw image/png');

// a model chosen in Hermes is said
{
  const switched = until(p, (e) => e.type === 'done');
  assert.ok(p.send('switch'));
  const m = (await switched).find((e) => e.type === 'model');
  assert.deepEqual([m.name, m.id], ['OpenRouter · z-ai/glm-5.3', 'openrouter:z-ai/glm-5.3']);
}

// Accept Edits: Hermes is told so, and asks no more
{
  await p.autoEdits(true);
  const turn2 = until(p, (e) => e.type === 'done');
  assert.ok(p.send('hello'));
  const seen2 = await turn2;
  assert.equal(seen2.filter((e) => e.type === 'edit').length, 0, 'no question for an edit');
  assert.equal(seen2.find((e) => e.type === 'piece').text, 'answer:edited without asking');
  await p.autoEdits(false);
}

// an old session opened again: its replay is not drawn; a missing one gives a new session
const drawn = [];
const watch = p.onEvent((e) => drawn.push(e));
assert.equal(await p.load('old'), true);
assert.equal(p.sessionId, 'old');
assert.equal(p.model, 'OpenRouter · z-ai/glm-5.3', 'an old session has its own model');
assert.equal(await p.load('gone'), false);
assert.match(p.sessionId, /^s\d+$/);
watch.dispose();
assert.deepEqual(drawn.filter((e) => e.type === 'piece'), [], 'the replay is not drawn again');

p.dispose();

// the model chosen before the start: each session answers with it; another one in the
// same session; one that Hermes refuses is not taken
{
  const q = new HermesProcess(fake, project);
  await q.chooseModel('custom:9router:tokenrouter');
  const opened = until(q, (e) => e.type === 'ready');
  q.start();
  const ready = (await opened).at(-1);
  assert.deepEqual([ready.model, ready.modelId], ['tokenrouter', 'custom:9router:tokenrouter']);
  assert.deepEqual(
    q.models().map((m) => m.id),
    ['custom:9router:hermes-combo', 'custom:9router:tokenrouter', 'openrouter:z-ai/glm-5.3'],
  );
  const changed = until(q, (e) => e.type === 'model');
  assert.equal(await q.chooseModel('custom:9router:hermes-combo'), true);
  assert.equal((await changed).at(-1).id, 'custom:9router:hermes-combo');
  assert.equal(await q.chooseModel('refused:x'), false, 'refused by Hermes');
  assert.equal(q.modelId, 'custom:9router:hermes-combo');
  q.dispose();
}

// the launcher's refusal is the reason it stopped

const refused = new HermesProcess('/bin/sh', project);
const why = new Promise((resolve) => refused.onExit(resolve));
// `sh acp` fails: no such file; the last lines of stderr are the reason
refused.start();
const x = await why;
assert.ok(x.stderr.length > 0);

// a Hermes that no longer reads when it is written to: its exit is the news, and the
// broken pipe is no error of its own (it would end this test)
const deaf = path.join(mkdtempSync(path.join(tmpdir(), 'deaf-')), 'hermes-here');
writeFileSync(deaf, '#!/bin/sh\nexec <&-\nsleep 0.6\nexit 3\n', { mode: 0o755 });
const gone = new HermesProcess(deaf, project);
const ended = new Promise((resolve) => gone.onExit(resolve));
gone.start();
// it closes its stdin while this program is busy, so that nothing has noticed it yet
await new Promise((resolve) => setImmediate(resolve));
Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300);
gone.write({ jsonrpc: '2.0', method: 'late' });
assert.equal((await ended).code, 3);

console.log('hermesProcess: ok');
