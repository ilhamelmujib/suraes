# tree-sitter-suraes

A [Tree-sitter](https://tree-sitter.github.io/) grammar for Suraes (files ending in `.sur`).
It parses declarations, statements, expressions, types and patterns into a real syntax tree,
so editors can use it for highlighting, folding, indentation, outlines and text objects.

The syntax follows `docs/reference/01-lexical.md` and `02-grammar.md`; the reference parser is
`compiler/parser.sur`.

## What is in here

| Path | Content |
|---|---|
| `grammar.js` | the grammar |
| `src/scanner.c` | external scanner (see below) |
| `src/parser.c`, `src/grammar.json`, `src/node-types.json` | generated, committed as Tree-sitter repositories do |
| `queries/` | `highlights.scm`, `locals.scm`, `indents.scm`, `injections.scm`, `brackets.scm`, `tags.scm` (common capture names for Neovim, Helix and Emacs) |
| `test/corpus/` | parse tests |
| `test/highlight/` | highlight assertions |

The scanner is needed because the language is newline sensitive:

- a newline ends a statement, except before a line that starts with `.`, `?.`, `??`, `&&` or `||`, or with `else`;
- a line that starts with `.` after a `when` arm is a new arm, not a continuation;
- `{` is a lambda, a block after a condition, or a block after `->`; in the head of `if`, `while`,
  `for` and `when` the scanner looks one line further, as the compiler does;
- block comments nest;
- the text of a string stops at `{expr}` holes.

## Build and test

```sh
npm install          # installs the tree-sitter CLI
npx tree-sitter generate
npx tree-sitter test
npx tree-sitter parse path/to/file.sur
```

`generate` rewrites `src/parser.c`; commit the result.

## Known limits

- The older spellings (`type X =`, `match x {`, `trait`, `pub`, `mut`, `fn`, `and`/`or`/`not`, `none`,
  `=>` arms) are not parsed. They are only used by migration tests and by two files in `std/`.
- A field named `internal` works, but other contextual words are reserved only where the grammar
  expects them.
- Generic arguments and index expressions share one neutral subscript node, as in the compiler;
  function types inside `x[...]` in expression position are not parsed.
- `{ x: () -> Int -> body }` is read by trying both readings of the parameter type.

## Using it

Zed: see `../zed`. Neovim, Helix and Emacs can load the grammar from this directory and use the
files in `queries/`.
