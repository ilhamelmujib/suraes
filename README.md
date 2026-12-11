<p align="center">
  <picture>
    <source srcset="https://ilhamelmujib.github.io/suraes/assets/logo-dark.svg" media="(prefers-color-scheme: dark)">
    <img src="https://ilhamelmujib.github.io/suraes/assets/logo.svg" alt="suraes" width="300">
  </picture>
</p>

# suraes

**suraes** is a statically typed, compiled programming language for AI and systems work:
fast to run, simple to write, and safe by default.

- **Website:** https://ilhamelmujib.github.io/suraes/ (tutorial, reference, API, and a
  playground that runs suraes in the browser)
- **Download:** [Releases](https://github.com/ilhamelmujib/suraes/releases)

```suraes
import std.ai.*

/// A fully connected layer; the shapes are part of the type.
fun linear[B: dim, I: dim, O: dim](x: Float[B, I], w: Float[I, O], b: Float[O]) -> Float[B, O] {
    x @ w + b
}

fun main() {
    let x = randn(32, 784)
    let logits = linear(x, randn(784, 10), zeros(10))
    print(logits.shape) // (32, 10)

    // Does not compile: `w` must be Float[784, O], found Float[100, 10].
    // let bad = linear(x, randn(100, 10), zeros(10))
}
```

## Install

Download the archive for your platform from the
[releases](https://github.com/ilhamelmujib/suraes/releases), unpack it, and put its `bin/`
folder on your `PATH`:

| Archive | Platform |
|---|---|
| `suraes-<version>-aarch64-macos.tar.gz` | macOS on Apple silicon |
| `suraes-<version>-x86_64-macos.tar.gz` | macOS on Intel |
| `suraes-<version>-x86_64-linux.tar.gz` | Linux on x86-64 |
| `suraes-<version>-aarch64-linux.tar.gz` | Linux on ARM64 |
| `suraes-<version>-wasm32-wasi.tar.gz` | anywhere with Node.js 18 or newer |

`suraes` needs a C toolchain (`cc`) as the linker. Then:

```sh
suraes run examples/01-hello.sur
```

The VS Code extension (`suraes-<version>.vsix`) is attached to each release.

## What is in this repository

| Folder | Contents |
|---|---|
| [`std/`](std/), [`prelude/`](prelude/) | The standard library and the declarations of the built-in API |
| [`examples/`](examples/) | Runnable example programs |
| [`docs/`](docs/) | The language reference, coding conventions, and doc comments |
| [`editors/vscode/`](editors/vscode/) | The VS Code extension |
| [`releases/`](releases/) | The release notes |
| [`CHANGELOG.md`](CHANGELOG.md) | The changes in each version |

The compiler and the runtime are not published as source code. This repository is
updated automatically from the development repository; please report bugs and ideas in
[Issues](https://github.com/ilhamelmujib/suraes/issues).

## License

- The `suraes` binaries are free to use, including commercially, under the
  [suraes Binary License](LICENSE-BINARY.md). Programs you compile are yours.
- The contents of this repository are published under the
  [Apache License 2.0](LICENSE-APACHE).
