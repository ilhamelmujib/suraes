# Coding conventions

This page describes the standard style for suraes code, modeled on Kotlin and Swift. The
compiler, runtime, standard library, and examples in this repository follow it, and new
code should too. Layout is enforced by `suraes fmt`, and `suraes fmt --migrate` rewrites
code written in the older syntax.

Each rule says where it comes from: **[K]** the Kotlin coding conventions, **[S]** the
Swift API Design Guidelines or the Swift book, **[R]** Rust, **[s]** suraes's own choice.

## Source organization

- **One module per file.** `geometry.sur` is the module `geometry`; file names follow
  the module naming rule below. **[s]**
- **Projects** keep sources in `src/` (`src/main.sur` for programs, `src/lib.sur` for
  libraries) and tests in `tests/`. `suraes new` creates this layout. **[s]**
- **File structure,** top to bottom: module doc comment (`//!`, see
  [Doc comments](doc-comments.md)), imports (standard library, then packages, then local
  modules), constants, types, their extensions, functions (public ones before the private
  helpers they use). A module that grows past roughly 1,000 lines is usually doing more
  than one job; split it. **[s]**
- **One extension per trait.** Implement each trait in its own `extension Type: Trait`
  block next to the type, so a reader finds a conformance by its name. Group the type's
  other helpers in a plain `extension Type` block. **[S]**

```
struct Robot {
    model: Int
}

extension Robot: Describable {
    fn describe() -> String = "robot model {model}"
}
```

## Naming

Names follow Kotlin and Swift, which agree on the basics: "Names of types and protocols
are `UpperCamelCase`. Everything else is `lowerCamelCase`" **[S]**, and functions,
properties, and local variables "start with a lowercase letter and use camel case without
underscores" **[K]**.

| Kind | Style | Example |
|---|---|---|
| Types, traits, built-in types | `UpperCamelCase` | `struct DeclarationProcessor`, `trait Describable`, `Int`, `String` |
| Functions, methods, properties, variables, parameters, fields | `lowerCamelCase` | `fn trainStep`, `learningRate`, `xs.isEmpty` |
| Enum cases | `lowerCamelCase` | `.circle`, `.notFound(key)`, like the built-in `some`, `none`, `ok`, `err`; a keyword may be a case name (`Tok.if`) |
| `const` | `SCREAMING_SNAKE_CASE` | `const MAX_EPOCHS = 100` |
| `static var` | `lowerCamelCase` | `static var requestCount = 0` |
| Modules and files | lowercase, words joined or `lowerCamelCase` | `std.json`, `dataLoader.sur` |
| Type parameters, tensor dimensions | short `UpperCamelCase` | `T`, `K`, `V`, `B`, `Seq` |
| Tests (`@test`) | `lowerCamelCase` sentence | `fn parsesNegativeNumbers()` |

Where Kotlin and Swift disagree, suraes picks one:

- **Enum cases: Swift's `lowerCamelCase`** (`.circle`). Swift implies it ("everything
  else"), and it matches suraes's built-in cases `some`, `none`, `ok`, `err`. Kotlin
  allows `RED` or `Red`.
- **Constants: Kotlin's `SCREAMING_SNAKE_CASE`** for `const`, so a compile-time constant
  stands out ("all uppercase, underscore-separated" **[K]**). Swift writes constants in
  `lowerCamelCase`. Mutable globals (`static var`) are `lowerCamelCase` in both.
- **Acronyms: Kotlin's rule,** because it is mechanical: "For two-letter acronyms, use
  uppercase for both letters" (`IOStream`, `ioError`); "for acronyms longer than two
  letters, capitalize only the first letter" (`XmlFormatter`, `HttpClient`, `parseUrl`)
  **[K]**. Swift up-cases common acronyms (`URLSession`, `isRepresentableAsASCII`).
- **Modules and files:** lowercase like Kotlin packages ("always lowercase and do not use
  underscores" **[K]**), because a module name is used in code (`json.parse(…)`). Kotlin
  names files after their class; in suraes a file *is* its module.
  Numbered example programs, which are run but never imported, are named like the
  pages that teach them: `examples/04-control-flow.sur`.
- No underscores anywhere, except in `SCREAMING_SNAKE_CASE` constants and the `_` prefix
  that marks a variable as intentionally unused.

### Choosing names

- **Clarity at the point of use.** "Every word in a name should convey salient
  information at the use site": `remove(x)`, not `removeElement(x)` **[S]**.
- **Name by role, not by type:** `greeting`, not `string` **[S]**.
- **Types are nouns** (`PersonReader`), **functions are verbs** (`close`, `readPersons`)
  **[K]**. Avoid meaningless words such as `Manager`, `Wrapper`, `Util` **[K]**.
- **Booleans read as assertions:** `isEmpty`, `hasKey`, `canRetry`,
  `line1.intersects(line2)` **[S]**.
- **Mutating vs. new value:** an imperative verb changes the value in place, the past
  participle returns a new one: `sort()` / `sorted()`, `reverse()` / `reversed()`
  **[S][K]**. With an object, add "ing": `stripNewlines()` / `strippingNewlines()`. For a
  noun, the mutating form gets "form": `union(y)` / `formUnion(y)` **[S]**.
- **Traits:** a trait that says what something *is* is a noun (`Collection`); a trait
  for a capability ends in `-able`, `-ible`, or `-ing` (`Describable`,
  `ProgressReporting`) **[S]**.
- **Conversions:** `toX` makes a new value (`toString`, `toList`), `asX` is a view of the
  same value that may be `none` (`asInt`) **[K]**, and `parseX` reads text and can fail.
- **Factories:** a static function says what it builds (`Vec2.fromPolar(r, angle)`)
  instead of being another constructor with the type's name **[K]**; a method that
  creates a helper object starts with `make` (`makeIterator()`) **[S]**.
- **Avoid abbreviations,** except terms of art (`sin`, `min`, `max`) **[S]**.
- **The standard library follows these rules too:** `xs.count` (a property; Swift's name,
  instead of the abbreviation `len()`), `xs.isEmpty`, `s.toString()`, `m.containsKey(k)`,
  `xs.sortedByKey { … }`. `suraes fmt --migrate` renames the older snake_case calls.
- **Arguments:** name boolean and unclear arguments at the call site
  (`save(path, overwrite=true)`), and put parameters with defaults last **[S][K]**.

## Types

- Use the built-in names: `Int` (64-bit), `Double`, `Float` (32-bit), `Bool`, `String`,
  `Char`, and the sized types `Int8`…`Int64`, `UInt8`…`UInt64`, `Float16`, `BFloat16`. **[S]**
- Collections use brackets: `[Int]`, `[String: Int]`; an empty map is `[:]`. **[S]**
- Generic arguments use square brackets: `Result[Config, Error]`, `Stack[Int]()`. **[s]**
  (Angle brackets need parser guesswork; Go chose `[ ]` for the same reason.)

## `self`

- **Leave out `self.`** inside methods. **[K][S]**
- Write `self.` only where a local or parameter has the same name as a field, typically
  when copying parameters into fields:

```
struct Particle {
    pos: Vec2
    mass: Double

    mut fn scale(mass: Double) {
        self.mass = mass       // the parameter hides the field
        pos.scale(2.0)         // no `self.` needed
    }
}
```

## Properties or methods

Use a **computed property** when the value **[K][S]**:

- is cheap to compute (constant time, or cached),
- cannot fail (no `Result`, no `?` inside),
- does not change anything, and
- gives the same result while the value is unchanged.

Otherwise write a method. If a property is not constant time, say so in its doc comment. **[S]**

```
struct Rect {
    w: Double
    h: Double

    var area: Double { w * h }                  // property: cheap, cannot fail
    fn scaled(k: Double) -> Rect = Rect(w * k, h * k)   // method: takes an argument
}
```

## Lambdas

- **When the last argument is a function, write the lambda after the call:**
  `xs.map { it * 2 }`, `items.sortedByKey { it.name }`. **[K][S]**
- **`it` only in short lambdas** that fit on one line and are not nested. Name the
  parameter in multi-line lambdas and whenever one lambda is inside another. **[K]**

```
let names = users.filter { it.active }.map { it.name }      // short: `it`

let report = teams.map { team ->                             // nested: names
    team.members.filter { member -> member.score > team.average }.count
}
```

- A lambda is an expression: its value is its last expression; don't use `return`
  inside it. **[K]**
- Don't put a trailing lambda directly in an `if` or `while` condition; wrap the call in
  parentheses: `if (xs.any { it < 0 }) { … }`. **[S]**

## Optionals and early exit

- **Check preconditions at the top with `let … else`,** so the main path is not nested.
  The `else` block must leave (`return`, `break`, `continue`, or `panic`). **[R][S]**

```
fn greet(users: [User], id: Int) -> String {
    let user = find(users, id) else { return "unknown user" }
    let email = user.email else { return "hello {user.name}" }
    "hello {user.name} <{email}>"
}
```

- Use `if let x { … }` when the value is only needed inside the branch. **[S]**
- Use `??` for a default value and `?.` for a chain that may stop at `none`.
- Don't nest more than two `if let`; turn the outer ones into `let … else`.

## Branching

- **`match` without a subject** replaces an `if`/`else if` chain of three or more
  branches. **[K]**

```
let label = match {
    score >= 90 => "excellent"
    score >= 70 => "good"
    else => "keep going"
}
```

- `match` on a value must cover every case; prefer listing the cases over `_` so the
  compiler reports new ones. **[S][K]**

## Ranges

- `0..<n` counts from 0 up to, but not including, `n`; `1..=n` includes `n`. Write the
  end you mean. **[K][S]**

## Errors

- Return `Result[T, E]` for failures the caller can handle and propagate them with `?`;
  the `?` marks every place where a function can stop early. **[s]**
- Use `T?` when absence is normal; panic only for bugs. **[s]**
- Error messages are lowercase, have no trailing period, and quote code with backticks.
  **[s]**

## Extensions

- Extend your own types freely; keep extensions of types from other modules small and
  `pub` only when they are part of your API. **[K]**
- A trait extension (`extension Describable { fn shout() … }`) adds a method to every type
  that implements the trait. A type may not declare a method with the same name; the
  compiler reports it. **[s]** (In Swift such a method silently does different things
  depending on the variable's type.)

## Values and ownership

- Prefer `let` over `var`. Use `var` only for values that change. **[K][S]**
- Parameters are borrowed by default. Use `take` only when the function keeps the value
  (stores it or returns it), and `inout` only when the caller must see the change. **[s]**
- Assigning or passing a list, map, or set from a variable copies it (see
  [Memory](reference/04-memory.md)). Don't add explicit `.clone()` calls for this. **[s]**
- Use `arena { … }` for many short-lived allocations in a hot loop; only values that
  leave the block are copied out. **[s]**

## Functions

- Use an expression body for one-expression functions:
  `fn area(r: Double) -> Double = math.PI * r * r`. **[K]**
- Keep functions short and give them a single purpose. Split long functions into named
  helpers instead of adding section comments.

## Concurrency

- Start threads with `spawn` inside a `scope` block so that they finish before the block
  ends. Use `par for` for data-parallel loops.
- Share mutable state through `Mutex` and `Channel`; the compiler rejects data races.

## Unsafe code and interop

- Keep `unsafe` blocks small and explain in a comment why the code is sound.
- Wrap C and Python calls in a safe suraes function at the module boundary. C and Python
  names keep their own spelling (`np.array_equal`, `c.strlen`).

## Formatting

Run `suraes fmt` before committing; `suraes fmt --check` fails if any file needs
formatting. The formatter has no options. It enforces 4-space indentation (no tabs), no
trailing whitespace, no more than one blank line in a row, and a single trailing
newline. It keeps your line breaks, so also follow these rules by hand:

- one space around binary operators and after commas and `:` in types;
- braces on the same line as the declaration or statement;
- no semicolons;
- lines under about 100 columns; break long argument lists after a comma, with the
  continuation indented one level.

## Comments

- Write comments in English, as full sentences that start with a capital letter and end
  with a period.
- Use `//` with one space after the slashes. Put the comment on its own line above the
  code it explains; a short trailing comment is fine for a line-specific remark.
- Explain *why*, not *what*. Don't restate the code.
- Use `///` doc comments for every public declaration and for non-obvious private ones.
  See [Doc comments](doc-comments.md).
- Mark known gaps with `// TODO: …` and an explanation, not just the marker.

## Tests

- Put unit tests next to the code they test or in `tests/`, as `@test` functions with no
  parameters that return `()` or `Result[(), Error]`.
- Name tests after the behavior they check: `parsesNegativeNumbers`, not `test1`.
- Use `assertEq(actual, expected)` so failures print both values.
