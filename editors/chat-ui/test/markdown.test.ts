// The view's Markdown: the blocks that models write, escaping, and an answer whose
// code block is still being written.

import assert from 'node:assert/strict';
import {test} from 'node:test';
import {highlight, render} from '../src/markdown.ts';

void test('escaping', () => {
  // escaping: a reply cannot add HTML
  assert.equal(
    render('<img src=x onerror=alert(1)>'),
    '<p>&lt;img src=x onerror=alert(1)&gt;</p>',
  );
  assert.equal(render('`<b>`'), '<p><code>&lt;b&gt;</code></p>');
  assert.ok(
    !render('[x](javascript:alert(1))').includes('<a'),
    'only http links',
  );
});

void test('inline', () => {
  // inline
  assert.equal(
    render('**bold** and *it* and `a*b*c`'),
    '<p><strong>bold</strong> and <em>it</em> and <code>a*b*c</code></p>',
  );
  assert.equal(render('2 * 3 * 4'), '<p>2 * 3 * 4</p>');
  assert.equal(render('snake_case_name'), '<p>snake_case_name</p>');
  assert.equal(
    render('[site](https://example.com)'),
    '<p><a href="https://example.com" data-link="https://example.com">site</a></p>',
  );
});

void test('blocks', () => {
  // blocks
  assert.equal(render('# Title\ntext'), '<h3>Title</h3><p>text</p>');
  assert.equal(render('- a\n- b'), '<ul><li>a</li><li>b</li></ul>');
  assert.equal(render('1. one\n2. two'), '<ol><li>one</li><li>two</li></ol>');
  assert.equal(render('> quote'), '<blockquote><p>quote</p></blockquote>');
  assert.equal(render('a\n\n---\n\nb'), '<p>a</p><hr><p>b</p>');
  assert.equal(
    render('| a | b |\n|---|---|\n| 1 | 2 |'),
    '<table><thead><tr><th>a</th><th>b</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table>',
  );
  assert.equal(render('line one\nline two'), '<p>line one<br>line two</p>');
});

void test('code blocks', () => {
  // code blocks: their text, a closed one and one still being written
  const codes: string[] = [];
  const html = render(
    'Here:\n```suraes\nfun add(a: Int, b: Int) -> Int = a + b\n```\nand\n```py\nprint(1)',
    codes,
  );
  assert.deepEqual(codes, [
    'fun add(a: Int, b: Int) -> Int = a + b',
    'print(1)',
  ]);
  assert.ok(
    html.includes('<div class="code" data-index="0" data-lang="suraes">'),
  );
  assert.ok(
    html.includes('<div class="code open" data-index="1" data-lang="py">'),
  );
  assert.ok(
    html.includes(
      '<span class="tok-k">fun</span> add(a: <span class="tok-t">Int</span>',
    ),
  );
});

void test('highlighting escapes and colors comments, strings, and numbers', () => {
  // highlighting escapes and colors comments, strings, and numbers
  assert.equal(
    highlight('let s = "<a>" // 1', 'suraes'),
    '<span class="tok-k">let</span> s = <span class="tok-s">&quot;&lt;a&gt;&quot;</span> <span class="tok-c">// 1</span>',
  );
  assert.equal(
    highlight('x = 42 # n', 'python'),
    'x = <span class="tok-n">42</span> <span class="tok-c"># n</span>',
  );
});
