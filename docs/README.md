# suraes *documentation*

What to look up while you write. To learn the language in order, start with the
[tutorial](../learn/).

## The language reference

The definition of the language, in eight chapters (draft v0.1).

1. [Lexical structure](reference/01-lexical.md)
2. [Grammar](reference/02-grammar.md)
3. [Type system](reference/03-types.md)
4. [Memory model](reference/04-memory.md)
5. [Errors and concurrency](reference/05-errors-concurrency.md)
6. [Modules, packages, tooling, and C interop](reference/06-modules-tooling.md)
7. [AI: tensors, autodiff, and the Python bridge](reference/07-ai.md)
8. [Standard library outline](reference/08-stdlib.md)

## Error codes

Every error of the compiler has a [code](errors/README.md) and a page with a wrong and a
right example. `suraes explain E0301` prints one in the terminal.

- `E01` [Syntax](errors/README.md#syntax)
- `E02` [Names and modules](errors/README.md#names-and-modules)
- `E03` [Types](errors/README.md#types)
- `E04` [Mutation and ownership](errors/README.md#mutation-and-ownership)
- `E05` [Tensors](errors/README.md#tensors)
- `E06` [Concurrency](errors/README.md#concurrency)
- `E07` [Derive](errors/README.md#derive)
- `E08` [Interop](errors/README.md#interop)
- `E09` [Slow code](errors/README.md#slow-code)
- `E10` [Unused code](errors/README.md#unused-code)

## Guides

How suraes code is written, laid out, and documented.

| Guide | What it covers |
|---|---|
| [Coding conventions](coding-conventions.md) | Naming, formatting, comments, and idioms. |
| [Project layout](project-layout.md) | Where files go, folders by feature, and `ARCHITECTURE.md`. |
| [How to structure a server](server-structure.md) | Routes, service, repository, and the rules; one transaction for each use case. |
| [Passing dependencies](dependencies.md) | Dependency injection with protocols and parameters, and fakes in tests. |
| [Doc comments](doc-comments.md) | How to document modules and declarations. |
| [Influences](influences.md) | What suraes took from other languages, and what is its own. |

## Elsewhere

Beside these pages.

| Place | What is there |
|---|---|
| [Standard library API](../api/) | Every built-in type, function, and module. |
| [Examples](../examples/) | Example programs you can run. |
