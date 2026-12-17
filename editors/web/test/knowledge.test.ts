// The gate's documentation by section (gate/knowledge.ts): Markdown cut at headings but
// not in code, a suraes file's API with its names as programs write them, the words of
// questions in English and Indonesian, and the search within a budget.

import assert from 'node:assert/strict';
import {test} from 'node:test';
import {
  Knowledge,
  chunkMarkdown,
  chunkSuraes,
  signature,
  words,
} from '../gate/knowledge.ts';

void test('Markdown: one section a heading, never cut in a code block', () => {
  const md = [
    '# Types',
    'Intro.',
    '## Optionals',
    'Use `T?`.',
    '```suraes',
    '# not a heading',
    'let x: Int? = none',
    '```',
    '### Unwrap',
    'With `??`.',
    '## Results',
    'Use `Result`.',
  ].join('\n');
  const c = chunkMarkdown('03-types.md', md);
  assert.deepEqual(
    c.map(x => x.title),
    [
      'Types',
      'Types › Optionals',
      'Types › Optionals › Unwrap',
      'Types › Results',
    ],
  );
  assert.match(c[1]!.text, /# not a heading/);
  assert.equal(c[0]!.source, '03-types.md');
});

void test('Markdown: a long section in pieces at blank lines', () => {
  const para = 'word '.repeat(300).trim();
  const c = chunkMarkdown(
    'x.md',
    `## Long\n${[para, para, para, para].join('\n\n')}`,
  );
  assert.ok(c.length > 1);
  assert.ok(c.every(x => x.title === 'Long' && x.text.length <= 3500));
});

void test('suraes: the public API, its names lowerCamelCase, under their owner', () => {
  const src = [
    '//! Reading CSV.',
    '',
    '/// Splits CSV text.',
    'public fun parse_rows(text: String) -> [[String]] {',
    '}',
    '',
    '/// A helper, not public.',
    'fun helper() {',
    '}',
    '',
    '/// A table.',
    'public struct Table {',
    '    /// Its rows.',
    '    public let rows: [[String]]',
    '    /// A cell.',
    '    public fun cell_at(r: Int) -> String = rows[r][0]',
    '}',
  ].join('\n');
  const c = chunkSuraes('std.csv', src);
  assert.deepEqual(
    c.map(x => x.title),
    [
      'std.csv',
      'std.csv › public fun parseRows(text: String) -> [[String]]',
      'std.csv › public struct Table',
      'std.csv › public struct Table › public let rows: [[String]]',
      'std.csv › public struct Table › public fun cellAt(r: Int) -> String = rows[r][0]',
    ],
  );
  assert.match(c[1]!.text, /Splits CSV text/);
});

void test('suraes: the prelude, its extensions and its modules', () => {
  const src = [
    '/// Stops.',
    'fun debug_assert(cond: Bool)',
    'extension String {',
    '    /// Its lines.',
    '    fun lines() -> [String]',
    '}',
    '// ---------- std.json',
    'enum Value {',
    '    /// A JSON null.',
    '    null',
    '}',
  ].join('\n');
  assert.deepEqual(
    chunkSuraes('built in', src).map(x => x.title),
    [
      'built in › fun debugAssert(cond: Bool)',
      'built in › String › fun lines() -> [String]',
      'std.json › enum Value › null',
    ],
  );
  assert.equal(signature('fun take_(x: Int) {'), 'fun take(x: Int)');
});

void test('words: names in parts, plurals folded, Indonesian in English', () => {
  assert.deepEqual(words('readText'), ['readtext', 'read', 'text']);
  assert.deepEqual(words('the lines'), ['line']);
  assert.deepEqual(words('baca baris constructor'), [
    'read',
    'line',
    'constructor',
  ]);
});

void test('search: the matching sections first, within the budget', () => {
  const k = new Knowledge([
    {
      source: 'a',
      title: 'std.random › public struct Rng',
      text: 'Random numbers.',
    },
    {
      source: 'b',
      title: 'String › fun lines() -> [String]',
      text: 'The lines of a text.',
    },
    {
      source: 'c',
      title: 'std.fs › fun readText(path: String)',
      text: 'Reads a file as text.',
    },
  ]);
  assert.deepEqual(
    k.search('baca file teks per baris', 10_000).map(c => c.source),
    ['c', 'b'],
  );
  assert.deepEqual(
    k.search('angka acak', 10_000).map(c => c.source),
    ['a'],
  );
  assert.equal(k.search('baca file teks per baris', 120).length, 1);
  assert.equal(k.context('nothing matches here', 10_000), '');
  assert.match(
    k.context('random', 10_000),
    /### std\.random › public struct Rng\n\(a\)/,
  );
});
