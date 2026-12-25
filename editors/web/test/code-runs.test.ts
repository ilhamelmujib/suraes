// Run on the page (src/code-runs.ts): a program with a screen goes to the playground, in
// an address the playground reads back, and closing it there ends the run.

import assert from 'node:assert/strict';
import {test} from 'node:test';
import type {HostMessage} from '../../chat-core/src/index.ts';
import {PageRuns, hasScreen, playgroundHash} from '../src/code-runs.ts';

const SCREEN = 'import pkg.ui\nimport pkg.ui.*\n\nfun main() {\n}\n';

void test('a program with a screen is told by its import', () => {
  assert.ok(hasScreen(SCREEN));
  assert.ok(hasScreen('import std.fs\nimport pkg.ui.{Button}\n'));
  assert.ok(!hasScreen('import pkg.uikit\n'));
  assert.ok(!hasScreen('// import pkg.ui\nprint("import pkg.ui")\n'));
});

void test('the code in the address is UTF-8 in base64url', () => {
  const code = `${SCREEN}// → “é” 日本 ~~??>>\n`;
  const hash = playgroundHash(code);
  assert.match(hash, /^#code=[\w-]+$/);
  assert.equal(Buffer.from(hash.slice(6), 'base64url').toString('utf8'), code);
});

void test('a screen runs until it is closed, by the visitor or by Stop', () => {
  const posted: HostMessage[] = [];
  const shown: string[] = [];
  let closed = () => {};
  const runs = new PageRuns(
    new URL('https://example.org/worker.mjs'),
    m => posted.push(m),
    (hash, done) => {
      shown.push(hash);
      closed = done;
      return done;
    },
  );
  runs.run('a', SCREEN);
  runs.run('a', SCREEN);
  assert.deepEqual(shown, [playgroundHash(SCREEN)], 'opened once');
  assert.deepEqual(posted, []);
  closed();
  closed();
  assert.deepEqual(posted, [{type: 'runDone', id: 'a', code: 0}]);
  runs.run('a', SCREEN);
  assert.equal(shown.length, 2, 'it can be opened again');
});
