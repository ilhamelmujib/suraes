<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://ilhamelmujib.github.io/suraes/assets/readme/banner-dark.svg?v=6">
  <img alt="Suraes" src="https://ilhamelmujib.github.io/suraes/assets/readme/banner-light.svg?v=6" width="100%">
</picture>
</p>

<p align="center">
  <img alt="status: pre-beta" src="https://img.shields.io/badge/status-pre--beta-9fbab4?style=flat-square">
  <img alt="platforms" src="https://img.shields.io/badge/runs%20on-macOS%20%C2%B7%20Linux%20%C2%B7%20WebAssembly-0e1512?style=flat-square">
  <img alt="self-hosted" src="https://img.shields.io/badge/compiler-self--hosted-0e1512?style=flat-square">
  <a href="https://ilhamelmujib.github.io/suraes/play/"><img alt="playground" src="https://img.shields.io/badge/try%20it-in%20the%20browser-0e1512?style=flat-square"></a>
  <a href="https://scorecard.dev/viewer/?uri=github.com/ilhamelmujib/suraes"><img alt="OpenSSF Scorecard" src="https://img.shields.io/ossf-scorecard/github.com/ilhamelmujib/suraes?label=openssf%20scorecard&style=flat-square"></a>
  <a href="https://www.bestpractices.dev/projects/18417"><img alt="OpenSSF Best Practices" src="https://img.shields.io/cii/level/18417?label=openssf%20best%20practices&style=flat-square"></a>
</p>

<p align="center">
  <a href="https://ilhamelmujib.github.io/suraes/">Website</a> ·
  <a href="https://ilhamelmujib.github.io/suraes/learn/">Tutorial</a> ·
  <a href="https://ilhamelmujib.github.io/suraes/play/">Playground</a> ·
  <a href="#benchmarks">Benchmarks</a> ·
  <a href="#install">Install</a> ·
  <a href="https://github.com/ilhamelmujib/suraes/releases">Download</a>
</p>

**Suraes** is a statically typed, compiled programming language for AI and systems work:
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
  <source media="(prefers-color-scheme: dark)" srcset="https://ilhamelmujib.github.io/suraes/assets/readme/bench-dark.svg?v=6">
  <img alt="Suraes against the fastest other language in each benchmark" src="https://ilhamelmujib.github.io/suraes/assets/readme/bench-light.svg?v=6" width="100%">
</picture>
</p>

The fastest of eleven languages in all nine benchmarks: Suraes against C, C++, Rust, Go,
Swift, Java, Kotlin, JavaScript, PHP and Python, with the same program in each. Apple M5,
median of 21 interleaved runs, wall-clock time including process startup; Suraes keeps
its overflow and bounds checks on.

| Benchmark (ms) | Suraes | C<br><sub>clang 21</sub> | Rust<br><sub>rustc 1.98</sub> | Go<br><sub>go 1.27</sub> | JavaScript<br><sub>Node.js 24</sub> | Python<br><sub>CPython 3.15</sub> |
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
  <source media="(prefers-color-scheme: dark)" srcset="https://ilhamelmujib.github.io/suraes/assets/readme/llm-dark.svg?v=6">
  <img alt="A language model on the CPU: Suraes against llama.cpp" src="https://ilhamelmujib.github.io/suraes/assets/readme/llm-light.svg?v=6" width="100%">
</picture>
</p>

A language model in the standard library: Qwen 0.5B (Q4_K_M) on 4 CPU threads, prompt
and generation faster than llama.cpp, in less memory (418 MB against 735) and a program
of 0.5 MB ([results](benchmarks/llm/results.md)).

## Install

With [Homebrew](https://brew.sh), on macOS or Linux:

```sh
brew install ilhamelmujib/tap/suraes
```

After that, `brew upgrade suraes` moves to each new release. With Nix:
`nix profile install github:ilhamelmujib/suraes`. With Docker:
`docker run --rm -v "$PWD":/work ghcr.io/ilhamelmujib/suraes run hello.sur`.

Or download the archive for your platform from the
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
suraes new hello    # a project: src/, tests/, README, and a GitHub Actions workflow
```

On GitHub, [suraes-template](https://github.com/ilhamelmujib/suraes-template) is the same
project as a repository template, and [setup-suraes](https://github.com/ilhamelmujib/setup-suraes)
installs Suraes in a workflow.

The VS Code extension (`suraes-<version>.vsix`) and the plugin for JetBrains IDEs and
Android Studio (`suraes-jetbrains-<version>.zip`) are attached to each release. Vim and
Neovim, Emacs and Sublime Text install from this repository: [editors/](editors/README.md).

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
    <td width="33%" valign="top"><b>Batteries included</b><br>JSON, HTTP and HTTPS, regular expressions, Base64, URLs, UUIDs, structured logging and compression in the standard library.</td>
    <td width="33%" valign="top"><b>Crypto without OpenSSL</b><br>TLS 1.3 and 1.2, SHA-2, AES-GCM, ECDSA, RSA and Ed25519, written in Suraes, on machine code where it counts.</td>
    <td width="33%" valign="top"><b>Packages by name</b><br><code>suraes add redis</code> picks the newest release that fits; one cache per machine and checksums in <code>suraes.lock</code>.</td>
  </tr>
</table>

## Packages

Seventy-four packages for databases, messaging, storage, the web, AI and apps, written in Suraes with
no C library and no OpenSSL ([suraes-packages](https://github.com/ilhamelmujib/suraes-packages)).
Add one with `suraes add postgres`:

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-postgres.svg?v=5" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/postgres">postgres</a></b><br>
      PostgreSQL with TLS 1.3, pools, migrations and COPY. Up to 1.9× faster than libpq.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-mysql.svg?v=5" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/mysql">mysql</a></b><br>
      MySQL with TLS, pools, pipelines and LOAD DATA. Up to 4.6× faster than MariaDB Connector/C.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-redis.svg?v=5" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/redis">redis</a></b><br>
      Redis with pools, pub/sub and scripts. At least 1.3× faster than hiredis.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-sqlite.svg?v=5" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/sqlite">sqlite</a></b><br>
      SQLite loaded at run time, with structs, migrations and a pool. Level with rusqlite.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-mongodb.svg?v=6" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/mongodb">mongodb</a></b><br>
      MongoDB with TLS, a pool, sessions and transactions. Ahead of the official Go and Rust drivers at flat reads and inserts.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-nats.svg?v=6" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/nats">nats</a></b><br>
      NATS with JetStream and key-value. Faster than nats.go and async-nats at publishing and request/reply.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-mqtt.svg?v=6" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/mqtt">mqtt</a></b><br>
      MQTT 3.1.1 and 5.0 over TCP, TLS and WebSocket, QoS 0 to 2, and a client that reconnects by itself.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-amqp.svg?v=6" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/amqp">amqp</a></b><br>
      RabbitMQ (AMQP 0-9-1) with confirms, prefetch and TLS. The highest throughput against amqp091-go, amqprs, lapin and pika.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-grpc.svg?v=6" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/grpc">grpc</a></b><br>
      gRPC over HTTP/2, with code from <code>.proto</code> files. Servers level with tonic and ahead of grpc-go.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-web.svg?v=5" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/web">web</a></b><br>
      An HTTP/1.1 server with routes, middleware and JSON. Level with actix-web, axum and Fiber in requests a second.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-websocket.svg?v=5" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/websocket">websocket</a></b><br>
      WebSocket client and server, <code>ws://</code> and <code>wss://</code>, alone or behind <code>web</code>.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-s3.svg?v=6" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/s3">s3</a></b><br>
      S3, MinIO, R2 and others: multipart, presigned URLs, a pool. 1.7× the small GETs a second of the fastest other SDK.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-smtp.svg?v=5" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/smtp">smtp</a></b><br>
      Email over STARTTLS or TLS, with attachments and a pool. About twice the messages a second of lettre and smtplib.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-mcp.svg?v=6" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/mcp">mcp</a></b><br>
      MCP servers and clients over stdio and HTTP. More calls a second than the official SDKs.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-openai.svg?v=6" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/openai">openai</a></b><br>
      OpenAI and compatible servers: streaming, tool calls, structured output and embeddings.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-hf.svg?v=6" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/hf">hf</a></b><br>
      Hugging Face Hub downloads into Python’s cache. A 61-file snapshot in 14 ms (Python: 193 ms).
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-jwt.svg?v=6" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/jwt">jwt</a></b><br>
      JSON Web Tokens with HS, RS, PS and ES algorithms, JWK, and a JWKS client that caches.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-image.svg?v=5" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/image">image</a></b><br>
      PNG, JPEG, GIF, BMP and PPM, resizing and tensors. JPEG pixels bit for bit as libjpeg-turbo’s.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-yaml.svg?v=6" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/yaml">yaml</a></b><br>
      YAML 1.2 into values or your structs. Passes all 402 cases of the yaml-test-suite.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-kafka.svg?v=6" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/kafka">kafka</a></b><br>
      Apache Kafka: batching, idempotent producer with gzip, snappy, lz4 and zstd, consumer groups, TLS and SASL. Ahead of franz-go and librdkafka at producing small records; franz-go consumes faster.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-oauth.svg?v=5" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/oauth">oauth</a></b><br>
      OAuth 2.0 and OpenID Connect: PKCE, client credentials, device flow, ID tokens. RS256 tokens checked 9% faster than go-oidc.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-otel.svg?v=6" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/otel">otel</a></b><br>
      OpenTelemetry traces and metrics, OTLP over HTTP and Prometheus text. Faster than the Go SDK; the Rust SDK is faster at most.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-anthropic.svg?v=6" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/anthropic">anthropic</a></b><br>
      The Claude API: streaming, tools and a tool loop, thinking, caching, batches. Faster than every official SDK to the first token.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-pgvector.svg?v=5" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/pgvector">pgvector</a></b><br>
      Vector search in PostgreSQL: vector, halfvec, sparsevec, HNSW and IVFFlat, binary COPY. Ahead of pgvector-go and pgvector-rust on search.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-jobs.svg?v=5" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/jobs">jobs</a></b><br>
      Background jobs in PostgreSQL: retries, priorities, cron schedules, jobs in your transaction. 1.2–3× River’s throughput.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-clickhouse.svg?v=6" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/clickhouse">clickhouse</a></b><br>
      ClickHouse over the native protocol: columnar blocks, LZ4 and ZSTD, a pool, TLS. Faster than ch-go at round trips; ch-go inserts faster.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-cache.svg?v=5" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/cache">cache</a></b><br>
      An in-memory cache shared by tasks, with CLOCK-Pro eviction and expiry. Hit ratio level with quick_cache’s.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-templates.svg?v=5" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/templates">templates</a></b><br>
      HTML templates compiled to Suraes functions, checked by the compiler, with escaping and layouts. 5.5× as fast as templ.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-ui.svg?v=5" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/ui">ui</a></b><br>
      Declarative UI for iOS, Android and macOS that Suraes draws itself, like Flutter: no Swift, Kotlin or Java. Less memory than Compose and Flutter on Android.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-markdown.svg?v=6" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/markdown">markdown</a></b><br>
      Markdown to HTML: all of CommonMark and GitHub’s extensions, footnotes, alerts and heading ids, with a safe mode for text from users. Ahead of goldmark and comrak, with less memory than either.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-zstd.svg?v=5" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/zstd">zstd</a></b><br>
      Zstandard without a C library: reads every frame the <code>zstd</code> program writes and writes levels 1 to 12, within about 2% of its sizes, with dictionaries and streaming. Two to three times as fast as ruzstd; libzstd and klauspost/compress are faster.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-push.svg?v=5" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/push">push</a></b><br>
      Push notifications to phones: Apple’s service directly over HTTP/2, and Firebase with its topics. One message for both, and errors that say whether to delete the token, wait, or look at the settings.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-ratelimit.svg?v=5" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/ratelimit">ratelimit</a></b><br>
      Rate limits for each caller, or for the calls a program makes: in memory, in Redis for all servers together, and as middleware for <code>web</code>. No window whose edge lets twice as much through.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-live.svg?v=5" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/live">live</a></b><br>
      Live events for apps that keep a WebSocket open: the sockets of a server by topic, and at every server when they share Redis. An app that may have missed something is made to read again.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-embed.svg?v=5" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/embed">embed</a></b><br>
      Vectors for sentences, made in your own program: search by meaning, topics and duplicates, across about 100 languages. Runs multilingual E5, MiniLM and BGE from the Hugging Face Hub, without Python or ONNX Runtime.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-lease.svg?v=5" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/lease">lease</a></b><br>
      Locks, a number of seats, or a leader for all servers together, in Redis, PostgreSQL or memory. Who waits gets its turn in order, and a holder that dies is followed by the next.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-passkeys.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/passkeys">passkeys</a></b><br>
      Signing in with a fingerprint, a face or a PIN instead of a password (WebAuthn): the server's part, and the few lines the page needs. No other package and no service.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-webhooks.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/webhooks">webhooks</a></b><br>
      Checks the webhooks that come in, from GitHub, Stripe, Slack, Shopify and all who follow Standard Webhooks, and signs and sends your own. No other package and no service.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-pdf.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/pdf">pdf</a></b><br>
      PDF documents, laid out for you: text, tables that go on over the pages, pictures and QR codes, with your own fonts, of which only the letters in use are stored. No browser, no other program.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-xlsx.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/xlsx">xlsx</a></b><br>
      Excel workbooks: exports from your structs with formats, totals and filters, and uploads read back into them, with the cell named when something does not fit. No Excel, no other package.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-auth.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/auth">auth</a></b><br>
      Signing in with a password and a second step: Argon2id, the six digits of authenticator apps, and codes on paper, each good only once. No service, no other package.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-session.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/session">session</a></b><br>
      Who is signed in, on which devices: the cookie of a web app, the token of a phone, and signing out everywhere. In memory, Redis or PostgreSQL.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-elasticsearch.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/elasticsearch">elasticsearch</a></b><br>
      Elasticsearch and OpenSearch: your structs in, your structs back, with queries, groups and highlights that need no JSON. No other package.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-sqlserver.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/sqlserver">sqlserver</a></b><br>
      Microsoft SQL Server: queries into your structs, bulk loads, transactions and a pool. No other package.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-dynamodb.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/dynamodb">dynamodb</a></b><br>
      Amazon DynamoDB: your structs are the items, with conditions, updates, transactions and batches that need no JSON. No other package.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-stripe.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/stripe">stripe</a></b><br>
      Stripe: checkout pages, payments, refunds, subscriptions and webhooks, and any other request of its API in one line. No other package.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-telegram.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/telegram">telegram</a></b><br>
      Telegram: bots that answer messages and buttons, send files and take webhooks, and any other method of the API in one line. No other package.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-slack.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/slack">slack</a></b><br>
      Slack: apps that answer messages, commands and buttons, without an address on the internet, and any method of the API in one line.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-cassandra.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/cassandra">cassandra</a></b><br>
      Apache Cassandra and ScyllaDB: rows as your structs, pages, batches, conditions, vectors, and TLS.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-gemini.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/gemini">gemini</a></b><br>
      Google's Gemini models: conversations, answers as your structs, functions as tools, streams, pictures, speech and embeddings.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-discord.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/discord">discord</a></b><br>
      Apps for Discord: slash commands, buttons, menus and forms, messages with embeds and files, and events.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-neo4j.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/neo4j">neo4j</a></b><br>
      Neo4j and Memgraph: nodes that come back as your structs, transactions that are tried again when that is safe, and clusters.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-qdrant.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/qdrant">qdrant</a></b><br>
      Qdrant, the vector database: search by meaning, by words, or both at once, among your own structs.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-whatsapp.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/whatsapp">whatsapp</a></b><br>
      WhatsApp for your business: messages, buttons, menus, files and templates, and what people write back.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-github.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/github">github</a></b><br>
      GitHub: issues, pull requests, files and releases, bots as GitHub apps, and webhooks that are checked.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-meilisearch.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/meilisearch">meilisearch</a></b><br>
      Meilisearch: search that forgives typing mistakes, with filters and counts, among your own structs.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-ollama.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/ollama">ollama</a></b><br>
      Ollama: language models on your own computer, with answers as your own structs.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-influxdb.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/influxdb">influxdb</a></b><br>
      InfluxDB 3: measurements with their time, as your own structs.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-sheets.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/sheets">sheets</a></b><br>
      Google Sheets: the rows of a table as your own structs.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-sentry.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/sentry">sentry</a></b><br>
      Errors, panics and crashes told to Sentry, with their functions.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-notion.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/notion">notion</a></b><br>
      The pages of a Notion database as your own structs, and their text as Markdown.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-firestore.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/firestore">firestore</a></b><br>
      Cloud Firestore of Firebase: documents as your own structs, transactions, and changes as they happen.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-docker.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/docker">docker</a></b><br>
      Containers that are ready when you get them and gone when you are done; commands, logs, files and images.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-kubernetes.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/kubernetes">kubernetes</a></b><br>
      What runs in a cluster as your own structs: manifests applied, roll-outs, logs, commands in a pod and watching.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-vault.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/vault">vault</a></b><br>
      HashiCorp Vault and OpenBao: secrets as your own structs, and accounts that are renewed and replaced before they end.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-pubsub.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/pubsub">pubsub</a></b><br>
      Google Cloud Pub/Sub: your own structs as messages, sending that groups by itself, and a stop that loses nothing.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-etcd.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/etcd">etcd</a></b><br>
      etcd: your own structs under keys, transactions, changes of which none is missed, and locks that a write can prove.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-supabase.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/supabase">supabase</a></b><br>
      Supabase: tables as your own structs, people who stay signed in, files, rooms, and rows in memory that change when the table does.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-azblob.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/azblob">azblob</a></b><br>
      Azure Blob Storage: your own structs, large files, links, and locks that Azure itself guards.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-temporal.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/temporal">temporal</a></b><br>
      Temporal: functions that come to their end, whatever happens to the program that runs them.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-gcs.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/gcs">gcs</a></b><br>
      Google Cloud Storage: your own structs, large files, links, and changes that nobody loses.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-prometheus.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/prometheus">prometheus</a></b><br>
      Prometheus: metrics whose labels are structs, queries whose answers are structs, and metrics of short jobs.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-chrome.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/chrome">chrome</a></b><br>
      Google Chrome, worked by your program: tests of websites, pages as structs, pictures and PDFs.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-ssh.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/ssh">ssh</a></b><br>
      Other computers over SSH: commands, files over SFTP and tunnels, with your config, known hosts and agent.
    </td>
  </tr>
</table>

The [Packages page](https://ilhamelmujib.github.io/suraes/packages.html) has each one's benchmarks, with the workloads it loses.

## What is in this repository

| Folder | Contents |
|---|---|
| [`std/`](std/), [`prelude/`](prelude/) | The standard library and the declarations of the built-in API |
| [`examples/`](examples/) | Runnable example programs |
| [`docs/`](docs/) | The language reference, coding conventions, project layout, doc comments, and what Suraes took from other languages |
| [`editors/vscode/`](editors/vscode/) | The VS Code extension |
| [`releases/`](releases/) | The release notes |
| [`CHANGELOG.md`](CHANGELOG.md) | The changes in each version |

The compiler and the runtime are not published as source code. This repository is
updated automatically from the development repository; please report bugs and ideas in
[Issues](https://github.com/ilhamelmujib/suraes/issues), and see
[CONTRIBUTING.md](CONTRIBUTING.md) for pull requests, and the
[code of conduct](CODE_OF_CONDUCT.md). Who maintains the project is in
[GOVERNANCE.md](GOVERNANCE.md); its threats and defenses are in
[SECURITY-ASSESSMENT.md](SECURITY-ASSESSMENT.md), and, for tools, in
[SECURITY-INSIGHTS.yml](SECURITY-INSIGHTS.yml) (OpenSSF Security Insights).

## License

- The `suraes` binaries are free to use, including commercially, under the
  [Suraes Binary License](LICENSE-BINARY.md). Programs you compile are yours.
- The contents of this repository are published under the
  [Apache License 2.0](LICENSE-APACHE).
