# 06 — Modules, Packages, Tooling, and C Interop

## 6.1 Modules

- **One `.sur` file = one module.** The module name is the file name without its extension.
- **A directory = the parent module** of the files it contains. No `mod.sur` or `__init__` file is needed.
- All items are **private** to their module by default. `public` makes an item visible from outside.
- **`internal`** makes an item visible in every module of its package, and nowhere else (Kotlin's `internal`, Swift's `package`, Rust's `pub(crate)`): `internal fun parseHeader(…)` in `src/wire.sur` can be imported by `src/client.sur`, but not by a program that uses the package. In a program, `internal` items are visible in all of the program's own modules. `internal` is a word only before an item; it can still be used as a name.
- **Fields, methods and computed properties** follow the same rule, also those of an enum or an `extension`: private to the module that declares them, unless they are marked `public` or `internal`. `public extension T { … }` marks all its members at once, and so does `internal extension`; one with a mark of its own keeps that. Three things follow from it:
  - The automatic constructor may be called from another module when the call gives no private field and every private field has a default value. `p.with(x: 3)` may change the fields that can be seen, and keeps the others.
  - A member that a protocol of the type declares may be used wherever the value is: `a.title()` on a `class Account: Titled`, whether or not `title` is marked `public`.
  - The cases of an enum and their fields, and what a protocol declares, are as visible as the enum or the protocol.
- A package's own use of its private members is checked when the package itself is built or tested, not when a program that depends on it is.

```
myApp/
├── suraes.toml
├── src/
│   ├── main.sur            → module `main` (entry point: fun main)
│   ├── model.sur           → module `model`
│   └── data/
│       ├── loader.sur      → module `data.loader`
│       └── augment.sur     → module `data.augment`
└── tests/
    ├── model_test.sur
    └── fixtures.sur        → module `fixtures`, for the tests only
```

### Imports

```suraes
import std.fs                          // usage: fs.readText(…)
import std.ai.{Tensor, randn, zeros}   // names used directly
import std.{bytes, time as clock}      // several modules in one line
import std.ai.nn as nn                 // alias
import std.ai.*                        // all pub items (lint: avoid in libraries)
import data.loader                     // module in the same package (relative to src/)
import pkg.tokenizers.{Bpe}            // third-party package (from suraes.toml)
import py "numpy" as np                // Python module (see 07)
import c "math.h"                      // C header (see §6.6)
```

- **A long list of names** may go over several lines, with a comma after the last one if you like. `suraes fmt --wrap` writes it so when the line is wider than 100 columns:

  ```suraes
  import std.ai.{
      Tensor, ones, randn, zeros,
  }
  ```

- **Circular imports** between modules are not allowed. The compiler reports the cycle.
- **Passing names on.** An `import` is for the file it is in: whoever imports that module does not get the names. `public import` passes them on, so a package can keep its parts in many modules and give its users one:

  ```suraes
  // ui/src/lib.sur
  public import foundation.*               // all public names of `foundation`
  public import parts.actions.{Button}     // only this one
  public import parts.dates.{Plan as Trip} // under another name
  ```

  ```suraes
  import pkg.ui.{Node, Button}             // or `import pkg.ui.*`, or `ui.Button(…)`
  ```

  - A name that is passed on is the same thing as the original: `ui.Node` and `foundation.Node` are one type, and a call goes to the original function.
  - Only `public` names can be passed on. `*` leaves out the others; naming an `internal` or a private one is an error.
  - The module's own declarations win over the names of `*`, and so do names passed on by name. If two modules give the same name with `*`, the error is in the module that passes them on, not where it is used.
  - A module can pass on what another one passes on to it.
  - `public import` needs names or `*`: `public import foundation` is an error. Names of Python modules, C headers and modules built into the compiler (such as `std.fs`) cannot be passed on.
  - `suraes doc` lists the names on the page of the module that passes them on, with a link to the declaration.
- A variable, parameter or field may have the name of an imported module. `m.x` is then the module's `x` if it has one that this code may use, and the variable's otherwise.

> **Implementation status (Phase 3.1):** modules within a program are supported by `suraes run`, `check`, and `build`, and are resolved relative to the directory of the main file; in a `suraes` project (Phase 3b.3) they are resolved relative to `src/`. Since Phase 4.1 each module has its own namespace: the same top-level name may appear in different modules, and `import m.{x as y}` is supported.
- **Prelude** (official list; always imported automatically):
  - the primitive types and `List`, `Map`, `Set`, `Range`;
  - `Option`/`some`/`nil`, `Result`/`ok`/`err`, `Error`;
  - `print`, `panic`, `assert`, `assertEq`, `debugAssert`;
  - the built-in protocols.

## 6.2 Entry point

```suraes
fun main() { … }                         // exit code 0
fun main() fails { … }    // on err: print the error + cause chain, then exit with code 1
```

Command-line arguments: `std.env.args()`, or declaratively with `@derive(Args)` (`std.args`):

```suraes
/// Trains a model.                       // the description in `--help`
@derive(Args)
struct Opts {
    /// The training data.                // the option's help text
    data: String                          // required: --data <str>
    epochs: Int = 10                      // optional: --epochs <int>, default 10
    lr: Double?                           // optional: --lr <float>, nil if absent
    verbose: Bool = false                 // a switch: --verbose
    files: [String] = []                  // the positional arguments
}

fun main() {
    let opts = Opts.parse_args()
    print("training on {opts.data} for {opts.epochs} epochs")
}
```

- The option of a field is its name with `_` written as `-`, given as `--name value` or `--name=value`. `--` ends the options.
- `parse_args()` prints the usage and exits with code 0 for `-h` or `--help`; for an invalid command line it prints the error and the usage and exits with code 2. `from_args(argv)` returns a `Result` instead, and `usage()` returns the help text.
- Fields may be numbers, `Bool`, `Char`, `String`, optionals of them, and one `[String]` field. A field without a default value that is not optional (and not `Bool`) is required.

## 6.3 Attributes

| Attribute | Meaning |
|---|---|
| `@test` | Test function (run by `suraes test`) |
| `@bench` | Benchmark function, taking no parameters (run by `suraes bench`) |
| `@derive(Comparable, Json, …)` | Derive protocols automatically |
| `@inline`, `@inline(never)` | Inline a function at every call whatever its size (not one with a loop, or one that calls itself), or never |
| `@deprecated("use x")` | Warning on use |
| `@allow(slow)` | Turn off the slow-code errors inside this function (see below) |
| `@allow(lint)`, `@deny(lint)` | Configure lints |
| `@cfg("linux")`, `@cfg("macos", "linux")`, `@cfg("!wasm32")` | Only for this system or processor, one of these, or all but this one: before a function, a method, a type, an extension or a constant. Several `@cfg` have to hold together |
| `@no_grad`, `@custom_grad(f)` | Autodiff control (see 07 §7.5) |
| `@kernel` | **(planned after 0.1)** Function compiled for the GPU ([07 §7.8](07-ai.md#78-custom-gpu-kernels-planned-after-01)) |
| `@export("name")` | Export a function with the C ABI under the symbol `name` |
| `@tool` | Make a tool for a language model from a function: `fun f(…)` gets `fTool()` ([07 §7.6](07-ai.md#typed-output-tools-and-chats)) |

### Slow code

Code that makes a program many times slower than it needs to be is a compile error,
like an unused variable. Each rule is a pattern whose cost was measured, and each error
names the faster way to write the same thing:

| Pattern | Why it is slow | Write instead |
|---|---|---|
| `xs.removeAt(0)` inside a loop | moves every element each time: n² for n elements | a `Deque` and `q.popFront()` |
| `xs.insert(0, x)` inside a loop | the same, at the front | a `Deque` and `q.pushFront(x)` |
| `xs.contains(x)` or `xs.indexOf(x)` inside a loop, where the local list `xs` grows in a loop | searches a list that keeps getting longer: n² | a `Set` (or a map from value to index) |
| `m.keys().contains(k)` | builds a list of every key, then searches it | `m.containsKey(k)` |
| `s.chars()[i]` inside a loop | builds a list of every character on each iteration | `let cs = s.chars()` before the loop |

The rules look only at the code, never at the machine, so a program compiles the same
everywhere. A list declared inside the loop, which starts empty on every iteration, and
a constant index such as `s.chars()[0]` are not reported. Where a slow pattern is
intended (a test that compares against a simple model, say), `@allow(slow)` on the
function turns the rules off inside it. The errors are reported only when the program
has no other error; `suraes repl` does not report them.

The compiler also makes some common patterns fast instead of rejecting them:
`s += t` on a string in a local variable, and `xs += ys` on a list in a variable, an `inout`
parameter, a field or an element of a list, add in place when that place is the only owner,
so building a string or a list in a loop takes linear time. A string in a field is copied at
each `+=`: build it in a local variable, or as a `[UInt8]`.

## 6.4 Tests

```suraes
@test
fun softmaxSumsToOne() {
    let p = softmax(tensor([1.0, 2.0, 3.0]))
    assert((p.sum() - 1.0).abs() < 1e-6)
}
```

- Tests may live in the same file (compiled only for `suraes test`) or in the `tests/` directory.
- A file in `tests/` imports the modules of `src/` and, after them, the modules of its own folder: helpers shared by the tests (`import fixtures` is `tests/fixtures.sur`, `import support.db` is `tests/support/db.sur`) live there instead of in `src/`. A file without `@test` is not run. `src/` cannot import them; the same holds for `benches/`.
- `assertEq(a, b)` shows a readable diff on failure; `assertEq(f(x), y, "for {x}")` also says which case it was.
- `assertClose(a, b, tol: 1e-5)` compares floats, or tensors of the same shape element by element, with an absolute tolerance; NaN is never close.

**Fixtures.** A test's parameters are filled by `@fixture` functions of the same file with the same names. A fixture may itself take fixtures; each one a test needs is created once, before the test, and dropped after it, so a fixture that holds a `Drop` class cleans up after every test. A fixture that returns `Result` and fails stops the test with its error.

```suraes
class Store: Drop {
    path: String
    fun drop() {
        fs.remove(self.path).ok()
    }
}

@fixture
fun store() fails -> Store {
    fs.writeText("test.db", "")?
    ok(Store(path: "test.db"))
}

@test
fun saves(store: Store) {
    assert(fs.exists(store.path))
}
```

**One test.** `suraes test --only NAME` runs the tests called `NAME`, in the project or in the files given; files without one are not compiled.

**Leaks.** Every test is checked for leaks: when the test and its fixtures have returned, every string, list, map, set, class or enum object, and closure it made must have been freed, or the test fails with the number of blocks it kept (`error: test `adds` leaked 1 block(s)`). A reference cycle of class objects is the usual cause; break it with a `weak` reference. `import std.testing` measures one piece of code:

- `testing.assertNoLeaks { … }` runs the code once to warm up and three more times, and panics if the number of live blocks grew;
- `testing.allocsPerRun { … }` returns how many blocks the code allocates per run (like Go's `testing.AllocsPerRun`), so a hot path can be pinned with `assert(testing.allocsPerRun { … } == 0)`;
- `testing.liveBlocks()` returns the number of live blocks now.

**Every program is checked for leaks, always.** The runtime counts the blocks of program values, and when `main` returns (with `ok` or with `err`) every one must have been freed: otherwise the program reports `error: memory leak: N block(s) of program values were not freed when `main` returned` and exits with code 1. This holds for `suraes run`, for tests, for built programs, and for the compiler itself, and it cannot be turned off: a leak is an error, not a warning. `SURAES_LEAKS=trace` also lists those blocks (size, address, first words, and text) and counts them by size; `SURAES_LEAKS=strict` does the same and also stops the program with code 134 when a block is freed twice. `SURAES_MAX_RSS=<bytes>` fails the program, at the same point, if its peak memory was higher (Linux and macOS). While a program has one thread, counting costs one add per allocation and per free; once tasks run, an atomic add (about 5% on binary-trees, which does little but allocate). Values in an arena, the runtime's own memory, tensors (counted by the tensor runtime itself), and a program that ends with `process.exit` or a panic are not checked.

**Snapshots.** `testing.snapshot(value)` (`import std.testing`) compares a string with the one saved in `snapshots/<file>/<test>.snap` next to the test file. The first run saves it; later runs fail on the first line that differs. `suraes test --update` saves the new values instead. Give each snapshot of one test its own `name=`.
- `suraes bench` runs every `@bench` function in batches that grow until a batch takes at least 0.5 s, and prints the time per call. In a project it uses the files in `src/`, `tests/`, and `benches/` that contain `@bench`.

## 6.5 Tooling: a single `suraes` command

| Command | Purpose |
|---|---|
| `suraes new <name> [--kind cli\|lib\|app\|server]` | Create a new project: `suraes.toml`, `src/main.sur` and a module (with `--kind lib`, a package: `src/lib.sur`; with `--kind app`, an app with the `ui` package, and with `--kind server`, an HTTP API with `web` and `sqlite`, each with one screen or feature laid out as every other is to be), a test in `tests/`, a README, an `ARCHITECTURE.md` (a map of the code and its rules, see [Project layout](../project-layout.md)), `.gitignore`, and a GitHub Actions workflow (`.github/workflows/ci.yml`, with [setup-suraes](https://github.com/ilhamelmujib/setup-suraes)) that checks the formatting and the module names and runs the tests, with a token that may only read the repository (`permissions: contents: read`). The folder becomes a git repository unless it is already inside one or git is missing |
| `suraes run [file.sur]` | Compile (fast backend) and run. A single file without a project also works. `--sandbox` (macOS, and [Windows](#suraes-on-windows)) runs it in the system sandbox: it reads and writes only in the folders named with `--allow DIR`; it cannot read other files (the home folder, /etc, /Volumes; the system libraries stay readable), start other programs, send signals to other processes, or reach other services such as the pasteboard or ssh-agent; and it has no network unless `--net` is given (then TCP, UDP, and name lookups). For a program you did not write, or one a model wrote |
| `suraes build [--release]` | Binary. `--release` = LLVM backend + full optimization |
| `suraes build --target wasm32` | For the browser/edge |
| `suraes build --target x86_64-windows` | A Windows `.exe` (x86-64), linked with MinGW-w64: `x86_64-w64-mingw32-gcc` when building on Linux or macOS, `gcc` on Windows ([Suraes on Windows](#suraes-on-windows)), or `$CC`. The executable needs no MinGW DLLs |
| `suraes build --target aarch64-ios` / `aarch64-ios-sim` | An iOS executable (iOS 15 and later, `$IPHONEOS_DEPLOYMENT_TARGET` may raise it) for an iPhone or iPad, or for the simulator on an Apple-chip Mac, linked with Xcode's `clang` (`xcrun -sdk iphoneos`/`iphonesimulator`). Runs in the simulator with `xcrun simctl spawn booted ./program`; for a device it must be signed and put in an app. iOS runs no other programs, so `std.process` returns an error there |
| `suraes build --target aarch64-android` / `x86_64-android` | An Android executable (Android 9, API level 28, and later; `$SURAES_ANDROID_API` may raise it), linked with the `clang` of the Android NDK: `$ANDROID_NDK_HOME`, `$ANDROID_NDK_ROOT`, or the newest in the `ndk` folder of the Android SDK (`$ANDROID_HOME`, or Android Studio's usual place). Runs on a device or emulator with `adb push program /data/local/tmp/ && adb shell /data/local/tmp/program`; its pages are aligned to 16 KiB, as Google Play requires |
| `suraes build --lib -o lib.a` / `-o lib.so` | A library of the program's `@export` functions with the Suraes runtime in it, for a program written in another language: static (`.a`, every target) or shared (`.so`, Linux and Android). The runtime starts on the first call of `suraes_init()` (the library has no `main`), and a thread the runtime did not start calls `suraes_thread_attach()` before it calls a Suraes function. Functions borrow their arguments; a `String` they return belongs to the caller (`suraes_str_release`). `--entry NAME` also exports `fun main()`, as the C function `NAME`, unless the main file exports that name itself: `suraes app` starts an app on a phone with it |
| `suraes bind [file.sur] [--ios] [--android] [--c]` | The `@export` functions as a library for apps, with the code that calls them, in `build/bind` (`-o dir`). `--ios`: a Swift package (`Package.swift`, `<N>Core.xcframework` for iPhones and the simulator, and `enum <N>` with a static function per export). `--android`: a Gradle module folder (`src/main/jniLibs/{arm64-v8a,x86_64}/lib<n>.so` and `object <N>` in Kotlin, package `--package`, default `dev.suraes.<n>`, called through JNI). `--c`: `<N>Core.h`, a module map and `lib<n>.a` for this machine. `<N>` is the project's name in UpperCamelCase (`--name`). The types that cross are `Int`, `Int32`, `Double`, `Bool` and `String`, in and out, and no result; others are refused, with the function named. A call costs about 3 ns from Swift and 12 ns from Kotlin (JNI itself: 9 ns); a 5-character `String` there and back 39 ns and 80 ns |
| `suraes app ios` / `android` / `run` / `build` | Builds and runs an app made with the [`ui`](https://github.com/ilhamelmujib/suraes-packages/tree/main/ui) package: `ios [run] [--sim \| --device] [--release]` for an iPhone or the simulator, `android [run] [--release] [--abi a,b] [--aab] [--emulator AVD]` for a phone or an emulator, `run` and `build` for this computer. The work is done by the `tools/app` program of the `ui` version the project depends on, built once and kept in the cache folder; the `[app]`, `[app.ios]` and `[app.android]` tables of `suraes.toml` configure it. `--project DIR` names another project folder |
| `suraes check [--json]` | Check a program without building it; in a library, `src/lib.sur` and what it imports. With `--json`, every error is one JSON object per line: `file`, `line`, `col`, `endLine`, `endCol`, `severity`, `code`, `title`, `message`, `notes`, `docs` (the code's page), and `fix` (`line`, `col`, `endCol`, `text`: a replacement) when the compiler knows one, such as the new spelling of old syntax. The exit code is 1 if there are errors |
| `suraes explain [code]` | List the [error codes](../errors/README.md), or name one (`suraes explain E0301`) and link to its page, which has a wrong and a right example |
| `suraes test` / `suraes bench` | Tests / benchmarks |
| `suraes fmt` | The **official formatter, with no options**. One style for everyone. `--migrate` rewrites old syntax the new way (`fn` → `fun`, `match` → `when`, `and` → `&&`, `int` → `Int`, `{k: v}` → `[k: v]`, `0..n` → `0..<n`, `extend` → `extension`, library names such as `xs.len()` → `xs.count`); `--migrate --program main.sur files…` does the same for the modules of one program. `--wrap` also breaks the lines wider than 100 columns (a long call, list, chain, import or one-line block; imports not in a project whose `suraes = ` bound also takes a version before 0.7); it has no settings, and `suraes fmt` without it accepts what it wrote |
| `suraes fix [--check] [file.sur…]` | Writes shorter what the language lets be shorter, in the project's files (`src/`, `tests/` and the programs in `examples/`) or those given: `f(gap=8)` → `f(gap: 8)`, `Enum.case` → `.case` where the enum is known, `some(x)` → `x` where an optional is asked for (an argument, an assignment, a returned value, an element of a list or tuple) and in `x == some(1)`, `[a] + xs` → `[a, ..xs]`, `var l = []` with the `l.push(x)`, `if` and `for` that fill it right after → one list literal, `var l = []` with one `for` that only does `l.push(x)`, also in an `if` → `[x for … in … if …]` where that fits on a line, `n = n + x` → `n += x`, `m[k] = (m.get(k) ?? []) + [x]` → `m[k, or: []].append(x)`, `take f: () -> ()` → `f: () -> ()` and no `let g = f` with such a parameter, `(a.f)(x)` → `a.f(x)`, `let me = self` in a class → `self`, `if let some(x) = e` → `if let x = e` (also `while let`, `let … else`, and `let some((a, b)) = e` → `let (a, b) = e`), `if let some(_) = x` → `if x != nil`, `some(.case) -> …` and `some((a, b)) -> …` in a `when` without the `some`, `let _ = f()` → `f()` unless `f()` is a `Result`, `-> Result[T, E]` → `fails E -> T`, `r: Result[T, E]` → `r: T fails E`, `(x ?? "").parseInt().ok()` → `x?.parseInt().ok()` (and `trim`, `lowercased`, `uppercased` where they mean the same), `align=.center` → `.center` for a view (a function with a capital), `{ x -> s.send(x) }` → `s.send` for a closure that only hands its values on, no `ok(…)` round what a function gives back or a value given where a `Result` is asked for, no `ok(())` at its end or after `return` and `{}` for it in a `when`, `let x = when r { ok(v) -> v, err(e) -> return 0 }` → `let x = r else { e -> return 0 }` (`r?` where the `err` is only passed on), `let x = r.ok() else { … }` → `let x = r else { … }`, and no `else { "" }` in a text (`"{a}{if on { "!" }}"`). Each program is checked again afterwards, and a change that does not fit is taken back; a file with errors stays as it is. In a project whose `suraes = ` bound also takes a version before 0.7, nothing is written that needs 0.7. `--check` changes nothing, counts the places and fails if there are any |
| `suraes lint` | Reports the modules of the project (files and folders in `src/` and `tests/`) whose name is a catch-all (`util`, `utils`, `common`, `misc`, `helper`, `helpers`), and fails if there are any ([Project layout](../project-layout.md#no-catch-all-modules)). The checks that need types, such as slow code (`@allow(slow)`), are errors of `suraes check` and `suraes build` |
| `suraes add <package>[@version]` | Add a dependency: an official package by name, or any package with `--git URL` / `--path DIR` |
| `suraes doc` | Documentation from `///` comments. `--check` writes nothing and reports what is missing or wrong, and compiles the complete programs in the comments ([Doc comments](../doc-comments.md)) |
| `suraes repl` | Interactive REPL (since Phase 1) |
| `suraes ai "request" [file.sur]` | A local model (a GGUF file: `--model`, or `$SURAES_AI_MODEL`) writes a program for the request, with the language reference for models (website/llms-full.txt) as its system message. The program is checked (`suraes check --json`), built, and run (`--no-run`: not run); when it does not compile or stops with an error, the model sees the errors and writes it again, for at most three rounds (`--rounds N`). With a file, the model changes that program, or writes a new one there, and the file is replaced, formatted, only when the program works. `--cpu` runs the model on the CPU. The program of the command is embedded in `suraes` and built once, then cached in `$TMPDIR`; so is the model's cache of the system message (`Llm.saveCache`), so that a request only reads the request |
| `suraes chat` | A conversation with a local model (the same GGUF file as `suraes ai`) in the terminal: each answer appears as it is written, and the conversation stays in the model's cache until `/reset` (`/exit` or Ctrl+D quits; a line `"""` starts a message of several lines, until the next `"""`). Models that think before they answer (Qwen 3, Qwen 3.5) answer without thinking unless `--think`, which shows the thinking dimmed. `--reference` gives the model the Suraes language reference (website/llms-full.txt) in its system message; it is read once for each model and then kept in a cache file in `$TMPDIR`. `--system TEXT` sets the system message, `--context N` the most tokens of a conversation (8192; a full one starts over), `--cpu` runs the model on the CPU. With `--json` the command speaks JSON lines, for editors: requests `{"type": "send", "text": …}`, `{"type": "stop"}` (the answer being written ends after its current token) and `{"type": "reset"}` on stdin; events `loading` (with `model`, or `stage: "reference"` while the reference is read), `ready` (with `model`, `device`, `context`), `thinking` and `piece` (with `text`), `done` (with `tokens`, `seconds`, and `stopped`), `reset`, and `error` (with `message`) on stdout |
| `suraes notebook` | **(planned after 0.1)** Jupyter kernel, important for AI users |
| `suraes serve` | Serves a local model (a GGUF file: `--model`, or `$SURAES_AI_MODEL`) over HTTP with the OpenAI API, so that its SDKs, Open WebUI, and editor extensions use the model on this machine: `POST /v1/chat/completions` (messages with roles `system`, `developer`, `user`, `assistant`, `tool`; text content or a list of text parts; `max_tokens`/`max_completion_tokens`, `temperature`, `top_p`, `top_k`, `repetition_penalty`, `seed`, `stop`; `"stream": true` sends server-sent events ending with `data: [DONE]`, and `stream_options.include_usage` adds a usage chunk; `tools` with `tool_choice` and `parallel_tool_calls` for models that write calls as Qwen 2.5, 3 and 3.5, Llama 3, or Mistral do: the answer's `tool_calls` name only tools of the request, and their arguments are streamed), `POST /v1/completions` (not streamed), `GET /v1/models`, `GET /health`. Conversations are written with the chat template of the model file; `chat_template_kwargs` and `reasoning_effort` are passed on to it, and a conversation that it refuses, or that is longer than the context, is answered with status 400. Thinking models (Qwen 3, Qwen 3.5) answer without thinking unless `--think` or a request's `chat_template_kwargs.enable_thinking` / `reasoning_effort` asks for it; the thinking is sent as `reasoning_content`. Requests are answered one at a time; a client that goes away stops its answer. `--host` (127.0.0.1, this machine only), `--port` (8080; `0` picks a free one), `--context N` (8192), `--cpu`, `--name ID` (the model's id; default: the file name), `--adapter FILE` (a LoRA adapter saved by `Adapter.save`). Any API key is accepted, and every request is logged with its status and time |
| `suraes transcribe file.wav…` | The text of the speech in WAV files, with a Whisper model on this machine (a whisper.cpp `ggml-*.bin` file: `--model`, or `$SURAES_WHISPER_MODEL`; see [07](07-ai.md#speech)): plain text, `--timestamps` (`[00:01.20 --> 00:04.88] text`), `--srt` (SubRip subtitles), or `--json` (one object per piece: `file`, `language`, `start`, `end`, `text`). `--language CODE` sets the language spoken (`en`, `id`, `de`, …; `auto`, the default, finds it from the first 30 seconds), `--translate` writes the text in English (multilingual models), `--prompt TEXT` gives names and terms the speech may contain (Whisper's initial prompt). `--mic` records the microphone until Enter, or the end of the input, and writes its text (macOS); the VS Code chat panel's microphone button runs it. `--cpu` runs the model on the CPU |
| `suraes lsp` | Language server (VS Code, Neovim, JetBrains, …); the VS Code extension also has a chat panel that runs `suraes chat --json` |

> **Implementation status (Phase 2.9):** `suraes build <file.sur> [-o output]` exists, with a Cranelift backend (not yet LLVM), for a subset of the language (including closures, generics, `Result`, `any` types, `class`, `std.fs`, `Set`, `defer`, `arena`, `spawn`, `par for`, `std.json`, `std.http`, tensors and `std.ai`, as well as `import c` and `import py`). Since Phase 3c the Rust compiler (interpreter and Cranelift) has been removed: `suraes build` uses Suraes's own backend, `suraes run` builds and then runs, and `suraes repl` compiles each input.

### Suraes on Windows

The Windows archive (`suraes-<version>-x86_64-windows.zip`) holds `bin\suraes.exe`, for
Windows 10 and later on x86-64. Unpack it and put its `bin` folder on `PATH`.

- **A linker:** `suraes` links with the `gcc` of [MinGW-w64](https://www.mingw-w64.org/),
  taken from `PATH`: [WinLibs](https://winlibs.com/) (`winget install BrechtSanders.WinLibs.POSIX.UCRT`),
  [MSYS2](https://www.msys2.org/) or [w64devkit](https://github.com/skeeto/w64devkit).
  The environment variable `CC` names another one. The programs it makes are single
  `.exe` files that need no DLL of MinGW.
- **Paths** may be written with `\` or `/` (`suraes run src\main.sur`); what follows `--`
  goes to the program unchanged.
- **Line ends:** a source file with `\r\n`, as git checks files out on Windows, is the
  same program as with `\n`.
- **Packages** (`suraes add`, `suraes update`, a build with dependencies) need
  [Git for Windows](https://git-scm.com/download/win): `git`, and the `sh` that comes
  with it, which `suraes` finds also when it is not on `PATH`.
- **Caches** are in `%LOCALAPPDATA%\suraes`, and packages in `%USERPROFILE%\.suraes`.
- **Apps:** `suraes app` makes the web and Windows builds of an app there, and `suraes app run` starts
  it; it needs Git for Windows, like packages. The other kinds of app are built on macOS or Linux.
- **`suraes run --sandbox`** runs the program in an AppContainer: it writes only in the folders of
  `--allow`, does not see your other files, starts no programs, and has no network without
  `--net` (and then none to `127.0.0.1`). It can read what Windows lets every AppContainer read,
  such as the Windows folder and `Program Files`.
- **Windows itself differs:** a file that is open cannot be removed or replaced, and a
  connection to a port nobody listens on is refused only after about two seconds.

A program for Windows can also be built on macOS or Linux with `--target x86_64-windows`.

### `suraes.toml`

```toml
[package]
name = "sentiment"
version = "0.1.0"
license = "MIT"
suraes = ">=0.3, <0.4"        # optional: the Suraes versions this works with

[dependencies]
tokenizers = "1.2"

[python]                      # optional: only when using import py
requires = ["numpy>=2.0", "transformers>=4.50"]
venv = ".venv"
```

- The lock file `suraes.lock` is generated automatically for reproducible builds. It records, for each git package, the commit and a `sum = "sha256:…"` of the package's files (a hash of the sorted list of file hashes, like Go's `go.sum`), and every build checks that the files it reads still have that sum: a changed file stops the build with a message instead of being used. A suraes.lock from an older Suraes has no sums; they are added at the next build.
- **Implementation status (Phase 3b.5):** dependencies from git (`tok = { git = "URL", tag = "v1" }`, also `branch`/`rev`, and `dir = "redis"` for a package in a folder of the repository, so one repository can hold many packages) or from a directory (`{ path = "../x" }`), with `suraes add`/`update` and `suraes.lock`. Git packages are kept in one cache per machine, `~/.suraes/cache` (`$SURAES_CACHE` replaces it): a bare mirror of each repository in `git/` and the files of each commit used in `src/<repository>/<commit>/`, which every project reads in place, so a package version is downloaded once and a locked one builds offline. To clear the cache, delete the folder; the next build fetches what it needs. Folders `build/deps/` of older projects are no longer used and can be deleted. Registry versions (`tokenizers = "1.2"`) are not supported yet.
- `suraes = ">=X.Y"` or `suraes = ">=X.Y, <X.Z"` in `[package]`: the oldest Suraes the project or package works with, and optionally the first one it was not checked with (versions are `X`, `X.Y`, or `X.Y.Z`). A Suraes outside the range refuses to build it, and refuses to add a dependency it does not fit, with a message naming both versions; `SURAES_ALLOW_NEWER=1` lets a Suraes past the `<` bound try anyway. A pre-release (`0.4.0-dev`) counts as its release, so `<0.4` refuses it too. Official packages always give the `<` bound (see [§6.7](#67-versions-and-stability)).
- Official packages: `suraes add redis` (or `redis@0.2.1`) looks up the release tags `NAME-vX.Y.Z` of [suraes-packages](https://github.com/ilhamelmujib/suraes-packages), takes the newest one this Suraes can build (or the version asked for), and writes `redis = { git = "…/suraes-packages.git", tag = "redis-v0.2.1", dir = "redis" }`. Pre-release tags are skipped. `SURAES_PACKAGES_REPO` replaces the repository (a mirror or a local copy). A registry server (for example, `pkg.suraes.dev`) is **planned**; other packages come from git or a local folder.

## 6.6 C interop

```suraes
import c "math.h"

fun main() {
    let x = unsafe { c.cbrt(27.0) }        // C functions are called inside unsafe
    print(x)                               // 3.0
}
```

- The compiler reads C headers directly, with no hand-written bindings. This follows one of Zig's strengths. The standard C headers (`math.h`, `stdlib.h`, …) come built in; the program's own headers are read for function prototypes, `typedef`s, and `struct`/`enum` names.
- Type mapping: `int`→`Int32`, `long`→`Int64`, `size_t`→`UInt64`, `ssize_t`→`Int64`, `double`→`Float64`, `char*`→`*UInt8`, `struct`→a struct with C layout, and so on.
- Linked libraries are listed in `suraes.toml`: `[c] link = ["m", "openblas"]`.
- Exporting a Suraes function to C: `@export("suraes_add") public fun add(a: Int32, b: Int32) -> Int32`. The argument is the C symbol name; `suraes build --lib` writes an object file with only the exported functions.
- Recommended pattern: wrap C calls in safe Suraes functions once, in a single module.

## 6.7 Versions and stability

Suraes and its packages follow [semantic versioning](https://semver.org/), with these
rules while the version is `0.x`:

| Release | Suraes | A package |
|---|---|---|
| Patch (`0.3.1`) | never breaks code that worked: fixes only | the same |
| Minor (`0.4.0`) | may break code; every such change is listed under **Breaking** in the CHANGELOG with how to move, and `suraes fmt --migrate` rewrites it where it can | the same, and the package's `suraes = ">=…, <…"` names the Suraes versions it was checked with |
| Removal | a feature is deprecated (with a warning) in one minor release before it goes in the next | the same |

- A program that uses packages is safe to rebuild: `suraes.lock` pins every package's
  commit, and a package past its `<` bound is refused instead of failing to compile.
- When Suraes `0.N` comes out, the official packages are tested with it and released
  again with `<0.N+1` (only the bound changes, in a patch release) or with the changes it
  needs (a minor release).
- **Editions (planned for 1.0, not implemented yet):** after 1.0, breaking changes will
  only come in a new edition (`edition = "2027"` in `[package]`), packages of different
  editions will use each other, and `suraes fix --edition` will migrate code. Code that
  compiles under an edition will keep compiling with every later Suraes.
