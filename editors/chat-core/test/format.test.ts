import assert from 'node:assert/strict';
import {test} from 'node:test';
import {
  describeCall,
  diffRows,
  doneText,
  fileOfCall,
  resultFailed,
  resultPreview,
  viaText,
} from '../src/index.ts';

void test('a tool call in a few words', () => {
  assert.deepEqual(
    describeCall('listFiles', '{"folder":"src","contains":"x"}'),
    ['List files', 'src “x”'],
  );
  assert.deepEqual(describeCall('listFiles', '{}'), [
    'List files',
    'the project',
  ]);
  assert.deepEqual(describeCall('readFile', '{"path":"a.sur","fromLine":1}'), [
    'Read',
    'a.sur',
  ]);
  assert.deepEqual(describeCall('search', '{"text":"main","folder":"src"}'), [
    'Search',
    '“main” in src',
  ]);
  assert.deepEqual(describeCall('gradle', '{"tasks":"build"}'), [
    'Gradle',
    'build',
  ]);
  assert.deepEqual(describeCall('other', 'not json'), ['other', '']);
});

void test('the file of a call', () => {
  assert.deepEqual(fileOfCall('editFile', '{"path":"a.sur"}'), {path: 'a.sur'});
  assert.deepEqual(fileOfCall('readFile', '{"path":"a.sur","fromLine":9}'), {
    path: 'a.sur',
    line: 9,
  });
  assert.equal(fileOfCall('search', '{"path":"a.sur"}'), undefined);
  assert.equal(fileOfCall('readFile', '{}'), undefined);
});

void test("a result's first line, and whether it failed", () => {
  assert.equal(
    resultPreview('```\nterminal result\n**output:** hello\n```', false),
    'hello',
  );
  assert.equal(resultPreview('\n\n', true), 'failed');
  assert.equal(resultPreview('', false), 'done');
  assert.equal(resultPreview('x'.repeat(200), false).length, 140);
  assert.equal(resultFailed('cannot read a.sur', false), true);
  assert.equal(resultFailed('fine', true), true);
  assert.equal(resultFailed('fine', false), false);
});

void test('the line under an answer', () => {
  assert.equal(
    doneText({type: 'done', seconds: 2.04, used: 12345, stopped: true}),
    '2.0 s · 12k tokens of context used · stopped',
  );
  assert.equal(
    doneText({type: 'done', seconds: 2, tokens: 100}),
    '100 tokens · 2.0 s · 50 tokens/s',
  );
  assert.equal(
    viaText([
      {model: 'a', count: 2},
      {model: 'b', count: 1},
    ]),
    'a ×2, b',
  );
});

void test('a change as diff rows', () => {
  assert.deepEqual(diffRows('a\nb\nc\nd', 'a\nB\nc\nd'), [
    {kind: 'ctx', text: '  a'},
    {kind: 'del', text: '- b'},
    {kind: 'ins', text: '+ B'},
    {kind: 'ctx', text: '  c'},
    {kind: 'ctx', text: '  d'},
  ]);
  assert.deepEqual(diffRows('', 'new'), [{kind: 'ins', text: '+ new'}]);
  const many = diffRows(
    '',
    Array.from({length: 90}, (_, i) => String(i)).join('\n'),
  );
  assert.equal(many.length, 81);
  assert.deepEqual(many[80], {kind: 'ctx', text: '  …'});
});
