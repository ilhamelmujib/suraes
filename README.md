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

168 packages for databases, messaging, storage, the web, AI and apps, written in Suraes with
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
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-parquet.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/parquet">parquet</a></b><br>
      Apache Parquet: tables for Pandas, DuckDB and Spark, as lists of your own structs.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-bigquery.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/bigquery">bigquery</a></b><br>
      Google BigQuery: your own structs for rows, a limit on what a query may cost, and free loads.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-consul.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/consul">consul</a></b><br>
      HashiCorp Consul: services that find each other, your own structs under keys, and locks.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-gitlab.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/gitlab">gitlab</a></b><br>
      GitLab: issues, merge requests, files, releases, pipelines and webhooks, there or on your own server.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-jira.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/jira">jira</a></b><br>
      Jira Cloud: search, status, your own fields, comments, links, files and webhooks, all in Markdown.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-shopify.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/shopify">shopify</a></b><br>
      Shopify: products, stock, orders, exports, carts for customers and webhooks, without writing GraphQL.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-wordpress.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/wordpress">wordpress</a></b><br>
      WordPress: posts and pages in Markdown, pictures, categories, comments, and anything else of the site’s API.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-cloudflare.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/cloudflare">cloudflare</a></b><br>
      Cloudflare: DNS, the cache, KV, D1, queues, Workers AI and Turnstile, and it can run again and again.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-surrealdb.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/surrealdb">surrealdb</a></b><br>
      SurrealDB: records as your structs, transactions, relations, and live queries that say when they missed something.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-keycloak.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/keycloak">keycloak</a></b><br>
      Keycloak: checks tokens without asking it each time, signs people in and out, and keeps users, groups, roles and apps.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-grafana.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/grafana">grafana</a></b><br>
      Grafana: dashboards and alerts written in Suraes, data sources, queries into your own structs, and marks for releases.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-pulsar.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/pulsar">pulsar</a></b><br>
      Apache Pulsar in its own protocol: sending in order, four kinds of consumers, work with retries, reading from any place.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-docx.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/docx">docx</a></b><br>
      Word documents: templates that people write in Word, filled in with your structs, new ones out of code, and the text of any.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-calendar.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/calendar">calendar</a></b><br>
      Events that repeat, time zones and calendar files (.ics), read and written, with invitations for a mail.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-imap.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/imap">imap</a></b><br>
      Reads mailboxes: each new mail as it comes, search, folders, and mails taken apart into texts, people and files.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-barcode.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/barcode">barcode</a></b><br>
      QR codes and barcodes, made as SVG or PNG and read out of photos.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-html.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/html">html</a></b><br>
      Pages of the web read as browsers do: selectors, text, Markdown, and safe HTML.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-ldap.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/ldap">ldap</a></b><br>
      Sign-in with office accounts, people and groups: Active Directory, OpenLDAP and others.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-saml.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/saml">saml</a></b><br>
      Single sign-on for companies with SAML 2.0: people sign in with their account at work.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-api.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/api">api</a></b><br>
      A typed client for a JSON API, as Retrofit is for Kotlin: one line for each thing the server does, with tokens that renew and requests that are tried again.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-openapi.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/openapi">openapi</a></b><br>
      The description of your API out of its routes, as FastAPI makes it, with a page to try them and bad requests refused.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-remote.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/remote">remote</a></b><br>
      Lists that come from a server page after page: loading, there, failed, and old but still shown. For apps made with <code>ui</code>.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-validate.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/validate">validate</a></b><br>
      Rules for what people type, written once: the form shows what is wrong under each field, and the server refuses the same.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-form.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/form">form</a></b><br>
      What a person fills in and sends, as one value: what is typed, what is wrong with it, and whether it is on its way.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-sql.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/sql">sql</a></b><br>
      SQL files that become typed functions, checked against your database before the program runs, as with sqlc and Room.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-config.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/config">config</a></b><br>
      The settings of a program, from the environment into a struct of yours. All that is missing or wrong is named at once.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-files.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/files">files</a></b><br>
      Files under a key: in a folder, in a bucket of S3 or in memory. The address says which, and the program stays the same.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-upload.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/upload">upload</a></b><br>
      Files that people send to your server: checked by what is in them, and large ones go on where the line broke.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-mail.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/mail">mail</a></b><br>
      Mails that look right: say what is in one, and it becomes HTML that mail programs show, and plain text. See them in a browser while you work.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-local.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/local">local</a></b><br>
      An app that works without a network: what the server sent is kept on the device, and what people do is sent when the line is back.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-llm.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/llm">llm</a></b><br>
      One way to ask a language model, whoever made it: answers as your structs, your functions as tools, and another model when one is down.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-rag.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/rag">rag</a></b><br>
      Answers questions from your own texts, with their sources, and says so when the answer is not in them.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-agent.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/agent">agent</a></b><br>
      An assistant that uses your functions: with limits, and a person who is asked before something that matters.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-evals.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/evals">evals</a></b><br>
      Tests for what a language model answers, and a build that fails when it gets worse.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-tokens.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/tokens">tokens</a></b><br>
      How many tokens a text is, counted as the model counts them, and a text cut so that it fits.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-search.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/search">search</a></b><br>
      Search in your own notes, products or articles without a server. It knows endings, beginnings of words and typing mistakes.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-merge.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/merge">merge</a></b><br>
      Texts, lists and maps that several people change at the same time, also without a connection. Reads and writes what Yjs does.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-protobuf.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/protobuf">protobuf</a></b><br>
      Protocol Buffers: <code>.proto</code> files become structs that go to bytes, to JSON and back.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-cbor.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/cbor">cbor</a></b><br>
      CBOR (RFC 8949): what JSON holds and more, in bytes. Your structs both ways, and the fixed form that is signed.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-toml.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/toml">toml</a></b><br>
      Reads TOML into your structs, writes them, and changes one value in a file while its notes and its order stay.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-schema.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/schema">schema</a></b><br>
      Whether a JSON document is as its JSON Schema says, and what is wrong where.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-feed.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/feed">feed</a></b><br>
      Reads and writes feeds: RSS, Atom, JSON Feed and podcasts, all as one struct.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-sitemap.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/sitemap">sitemap</a></b><br>
      Helps a site to be found: the list of its pages, <code>robots.txt</code>, and what each page says to search engines and chats.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-unfurl.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/unfurl">unfurl</a></b><br>
      The card of a link, as chats show it: title, words and picture. Made for a server that opens links which strangers send.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-slug.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/slug">slug</a></b><br>
      Addresses out of titles, in whatever script they are written: <code>/ten-ideas-for-a-rainy-day</code>.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-ids.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/ids">ids</a></b><br>
      Names for things in addresses and databases: short random ones, ones in the order of time, and numbers that do not show.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-semver.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/semver">semver</a></b><br>
      Versions such as <code>1.4.2</code>: which one is newer, which ones a range allows, and what the next one is called.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-texts.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/texts">texts</a></b><br>
      What a server says, in the language of whoever reads it: pages, mails, errors, with plurals, dates and money as each writes them.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-money.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/money">money</a></b><br>
      Amounts of money: exact, with their currency, split without losing a cent.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-countries.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/countries">countries</a></b><br>
      The countries of the world for a form: codes, names in 26 languages, currencies and calling codes.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-phone.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/phone">phone</a></b><br>
      Telephone numbers of all countries: read as people type them, checked, kept in one form, and shown as people know them.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-geo.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/geo">geo</a></b><br>
      How far, how large, inside or not, and what is nearest: sums with places on the earth, and GeoJSON.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-intake.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/intake">intake</a></b><br>
      Takes in the CSV or Excel list a person brings, with their own column names, and gives rows that are right and a list of what is wrong.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-access.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/access">access</a></b><br>
      Who may do what, said in one place: the server asks it, the app shows its buttons by it, and a query gives only the rows for that person.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-audit.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/audit">audit</a></b><br>
      Who changed what, and when: a log in PostgreSQL, written with the change itself, that shows when somebody altered it.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-tenant.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/tenant">tenant</a></b><br>
      Many customers in one database, and none sees the rows of another, also when a query forgets to ask for its own.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-once.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/once">once</a></b><br>
      A phone sends an order, the answer gets lost, and it sends it again. With this, the order is placed once.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-notify.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/notify">notify</a></b><br>
      Something happened, and people should hear of it: in the app, by mail, on their phone, each as they like it.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-flags.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/flags">flags</a></b><br>
      A new thing for a few people first, then for more, and off again at once when it goes wrong: without a release.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-health.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/health">health</a></b><br>
      What the host of a server asks it: are you alive, can you work, and please stop. A new version then goes out without a lost request.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-secure.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/secure">secure</a></b><br>
      Header fields that make browsers protect the people who use your site: only your scripts run, and nobody shows it inside theirs.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-human.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/human">human</a></b><br>
      Keeps robots from sending your forms, without pictures to click and without asking another company.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-seal.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/seal">seal</a></b><br>
      Texts, files and columns of a table that only the right people can read, with keys that can be changed.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-strength.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/strength">strength</a></b><br>
      How long a password holds against somebody who guesses, why, and what would make it better.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-retry.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/retry">retry</a></b><br>
      What failed is tried again: after pauses that grow, within a time, and not at all while a service is down.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-parallel.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/parallel">parallel</a></b><br>
      Work that waits for others, such as downloads: several at a time and not more, the urgent one first, none twice.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-pretend.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/pretend">pretend</a></b><br>
      A pretend HTTP server for tests. It answers as your test says, also slowly, wrongly or not at all.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-fake.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/fake">fake</a></b><br>
      Made-up people, places, texts, times and pictures for tests and demos. The same seed always gives the same things.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-property.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/property">property</a></b><br>
      Tests with values nobody thought of: you say what has to hold for all of them, and get the simplest one for which it does not.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-pressure.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/pressure">pressure</a></b><br>
      Many people using your server at once: how long it takes them, and what goes wrong.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-terminal.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/terminal">terminal</a></b><br>
      For programs that people use in a terminal: colours, questions, tables, and a sign that work goes on. Quiet when nobody looks.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-updates.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/updates">updates</a></b><br>
      New versions for a program on a computer: found, checked, put in place, and the version before is back when the new one does not start.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-discover.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/discover">discover</a></b><br>
      Programs in the same network find each other, with no address typed in. It speaks what others call Bonjour or mDNS.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-diff.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/diff">diff</a></b><br>
      What changed between two texts, lists or values; patches; and two changed copies made into one.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-undo.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/undo">undo</a></b><br>
      Steps back and forward for any value: a document, a drawing, a form. It knows which changes belong together.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-highlight.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/highlight">highlight</a></b><br>
      Colours code for a web page, an e-mail or a PDF, on the server. No script goes to the reader.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-math.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/math">math</a></b><br>
      Formulas written in LaTeX: a view for apps, SVG pictures and MathML for pages, and plain text.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-chart.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/chart">chart</a></b><br>
      Charts as pictures without a screen or a browser: for a mail, a PDF, a report or a page made on a server.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-diagram.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/diagram">diagram</a></b><br>
      Drawings out of a few lines of text: flow charts, sequence and class drawings, placed by themselves.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-nodes.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/nodes">nodes</a></b><br>
      Boxes with lines between them, to move and to join: for workflows, mind maps or drawings of a database. For apps made with <code>ui</code>.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-grid.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/grid">grid</a></b><br>
      A table that people work in: thousands of rows, columns they order, move and widen, cells they change. For apps made with <code>ui</code>.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-editor.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/editor">editor</a></b><br>
      A field for notes, posts and comments, where the text looks as it will be read. For apps made with <code>ui</code>.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-emoji.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/emoji">emoji</a></b><br>
      A picker of emoji with a search in the language of the app, those used last, and the tone of the skin. For apps made with <code>ui</code>.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-maps.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/maps">maps</a></b><br>
      A map drawn by the app itself: pins, routes, areas and where I am, without a map library of the phone. For apps made with <code>ui</code>.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-crop.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/crop">crop</a></b><br>
      Lets people choose which part of a picture is kept: a round face, a wide picture, a photo of a receipt. For apps made with <code>ui</code>.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-signature.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/signature">signature</a></b><br>
      A place to sign with a finger, a pen or the mouse, and the signature as SVG or PNG. For apps made with <code>ui</code>.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-wave.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/wave">wave</a></b><br>
      Shows a sound as bars: a voice message that is played from where it is touched, and a recording while it goes on. For apps made with <code>ui</code>.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-tags.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/tags">tags</a></b><br>
      Reads what a sound file says about itself: title, artist, album, cover and length. MP3, M4A, FLAC, Ogg Vorbis and Opus.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-blur.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/blur">blur</a></b><br>
      A picture in about 25 bytes: sent with a list, and shown blurred in its place until the real one is there.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-pdfview.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/pdfview">pdfview</a></b><br>
      Reads PDF files: what their pages say, pictures of them, and a view for apps made with <code>ui</code>.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-epub.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/epub">epub</a></b><br>
      Books in EPUB: read them, show them in an app made with <code>ui</code>, and make your own.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-pptx.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/pptx">pptx</a></b><br>
      PowerPoint decks made out of titles, lists, tables and pictures, and the text of any deck.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-vector.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/vector">vector</a></b><br>
      Paths of lines and curves: drawn, measured, stroked, and combined with each other while curves stay curves.
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/ilhamelmujib/suraes-packages/main/assets/icon-scene.svg?v=1" width="40" align="left" alt="">
      <b><a href="https://github.com/ilhamelmujib/suraes-packages/tree/main/scene">scene</a></b><br>
      Draws shapes, gradients, pictures and layers of them on all cores and without a GPU, and only what changed.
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
