// The process behind the chat panel: `suraes chat --json`. Without a model the
// command reports an error event and exits; with $SURAES_CHAT_TEST_MODEL (a GGUF file)
// a conversation runs, and a long answer is stopped.
//
//     SURAES=path/to/suraes npm test

import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';

const require = createRequire(import.meta.url);
const { ChatProcess } = require('../chatProcess.js');
const suraes = process.env.SURAES || 'suraes';

function events(proc, until) {
  return new Promise((resolve) => {
    const seen = [];
    const onEvent = (e) => {
      seen.push(e);
      if (until(e)) {
        proc.off('event', onEvent);
        proc.off('exit', onExit);
        resolve(seen);
      }
    };
    const onExit = (x) => {
      seen.push({ type: 'exit', ...x });
      proc.off('event', onEvent);
      resolve(seen);
    };
    proc.on('event', onEvent);
    proc.on('exit', onExit);
  });
}

// lines split across chunks
{
  const p = new ChatProcess('none', []);
  const got = [];
  p.on('event', (e) => got.push(e));
  p.onData('{"type":"pie');
  p.onData('ce","text":"a"}\n{"type":"done","tokens":1,"seconds":0.1}\nnot json\n');
  assert.deepEqual(got, [{ type: 'piece', text: 'a' }, { type: 'done', tokens: 1, seconds: 0.1 }]);
  assert.ok(p.stderr.includes('not json'));
}

// no model
{
  const p = new ChatProcess(suraes, ['--model', `${tmpdir()}/missing-model.gguf`]);
  const wait = events(p, () => false);
  p.start();
  const seen = await wait;
  const err = seen.find((e) => e.type === 'error');
  assert.ok(err && /missing-model\.gguf/.test(err.message), JSON.stringify(seen));
  assert.equal(seen[seen.length - 1].code, 2);
}

// a command that is not there
{
  const p = new ChatProcess('/nonexistent/suraes', []);
  const wait = events(p, (e) => e.type === 'error');
  p.start();
  const seen = await wait;
  assert.ok(/was not found/.test(seen[seen.length - 1].message));
}

const model = process.env.SURAES_CHAT_TEST_MODEL;
if (model) {
  const p = new ChatProcess(suraes, ['--model', model]);
  let wait = events(p, (e) => e.type === 'ready' || e.type === 'error');
  p.start();
  assert.equal((await wait).pop().type, 'ready');
  wait = events(p, (e) => e.type === 'done' || e.type === 'error');
  assert.ok(p.send('My name is Ada. Reply with one word: OK.'));
  assert.equal((await wait).pop().type, 'done');
  wait = events(p, (e) => e.type === 'done' || e.type === 'error');
  p.send('What is my name? One word.');
  const seen = await wait;
  const text = seen.filter((e) => e.type === 'piece').map((e) => e.text).join('');
  assert.ok(/Ada/.test(text), text);
  wait = events(p, (e) => e.type === 'done' || e.type === 'error');
  p.send('Write a long story of at least 1000 words.');
  setTimeout(() => p.stop(), 3000);
  const done = (await wait).pop();
  assert.equal(done.type, 'done');
  assert.equal(done.stopped, true);
  p.dispose();
  console.log(`chat process: conversation and stop passed (${done.tokens} tokens before stop)`);
}

console.log('chat process: all passed');
