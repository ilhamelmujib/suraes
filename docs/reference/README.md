# The Suraes Language Reference — Phase 0 (draft v0.1)

> Status: **draft for discussion**. Every rule here may still change until Phase 1 (the interpreter) validates it with code that actually runs.

## Decisions made

| Decision | Choice | Date |
|---|---|---|
| Focus domain | **AI**: tensors, autodiff, Python interop | 2026-12-08 |
| Keywords | **English** | 2026-12-08 |
| File extension | **`.sur`** | 2026-12-08 |
| Code blocks | Curly braces `{}`; statements end at a newline (no `;`) | 2026-12-08 |
| License | Binaries free to use under the **Suraes Binary License**; library, examples, and docs under **Apache 2.0** | 2026-12-11 |

## Overview

```suraes
import std.ai.*

struct Model {
    w: Float
    b: Float
}

fun loss(m: Model, x: Float[?], y: Float[?]) -> Float {
    ((x * m.w + m.b - y) ** 2).mean()
}

fun main() {
    let x = randn(1000)
    let y = 3 * x + 2
    var m = Model(w: 0.0, b: 0.0)
    for epoch in 0..<100 {
        let (l, g) = valueAndGrad(loss)(m, x, y)
        m.w -= 0.1 * g.w
        m.b -= 0.1 * g.b
        if epoch % 25 == 0 { print("epoch {epoch}: loss {l:.4}") }
    }
    print("w={m.w:.2} b={m.b:.2}")
}
```

The example above shows that:
- The code is short and readable, and every type is checked at compile time.
- Tensor shapes (`Float[?]`) are part of the type.
- Autodiff (`valueAndGrad`) is built in.
- There are no classes, no `self`, and no boilerplate.

## Contents

| Chapter | Contents |
|---|---|
| [01 – Lexical structure](01-lexical.md) | Characters, comments, keywords, literals, operators, newline rules |
| [02 – Grammar](02-grammar.md) | Complete EBNF, operator precedence, disambiguation rules |
| [03 – Types](03-types.md) | Primitive types, structs, enums, classes, protocols, generics, inference |
| [04 – Memory model](04-memory.md) | Value semantics, CoW, `inout`/`take`, arenas, classes, `unsafe` |
| [05 – Errors and concurrency](05-errors-concurrency.md) | `T?`, `Result`, `?`, panics, tasks, `scope`, `par for`, channels |
| [06 – Modules, tooling, C interop](06-modules-tooling.md) | Imports, packages, `suraes.toml`, attributes, tests, versions, C FFI |
| [07 – AI](07-ai.md) | Shape-typed tensors, devices, autodiff, `nn`/`optim`/`data`, the Python bridge |
| [08 – Standard library](08-stdlib.md) | Outline of the `std` modules |

Example programs: [examples/](../../examples/). There are 21 programs, ranging from "hello" to MLP training, semantic search, and C interop.

## Design principles (in priority order when they conflict)

1. **Correct.** A program that compiles must not crash because of `null`, a data race, or an illegal memory access (outside `unsafe`).
2. **Readable.** Code is read far more often than it is written.
3. **Fast by default.** Ordinary, unremarkable code already runs within 1.5× the speed of C (demonstrated by the [benchmarks](https://ilhamelmujib.github.io/suraes/benchmarks.html)).
4. **Easy to learn.** Advanced features (`inout`, `arena`, `unsafe`, generic dimensions) are not required for a first program.
5. **One obvious way.** A mandatory formatter, one tool, one package manager.

## Document conventions

- **Must / must not** denotes a rule checked by the compiler. **Should** denotes a lint or style rule.
- `// ERROR:` in a code example marks a line the compiler rejects, together with its error message.
- Parts marked **(planned after 0.1)** are designed but not built in 0.1.0; they may still change.
