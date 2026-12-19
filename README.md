<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://ilhamelmujib.github.io/suraes/assets/readme/banner-dark.svg?v=5">
  <img alt="suraes" src="https://ilhamelmujib.github.io/suraes/assets/readme/banner-light.svg?v=5" width="100%">
</picture>
</p>

<p align="center">
  <img alt="status: pre-beta" src="https://img.shields.io/badge/status-pre--beta-c9a45c?style=flat-square">
  <img alt="platforms" src="https://img.shields.io/badge/runs%20on-macOS%20%C2%B7%20Linux%20%C2%B7%20WebAssembly-0e1512?style=flat-square">
  <img alt="self-hosted" src="https://img.shields.io/badge/compiler-self--hosted-0e1512?style=flat-square">
  <a href="https://ilhamelmujib.github.io/suraes/play/"><img alt="playground" src="https://img.shields.io/badge/try%20it-in%20the%20browser-0e1512?style=flat-square"></a>
</p>

<p align="center">
  <a href="https://ilhamelmujib.github.io/suraes/">Website</a> ·
  <a href="https://ilhamelmujib.github.io/suraes/learn/">Tutorial</a> ·
  <a href="https://ilhamelmujib.github.io/suraes/play/">Playground</a> ·
  <a href="#benchmarks">Benchmarks</a> ·
  <a href="#install">Install</a> ·
  <a href="https://github.com/ilhamelmujib/suraes/releases">Download</a>
</p>

**suraes** is a statically typed, compiled programming language for AI and systems work:
fast to run, simple to write, and safe by default.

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

## Benchmarks

<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://ilhamelmujib.github.io/suraes/assets/readme/bench-dark.svg?v=5">
  <img alt="suraes against the fastest other language in each benchmark" src="https://ilhamelmujib.github.io/suraes/assets/readme/bench-light.svg?v=5" width="100%">
</picture>
</p>

The fastest of eleven languages in all nine benchmarks: suraes against C, C++, Rust, Go,
Swift, Java, Kotlin, JavaScript, PHP and Python, with the same program in each. Apple M5,
median of 21 interleaved runs, wall-clock time including process startup; suraes keeps
its overflow and bounds checks on.

| Benchmark (ms) | suraes | C<br><sub>clang 21</sub> | Rust<br><sub>rustc 1.98</sub> | Go<br><sub>go 1.27</sub> | JavaScript<br><sub>Node.js 24</sub> | Python<br><sub>CPython 3.15</sub> |
|---|---:|---:|---:|---:|---:|---:|
| startup | **2.9** | 3.0 | 3.1 | 3.4 | 20.6 | 14.5 |
| fib | **58.2** | 60.2 | 59.4 | 92.4 | 201 | 2,101 |
| mandelbrot | **58.4** | 71.2 | 71.5 | 67.8 | 91.6 | 2,130 |
| hash map | **15.3** | 17.9 | 61.9 | 62.5 | 93.7 | 207 |
| binary trees | **26.1** | 155 | 171 | 101 | 100 | 1,465 |
| n-body | **19.7** | 31.4 | 21.0 | 33.1 | 62.7 | 1,978 |
| word count | **27.8** | 38.5 | 50.4 | 71.4 | 482 | 498 |
| sort | **11.6** | 69.3 | 13.9 | 57.5 | 143 | 261 |
| matrix multiply | **8.7** | 17.9 | 18.1 | 36.2 | 103 | 3,115 |

[All results](benchmarks/results.md), with C++, Swift, Java, Kotlin and PHP too, peak memory, and
build times.

<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://ilhamelmujib.github.io/suraes/assets/readme/llm-dark.svg?v=5">
  <img alt="A language model on the CPU: suraes against llama.cpp" src="https://ilhamelmujib.github.io/suraes/assets/readme/llm-light.svg?v=5" width="100%">
</picture>
</p>

A language model in the standard library: Qwen 0.5B (Q4_K_M) on 4 CPU threads, prompt
and generation faster than llama.cpp, in less memory (418 MB against 735) and a program
of 0.5 MB ([results](benchmarks/llm/results.md)).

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

## What you get

<table>
  <tr>
    <td width="33%" valign="top"><b>Tensors with typed shapes</b><br>A shape mismatch in a matrix product, a broadcast or a reshape is a type error. Autodiff and <code>std.ai</code> built in.</td>
    <td width="33%" valign="top"><b>No garbage collector</b><br>Values have one owner and are freed at once; <code>arena</code> blocks free a whole region. A leak is an error.</td>
    <td width="33%" valign="top"><b>Lightweight tasks</b><br><code>spawn</code>, <code>scope</code> and <code>par for</code> on one worker per core; data races are rejected at compile time.</td>
  </tr>
  <tr>
    <td width="33%" valign="top"><b>Language models, locally</b><br><code>std.ai.llm</code> runs GGUF models on your machine, faster than llama.cpp on the CPU.</td>
    <td width="33%" valign="top"><b>Interop</b><br>Call C directly (<code>import c "header.h"</code>) and use Python libraries (<code>import py "numpy" as np</code>).</td>
    <td width="33%" valign="top"><b>One tool</b><br><code>suraes</code> builds, runs, tests, formats and manages packages, with a language server and a REPL.</td>
  </tr>
  <tr>
    <td width="33%" valign="top"><b>Batteries included</b><br>JSON, HTTP and HTTPS, regular expressions, Base64, URLs and compression in the standard library.</td>
    <td width="33%" valign="top"><b>Crypto without OpenSSL</b><br>TLS 1.3 and 1.2, SHA-2, AES-GCM, ECDSA, RSA and Ed25519, written in suraes, on machine code where it counts.</td>
    <td width="33%" valign="top"><b>Packages by name</b><br><code>suraes add redis</code> picks the newest release that fits; one cache per machine and checksums in <code>suraes.lock</code>.</td>
  </tr>
</table>

## Packages

Database clients, messaging, storage, the web and AI, written in suraes with no C library.
The database clients are faster than the best clients of C, Go and Rust ([suraes-packages](https://github.com/ilhamelmujib/suraes-packages)):

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-postgres.svg?v=5" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/postgres">postgres</a></b><br>
      PostgreSQL with TLS 1.3, pools, migrations and COPY. Up to 1.9× faster than libpq.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-redis.svg?v=5" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/redis">redis</a></b><br>
      Redis with pools, pub/sub and scripts. At least 1.3× faster than hiredis.
    </td>
  </tr>
</table>

Also [mongodb](https://github.com/ilhamelmujib/suraes-packages/tree/main/mongodb), [nats](https://github.com/ilhamelmujib/suraes-packages/tree/main/nats), [mqtt](https://github.com/ilhamelmujib/suraes-packages/tree/main/mqtt), [amqp](https://github.com/ilhamelmujib/suraes-packages/tree/main/amqp), [s3](https://github.com/ilhamelmujib/suraes-packages/tree/main/s3), [smtp](https://github.com/ilhamelmujib/suraes-packages/tree/main/smtp), [web](https://github.com/ilhamelmujib/suraes-packages/tree/main/web), [websocket](https://github.com/ilhamelmujib/suraes-packages/tree/main/websocket), [grpc](https://github.com/ilhamelmujib/suraes-packages/tree/main/grpc), [yaml](https://github.com/ilhamelmujib/suraes-packages/tree/main/yaml), [jwt](https://github.com/ilhamelmujib/suraes-packages/tree/main/jwt), [image](https://github.com/ilhamelmujib/suraes-packages/tree/main/image), [openai](https://github.com/ilhamelmujib/suraes-packages/tree/main/openai) and [hf](https://github.com/ilhamelmujib/suraes-packages/tree/main/hf): see the
[Packages page](https://ilhamelmujib.github.io/suraes/packages.html) for all of them and their benchmarks.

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
