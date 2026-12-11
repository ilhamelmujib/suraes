// Tokenizes suraes code with the extension's grammar, using the same
// TextMate engine as VS Code, and checks the scopes of selected tokens.
//
//     npm test

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import vsctm from 'vscode-textmate';
import oniguruma from 'vscode-oniguruma';

const require = createRequire(import.meta.url);
const root = new URL('..', import.meta.url);
await oniguruma.loadWASM(readFileSync(require.resolve('vscode-oniguruma/release/onig.wasm')).buffer);

const registry = new vsctm.Registry({
  onigLib: Promise.resolve({
    createOnigScanner: (p) => new oniguruma.OnigScanner(p),
    createOnigString: (s) => new oniguruma.OnigString(s),
  }),
  loadGrammar: async (scope) => {
    const files = { 'source.suraes': 'suraes.tmLanguage.json', 'markdown.suraes.codeblock': 'markdown-codeblock.tmLanguage.json' };
    if (!files[scope]) return null;
    return vsctm.parseRawGrammar(readFileSync(new URL(`syntaxes/${files[scope]}`, root), 'utf8'), files[scope]);
  },
});
const grammar = await registry.loadGrammar('source.suraes');

/** Returns `[text, innermost scope, all scopes]` for every token of `code`. */
function tokenize(code) {
  const out = [];
  let state = vsctm.INITIAL;
  for (const line of code.split('\n')) {
    const r = grammar.tokenizeLine(line, state);
    for (const t of r.tokens) {
      out.push([line.slice(t.startIndex, t.endIndex), t.scopes[t.scopes.length - 1], t.scopes]);
    }
    state = r.ruleStack;
  }
  return out;
}

/** Asserts that the first token with text `text` (after `skip` others) has scope `scope`. */
function expectScope(tokens, text, scope, skip = 0) {
  const found = tokens.filter((t) => t[0] === text);
  assert.ok(found.length > skip, `no token \`${text}\``);
  assert.equal(found[skip][1], scope, `scope of \`${text}\``);
}

const code = `//! Module docs.
import std.ai.*

/// A layer: \`x @ w + b\`.
@test
public fun linear[B: dim](x: Float[B, 4], w: Float[4, 2]) -> Float[B, 2] {
    let n = 0x1F + 1_000 + 2.5e-3
    var name: String? = nil
    /* nested /* block */ comment */
    if !ok && n >= 2 {
        print("loss = {loss:.4}, {{braces}}, \\n {f("x")}")
    }
    let c = '\\u{1F600}'
    let p = r"C:\\path\\{raw}"
    return x @ w
}
struct Point {
    x: Double
}
const MAX_LEN = 10
`;
const t = tokenize(code);
if (process.env.DUMP) for (const x of t) console.log(JSON.stringify(x[0]), x[1]);
expectScope(t, ' Module docs.', 'comment.line.documentation.suraes');
expectScope(t, 'import', 'keyword.other.suraes');
expectScope(t, '@', 'punctuation.definition.attribute.suraes');
expectScope(t, 'test', 'entity.name.function.decorator.suraes');
expectScope(t, 'public', 'storage.modifier.suraes');
expectScope(t, 'fun', 'storage.type.function.suraes');
expectScope(t, 'linear', 'entity.name.function.suraes');
expectScope(t, 'dim', 'support.type.primitive.suraes');
expectScope(t, 'Float', 'support.type.primitive.suraes');
expectScope(t, '->', 'keyword.operator.arrow.suraes');
expectScope(t, 'let', 'keyword.other.suraes');
expectScope(t, '0x1F', 'constant.numeric.hex.suraes');
expectScope(t, '1_000', 'constant.numeric.integer.suraes');
expectScope(t, '2.5e-3', 'constant.numeric.float.suraes');
expectScope(t, 'nil', 'constant.language.suraes');
expectScope(t, '?', 'keyword.operator.optional.suraes');
expectScope(t, ' comment ', 'comment.block.suraes');
expectScope(t, 'if', 'keyword.control.suraes');
expectScope(t, '&&', 'keyword.operator.logical.suraes');
expectScope(t, '>=', 'keyword.operator.comparison.suraes');
expectScope(t, 'print', 'entity.name.function.call.suraes');
expectScope(t, 'loss', 'meta.embedded.line.suraes');
expectScope(t, ':.4', 'storage.modifier.format.suraes');
expectScope(t, '{{', 'constant.character.escape.brace.suraes');
expectScope(t, '\\n', 'constant.character.escape.suraes');
assert.ok(t.find((x) => x[0] === 'x' && x[1] === 'string.quoted.double.suraes' && x[2].includes('meta.interpolation.suraes')), 'string inside interpolation');
expectScope(t, "'\\u{1F600}'", 'string.quoted.single.suraes');
expectScope(t, 'C:\\path\\{raw}', 'string.quoted.double.raw.suraes');
expectScope(t, '@', 'keyword.operator.arithmetic.suraes', 1);
expectScope(t, 'return', 'keyword.control.suraes');
expectScope(t, 'Point', 'entity.name.type.suraes');
expectScope(t, 'MAX_LEN', 'constant.other.caps.suraes');

// every .sur file of the repository tokenizes without leaking strings or comments
// past the end of the file
const { execFileSync } = await import('node:child_process');
const repo = new URL('../../..', import.meta.url).pathname;
const files = execFileSync('git', ['ls-files', '*.sur'], { cwd: repo, encoding: 'utf8' }).trim().split('\n');
for (const f of files) {
  let state = vsctm.INITIAL;
  for (const line of readFileSync(repo + f, 'utf8').split('\n')) state = grammar.tokenizeLine(line, state).ruleStack;
  assert.equal(state.depth, 1, `${f}: a string or comment is not closed at the end of the file`);
}

console.log(`ok (${files.length} files)`);
