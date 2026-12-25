// The programs of an answer that the page checks (src/answer-check.ts): whole programs
// of the standard library only, the step's result, and the request for a correction.

import assert from 'node:assert/strict';
import {test} from 'node:test';
import {
  checkResult,
  checkTitle,
  fixRequest,
  programs,
} from '../src/answer-check.ts';

const answer = [
  'A fragment:',
  '```suraes',
  'let x = 1',
  '```',
  'A program:',
  '```sur',
  'import std.csv',
  'fun main() {',
  '    print("```")',
  '}',
  '```',
  'Shell:',
  '```sh',
  'fun main() {',
  '```',
  'With a package:',
  '````suraes',
  'import pkg.postgres',
  'fun main() {}',
  '````',
  '~~~suraes',
  'fn main() {',
  '    print(2)',
  '}',
  '~~~',
].join('\n');

void test('programs: whole suraes programs of the standard library only', () => {
  assert.deepEqual(programs(answer), [
    {
      index: 2,
      code: 'import std.csv\nfun main() {\n    print("```")\n}\n',
    },
    {index: 4, code: 'fn main() {\n    print(2)\n}\n'},
  ]);
  const screen = 'import pkg.ui\nimport pkg.ui.*\nfun main() {\n}';
  assert.equal(
    programs(`\`\`\`suraes\n${screen}\n\`\`\``).length,
    1,
    'the page has the ui package',
  );
  assert.deepEqual(
    programs('```suraes\nimport pkg.uikit\nfun main() {\n}\n```'),
    [],
  );
  assert.deepEqual(programs('no code'), []);
  assert.deepEqual(programs('```suraes\nfun main() {\n'), [], 'unclosed');
});

void test('the step: its title and its result', () => {
  assert.equal(checkTitle(1), 'the program');
  assert.equal(checkTitle(3), '3 programs');
  assert.equal(checkResult(1, [], 2), 'It compiles ✓');
  assert.equal(checkResult(2, [], 0), 'All 2 compile ✓');
  const f = [{program: {index: 2, code: ''}, output: 'error: E\n'}];
  assert.equal(
    checkResult(2, f, 1),
    'The compiler found errors: the model corrects them\n\n```text\nProgram 2:\nerror: E\n```',
  );
  assert.match(
    checkResult(1, f, 0),
    /^The compiler still finds errors\n\n```text\nerror: E\n```$/,
  );
});

void test('the correction asked for: the errors, cut when long', () => {
  const long = [{program: {index: 1, code: ''}, output: 'x'.repeat(5000)}];
  const m = fixRequest(long, 1, 2);
  assert.match(m, /^Automatic check 2 of 2: /);
  assert.ok(m.length < 3600);
  assert.match(m, /x\n…\n```\n\nCorrect it/);
});
