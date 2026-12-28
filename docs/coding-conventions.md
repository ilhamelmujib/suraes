# Coding conventions

This page describes the standard style for Suraes code. The compiler, the runtime, the
standard library, and the examples in this repository follow it, and new code should too.
`suraes fmt` enforces the layout, and `suraes fmt --migrate` rewrites code written in the
older syntax.

## What the style is for

Suraes code is read far more often than it is written, and often by someone who did not
write it: a reviewer, a teammate a year later, or a language model that has seen little
Suraes. The conventions serve that reader, in this order:

1. **Nothing happens out of sight.** A reader should find every early exit, every change
   to a caller's variable, and every transfer of ownership on the line where it happens:
   `?`, `&x`, `take`, `mutating`. Don't hide them behind helpers that look harmless.
2. **One spelling for one idea.** The standard library uses one word for one concept
   (`count`, never `size` or `length`), and the formatter has no options. Code from two
   projects should look as if one person wrote it.
3. **Plain words before short words.** A name is a full English word that says what the
   value is for. Brevity comes after clarity.
4. **Shallow code.** Deal with the unusual cases first and leave; the main path stays at
   the left margin.

Where a rule below seems to conflict with these four, follow the four.

Many of the rules are not inventions of Suraes. They were worked out by the style guides of
other languages, which are named in [Prior art](#prior-art) at the end of this page.

## Source organization

- **One module per file.** `geometry.sur` is the module `geometry`. File names follow the
  naming rule for modules below.
- **Projects** keep sources in `src/` (`src/main.sur` for a program, `src/lib.sur` for a
  library) and tests in `tests/`. `suraes new` creates this layout.
  [Project layout](project-layout.md) says how to arrange what is inside `src/`.
- **Order inside a file:** the module doc comment (`//!`, see
  [Doc comments](doc-comments.md)); imports, with the standard library first, then
  packages, then the project's own modules; constants; types; their extensions; functions,
  each public function before the private helpers it calls. A module that has grown past
  about 1,000 lines usually holds more than one subject and should be split.
- **One extension per protocol.** Put each protocol a type implements in its own
  `extension Type: Protocol` block, next to the type, so that a search for the protocol's
  name finds the implementation. Other helpers of the type go in a plain `extension Type`
  block.

```suraes
struct Overdraft {
    account: String
    cents: Int
}

extension Overdraft: Error {
    fun message() -> String = "account `{account}` is short by {cents} cents"
}
```

## Naming

Types and protocols are written in `UpperCamelCase`. Nearly everything else is
`lowerCamelCase`.

| Kind | Style | Example |
|---|---|---|
| Types, protocols, built-in types | `UpperCamelCase` | `struct TokenStream`, `protocol Comparable`, `Int`, `String` |
| Functions, methods, properties, variables, parameters, fields | `lowerCamelCase` | `fun trainStep`, `learningRate`, `xs.isEmpty` |
| Enum cases | `lowerCamelCase` | `.circle`, `.notFound(key)` |
| `const` | `SCREAMING_SNAKE_CASE` | `const MAX_EPOCHS = 100` |
| `static var`, `static let` | `lowerCamelCase` | `static var requestCount = 0`, `static let registry: Registry = …` |
| Modules and files | lowercase, words joined or `lowerCamelCase` | `std.json`, `dataLoader.sur` |
| Type parameters, tensor dimensions | short `UpperCamelCase` | `T`, `K`, `V`, `B`, `Seq` |
| Tests (`@test`) | a `lowerCamelCase` sentence | `fun parsesNegativeNumbers()` |

- **Enum cases** are lowercase because the cases that the language itself provides are:
  `some`, `nil`, `ok`, `err`. A case may be named by a keyword (`Tok.if`).
- **Constants.** Only a `const`, which the compiler evaluates, is written in capitals, so
  a value that can never change is visible as one wherever it is used. A `static var` or
  `static let` is an ordinary variable with a longer life and is named like one.
- **Acronyms** follow a rule that needs no judgment: an acronym of two letters keeps both
  in the same case (`DBPool`, `dbPool`), and a longer one is treated as a word (`Url`,
  `Uuid`, `HttpClient`, `hmacSha256`).
- **Modules and files** are lowercase, because a module's name appears in code as a
  prefix: `json.parse(…)`. The numbered example programs are run but never imported, so
  they are named like the tutorial pages that teach them: `examples/04-control-flow.sur`.
- **Underscores** appear in three places only: `SCREAMING_SNAKE_CASE` constants, the `_`
  prefix of a variable that is unused on purpose, and names that belong to something else
  (C and Python functions, the methods made by `@derive` such as `parse_args`, and
  `std.unsafe`; see the [standard library reference](reference/08-stdlib.md)).

### Choosing names

- **A name is read where it is used, not where it is declared.** Leave out any word that
  the call already makes clear: `queue.push(job)`, not `queue.pushJob(job)`.
- **Say what a value is for.** Its type is already known to the compiler and the editor:
  `deadline`, not `seconds` or `double`.
- **Things are nouns and actions are verbs.** A type names a thing (`TokenStream`); a
  function names what it does (`nextToken`, `flush`). A name such as `DataHelper` or
  `InfoManager` says where the code was put, not what it does; find the noun.
- **A `Bool` is a statement that is true or false:** `isEmpty`, `hasKey`, `canRetry`,
  `window.contains(point)`.
- **In place, or a new value.** The plain verb changes the value it is called on; the
  past form leaves it alone and returns a changed copy: `sort()` and `sorted()`,
  `reverse()` and `reversed()`. Where the past form reads badly because the verb takes an
  object, use the `-ing` form: `mesh.addNormals()` and `mesh.addingNormals()`.
- **Protocols.** A protocol for what a value *is* has a noun for a name (`Iterator`,
  `Error`). A protocol for what a value *can do* ends in `-able`, `-ible`, or `-ing`
  (`Comparable`, `Sendable`, `Logging`).
- **Conversions say what they cost and how they can go wrong.**
  - `asX` gives the same data seen as another type. It copies nothing, so it is safe in
    a loop, and it answers `nil` when the value is not an `X`: `value.asInt()`,
    `value.asList()`.
  - `toX` makes a new value and does work in proportion to its size: `toString()`,
    `toList()`, `toBytes()`. It always succeeds.
  - `parseX` reads text and returns a `Result` or an optional: `parseInt()`.
  - `tryX` is the variant of `x` that reports failure instead of panicking or waiting:
    `trySend()`.

  There is no prefix for a conversion that uses up its argument. A function that keeps a
  value says so in its signature with `take`.
- **Functions that build a value.** A static function is named for where the value comes
  from, not after the type: `Color.fromHex("#9fbab4")`, `Uuid.fromBytes(b)`. A method that
  creates a separate object to work with starts with `make`: `table.makeCursor()`.
- **Write words out.** Abbreviate only what is a term in its own right: `sin`, `min`,
  `max`, `url`.
- **The standard library is the vocabulary.** Before naming a method, look at how the
  library names the same idea, and use that word: `count` (a property), `isEmpty`,
  `contains`, `containsKey`, `sortedBy { … }`, `toString()`. `suraes fmt --migrate`
  renames the older calls.
- **Arguments.** Give an argument its name at the call when it is a `Bool` or when its
  meaning is not obvious from the value: `save(path, overwrite: true)`. Parameters that
  have a default come last.

## Types

- Use the built-in names: `Int` (always 64 bits), `Double`, `Float` (always 32 bits),
  `Bool`, `String`, `Char`, and the sized types `Int8`…`Int64`, `UInt8`…`UInt64`,
  `Float16`, `BFloat16`.
- Lists and maps are written with brackets: `[Int]`, `[String: Int]`. The empty map is
  `[:]`.
- Type arguments go in square brackets too: `Result[Config, Error]`, `Stack[Int]()`. With
  angle brackets the parser would have to guess whether `<` starts a type or compares two
  values.

## `self`

- **Leave `self.` out** in methods.
- Write it only where a parameter or local variable has the name of a field, which is
  common when a method stores its arguments:

```suraes
struct Timer {
    seconds: Double
    label: String

    mutating fun reset(seconds: Double) {
        self.seconds = seconds     // the parameter hides the field
        label = "reset"            // no `self.` needed
    }
}
```

## Properties or methods

A reader assumes that `x.name` costs nothing and can be read twice with the same answer.
Write a **computed property** only when that is true, that is, when the value:

- is cheap: constant time, or computed once and kept;
- always exists: no `Result`, and no `?` inside;
- is only read: computing it changes nothing; and
- stays the same for as long as the value it belongs to does.

Anything else is a method. If a property is not constant time, its doc comment says so.

```suraes
struct Temperature {
    celsius: Double

    var fahrenheit: Double { celsius * 9.0 / 5.0 + 32.0 }      // cheap, cannot fail

    fun rounded(step: Double) -> Temperature =                 // takes an argument
        Temperature(celsius: (celsius / step).round() * step)
}
```

## Lambdas

- **A function that is the last argument is written after the call:**
  `xs.map { it * 2 }`, `items.sortedBy { it.name }`.
- **`it` is for one-line lambdas that stand alone.** Once a lambda takes more than one
  line, or sits inside another lambda, name its parameter, because the reader can no
  longer see at a glance what `it` is.

```suraes
let names = users.filter { it.active }.map { it.name }       // one line each: `it`

let report = teams.map { team ->                              // nested: named
    team.members.filter { member -> member.score > team.average }.count
}
```

- A lambda's value is its last expression. Don't write `return` in it.
- A lambda directly after a call in the condition of an `if` or `while` would be read as
  the statement's block. Put the call in parentheses: `if (xs.any { it < 0 }) { … }`.

## Optionals and early exit

- **Handle what is missing first, with `let … else`,** and keep the main path unindented.
  The `else` block must leave: `return`, `break`, `continue`, or `panic`.

```suraes
fun shippingLabel(orders: [Order], id: Int) -> String {
    let order = find(orders, id) else { return "no such order" }
    let address = order.address else { return "{order.customer}: no address" }
    "{order.customer}, {address}"
}
```

- Of a `Result` it takes the value too, and `else { e -> … }` names the error:
  `let text = fs.readText(path) else { e -> return e.message() }`. Use `?` where the error
  is only passed on.
- `if let x { … }` is for a value that is needed only inside the block.
- `??` gives a default, and `?.` continues a chain only while there is a value.
- Two nested `if let` are the limit. Turn the outer ones into `let … else`.

## Branching

- **`when` without a subject** replaces a chain of `if` and `else if` with three or more
  branches.

```suraes
let tier = when {
    orders >= 100 -> "wholesale"
    orders >= 10 -> "regular"
    else -> "new"
}
```

- A `when` on a value must cover every case. List the cases instead of writing `else`, so
  that the compiler points at this `when` on the day a case is added.

## Ranges

- `0..<n` stops before `n`, and `1..=n` includes `n`. Both ends are written out, so no
  one has to remember which a bare `..` would mean.

## Errors

- A failure that the caller can do something about is a `Result[T, E]`, passed on with
  `?`. Each `?` marks a place where the function may return early.
- `T?` is for a value that may simply not be there. A panic is for a bug.
- An error message starts with a lowercase letter, has no period at the end, and puts
  code in backticks, so that it reads well after a file name and a colon.

## Extensions

- Extend your own types freely. Keep extensions of another module's types small, and make
  them `public` only when they are part of what your module offers.
- A protocol extension (`extension Describable { fun shout() … }`) gives a method to
  every type that implements the protocol. A type may not declare a method of the same
  name: the compiler reports it, so that a call never means two things depending on the
  type the variable was declared with.

## Values and ownership

- Declare with `let`. Use `var` for what really changes.
- A parameter is borrowed unless it says otherwise. Write `take` only when the function
  keeps the value (it stores it or returns it), and `inout` only when the caller must see
  the change.
- Assigning a list, map, or set, or passing one, gives the receiver its own value (see
  [Memory](reference/04-memory.md)); the buffer is copied only if one side changes it.
  Don't add `.clone()` calls for this.
- In a hot loop that makes many short-lived values, wrap the work in `arena { … }`. Only
  values that leave the block are copied out.

## Functions

- A function that is one expression is written as one:
  `fun area(r: Double) -> Double = math.PI * r * r`.
- A function does one thing and is short enough to read without scrolling. When a
  function needs comments to mark its sections, the sections are functions; give them
  names.

## Concurrency

- Start tasks with `spawn` inside a `scope` block, which ends only when they have
  finished. Use `par for` for a loop whose iterations do not depend on each other.
- Share state that changes through a `Mutex` or a `Channel`. The compiler rejects a data
  race.

## Unsafe code and interop

- An `unsafe` block is as small as it can be, with a comment that says why the code is
  sound.
- Wrap calls to C and Python in a safe Suraes function at the edge of the module. Their
  names stay as they are in C and Python (`np.array_equal`, `c.strlen`).

## Formatting

Run `suraes fmt` before you commit. `suraes fmt --check` fails if a file needs
formatting. The formatter has no options, so there is nothing to configure and nothing to
argue about. It sets indentation to 4 spaces (no tabs), removes trailing spaces, allows at
most one blank line in a row, and ends the file with one newline. It keeps your line
breaks, so these rules are yours to follow:

- one space on each side of a binary operator, and one after a comma and after the `:` of
  a type;
- the opening brace on the line of the declaration or statement;
- no semicolons;
- lines of at most about 100 columns; break a long argument list after a comma and indent
  the rest by one level. `suraes fmt --wrap` does this for you: it breaks the lines that
  are wider, and `suraes fmt` accepts what it wrote.

## Comments

- Comments are in English and are full sentences: a capital letter at the start and a
  period at the end.
- Write `//` and one space. A comment goes on its own line above the code it is about; a
  short remark about one line may follow that line.
- A comment gives the reason. The code already says what it does.
- Every public declaration has a `///` doc comment, and so does a private one that is
  not obvious. See [Doc comments](doc-comments.md).
- A known gap is marked `// TODO: …` with an explanation of what is missing.

## Tests

- Unit tests are `@test` functions without parameters that return `()` or
  `Result[(), Error]`. They live next to the code they test, or in `tests/`.
- A test's name says what must be true: `parsesNegativeNumbers`, not `test1`.
- Compare with `assertEq(actual, expected)`, which prints both values when they differ.

## Prior art

Good naming and layout rules have been written before, and Suraes uses them where they
fit. These are the guides this page owes the most to, with the rules that came from each.
If you know one of them, you know most of this page already.

- [Swift API Design Guidelines](https://www.swift.org/documentation/api-design-guidelines/):
  judging a name where it is used, naming a value by its role, `Bool` names that read as
  statements, the verb and past-form pair for methods that change a value or return a new
  one, the `-able` and `-ing` protocol names, and `make` for methods that create an
  object.
- [Kotlin coding conventions](https://kotlinlang.org/docs/coding-conventions.html): when
  to write a property instead of a function, when `it` is clear enough, a lambda after
  the call, expression bodies, factory functions with a name of their own, the acronym
  rule, the warning against names such as `Manager`, and describing parameters in
  sentences instead of tags.
- [Rust API Guidelines](https://rust-lang.github.io/api-guidelines/) and the Rust
  compiler's diagnostics: `///` and `//!` doc comments in Markdown, `Result` with `?`,
  capitals for constants, the form of error messages, and conversion names that tell a
  free view (`as`) from a new value (`to`).
- [Effective Go](https://go.dev/doc/effective_go) and `gofmt`: a formatter without
  options, and one tool for the whole workflow.

The rules about `take`, `inout`, `arena`, `scope`, and `par for`, and the four priorities
at the top, are Suraes's own. [Influences](influences.md) lists what the language itself
took from other languages.
