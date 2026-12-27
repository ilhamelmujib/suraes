# Influences

Suraes is not built from new parts. Most of what you write in it was worked out by other
languages first, and Suraes took those parts on purpose: a form that millions of
programmers can already read is worth more than a new one that is only different. This
page says what came from where, so that the credit is on record and so that you know
which of your habits carry over.

What Suraes adds is the combination, and a short list of things that none of these
languages has. They are at the [end of this page](#what-is-suraess-own).

A form that looks the same does not always behave the same. Where Suraes differs from the
language a form came from, the difference is noted here, and the guides for
[Swift users](https://ilhamelmujib.github.io/suraes/compare/swift.html) and
[Kotlin users](https://ilhamelmujib.github.io/suraes/compare/kotlin.html) list every one.

## Swift

- **Value types.** A `struct` is a value, and lists, maps, sets, and strings are values
  too: assigning one never lets two variables change each other. Buffers are shared until
  one side writes.
- **Reference-counted classes** with `weak` fields to break cycles.
- **`protocol` and `extension`,** with one `extension Type: Protocol` block for each
  protocol a type implements, and `any Protocol` for a value of some type that implements
  it.
- **`mutating` methods and `inout` parameters,** with `&` at the call. The rule that
  nothing else may touch the variable while an `inout` lasts is Swift's law of
  exclusivity; Suraes checks it at compile time only.
- **Optionals:** `T?`, `nil`, `??`, `if let`, and its short form `if let x { … }`.
- **Collection types and literals:** `[T]`, `[K: V]`, `[:]`, and the half-open range
  `0..<n`.
- **Enum cases** in lowercase, with data, written `.circle(r)` where the type is known.
- **The names of the basic types:** `Int`, `Double`, `Float`, `Bool`, `String`.
- **`Sendable`,** the protocol for values that may cross to another thread.
- **API naming:** `count`, `isEmpty`, and the `sort()` and `sorted()` pair. See
  [Coding conventions](coding-conventions.md#prior-art).

## Kotlin

- **`fun`,** and a function with a one-expression body written `= expression`.
- **`when`** with `->` arms, with a subject or without one.
- **Lambdas:** `{ x -> x + 1 }`, the implicit parameter `it`, and a lambda after the call
  when it is the last argument.
- **Named and default arguments** with `:`: `batches(data, size: 64)`.
- **`?.`** for a call that happens only if there is a value.
- **`internal`** visibility for a whole package.
- **`std.flow`,** cold streams with the operators of Kotlin's `Flow`.

Suraes did not take smart casts, scope functions (`let`, `apply`, `also`), exceptions, or
`suspend` functions.

## Rust

- **`Result` and the `?` operator** for errors, and `main` returning a `Result`.
- **`let … else`** for a binding that must succeed or leave.
- **Enums that carry data,** checked for exhaustiveness where they are matched.
- **Ownership:** every value has one owner, parameters are borrowed, and a value is freed
  at a known point without a garbage collector. Suraes has no lifetime annotations,
  because a reference cannot be stored or returned.
- **Data races as compile errors,** and scoped threads, which became `scope` and `spawn`.
- **`..=`** for a range that includes its end, the fixed-size array type `[T; N]`,
  `loop`, `unsafe` blocks, and raw strings `r"…"`.
- **`///` and `//!` doc comments** in Markdown.
- **`@derive(…)` and `@cfg(…)`,** after Rust's `#[derive]` and `#[cfg]`.
- **Private by default,** and the project layout of Cargo: a manifest, `src/main.sur` or
  `src/lib.sur`, `tests/`, and a lock file.
- **Editions,** planned for 1.0, so that the language can change without breaking old
  code.

Before version 0.2, Suraes also spelled its keywords as Rust does (`fn`, `match`, `trait`,
`mut`, `pub`). The [lexical reference](reference/01-lexical.md) lists the older
spellings, and `suraes fmt --migrate` rewrites them.

## Go

- **One command for everything** (`suraes build`, `run`, `test`, `fmt`, `doc`), and a
  **formatter without options**.
- **Channels and `select`,** and ordinary blocking code instead of `async` and `await`.
- **`defer`.**
- **Square brackets for type arguments:** `Stack[Int]`.
- **Untyped number literals,** which take the type the context asks for.
- **Checksums in the lock file,** like `go.sum`.
- **Fast builds as a design goal.**

## Python

- **List comprehensions:** `[x * x for x in xs if x > 0]`.
- **Slices:** `xs[1:3]`.
- **`**` for powers and `@` for matrix products.**
- **Braces in strings with a format after a colon:** `"{loss:.4}"`, as in f-strings (and
  Rust's `format!`).
- **The vocabulary of NumPy and PyTorch** in `std.ai`: `zeros`, `randn`, `nn.Linear`. Python libraries themselves are reachable with `import py`.
- The aim of the whole language: code that reads as easily as Python.

## Others

- **Hylo** (formerly Val), with Swift: value semantics as the default, with borrowing
  inferred by the compiler.
- **Zig:** reading C headers directly (`import c "math.h"`) with no bindings to write.

## What is Suraes's own

These are the parts that were not taken from any of the languages above. Related ideas
exist elsewhere as libraries or as research; as far as we know, no mainstream language
has them in this form.

- **Tensor shapes in types.** `Float[B, 784]` is a type, `[B: dim]` is a type parameter
  for a dimension, and a shape mismatch is a compile error. `grad` is part of the
  language.
- **`arena { … }`,** a block whose allocations are freed together, with the values that
  leave the block copied out.
- **`par for`,** a parallel loop that compiles only if the compiler can prove that its
  iterations write to different places.
- **`scope` and `spawn` as keywords.** A `spawn` outside a `scope` does not compile, so a
  task cannot outlive what it reads.
- **`take`,** the one word for a parameter that keeps its argument.
- **No stored references.** This is the rule that removes lifetime annotations.
- **A leak is an error** in every program, and so is an unused variable.
- **A language model in the toolchain:** `suraes ai`, `suraes chat`, and a grammar file
  generated from the reference that keeps a model's output inside the syntax.
- **The blend itself.** No other language puts value types, `Result` with `?`,
  structured tasks, and tensors with checked shapes behind one small syntax.

## Why borrow so much

A new language asks its users to learn something. Suraes wants that effort to go into the
ideas that are new (ownership without annotations, arenas, checked shapes) and not into a
new way to write a loop or a lambda. So where an existing form was good, and was already
known to many people, we used it as it was and changed its name only when the meaning
changed.

Most languages are made this way, and say so: see the
[Influences](https://doc.rust-lang.org/reference/influences.html) page of the Rust
Reference, and the Kotlin and Go FAQs. If you find something here that was taken from a
language or a paper and is not credited, please
[open an issue](https://github.com/ilhamelmujib/suraes/issues).
