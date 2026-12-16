// The Run button of the chat panel: `suraes run` on the code of a reply, its output,
// a program that does not compile, and one that is stopped.
//
//     SURAES=path/to/suraes npm test

import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { runProgram } = require('../runner.js');
const suraes = process.env.SURAES || 'suraes';

{
  let streamed = '';
  const r = await runProgram(suraes, 'fun main() {\n    print(1 + 2)\n    print("done")\n}', { onOutput: (t) => (streamed += t) }).done;
  assert.equal(r.code, 0, r.output);
  assert.equal(r.output, '3\ndone\n');
  assert.equal(streamed, r.output);
}

{
  const r = await runProgram(suraes, 'fun main() {\n    print(nope)\n}').done;
  assert.notEqual(r.code, 0);
  assert.match(r.output, /nope/);
  assert.match(r.output, /main\.sur:2/, 'errors name the file main.sur, not its temporary path');
  // eslint-disable-next-line no-control-regex -- the escape of terminal colors
  assert.doesNotMatch(r.output, /\x1b\[/, 'no terminal colors');
}

{
  const run = runProgram(suraes, 'import std.time\n\nfun main() {\n    print("start")\n    time.sleep(30.0)\n}');
  setTimeout(() => run.stop(), 3000);
  const r = await run.done;
  assert.equal(r.stopped, true);
  assert.notEqual(r.code, 0);
}

{
  const r = await runProgram(suraes, 'import std.time\n\nfun main() {\n    time.sleep(30.0)\n}', { timeout: 3000 }).done;
  assert.equal(r.timedOut, true);
}

if (process.platform === 'darwin') {
  // the sandbox: its own folder only
  const code = 'import std.fs\n\nfun main() {\n    print(fs.writeText("x.txt", "hi").isOk())\n    print(fs.readText("/etc/hosts").isOk())\n}';
  const r = await runProgram(suraes, code).done;
  assert.equal(r.code, 0, r.output);
  assert.equal(r.output, 'true\nfalse\n');
  const open = await runProgram(suraes, code, { sandbox: false }).done;
  assert.equal(open.output, 'true\ntrue\n');
}

{
  const r = await runProgram('/nonexistent/suraes', 'fun main() {}').done;
  assert.match(r.output, /was not found/);
}

console.log('runner: all passed');
