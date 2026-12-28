# 01 — Lexical Structure

## 1.1 Source files

- Extension: **`.sur`**. Encoding: **UTF-8** (without BOM).
- One file = one module (see [06](06-modules-tooling.md)).

## 1.2 Whitespace and newlines

- Spaces, tabs, and `\r` are ignored, except as token separators.
- **A newline ends a statement.** A semicolon `;` may separate several statements on one line, but is not required (the formatter splits them).
- A newline does **not** end a statement (the statement continues on the next line) when:
  1. it occurs inside an unclosed `( … )` or `[ … ]`;
  2. the last token on the line is a binary operator, `,`, `=`, `->`, or `.`;
  3. the next line begins with `.`, `?.`, or `??` (for method chains), or with `&&` or `||`. Two **exceptions**, where a line that begins with `.name` is a line of its own: a new arm of a `when` (`.circle(r) ->`), and the line after a `let` or `var` when it is no further in than that (a `let` gives no value, so the block goes on with its own: `.found(m)` after `let m = …`). Newline handling is therefore performed by the context-aware parser, not by the lexer alone. After any other statement, write the type (`Tree.leaf`, not `.leaf`) or `return .leaf`:

```suraes
let result = data
    .filter { it > 0 }
    .map { it * 2 }
    .sum()
```

> Inside `{ … }`, newlines still separate statements, because curly braces delimit a block.

## 1.3 Comments

| Form | Meaning |
|---|---|
| `// …` | Line comment |
| `/* … */` | Block comment, **may be nested** |
| `/// …` | Documentation for the item that follows (Markdown) |
| `//! …` | Documentation for the enclosing module/file |

## 1.4 Identifiers

- An identifier starts with a Unicode letter (XID_Start) or `_`, followed by letters, digits, or `_` (XID_Continue).
- Naming conventions (not checked by the compiler; see [the coding conventions](../coding-conventions.md)):

| Kind | Style | Example |
|---|---|---|
| Variables, functions, methods, properties, modules | `lowerCamelCase` | `learningRate`, `fun trainStep`, `std.json` |
| Enum cases | `lowerCamelCase` | `.circle`, `.notFound(key)` |
| Types and protocols | `UpperCamelCase` | `struct Model`, `protocol Describable` |
| Constants | `SCREAMING_SNAKE_CASE` | `const MAX_EPOCHS` |
| Tensor dimensions | Short `UpperCamelCase` | `B`, `Seq`, `Hidden` |

- `_` on its own is the "ignore" pattern, not an identifier.

## 1.5 Keywords

**Reserved keywords** (cannot be used as names):

```
arena      as         break      class      const      continue   defer
do         else       enum       extension  false      for        fun
if         import     in         inout      let        loop       mutating
par        protocol   public     return     scope      select     Self
self       spawn      static     struct     take       true       typealias
unsafe     var        when       where      while
```

**Contextual keywords** have a special meaning only in certain positions and may be used as names elsewhere.

| Word | Special position |
|---|---|
| `dim` | Generic parameter bound: `[B: dim]` |
| `weak` | In type position: `parent: weak Node?` |
| `py`, `c` | After `import`: `import py "numpy"` |

**Reserved for future use**: `async`, `await`, `yield`, `macro`, `comptime`.

**Older spellings.** Older code wrote some keywords differently, and `suraes fmt --migrate`
rewrites them. Each still means the new word where that word can stand, and is a name
everywhere else; after `fun`, `let`, `var` and `for` it is always a name being declared:

| Word | The new word only in | A name, for example |
|---|---|---|
| `type` | `type Name =`, `type Name[T] =` (`typealias`) | `struct Event { type: String }` (a common JSON key) |
| `pub` | `pub fun`, `pub struct`, `pub let`, … and a field `pub x: T` (`public`) | `let pub = Publisher()`, `pub.publish(…)` |
| `match` | `match x {`, `match (a, b) {` with a space (`when`) | `let match = …`, `match(…)`, `for match in …` |
| `fn` | `fn name(`, the type `fn(A) -> R` (`fun`) | a parameter `fn: (Int) -> Int`, called as `fn(x)` |
| `trait` | `trait Name` (`protocol`) | `trait: String`, `let trait = …` |
| `mut` | `mut fn`, `mut fun` (`mutating`) | `let mut = 2` |
| `dyn` | `dyn Name`, a capitalized type (`any`) | `let dyn = 3` |
| `and`, `or` | after a value: `a and b`, `a or` at the end of a line (`&&`, `||`) | `Gate(and: true)`, `print(or)` |
| `not` | before an operand on its line, after no value: `not ready` (`!`) | `let not = …`, `print(not)` |
| `none` | a value or pattern with no name `none` in scope: `return none`, `none -> …` (`nil`) | `none: Int`, `Votes(none: 2)`, `let none = …` and its uses |

A value `none` is the name `none` where one is in scope, and `nil` elsewhere. `--migrate`
leaves the `none`s of a file that declares that name as they are.

**Prelude names** (not keywords, but always available): see the official list in [06 §6.1](06-modules-tooling.md#imports).

**Keywords after a dot.** After `.` (member access, module paths), a keyword may be used as a name: `iter.take(3)`, `env.var("HOME")`, `import std.unsafe`. Enum cases may also be named by keywords ([03 §3.5](03-types.md#35-enums-sum-types--adts)).

## 1.6 Literals

### Integers
```suraes
42      1_000_000      0xFF      0o755      0b1010_1010
```

### Floating-point numbers
```suraes
3.14    1e-3    2.5E+10    1_000.5
```
- Digits are required on both sides of the point: `1.0`, not `1.` or `.5`. This rule prevents ambiguity with `.method()` and `..range`.
- Literals **have no fixed type** until they are used (as in Go). `2` can become an `Int`, `Int32`, `Float`, and so on, depending on context. See [03 §3.2](03-types.md#32-untyped-literals-and-constants).

### Booleans
`true`, `false`

### Characters
`'a'`, `'\n'`, `'\u{1F600}'`. The type is `Char` (a Unicode scalar value).

### Strings
| Form | Example | Notes |
|---|---|---|
| Regular | `"Hello, {name}!"` | `{expr}` = interpolation |
| Formatted | `"{loss:.4}"`, `"{n:>8}"`, `"{x:e}"` | Format spec follows `:` |
| Literal braces | `"{{ not interpolated }}"` | `{{` → `{`, `}}` → `}` |
| Raw | `r"C:\path\{not interpolated}"` | No escapes, no interpolation |
| Multi-line | `"""…"""` | Common leading indentation is stripped automatically |

- Escapes: `\n \t \r \\ \" \' \0 \u{…}`.
- An interpolated expression may contain other strings: `"{greet("Ani")}"`.
- A value of a type with a method `toString() -> String` of its own is written with it: `"order {id}"` for a `Uuid` (`print(id)` does the same). Any other struct or enum is written as its fields, `Money(cents: 5)`, and so is one inside a list, an optional or another value.
- An `if` without an `else` writes nothing where its condition does not hold: `"{name}{if isNew { ", new" }}"`. Its branches may give any value that can be written. (With a format spec it needs an `else`.)
- A format spec starts only at a `:` at **bracket depth 0** inside `{…}`. Thus `"{xs[-3:]}"` is slicing, not formatting.
- Format spec: `[[fill]align][+][0][width][.precision][type]`.
  - Alignment: `<` left, `^` center, `>` right. Without one, numbers go right and other values left. The fill is any character, a space by default: `"{n:*>8}"`.
  - `+` writes the sign of a number that is not negative too: `"{0.25:+.2}"` is `+0.25`, `"{0:+}"` is `+0`. A NaN has none.
  - `0` before the width pads a number with zeros after its sign: `"{-7:05}"` is `-0007`.
  - Width counts characters, and a longer value is never cut.
  - Precision: digits after the point for numbers (`"{x:.2}"`), also with `e` and `%`.
  - Type: empty, `e` (exponent: `1.2345e3`, `"{x:.2e}"` is `1.23e3`), `x` (hex), `b` (binary), `%` (the number times 100 with a `%` sign, no decimals by default: `"{0.256:.1%}"` is `25.6%`).
  - An invalid spec is a compile error.

## 1.7 Operators and punctuation

| Category | Tokens |
|---|---|
| Arithmetic | `+  -  *  /  %  **  @` (`@` = matrix multiplication) |
| Comparison | `==  !=  <  <=  >  >=` |
| Logical | `&&  \|\|  !` |
| Bitwise | `&  |  ^  ~  <<  >>` |
| Assignment | `=  +=  -=  *=  /=  %=  **=  @=  &=  |=  ^=  <<=  >>=` |
| Range | `..<` (exclusive), `..=` (inclusive), `a..` (no end) |
| Optional / error | `?` (propagation), `?.` (optional chaining), `??` (default value) |
| Other | `->  :  ,  .  ;  @attr  &arg` |
| Brackets | `( ) [ ] { }` |

Notes:
- `!` is logical NOT on a `Bool`; `~` is bitwise NOT on an integer.
- `&` as a **prefix on an argument** marks an `inout` argument (see [04](04-memory.md)). As an infix operator, `&` is bitwise AND.
- `@` at the start of an item is an **attribute** (`@test`). Between two expressions, `@` is **matmul**.
