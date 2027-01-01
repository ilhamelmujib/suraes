# Changelog

All notable changes to Suraes are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the
project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html). While the
version is `0.x`, a minor release may break code: every such change is listed under
**Breaking**, with how to move ([the rules](docs/reference/06-modules-tooling.md#67-versions-and-stability)).

## [Unreleased]

## [0.7.0] - 2027-01-01

### Breaking

- **`Float` is a number of 32 bits everywhere.** Only `Float(x)`, parameters and results were rounded; the result of an
  operation, or a literal in a list, kept the digits of a `Double`, so `let xs: [Float] = [0.1]` had `xs[0] != Float(0.1)`.
  Now every operation rounds. A `Float` also prints (and goes into JSON) with its own shortest digits: `0.1`, not
  `0.10000000149011612`. To move: a computation that needs the digits of a `Double` should say `Double`.
- **`Block.feedForward` of `std.ai.llm` is optional:** a block has either `feedForward` or `experts`. To move: a
  constructor call stays as it is; reading it takes `if let f = block.feedForward { … }`.
- **`Llm.chat` and `Llm.ask` can fail:** they write the conversation with the template of the model file, which may refuse
  it. To move: add `?` after the call. `thinking` of `Llm.chat` and `Chat` is a `Bool?`: without it, the model thinks if its
  template says so. The calls of a `Chat` are in `toolCalls` of its messages, not in their `content`, and the
  thinking is in `reasoning`.
- **A constant in a pattern is an error:** `LIMIT -> …` in a `when` made a new variable named `LIMIT`, which every value
  matches, without a word. To move: `x if x == LIMIT -> …`.
- **Two methods of one name are an error.** In a type, or in it and an `extension` of it, the last one silently won. To
  move: give one of them another name. A downloaded package with the mistake still builds in the programs that use it.
- **Private fields and methods are private.** The reference always said that a field or method
  without `public` belongs to its module, but the compiler did not check it. Now reading,
  writing or calling one from another module is an error (E0203), and so is a constructor
  call, `with` or pattern that names a private field. To move: mark the member `public`, or
  `internal` for the other modules of its package; the error names the member and its module.
  A member that a protocol of the type declares stays usable. A package is checked when it is
  built itself, so one that has not moved still compiles in the programs that use it, but its
  members without `public` can no longer be used from outside.
- **Asking `nil` of a value that never is `nil` is an error:** `if let x = name`, `let x = name else { … }` and
  `name == nil` for a `name: String`. Such a question stayed behind, always answered the same, when a type lost its `?`.
  Only a project's own files are checked, not the packages it downloads.
- **Lists of narrow numbers are as small as their numbers:** an element of `[Int32]`, `[UInt32]` and `[Float]` takes 4 bytes,
  of `[Int16]` and `[UInt16]` 2, and of `[Int8]` 1, where each took 8. Code that reads the memory of such a list by its address
  (`std.unsafe`) has to change with it; the `openai` package up to 0.2.3 does so for embeddings in base64.

### Added

- **A model gets its conversations in its own form:** `Llm.chat`, `ask`, `askAs`, `Chat`, `suraes chat` and `suraes serve` write
  them with the chat template of the model file (Jinja) instead of always ChatML. `std.ai.template` reads such templates, and gives
  the text of Jinja2 for the 96 compared, but for two with odd corners; control tokens in what users and tools write stay text, and a template
  that runs or grows without end is an error. `model.chatPrompt(messages)` shows the prompt, `model.useTemplate(…)` sets another
  template or options for it. `Chat` also reads tool calls in tags, as Qwen 3.5 writes them.
- **`suraes serve` lets programs give the model tools:** `tools`, `tool_choice` and `parallel_tool_calls` of the OpenAI API work, also
  streamed, for models that write calls as Qwen 2.5, 3 and 3.5, Llama 3, or Mistral do. A call always names a tool of the request, and calls in
  JSON fit its schema. `model.answer(messages, tools: …)` of `std.ai.llm` is the same in a program: it gives the calls back and runs none.
  A conversation longer than the context is an error with the two numbers; the answer was empty before.
- **`Chat` calls tools with Llama 3 and Mistral models:** calls are read and written in JSON alone, after `[TOOL_CALLS]` in a list, and as
  `[TOOL_CALLS]name[ARGS]`. `std.ai.text` reads the tokenizers of Mistral Nemo and later (`tekken`).
- **`nn.ropeScaled(x, divide)`** is `nn.rope` with a number for each pair that divides its angle, on the CPU, the GPU, and in `grad`.
- **What is asked for reaches further in:** `x.map { .text(it) } ?? .nothing` and `[.keep(x)] + ids.map { .stop(it) }` take the enum from
  what is returned, `let p: Point = json.decode(text)?` reads a `Point`, and `done.map { path }` for a `Result[(), E]` needs no `_ ->`.
- **`time.steady()`** is a clock that only goes forward, to measure with. **`varint` and `zigzag`** in the `Reader` and `Writer` of
  `std.bytes` are numbers in as many bytes as they need.
- `import std.{bytes, time}` imports several modules, `suraes check src/a/b.sur` checks one module of a project, and a method named `take`
  is called as `take(…)` in its type.
- **`by[day, or: []].append(note)` and `count[word, or: 0] += 1`:** the value of a key in a map, with what a key has that is not
  there yet. Changed in place, it is put in the map first, and a list grows without a copy (`m[k] = (m.get(k) ?? []) + [x]` copies the
  whole list each time). Read, it is `m.get(k) ?? d` and puts nothing in the map. The key is worked out once, and the value
  after `or:` only when it is needed. Not for maps of class objects.
- `Set` has `addAll(list)`, `union`, `intersection`, `difference` and `isSubset`.
- `net.text(bytes, cut: true)` reads bytes that end within a letter, such as the first part of a file, and `net.anyText(bytes)` any
  bytes, with `�` for what is not UTF-8.
- `Int.max` says that the largest `Int` is `Int.MAX`.
- **`std.fs.watch` tells when something changes in a folder:** `for paths in Watcher.open("src", skip: [".git"])? { … }`, with
  what is in the folders in it, on macOS (FSEvents), Linux (inotify) and Windows (`ReadDirectoryChangesW`). Changes that belong
  together come together; `wait(seconds)` has a limit, and another task may `close()` it.
- **`std.fs` knows what is in a folder:** `fs.info(path)` (what it is, its size, the space it takes, when it was changed, who
  may read it), `fs.entries(folder)` (the names with what each is), `for e in fs.walk(folder)` (everything in it and in the
  folders in it, links not followed, an unreadable folder told by `e.error`), `fs.copy`, `fs.removeFolder`, `fs.realPath`,
  `fs.makeLink` and `fs.linkTarget`. In WebAssembly too, without the links.
- **The way back from a tangent.** `x.asin()`, `x.acos()`, `x.atan()` and `y.atan2(x)` give the
  angle, in radians; `x.log2()` is the logarithm to base 2.
- **An enum can hold parameters:** `grad`, the optimizers, `m - lr * g`, `.to`, `.save` and `load` take a model with
  `layers: [Layer]`, where `enum Layer { linear(Linear[?, ?]), scale(by: Float[?]), relu }`. The gradient is in the same case.
  The reference said so, but `grad` gave an error.
- **Names for the parts of a tuple:** `fun best() -> (row: Int, loss: Double)`, `best().row`, `(row: 3, loss: 0.2)`. The names are
  labels: `(3, 0.2)` fits too, and `.0`, `let (r, l) = t`, `==` and JSON are as before. `print` shows them.
- **Views know their place in the code, in an editor's preview.** With `SURAES_PLACES=<function>` beside `SURAES_KEEP` (set by
  `suraes app preview`), the compiler gives every view that the program's own files make to that function, with the
  place that makes it ("src/main.sur:12:5"). An editor can so go from what is pressed in the preview to its code.
- **`std.bytes`**: a `Reader` and a `Writer` for numbers in binary data, in either byte order, one by one or a whole
  column at once (`r.float32s(n)`), with an error that says where the data ends too soon.
- **A line that starts with `.name` after a `let` or `var`** is a line of its own when it is no further in than that:
  `let m = f()`, and under it `.found(m)` as the value of the block. It was read as a method of the line before.
- **An argument with a name that is where it belongs counts as a position**, so the next needs no name:
  `.plot(folder: "a", paths)`. It was "given twice".
- **`f(…) []`** gives a call an empty list, as `f(…) [ a ]` one with an element; it was read as an index.
- **A closure may take a function**: `{ name: String, f: ((Double) -> Double) -> … }`, its type in brackets.
- **`Float.fromBits`**, which was documented and not there.
- **`Ad fails` as a type**, for `Result[Ad, Error]` in a parameter, a field, a `let` or a case with several values:
  `loaded(Ad fails, now: Int)`, `deleted(id: String, fails)`. `suraes fix` writes it, and the shorter `?.` chains.
- **Conditions with several `let`:** `if let u = find(id) && u.isActive && let m = u.mail { … }`. Each part sees what
  those before it bound, and `while` takes them too. The names were unknown after the `&&` before.
- **A `.name` may go on with methods:** `color: .accent.opacity(0.5)` where a `Color` is asked for, for
  `Color.accent.opacity(0.5)`, also for a case of an enum. It was an error, or taken for a case of another enum.
- **`std.json.text`**: `pretty`, `compact` and `find(text, "$.items[*].id")` work on JSON as it is written, so
  that a number beyond 2^53 stays the number it is.
- **`httpclient.Response`** has `headerLines`, each header as it came (two `Set-Cookie` were joined and could
  not be told apart), `values(name)`, and `timing`: how long connecting, TLS, sending, waiting and receiving took.
- **Client certificates in TLS 1.3**: `tls.Config(identity:)` and `Client(identity:)` show one to a server that
  asks; `tls.ServerConfig(asksClient: true)` asks, and refuses a client without one.
- **RSA keys for `tls.identity`**, next to P-256 ones, for a server and for a client: `RSA PRIVATE KEY` and `PRIVATE KEY` as
  `openssl` writes them.
- **A TLS 1.3 server in `std.tls`**: `tls.server(conn, cfg)` with a certificate from a PEM file, or one that
  `tls.selfSigned(name)` makes on the spot. `tls.Config(fingerprint:)` and `Client(fingerprint:)` pin a
  server's certificate by its SHA-256 instead of the chain and name checks.
- **UDP in `std.net`**: `net.udp(addr)` sends and receives datagrams, joins multicast groups on every network, and
  `net.addresses()` lists the computer's own: what a program needs to find others on the local network.
- **`File.open(path, mode: 0o600)`** makes a file that only this user may read.
- **`std.decimal`**: exact decimal numbers for money. `decimal.exact("0.1") + decimal.exact("0.2")` is `0.3`; up to 18 digits,
  `+ - * /`, rounding as banks or schools do it, sharing out without losing a cent, and no allocation.
- **An enum, and a type of your own, as a field of `@derive(Record)`:** an enum with raw values and `@derive(Record)` is read
  by its raw value, and a type that implements `RecordField` says itself how it is read. `Decimal` does.
- **`[T: Add]`** and the other operator protocols as bounds: `fun total[T: Add](items: [T], zero: T) -> T` may use `+`.
- **`tls.clientOver`** runs a TLS handshake that another protocol carries in its own packets, as SQL Server's does.
- **A debugger, `suraes dap`**, which speaks the Debug Adapter Protocol, so an editor can use it: it stops at a line, with
  a condition (`count > 10`) or only to write a message (`count is {count}`), steps over, into and out of functions,
  pauses, shows where the program is and the variables of every function it is in, and stops at a panic before anything is undone. The
  program is built apart with places to stop at; other builds are not changed by it. On macOS and Linux, and with a
  `runner` in `launch` also an app that runs on the iOS simulator, on an iPhone, on Android or in a browser (`suraes app ios debug`, `suraes app android debug`, `suraes app web debug`).
- **`suraes new --kind app` starts from the new forms:** a plain `fun main()`, lists after the call with `if` and `for` in
  them, and `var` as the state. The screens of the playground are written the same way.
- **`suraes test --only NAME`** runs one test: files without a test of that name are not compiled.
- **Closures are kept without `take`.** `fun button(label: String, onTap: () -> ()) -> Button = Button(label, onTap)`
  was an error ("parameter `onTap` is only borrowed"). Now a function may store, return or capture a parameter that
  is a function: the compiler sees which ones do, also through the functions they pass it to, and the lambdas given
  to those copy what they capture. `take` still works there. `suraes fix` takes it out, and the
  `let tap = onTap` that was needed to use such a parameter in a closure.
- **Compiler messages write the type of a function as the language does**, `(Int) -> Int` for what was `fn(Int) -> Int`.
- **A `.case` needs no name where only one parameter takes it:** `Text("Hi", .title, .center)` for
  `Text("Hi", .title, align: .center)`, `Row(.center, gap: 8) [`. `suraes fix` takes the names out for views.
- **`fails` says that a function can fail.** `fun getAll() fails -> [Ad]` for `-> Result[[Ad], Error]`, and
  `fun remove(id: String) fails` for `-> Result[(), Error]`; another error is named, `fails PgError -> [Row]`. Also in the
  type of a function, `(Int) fails -> Int`, and for a case of an enum, `sent(Ad) fails`. A file that declares or imports a
  type `Failure` means that one with `fails`: `public typealias Failure = AppError`. The type is the same `Result`, and
  `suraes fix` writes the new form.
- **`@default` before a case of an enum** makes it the one that a field of that type starts with:
  `public ads: Load[Ads]` for `public ads: Load[Ads] = .idle`.
- **Named values of a type.** `static let price = TextStyle(size: 20)` in a type or an `extension`, and `.price` where a
  `TextStyle` is asked for: `Text("$9", .price)`. Static functions too (`.sized(3)`).
- **A line that starts with `.name` after a block is one of its own.** After a loop, or an `if` without an `else`, it went on
  with the block (`if big { return .title }`, then `.body`), which was always an error.
- **No `ok(…)` round what a function gives back.** In a function or closure that returns `Result[T, E]`, a `T` stands for
  `ok(value)`: at the end, in the branches there, and after `return` (`return user`). `err(…)` is always written, and a
  `Result` is passed on as it is. `suraes fix` takes the `ok(…)` out.
- **An `if` in a text needs no `else { "" }`.** `"{name}{if isNew { ", new" }}"` writes nothing where `isNew` is false. It
  wrote `()` before, in both cases. `suraes fix` takes the `else { "" }` out.
- **A list after a call finds its parameter.** `card("Today", gap: 8) [` was an error ("argument `gap` is given twice") with
  `fun card(title: String, gap: Int = 0, children: [Node])`: a list went to the next parameter only. Now it goes to the first
  one from there that takes a list, so your own components can have their `children` last.
- **A list after a call on one line.** `Column(padding: 14) [ Heading("Tidewater") ]` and `Row [ a, b ]`: with a space on
  both sides of the `[`, as with `{ … }`. Until now the list had to have a line for each element, and this was read
  as an index. `xs[0]` is one as before.
- **`..xs` among the elements of a list.** `[title, ..cards, footer]` puts all elements of `cards` there, also on a
  line of `Column [` and in an `if`, `when` or `for` in the list. It is the `[first, ..rest]` of patterns, the
  other way round. `suraes fix` writes `[title] + cards` that way.
- **A closure after a call reaches an optional last parameter.** With `onTap: (() -> ())? = nil` as the last parameter,
  `card.pressable(radius: 8) { open() }` was an error: the closure went to the next parameter by position. It goes to
  the last one now, when that takes a function and the next does not.
- **`suraes build --lib --entry NAME`** exports the program's `fun main()` as the C function `NAME`. An app for phones,
  which is built as a library, needs only `fun main() { ui.run(…) }` with it: no `@export` and no `unsafe`.
- **`suraes fix` writes a list where it is filled.** `var rows: [Node] = []`, or `var rows = [title()]`, with the `if`s, `for`s, `rows.push(…)`
  and `rows += …` right after it becomes one list literal, `[ if hasTitle { title() }, for x in xs { row(x) }, ..more ]`,
  when it has two parts or more, is not read on the way and not changed later. It is also about twice as fast: a file it has
  nothing for is checked once.
- **A value stands for `ok(value)` wherever a `Result` is asked for**, as in what a function gives: `.loaded([story])` for
  `.loaded(ok([story]))`, `.saved(())` for `.saved(ok(()))`, `Page(items: rows)` for an `items: [Row] fails`, and in lists,
  assignments and default values. What is a `Result` already is passed on as it is, and an error is still `err(…)`.
  `suraes fix` takes the `ok(…)` out.
- **A `when` on an optional takes the patterns of its value:** `when way { .left -> …, .right(n) -> …, nil -> … }`,
  `when pair { (a, b) -> …, nil -> … }` and `when n { 0 -> …, nil -> … }`, without `some(…)`, as `if let` already did.
  A name alone still stands for the whole optional. `suraes fix` takes the `some` out.
- **A function that `fails` may end with a call whose value nobody reads:** `fun forget(id: String) fails { db.delete(id)? }`
  needs no `ok(())` after it. A `Result` there still has to be used.
- **`suraes fix` takes out more that says nothing**: `x == some(1)` → `x == 1`, `if let some((a, b)) = e` → `if let (a, b) = e`,
  `if let some(_) = x` → `if x != nil`, `some(…)` in lists, tuples and what a closure gives, and `nil -> ok(())` → `nil -> {}`.
- **`suraes fix` drops `some(…)` in more places**: in assignments, `let x: T? = …`, `return` and the last value of a
  function, also in the branches of an `if` or `when`.
- **No `ok(())` at the end.** A function that returns `Result[(), E]` and ends without a value gives `ok(())`, and
  so does a bare `return`: also at the end of the branches of an `if` or a `when`, and in closures
  (`db.write { t -> t.run(…)? … }`). `suraes fix` takes the `ok(())` out where nothing else changes.
- **`suraes fix` knows two more shorter forms**: `if let some(x) = e` → `if let x = e` (`if let x` when both are the
  same name; also `while let` and `let … else`), and `let _ = f()` → `f()` unless `f()` is a `Result`. A change that
  does not fit is taken back alone, not with the whole file.
- **`testing.settle(seconds)`** waits until the tasks from `task.spawnDetached` have ended. `suraes test` does so
  before it says that a test leaked: a task that had just told its result, and was still letting go of what it
  held, failed the test now and then.
- **An import over several lines.** The names in `import pkg.ui.{ … }` may stand on lines of their own, with a
  comma after the last; `suraes fmt --wrap` breaks imports wider than 100 columns, and the editors complete names
  there. A project that also takes a Suraes before 0.7 keeps them on one line.
- **`x == nil` for every optional.** Functions (`if onTap == nil`), `(any P)?`, and structs and lists that hold
  them were refused, since their values have no `==`; now only whether there is a value is asked.
- **An `if` without an `else` where a value may be missing.** `Button("Send", onTap: if canSend { send })` is
  `onTap=if canSend { send } else { nil }`: where a `T?` is asked for, such an `if` gives `nil` when its
  condition does not hold, also after `else if`. An `if` whose block gives no value is an error there, as before.
- **`Row [` for `Row() [`**: a list with a line for each element may follow the name of the function when there
  are no other arguments. `suraes fix` writes both.
- **`suraes fix` writes code shorter.** `store.send(CartIntent.clear)` becomes `store.send(.clear)`,
  `onTap=some({ … })` becomes `onTap={ … }`, `(self.onPick)(x)` becomes `self.onPick(x)`, and `let me = self`,
  which closures in a class no longer need, goes. It uses the types, checks each program again and takes back
  what does not fit; `--check` only counts the places.
  A project that also takes a Suraes before 0.7 (`suraes = ">=0.6, <0.8"`) gets nothing that needs 0.7.
- **Hot reload keeps variables.** A `var` that holds a component's state (declared in a function that
  ends with the closure that draws, and used in it) keeps its value when `suraes app dev` loads new
  code, as a signal does. The packager asks for it with `SURAES_KEEP`; no other build changes.
- **`if` and `for` among the elements of a list.** `[a, if on { b }, for x in xs { f(x) }]`
  adds `b` when `on` holds and `f(x)` for every `x`; an `if` or `when` branch may give several
  elements or, with `{}`, none. It works in every list and compiles to a loop that adds to one
  list.
- **A list after a call, with a line for each element.** `Column(gap: 8) [`, the elements on
  lines of their own without commas, `]` is `Column([…], gap: 8)`: the list is the argument after
  those given by position. The `[` follows the `)` and a space and ends its line. Code that
  took an element of a call's result that way (`f(x) [` and the index on the next line) has
  to put it on one line: none was found in Suraes, its packages and its samples. `suraes fmt`,
  the grammar of the reference and the Tree-sitter grammar know the form.
- **`@derive(Record)` reads structs and lists inside a record.** A field may now be another
  struct with `@derive(Record)`, a list of numbers, booleans, strings or such structs, or an
  optional of one. `RecordReader` gains `fieldRecord`, `fieldList` and `itemCount`, with
  defaults that are errors, so a reader of flat rows needs no change; a reader of documents
  (the `mongodb` package) gives a reader for the record or the list of a field. A struct
  inside that lacks the derive is named in the error.
- **`suraes fmt --wrap` breaks long lines.** The formatter keeps the line breaks of the author; with
  `--wrap` it also breaks every line wider than 100 columns, from the outside in: the body of
  `fun f(…) = …` goes on its own line, a chain of calls gets a line for each call, a block written on
  one line is opened, a condition is broken after `||` or `&&`, and the arguments of a call, the
  parameters of a function or the elements of a list go one a line with a comma after the last (a table
  of numbers is filled line by line; `Column([…], gap: 8)` keeps its other arguments on the closing
  line). It adds only line breaks and those commas. A line with a comment, a long text or an import is
  left as it is, and `suraes fmt` and `fmt --check` without the flag do what they did. Checked by
  wrapping the compiler, the `ui` package and an app of 500 files and comparing what the compiler
  makes of them before and after: the same but for line numbers.
- **`?` converts errors with `Into`.** `extension StoreError: Into[ServiceError] { fun into() -> … }` says once how
  one error type becomes another, and `?` applies it. The reference described this; the compiler did not know it.
- **`std.process` gets what a program prints.** `process.output(cmd, args, input:, env:, dir:, timeout:, maxOutput:)`
  runs a program to its end, killing it when it takes too long or writes too much, and `process.start` runs one
  alongside, with its three streams as connections. Only the task that waits is held up. Not on Windows yet.
- **`std.signal`.** `signal.wait()` returns at Ctrl-C or `kill`, so that a program can finish what it is doing;
  `signal.listen` for more than one. Not on Windows yet. (This and `std.process` were run on macOS only so far.)
- **`std.httpclient`: for servers that open addresses people send.** `Client(allows:)` is asked before a new
  connection is used, with the server's name and the address the connection was really made to, so that a link
  cannot lead a server into its own network, by a redirect or a name that changes either; `isPublicAddress` tells
  which addresses are of the public internet. `Client(maxBody:)` keeps that much of an answer and reads no further
  (`Response.isCut`).
- **`net.adopt(fd)`**: a `Conn` over a stream socket made elsewhere.
- **`suraes new --kind app` and `--kind server`.** An app with the `ui` package, and an HTTP API with `web` and
  `sqlite`, each with one screen or feature laid out as every other is to be: `contract`, `reducer`, `store` and
  `view`, or `routes`, `service`, `repository` and `model`. With tests, a README and an `ARCHITECTURE.md`. Until the
  packages are released for this version they start from a commit of the packages' repository, and `web` asks for
  `SURAES_ALLOW_NEWER=1`.
- **C code in a WebAssembly program.** `suraes build --target wasm32-wasi --link x.o` links relocatable
  WebAssembly objects (`clang --target=wasm32 -c`), without a system linker, and a package can bring
  its own in `suraes.toml`: `[link]` with `wasm32 = ["wasm/x.o"]`. Its functions are called with
  `@extern`, or by the address `dlsym` gives. What it can and cannot do:
  [WebAssembly: what a host provides](docs/web-host.md#c-code-in-the-program).
- **`suraes app` on Windows**, for the web and Windows builds of an app and for running it (with a
  version of the `ui` package that knows Windows).
- **Concurrent tasks and generators in a WebAssembly program.** Tasks now run side by side on a
  host that can switch stacks (JavaScript Promise Integration: tried in Chromium 161, Firefox 162, WebKit 27.2 and Node.js 24):
  a task that sleeps, waits for a channel, a lock, another task or the host lets the others run.
  Before, each task ran to its end where it was started, and waiting for one that came later was a panic.
  Generators run too. The host gives three functions ([the contract](docs/web-host.md#tasks)), so
  a host written for an older version needs them for programs that sleep or start tasks.
- **HTTP in a WebAssembly program.** `std.http` and `std.httpclient` ask the host to make the
  request, which a browser page does with `fetch`; before, every request failed there. The host
  gives seven functions ([the contract](docs/web-host.md)), and `Client(credentials: true)`
  sends cookies to another site that allows it.
- **`Client.send(…, onData:)`** gives the body of an answer to a function piece by piece as it
  comes, on every platform: event streams and long downloads need no memory for the whole.
- **`public import` passes names on.** `public import foundation.*` or
  `public import parts.actions.{Button}` gives whoever imports the module these names too, so
  a package can keep its parts in many modules and offer one. A name passed on is the same
  thing as the original (one type, no wrapper function), also through a chain of modules and
  packages. Only `public` names can be passed on, and a clash between two modules is an error
  in the module that passes them on. `suraes doc` lists the names there, with a link to their
  declaration. Until now the compiler accepted `public` before an `import` and ignored it.
- **The compiler runs on Windows (x86-64).** `sh tools/release.sh x86_64-windows` makes
  `suraes-<version>-x86_64-windows.zip` with `bin/suraes.exe`. It links with the `gcc` of
  MinGW-w64 from `PATH` (WinLibs, MSYS2 or w64devkit; `CC` names another), and the programs
  it makes need no DLL of MinGW. Paths may be written with `\` or `/`, and a project is
  found from a folder inside it without `$PWD`. The compiler no longer needs the tools of
  a Unix system there: it moves and removes its files with `cmd` (`compiler/host.sur`),
  and `run`, `test`, `bench` and `repl` name their programs `.exe`. The package commands
  (`add`, `update`, a build with dependencies) need Git for Windows, whose `sh` is found
  also when it is not in `PATH`. The language server reads the `file:///c%3A/…` addresses
  of Windows. Generators switch stacks there too (the registers, `xmm6`–`xmm15` and the stack bounds
  in the thread's TEB; a stack is reserved, committed page by page), `disk` tensors and
  tensors streamed from a model file work (`CreateFileMapping`, `ReadFile` at an offset),
  and so do unix-domain sockets (Windows 10 version 1803 and later; paths like
  `C:\tmp\app.sock`). `run --sandbox`
  runs a program in an AppContainer. Checked under Wine, where the compiler built
  for Windows compiles itself to the same object, byte for byte, as on macOS, and with the
  language's conformance suite and eight packages on a Windows machine
  ([Suraes on Windows](docs/reference/06-modules-tooling.md#suraes-on-windows)).
- **A source file with the line ends of Windows is the same program.** `\r\n` is read as
  `\n`, so a string of several lines holds no `\r` when git checked the file out on
  Windows, and `suraes fmt --check` does not report such a file.
- **`internal` before a field, method or property**: visible in the whole package and nowhere
  else, as for items. `internal` items of the standard library are no longer visible to programs.
- **`std.unicode`: text as people see it.** `"👨‍👩‍👧".graphemeCount()` is 1: `graphemes()`,
  `graphemeCount()`, `firstGraphemes(n)` and `graphemeBreaks(chars)` split text into
  user-perceived characters (UAX #29), and `nfc()`, `nfd()`, `nfkc()`, `nfkd()` normalize
  it (UAX #15), for Unicode 17. All lines of Unicode's two test files pass
  (`tools/unicodecheck.sur`); a part of them is in `tests/misc/unicode.sur`.
- **`docs/dependencies.md`: how the parts of a program get what they use.** Dependency
  injection with a protocol and a parameter, connected in `main`, with fakes in tests; which
  form to pass, and why there is no container.
- **`SURAES_TIMES=1`** prints how long each stage of a build took.

- **`suraes doc --check` compiles the examples.** Every code block in a doc comment that
  is a complete program (it has `fun main`) is type-checked, with the project's modules and
  packages in reach, and one that does not compile is reported like a broken link:
  `the example in the documentation of fn \`twice\` does not compile: …`. A block marked
  ```` ```suraes no-run ```` is left out, as in `suraes doc --pages`. The standard library has
  71 such programs; the check found a fourth that did not compile (`useDisk`), and the
  examples in the prelude now use `fun` and `when`.

- **`suraes lint`, and a stated layout for projects.** `suraes lint` reports the modules
  of a project (files and folders in `src/` and `tests/`) whose name is a catch-all
  (`util`, `utils`, `common`, `misc`, `helper`, `helpers`) and fails if there are any. The
  reference listed the command, but the compiler did not have it. `docs/project-layout.md`
  is new: the names the tool knows, folders named for what the project does, plain names
  for the files of a feature (`model`, `rules`, `store`, `routes`, `jobs`, `screen`),
  decisions apart from input and output, and `@cfg` for platform differences.
- **`suraes new --kind lib`, and an `ARCHITECTURE.md` in every new project.**
  `suraes new money --kind lib` starts a package (`src/lib.sur` and a test that imports
  it); `--kind cli`, the default, is the program it made before. Both now get an
  `ARCHITECTURE.md`, a short map of the code and its rules to fill in, and their workflow
  runs `suraes lint`.

- **Crash records, for programs without a terminal.** `suraes_crash_fd(fd)` in the runtime
  gives a program an open file for what ends it: a panic (its first line and its place), a
  stack overflow, or a fatal signal (SIGSEGV, SIGBUS, SIGABRT, SIGILL, SIGTRAP, SIGFPE), each
  with the return addresses that led to it, and an `exit` line when the panic ended the
  program and not only its task. It is written as it happens, without allocating in a signal
  handler; the handlers that were there before (Android's own crash dump) still run after
  it. Nothing changes for a program that does not call it; on Windows and WASI it does
  nothing. Used by the ui package's crash reports. `tests/cases/crashRecord.sur` crashes in
  six ways on macOS; Linux on a PC is not run yet.

- **`std.httpclient`: an HTTP/1.1 client for apps.** A `Client` keeps its connections and
  uses them again for the next request to the same server (over HTTPS, ten requests to
  example.com opened one connection: 188 ms for the first, 31 to 115 ms for the others);
  `Call.cancel()` stops a request from another task at once; bodies are bytes, text, JSON,
  forms, a file read as it is sent, or `multipart/form-data`; uploads and downloads report
  progress; a download goes straight to a file (50 MB with the whole process under 2.2 MB);
  chunked and gzip answers, 1xx answers and redirects are handled. Written in Suraes over
  `std.net` and `std.tls`. `tests/cases/httpClientKept.sur` runs it against a server of its
  own; on the iOS simulator three HTTPS requests opened one connection. `std.http`'s
  functions are unchanged. Not checked yet: the Android emulator, a phone, HTTP/2, proxies.

- **HTTPS on iOS: Mozilla's roots built in.** iOS has no file of trusted roots that an
  app can read, so `x509.systemRoots()` there returns `x509.bundledRoots()`: the 112
  roots Mozilla trusts for TLS servers (CCADB's list of 22 December 2026, written into
  `std/x509roots.sur` by `tools/genroots.sur`), checked by the TLS client's own chain
  verification as on every other system, in Suraes. Mozilla's limits come along: a root's
  `distrustAfter` day (certificates issued after it are refused) and the names a root may
  vouch for. `SSL_CERT_FILE` still wins when set. Checked 22 December 2026 on the iOS
  simulator: `example.com` and `www.google.com` answer, and badssl.com's expired,
  wrong-host, self-signed and untrusted-root hosts are refused (on the simulator
  `systemRoots()` gave the 112 built-in roots, the Mac's file gives 128);
  `tests/cases/x509Bundled.sur` checks a real chain offline at a fixed time, the distrust
  day and the name limits. Not checked: a real iPhone. The list is as fresh as its last
  run of `tools/genroots.sur`.

- **`std.flow`: cold streams** (reference 05 §B.8). A `Flow[T]` does nothing until it is
  collected and runs anew each time: `flow.make { out -> … out.emit(x)? … }`, with `map`,
  `filter`, `scan`, `take`, `debounce`, `throttle`, `timeout`, `buffer`, `conflate`,
  `merge`, `zip`, `combineLatest`, `flatMap`, `flatMapLatest`, `distinctUntilChanged`,
  `retry` and `catch`. Errors travel as `Result`; the simple stages are plain calls (a few
  ns each), and a stage that needs a task ends it before `collect` returns.
- **`ch.sendLatest(x)`**: sends without waiting; a full channel drops its oldest item.
- **Generators**: `iter.generate { out -> … out.yield(x) … }` in `std.iter` makes an
  iterator from a function that hands over its values one by one (reference 05 §B.7).
  The body runs on a stack of its own in the task that asks, so it may yield from a
  recursive function, wait, and use what is around it, and it stops (running its `defer`
  blocks) when the generator is dropped. No thread and no task: about 75 ns a value and
  2 µs a generator on an Apple M-series core. macOS and Linux.
- **`std.iter`**: operators for every type that implements `Iterator[T]`: `map`, `filter`,
  `take`, `skip`, `takeWhile`, `enumerate`, `zip`, `chain` (lazy), `toList`, `fold`,
  `count`, `first`, `find` and others. `extension Iterator { … }` adds more.
- **`self` in a protocol's default methods and extensions is the implementing type**: it
  can go to a generic function, be stored as `Self`, and call `mutating` requirements.
- A method may be named `take`.
- **`t.cancel()` and `t.isDone()`** on tasks: a cancelled task stops at its next
  cancellation point and is not a failure of its `scope`. Waits on channels and in
  `select` are cancellation points now.
- **`ch.trySend(x)`**: sends without waiting, or with `timeout=` waiting at most that long
  for room; `false` when the channel is full or closed.
- **`channel.stream(ch)`**: operators over a channel (`map`, `filter`, `scan`, `take`,
  `debounce`, `throttle`, `merge`, `zip`), each stage a task, with back-pressure.
- **`std.channel`**: `after` and `ticker` timers for `select`, `withTimeout`, `Broadcast`
  (every subscriber gets each value) and `watch` (a value whose subscribers get its
  changes, conflated).
- **Enum raw values and `allCases`**: `enum Status: Int { ok = 200 }` gives
  `Status.ok.rawValue` and `Status.fromRaw(200)`; `String` raw values default to the case's
  name. `enum Dir: CaseIterable` gives `Dir.allCases`.
- **`static var` computed properties** of a type: `static var light: Theme { … }`, read
  as `Theme.light`.
- **A stored field meets a protocol's property**: `struct User: Named { name: String }`
  for `protocol Named { var name: String }`, without a computed property around the field.
- **`p.with(x: 3)`**: a copy of a struct with some fields changed and the others copied,
  as Kotlin's `copy` (reference 03 §3.4). Before, a changed copy had to list every field.
- **Labelled loops**: `outer: for …` (also `while` and `loop`), left or continued from any
  inner loop with `break outer` and `continue outer` (reference 02 §2.5).
- **`internal`**: an item visible in every module of its package and nowhere else, as
  Kotlin's `internal` and Rust's `pub(crate)`. A package of several files no longer has to
  make its helpers `public` (and so part of its API) to share them between its files.
- **`static let name: T = value`**: a value the whole program shares, made on first use
  by whichever task reads it first (the others wait), read anywhere without `unsafe`,
  and released when `main` returns. It is never given a new value, and its type may not
  reach a class that is not `Sync`, so it changes only through a `Mutex`, `RwLock`,
  `Atomic` or `Channel` and has no data race. Before, the only top-level state was
  `static var`, a number, bool or char changed inside `unsafe` (reference 05 §B.6).
- **`for` over any type**: the built-in `protocol Iterator[T] { mutating fun next() -> T? }`
  makes a struct, class or `any Iterator[T]` the iterable of a `for`, and so does a
  method `iterator()` that returns one (as Kotlin's `operator fun iterator()`). The loop
  becomes `while let some(x) = it.next()` before it is compiled. Before, `for` took only
  the built-in collections, ranges, channels and lazy sequences ("cannot be iterated").
- **Generic protocols**: `protocol Source[T] { fun pull() -> T? }`, implemented with
  type arguments (`class Counter: Source[Int]`, `struct Repeat[T]: Source[T]`) and used
  as a bound (`[S: Source[Int]]`) or through `any Source[String]`. A generic fixed by a
  bound is inferred (`E` in `fun collect[S: Source[E], E](s: S) -> [E]`) and may be left
  out of written type arguments (`build[Box](3)`). Default methods, super-protocols and
  static functions work as for other protocols. The grammar allowed type parameters on a
  protocol before, but the compiler refused them ("unknown type `T`").
- **`@inline` and `@inline(never)`**, which the reference listed but the compiler did not
  act on: `@inline` inlines a function at every call whatever its size (not one with a
  loop, or one that calls itself), `@inline(never)` never inlines it. The fast paths of
  the `templates` package (a word of markup, a number below 10000) use it.
- **`io.writeBytes(bytes)`** writes a `[UInt8]` to stdout as it is (binary output such
  as an image), through the same buffer as `print` and `io.write`, so a program can
  stream binary output instead of collecting it for `fs.writeBytes("/dev/stdout", …)`.
  The mandelbrot port writes each row as it is done: 1.5 MB of memory instead of 38 MB
  (C: 1.3 MB).
- **`xs.copyWithin(src, dest)`** copies the elements in the range `src` over those from
  `dest` on, in place, as `memmove` does (the two may overlap): `[1, 2, 3, 4, 5]` with
  `copyWithin(0..<3, 2)` becomes `[1, 2, 1, 2, 3]`. Like Rust's `copy_within`, it is for
  elements that own nothing (numbers, `Bool`, `Char`, and structs, tuples and enums of
  them); a list of strings is an error at compile time. It panics if either range is
  not inside the list.
- **`mem.transmute[S](x)` with `S` a type parameter**: each instance is checked to be
  a single word when it is compiled, so generic code can hand a value over as an `Int`
  and take it back. The type arguments of `std.unsafe` can now be written as `[T]`,
  `[K: V]`, `(A, B)` and `C[T]` (`mem.transmute[[Sig[Int]]](r)`).
- **`mem.type_key[T]()`** (`std.unsafe`) gives a string naming `T` with the fields of
  every struct and class in it and the variants of every enum, with their types, all the
  way down: `[class Todo{title: String, done: Bool, id: Int}]`. Two objects built apart
  give the same string only for the same layout, so code that is handed a value from
  other code (the `ui` package's hot reload) can tell whether it is safe to read. It
  works in generic code with the instance's type, and needs no `unsafe` block.
- **`suraes app`** builds and runs an app made with the `ui` package: `suraes app ios`,
  `suraes app android`, and `run` or `build` for this computer. It runs the `tools/app`
  program of the `ui` version the project depends on, built once and cached.
- **iOS and Android targets:** `suraes build --target aarch64-ios` (iPhone and iPad, iOS 15
  and later), `aarch64-ios-sim` (the simulator on an Apple-chip Mac), `aarch64-android` and
  `x86_64-android` (Android 9, API level 28, and later). iOS executables are linked with
  Xcode (`xcrun clang` for the SDK), Android ones with the newest Android NDK found
  (`$ANDROID_NDK_HOME`, `$ANDROID_NDK_ROOT`, or the SDK's `ndk` folder), with 16 KiB
  pages as Google Play requires. The runtime is the same: green tasks, channels, files,
  TCP and the tensors. The test programs (`tests/run.sur -- --target aarch64-ios-sim` or
  `aarch64-android`, new) all pass on an iOS 27 simulator (348, with 4 skipped) and an
  arm64 Android 14 emulator (347, with 5 skipped). The skipped ones need what the platform
  does not have (other programs on iOS; socket files made from `adb shell` on Android),
  Python, or their source folder. `aarch64-ios` (a device) and `x86_64-android` are built and
  linked the same way but have not been run yet. Where Android differs from Linux, the runtime has its own
  variants: `errno`, `struct sigaction` (the stack overflow panic) and `struct addrinfo`,
  and it turns off Android's heap pointer tags (`mallopt`) so that addresses stay
  positive.
- **`suraes bind`: Suraes libraries for iOS and Android apps.** The `@export` functions of a
  program become a Swift package (`--ios`: an XCFramework for iPhones and the simulator,
  and an `enum` with a static function per export), a Gradle module folder (`--android`:
  `.so` files for arm64-v8a and x86_64, and a Kotlin `object` calling them through JNI), or
  a C header and static library for this machine (`--c`). No interface file: the
  signatures are the source's. `Int`, `Int32`, `Double`, `Bool` and `String` cross, in
  and out; other types are refused for now, with the function named. Strings cross as
  UTF-8 (UTF-16 from Java, with surrogate pairs, without JNI's modified UTF-8). Inside a
  call the whole runtime works: green tasks, channels, threads of the app calling at
  once. Calls are direct C calls, with no serialization: on an Apple M-series Mac a call
  with two `Int`s costs 3.2 ns from Swift (iOS simulator) and 11.6 ns from Kotlin
  (Android 14 emulator, where a hand-written JNI function costs 8.6 ns); a 5-character
  string there and back 39 ns and 80 ns (JNI by hand: 40 ns), 100 characters 75 ns and
  170 ns (126 ns). (UniFFI's own README gives 1.4 µs for an empty call; not measured
  here.) Tested in the simulator and the emulator with a Swift and a Kotlin program
  (`tests/applib`, and scenario `library`, which runs the C and Swift callers on the
  build machine).
- **`suraes build --lib -o x.a` or `-o x.so`**: a static or shared library with the runtime
  in it, for a program in another language. The runtime starts at `suraes_init()` (a
  library's runtime has no `main` and installs no signal handlers), and threads of the
  host call `suraes_thread_attach()`; `suraes_str_new`, `suraes_str_bytes`,
  `suraes_str_size` and `suraes_str_release` pass strings.
- **`@cfg("!x")`** keeps a function only when the target is not `x`; `@cfg("ios")`,
  `@cfg("sim")` and `@cfg("android")` name the new targets, which also match `@cfg("macos")`
  (iOS) and `@cfg("linux")` (Android), so only their differences need a variant.
- **`std.crypto.ec.verifier(c, key)` and `verifyWith(v, digest, r, s)`**: a public key
  prepared for checking many signatures, as `std.crypto.ed25519` and `std.crypto.rsa`
  have. On P-256 it tabulates multiples of the key, so a verification does a quarter of
  the doublings: 13 µs instead of 27 on an Apple M-series Mac.

### Changed

- **`compress.crc32` uses the CRC instructions of arm64,** three parts of the data at once: 29 GB/s, it made 1.7. `gunzip`,
  `std.zip` and PNG files check their data with it. Packages can have CRC-32C the same way (`@kernel("crc32c")`, on x86-64
  too): the kafka, pulsar and gcs packages do.
- **Programs that connect start sooner:** a connection to a numeric address of this machine or of a private network asks no
  resolver (the first lookup of a process takes about 0.3 ms on macOS), and the first task no longer waits until a thread for
  every core is made.
- **`xs += ys` adds in place** on an `inout` parameter, a field and a list element too, as it did on a local variable: it
  copied all of `xs` each time, so adding in a loop took quadratic time.
- **Constant enum values and lists are made once:** `.str("GET")` or `[1, 2, 4]` in a function that is called often was a new
  object at every call; it is now data of the program, and a change copies it first.
- **Fewer instructions around memory:** on arm64 a load or store of any width takes a base and an index, or a small negative
  offset, in the instruction itself; a field of bits is taken out in one instruction; and a mask that changes nothing
  (`x << (n & 63)`, the low bits before a narrow store) costs nothing on arm64 and x86-64.
- **A test whose answer is known is not made again:** `a || b` of a small function, tested by its caller, branches right
  to where it leads.
- **Blocks of 256 bytes to 64 KB are made and freed in fewer steps** in a program with one thread, and a comparison
  that only decides a branch costs no value of its own when copies come between the two.
- **A call with its type arguments written out** (`f[Int](x)`) no longer opens a borrow region around itself: the compiler took it
  for the reading of an element. In a loop of small calls with tasks that was most of the time.
- **Two more registers for loops that call nothing** (arm64): 23 instead of 21, so less goes through the stack. zstd takes 2 to 3%
  fewer instructions, and the compiler itself is 1% smaller.
- **Programs with tasks allocate and free without atomic operations:** each thread counts its blocks for itself, and a string, list or
  object with one reference is freed without a lock on its count. Making and freeing a small value also takes fewer steps in
  programs without tasks.
- **A pattern that names all of a new value takes it, without a copy:** `when load() { ok(x) -> … }`, `if let x = next()`,
  `while let` and `let x = load() else { … }` copied every list and text in `x`, then freed the first ones. Now `x` is the
  value itself, and its last use moves it on: `ok(x) -> all.append(x)` copies nothing.
- **Writing to the lists of an object checks less:** in `self.links[i] = j; self.tags[j] = i; self.links[j] = i`, also across
  methods compiled into the caller, a list found not to be shared is not checked again, and fields just read or written are not
  loaded again.
- **`Mutex.with` without a wait makes no call** on Macs with Apple silicon, and the hash of an `Int` no call anywhere.
- **The address of a list's elements costs one load:** the word that `mem.transmute[Int](list)` reads the header with and gives back no
  longer touches the reference count, which the packages with inner loops of their own did in every call.
- **A `Mutex` or `Atomic` takes 48 bytes and one allocation,** no longer 176 and two: the lock of its list of waiters is shared.
- **Loops that write lists run up to twice as fast.** What the compiler knows of a list (that it is not shared, where its
  elements are, its length) now lasts through a loop and through the store of a byte, so `points[i] = f(points[i])`
  checks its index once and does not ask on every turn whether the list is shared. A method of moderate size that a loop
  calls, such as one that blends a point, becomes part of the loop; `y * w + x` written twice is computed once;
  `UInt8(x)` and `x * 4` check their result with one comparison. Blending a mask onto an image takes half the time.
- **A `const` list of numbers is data of the program.** It was built at its first use and looked up with a check at every
  use; now a list of literals (every number type, `Bool`, `Char`, and an empty list), also of a `static let`, is written by
  the compiler and there from the start.
- **`Float` is computed in 32 bits on arm64 and x86-64.** Every operation was done on a `Double` and rounded, with a
  conversion at each load and store. The results are the same, bit for bit. With the point above, an MP3 decoder takes 41%
  fewer processor cycles.
- **Smaller and faster machine code:** a branch on a value that is already known where it comes from (`a == 1 || a == 2` in a small
  function compiled into its caller) is taken there, a field is read and written without copies between registers, the address of a struct
  in a list takes two additions and no multiplication, and code nothing reaches is left out. The compiler itself is 9% smaller, and the
  benchmark programs of the packages take 5 to 15% fewer cycles.
- **Blocks of 256 bytes to 64 KB are used again by their thread** (at most 256 KB of them), without `malloc` and `free` for each buffer,
  and `xs.reserveCapacity(n)` of an empty list allocates once.
- **The address in `mem.ptr[T](base + i * size)` is computed without overflow checks:** one that wraps around faults when it is used.
- **A `const` that is an empty list** is one list for all its uses, whatever its type; it was made anew at each.
- **Reading through `let` fields takes no bookkeeping:** `cache.shards[i].size`, with every step a `let`, is read directly.
- **`std.ai.llm` runs mixtures of experts** (`qwen3moe`, `qwen35moe`: Qwen3-30B-A3B and its like). `Experts` is the
  layer: each row goes through its best experts only. On the GPU the choice is made there (`nn.experts`), and
  `weights[e]` of a model file's tensor of three dimensions is a view of the file, not a copy.
- **GGUF files in `Q2_K`, `Q3_K`, `Q5_K`, `IQ1_*`, `IQ2_*`, `IQ3_*` and `IQ4_*`** (also files that mix them, as the small ones of
  large models do) keep their blocks in the mapped file as the other formats do, with kernels for arm64 and the GPU.
- **`x.toList()` in a function under `grad`** gave numbers that the code after it took for tensors: a crash, or wrong
  values. The numbers are now constants there, as the gradient does not go through a list.
- **A comprehension goes over everything that `for` does:** `[f.path for f in fs.walk(top) if f.name.endsWith(".md")]`, and any
  other type that implements `Iterator` or has an `iterator()`. It takes all there is, so not one without an end.
- **`.ok(x)`, `.err(x)` and `.some(x)`** can be written where a result or an optional is asked for: `.arrived(.err("offline"))`.
- **Errors know more words of other languages:** `guard let`, `if case`, `$0`, `Error("…")`, `.joined`, `.enumerated`, `.none`.
- **A closure may change a variable of `var (lo, hi) = …`,** also when it is kept or returned, as one of `var lo = …`.
- **A closure may change what it is given:** `(inout Book) -> ()` is a type now, `fun change(s: State, f: (inout Book) -> ())`,
  called as `f(&s.book)` and given as `change(s) { inout book -> book.add(note) }`. A function with an `inout` parameter
  fits it by its name, `change(s, addNote)`, and one declared inside a block may have such a parameter too.
- **`[]` is also an empty set** where a set is asked for: `known: Set[String] = []`.
- **`jsontext.find`** takes less than half the work: it compares names where they stand, and only looks for mistakes first.
- **Comparing texts of different lengths takes no call,** `text == ""` above all.
- **`trailingZeros()`, `leadingZeros()` and `countOnes()` on whole numbers,** one or a few instructions each: the places of the
  ones in a set of bits, such as the squares of a chess board in a `UInt64`.
- **How far to shift can be of any integer type:** `bits >> i` for a `UInt64` and an `Int`, where `UInt64(i)` had to be written.
- **An extension of one width of a number:** `extension UInt64 { … }`, also of `Float`. It goes before one of `Int` with the
  same name.
- **A line that begins with `&&` or `||` goes on with the one before,** as one that begins with `.` or `??` does. `suraes fmt`
  keeps it.
- **`for (i, c) in text.enumerate()`** gives the characters of a text with their places. It was "not supported by Suraes yet".
- **A `static let` list of numbers is read where it is,** without a call and a count of references: a program that looks up tables
  all the time ran 1.7 times as fast.
- **`suraes test` no longer says that a `static let` leaked** when a test is the first to read it; `testing.releaseStatics()`.
- **Clearer errors:** `text[i]` names `text.chars()[i]`, `[0; 64]` names `List.filled(64, 0)`, and `import domain.moves.countGames`
  names `import domain.moves.{countGames}`.
- **Shuffled batches from an `Rng`:** `batches(ds, size: 64, shuffle: true, rng: &r)`, so that models trained side by side each
  see the rows in an order of their own seed.
- **What is not supported yet is reported all at once.** `suraes check` and `build` stopped at the first "is not supported by
  Suraes yet"; now each one in the program is shown, up to 20, in the order of the text.
- **`+` in a format** writes the sign of a number that is not negative too: `"{x:+.4}"` is `+0.0213`, for a difference in a table.
- **`distinct()` on `Double`s and optional values,** also inside structs and tuples: `[2.5, 1.0, 2.5].distinct()`. It was "not
  supported by Suraes yet". Of several NaNs one is kept.
- **Random tensors and layers from an `Rng`:** `randn(3, 4, rng: &r)`, `rand`, `randint`, and `Linear.init(784, 128, rng: &r)`, so
  that models trained side by side can each have a seed. `Rng.bits()` gives 64 random bits.
- **`suraes fmt` indents an `if`, `when` or `do` on the line after a `=`** from where it starts; what is in it stood level with it.
- **An enum can be the key of a map** and the element of a set, with or without values, also inside a struct or tuple:
  `var limits: [Category: Decimal]`, `rows.groupBy { it.kind }`, `kinds.distinct()`. It was "not supported by Suraes yet".
- **A method or a case by its name where a function is asked for:** `ui.pickPhoto(self.takeCover)` and `follow(people, .changed)` for
  `ui.pickPhoto { p -> self.takeCover(p) }` and `follow(people) { c -> .changed(c) }`, as functions could already. `suraes fix` writes it.
  So can the functions of the standard library: `paths.filter(fs.exists)`, `paths.map(fs.readText)`.
- **Large states compile with far less memory:** a `when` whose arms are `s.with(…)` of a struct with 100 fields took 9 GB with 100 arms, and takes 0.3 GB. Reading one field
  of a local no longer copies all of it, and a pass of the optimizer no longer walks the function again for each field.
- **`time.sleep` in a task lasts as long as asked for on Windows;** it took about 1.6 times as long.
- **`let … else` takes the value of a `Result`,** and can name the error: `let text = fs.readText(path) else { e -> return e.message() }`
  for a `when` with `ok(t) -> t` and an `err(e)` that leaves. Without the name, `let n = s.parseInt() else { continue }`, it needs no
  `.ok()` any more. `suraes fix` writes both. `if let x = result` says how to take the value.
- **`suraes fix` writes a list that one `for` fills as a comprehension:** `let names = [p.name for p in people if p.isOpen]`; and `n = n + x` as `n += x`.
- **Completion after a module offers its type aliases** (`ui.Node`).
- **`suraes check` works in a library:** it checks `src/lib.sur` and what that imports; it asked for a `src/main.sur`. `suraes run`
  and `suraes build` there say what to use in their place.
- **`suraes fix` also takes the programs in `examples/`** of a project, and reads four test files at a time.
- **List patterns work:** `when path { [] -> …, ["chat", id] -> …, [first, ..rest] -> … }`, also in `if let` and `let … else`.
  They were read and checked, and then the compiler said that it did not support them. The lengths count for
  exhaustiveness, so `[]`, `[a]` and `[a, ..]` need no `else`.
- **`compactMap`, `partition` and `firstIndex` for lists:** `texts.compactMap { it.parseInt().ok() }` leaves the `nil`s out,
  `let (done, open) = tasks.partition { it.isDone }` makes both lists in one go, and `xs.firstIndex { it > 4 }` gives the place.
- **No memory leak from list methods of maps and sets:** `m.take(1)`, `m.groupBy { … }`, `s.enumerate()` and the like, and
  every one of them on a map or set made for the call (`names().filter { … }`), kept the list they worked on.
- **`channel.map(xs, atOnce: 8) { … }`** does work that waits, such as asking many servers, for each element of a list, a few at a
  time; the results come in the order of the list.
- **`parseInt(radix: 16)`** reads a number in another base, from 2 to 36.
- A function that ends in `while true` is told to use `loop`; the error only said that `()` was found.
- **`andThen` for optionals, `removePrefix` and `removeSuffix` for texts:** `text.andThen { it.parseInt().ok() }` is an `Int?` where `map`
  gave an `Int??`, and `"main.sur".removeSuffix(".sur")` is `"main"`.
- **`Url.resolve` in `std.url`** gives the URL that a link in a page names: `(page.resolve("../feed")?).toString()`. `std.httpclient`
  uses it for redirects, which went to the wrong place for `../x` and `?page=2`.
- **`std.zip`** reads and writes ZIP archives: `zip.open(path)?`, `names`, `text(name)?`, `bytes(name)?`, `extract(folder)?`, and
  `zip.create(path)?` with `add`, `addAll(folder)` and `finish()`. It is safe for archives from strangers: nothing is written outside of the folder, and
  an entry never gives more than the list says. Of a file only what is asked for is read; ZIP64 too.
- **`andThen` for results:** `fs.readText(path).andThen(xml.parse)` goes on with the value in a step that may fail itself, where `map`
  gave a result in a result.
- **`std.xml`** reads and writes XML: `(xml.parse(text)?).first("channel")`, attributes, text and CDATA. It is safe for documents
  from strangers: nothing is loaded from elsewhere, and no entity of the document's own is put in.
- **`date.parse(text)`** reads a date with a time and a zone, as in `2026-12-28T10:30:00+07:00` and
  `Mon, 28 Dec 2026 10:30:00 +0700`.
- **`crypto.Hasher`** makes a SHA-256, SHA-384 or SHA-512 hash piece by piece, for a file or a download that is too large to have
  in memory whole: `h.update(part)`, then `h.finish()`.
- **Patterns for structs and objects work:** `Point(x, y)`, `Point(x: 0, ..)`, also in `let`, `for` and inside other patterns.
  Like list patterns they were only read and checked.
- **`(a, b) = f()`** assigns the parts of a tuple to variables, fields or elements that are there; `(a, b) = (b, a)` swaps.
- **`if var x = e`** and `while var x = e` give a variable of its own for the value: `if var c = story.note { c.isMine = true }`.
  A closure may change it too.
- **`with(x: 1)` in a method of a struct** needs no `self.` any more, as its other methods. A function of the program that is
  called `with` still comes first.
- **`suraes fmt` leaves a `.case(…)` below an `if`, `for` or `while` where it is:** it moved it further in, as if it were a
  method of the line above.
- **`assertEq` takes a message:** `assertEq(f(x), y, "for {x}")` says in a loop which case it was. The text is only made when
  the two differ.
- **`std.httpclient` with `maxRedirects: 0` gives the redirect itself**, with its `location`; it gave an error, and nobody could read where to.
- **Building a program with very large functions takes much less memory:** 3.7 GB in place of 9.3 GB for an editor of 90,000
  lines, its UI package included. The register allocator follows each variable only through the blocks where it is live.
- **`toBits()` of a `Float` gives the 32 bits of its own**; it gave those of the `Double` of the same value.
- `xs[1..<3]` says that a part of a list is written `xs[1:3]`.
- **One `?.` is enough for a chain:** `limit?.parseInt().ok() ?? 20` for `(limit ?? "").parseInt().ok() ?? 20`. What follows
  goes on with the value, and is not worked out after a `nil`. `isSome`, `isNone`, `unwrap`, `expect`, `unwrapOr`, `okOr`
  and `orErr` still ask the optional result; for its `map`, write `(x?.f).map { … }`.
- **`null` in JSON gives a field its default value**, as a field that is not there does: `id: String = ""` reads
  `{"id": null}`, which was an error. A `T?` and a `json.Value` take the `null` themselves.
- The name is written with a capital S, **Suraes**, also in messages, in the logo and in what
  `suraes version` prints (`Suraes 0.7.0 (aarch64-macos)`): a script that reads that line
  must take the new spelling. The command stays `suraes`, and so do `suraes.toml` and every address.
- **A value with a `toString()` of its own is written with it**, in a text and by `print`: `"order {id}"` gives
  `order 0194f6c1-…` for a `Uuid`, where it gave `order Uuid(hi: …, lo: …)`; the same goes for `DateTime` and for your own
  types. Only the old spelling of the method, `to_str`, was looked for. Lists still show the fields of their elements.
- **The name of an argument is written with a `:`**, `Column(gap: 8, padding: 16) [`, as it already was in a pattern
  (`Box(width: w)`) and in what `print` shows of a value. `=` now only sets a variable, a default or the value of a case.
  The old spelling, `gap=8`, is still read; `suraes fix` rewrites it, also in a program that has other errors. The same
  goes for attributes: `@cfg(os: "linux")`.
- `[]` as the value of a field or of a default argument no longer allocates: all of them share
  one empty list, and what a program changes is its own copy as before. A struct with four
  such fields is made and dropped in 13 ns instead of 70. A `const` list of texts is made
  once, not at every use, and threads that use the same `const` list no longer write to its
  reference count.
- `==` on an enum without payloads compares the tags in place instead of calling a function.
- `json.encode` writes texts 8 bytes at a time, and copies whole runs between escapes.
- **`json.decode` is about 2.5 times as fast.** The values of a text are read into one block of
  memory that the thread keeps for the next text, and the names of fields are looked at where
  they stand in the text, instead of an allocation for each; strings are read eight bytes at a
  time and numbers of up to 15 digits with one multiplication (`parseDouble` too). A struct of
  eight fields with a nested object: 847 ns from 2,100 ns. Results, errors and the check of
  repeated names are the same.
- **Choices between constants take no jump** (`if n < 10 { 1 } else { 0 }`), and comparisons of
  constants, as inlining leaves them, are decided by the compiler, as is the check of a shift
  by a masked count.
- **A string that grows takes the block of the last one that was dropped**, up to 256 KB per
  thread, instead of asking `malloc` for a new one: building a line or a page again and again.
- **A build at a save is two to three times faster.** A library built with `SURAES_KEEP` (what
  `suraes app dev`, `suraes app preview` and `app mcp` ask for) keeps the machine code of each function
  in the user's cache folder, and the next build makes only the functions that changed: 4 of 2,808
  after an edit of a small app of the `ui` package. The object is byte for byte the one a build
  without the cache makes; a damaged file, or one of another compiler, is not used. For macOS and the
  iOS simulator on arm64; other targets build as before. A reload of the todo example went from 5.0
  to 2.0 s on a busy machine.
- **The same for WebAssembly.** With `SURAES_AT_SAVES=1` (what `suraes app web dev` asks for), a build for
  `wasm32-wasi` keeps the code of the program's functions and of the runtime, and the next build makes only the
  functions that changed. The module is byte for byte the one such a build makes from nothing. A small app of the
  `ui` package took 16.9 s of processor time from nothing, and 5.4 s after an edit. Ordinary builds make the code
  of functions over the cores now, with the same bytes as before.
- **The type checker runs once less for programs that need it for two reasons.** Loops over iterators,
  `with`, an `if` without an `else`, and variables that closures share are now rewritten together,
  after one check of the program instead of one for each kind. It holds for every build and target.
- **The language server answers an edit many times faster in a large program.** `suraes lsp`
  parses only the files whose text changed and checks only the functions that changed; what it
  knows of the others stays good until a declaration changes, and then all of the program is
  checked again once the editor is quiet. An edit in the compiler's own `lsp.sur` took 2.4 s on
  a busy M-series Mac and takes about 0.07 s. Several edits that wait are answered once.
- **The language server does not stop at the first syntax error.** It reports every one, goes on
  checking the functions that do parse, and hover and go to definition keep working while a line
  is half typed. A missing `)`, `]` or `}` is reported where it is missing, not at the end of
  the file. `suraes check` and `suraes build` still stop at the first syntax error.
- **Completion in editors.** `suraes lsp` offers the members of a value, type or module after a
  `.`, the cases of the enum that is meant after a leading `.`, the parameters of a call, what is
  in scope, types, and the modules and names of an `import`, each with its signature and
  documentation. It works while the line is half typed.
- **Find references and rename in editors.** `suraes lsp` goes by what a name means, not by its
  text: named arguments, patterns, imports, text in `{…}`, the methods of a protocol and the types
  that conform, the tests and examples of the project, and functions `@cfg` leaves out here. A new
  name is tried first: if it would give an error, or any name of the program would then mean
  something else, the rename is refused and the editor says why. The key of a field in JSON
  follows its name, unless `@json("…")` gives it.
- **No false errors in editors** for a closure that is stored and changes a `var` of its function,
  and for a package's examples that import the package by its name: the language server now agrees
  with `suraes check` on both.
- **Base64 with line breaks is about three times as fast on arm64.** `std.base64` with a line
  length (the 76 characters of mail, the 64 of PEM) now goes through a NEON kernel line by line,
  as the text in one line already did: 10 KB in 2.0 µs instead of 5.7 µs.
- **Fewer checks in compiled code.** A new pass of the optimizer keeps the interval an integer
  can be in (from branches, loads of small types, remainders and conversions) and removes the
  overflow checks, the range checks of conversions such as `UInt8(x)` and the comparisons that
  can only go one way. The fasta port goes from 5% behind its C original to 2%.
- **A free `Mutex` is taken and given back in about 4.7 ns, from 6.5 ns:** the way without
  waiting saves no registers, and on arm64 the atomic operations are in line where they are
  used, not calls.
- **Montgomery multiplication is about a quarter faster on arm64** (16 limbs: 295 ns from
  383 ns), which RSA, Diffie-Hellman and the curves without a kernel of their own spend their
  time in: a row takes four limbs at a time with two carry chains that do not wait for each
  other.
- **RSA is about 30% faster** with the multiplication above and the two changes here: a
  2048-bit signature in 0.93 ms from 1.35 ms, a verification in 20 µs from 31 µs (from 24 limbs a square has a kernel of its own, `bn_montsqr`,
  with three quarters of the multiplications).
  The exponentiation of a signature reads its 16-entry window table four limbs at a time (97 ns instead of 345 ns per window at 1024
  bits) and starts from the table entry of the first window; a verification with the public
  exponent 65537 saves one product. Signatures are byte for byte the same, and the check of a
  signature against faults is unchanged (the public operation modulo n).
- **`crypto.sha256` is about a third faster for short messages** on processors with SHA
  instructions (250 bytes: 280 ns from 440 ns): the blocks are hashed where they lie, with one
  scratch list instead of six.
- **`List.filled(n, 0)` fills with the C library's `memset`** (also `0.0`, `false` and `-1`)
  instead of one element at a time.
- **Kernels for lists of 32-bit floats on the wire** (`vec_f32be_f64`, `vec_f64_f32be`,
  `vec_f32le_f64`: NEON on arm64). The `pgvector` package reads and writes a vector with them
  (1,536 numbers in about 1 µs each way, from about 3 µs), and the `openai` package reads
  embeddings in the base64 form.
- **Building for WebAssembly is about three to six times faster for a small program.** Only the parts of
  the runtime that the program reaches are compiled; before, all of it was, and then left out
  of the module. Run in the playground and the chat gains most: in Firefox a small program
  compiles in about 2 s instead of 14 s.
- **Builds are about three times as fast.** The compiler optimizes functions and writes
  their machine code over all CPU cores, and parses modules so too; the fields of a class
  are worked out once, not at every `x.name`; and the lists that may live on the stack are
  found in one pass over a function. The programs are the same byte for byte (compared
  for arm64 and x86-64 on macOS and Linux, and arm64 Android). On an M5 Mac with ten
  cores: a todo app with the `ui` package (`build --lib`) 4.2 → 1.5 s, the
  compiler itself 12.7 → 4.8 s. The peak memory is higher, since many functions are
  worked on at once: 0.9 → 1.5 GB for the todo app, 2.8 → 3.8 GB for the compiler.

- **The coding conventions are rewritten in Suraes's own words, with their sources named.**
  `docs/coding-conventions.md` now opens with what the style is for (nothing happens out of
  sight, one spelling for one idea, plain words, shallow code), uses its own examples, and
  ends with a *Prior art* section that links the Swift, Kotlin, Rust and Go guides and says
  which rules came from each. The rules themselves have not changed. Two stale spellings
  are corrected: `toX`/`asX`/`tryX` in the standard library reference, and a comment in
  `examples/05-structs-methods.sur`.
- **Doc comments describe parameters and results in sentences.** `docs/doc-comments.md` no
  longer asks for `@param` and `@return`: a sentence says what a list of tags cannot (how
  the parameters relate). `suraes doc` still reads both tags, and older comments keep
  them until they are next changed. `@panics`, `@see`, `@since` and `@deprecated` stay.
- **Conversion names are defined by cost.** `asX` is the same data seen as another type
  (no copy, `nil` if it is not one) and `toX` is a new value. The names in the standard
  library already follow this; nothing is renamed.
- **An Influences page** (`docs/influences.md`) lists what Suraes took from Swift, Kotlin,
  Rust, Go, Python, Hylo and Zig, feature by feature, and what is its own. The website has
  two new guides, *Suraes for Swift users* and *Suraes for Kotlin users*, which begin with
  the forms that look the same and behave differently (a map's subscript, `Int`'s size,
  lists as values, visibility without a modifier).

- **The thread's state is found without a call frame on macOS and Windows** (`th()`): the
  first-use path moved into a helper of its own, so the lookup inlines into
  `sr_borrow_enter`/`sr_borrow_leave` and the other runtime entries that need it. A read
  of the `cache` package (a shard's `Mutex` and a borrow region) runs 9% fewer
  instructions.
- **An optional class field (`C?`) takes one word in an object**, not two: the pointer,
  or 0 for `nil`. Values in registers and locals keep their layout; only class objects
  in memory shrink. Weak fields keep two words. In `binary-trees` (`TreeNode { left:
  TreeNode?, right: TreeNode? }`) the peak memory goes from 204 MB to 137 MB, with the
  same output and the same time.
- **The inliner goes as deep as a chain of small helpers goes**: it runs rounds until
  nothing is left to inline (at most four), where it ran two, so `put` → `bound` →
  `maxBytes` → `ld64` became one load instead of a call.
- **Borrow regions with nothing in them are dropped**: a call given a list from a field
  (`dataOf(self.buf)`) is wrapped in a region that delays overwrites of fields until
  the call returns; once the call is inlined into a load, the counter's raise, lower
  and drain test no longer run.
- **A run of plain stores into a list in a field makes it its own once**:
  `self.nodes[p].first = c` then `self.nodes[c].prev = l` (with `let`s and `if`s of
  plain values between them) check the list's reference count once, not at every
  store, and the optimizer no longer reloads its length and data pointer between
  stores into its elements, so a second store to the same element is one instruction.
- **Tail calls on arm64**: a function that ends by returning what a call returns
  jumps to the callee (`b`) instead of calling it, after taking its own frame down;
  a function whose only calls are such calls needs no frame at all. A call that can
  come back to its caller (recursion, direct or through other functions) stays a call,
  so runaway recursion still ends in a clean panic. The
  runtime's `retain`/`release` of objects and strings now keep their multi-thread
  and freeing paths in separate functions, so the common path is a dozen instructions
  with no frame and no overflow checks on header arithmetic: `binary-trees` runs 9%
  fewer instructions (4.7 s → 4.3 s user), `markdown` 3–4% fewer.
- **A small function with a loop is inlined where it is called in a loop** (a caller of
  at most 64 blocks, a callee of at most 64 instructions): `fasta`'s `selectRandom`, a
  binary search called for every character, stops reloading the table and setting up
  a frame on each call. `x * 1.0` folds when the `1.0` came from an inlined argument; a
  comparison read only by the `csel`s after it is not also written to a register; and
  a signed division by 2 is two instructions instead of four. `fasta` goes from 2.04 s
  to 1.79 s user (C: 1.75 s); compile times and the other benchmarks are unchanged.
- **`join` makes its string at the exact length in one step**, instead of growing a
  buffer and copying it: `k-nucleotide` peaks at 119 MB, down from 179 MB (Go: 116 MB).
  `x * 1.0` and `x / 1.0` are `x`.
- **A list index checked once is not checked again** for the same list and index
  (`let t = xs[a]; xs[a] = …`), and an index that passed its check steps by a constant
  (`i += 1`, `from -= 1`) without an overflow check. `reverse-complement` takes 0.13 s,
  down from 0.18 s (C: 0.12 s).
- **`s += c.toString()` and `s += "{c}"` write the character into the string** in
  place (no string is made for an ASCII character), and a string that starts growing
  gets at least 128 bytes, so a line built a character at a time is not reallocated.
  A constant copied into a loop stays a constant, so dividing by it multiplies. `fasta`
  takes 2.1 s, down from 3.1 s (C: 1.75 s).
- **The inliner does not count constants and copies** toward a function's size (they
  cost nothing once registers are allocated), and the optimizer folds a select whose
  condition is known, whose arms are the same, or that stores back a field it just read.
- **A global stored and then read again is not read from memory** when no call or store
  runs in between (`static var LAST` in a random number generator), the same global's
  address is computed once per function, and `Double(k)` of a constant is a constant.
  With them the fasta port runs in 2.9 s (C: 1.7 s).
- **`m[k] = …` after `m.get(k)` looks the key up once**: in `if let n = m.get(k) {
  m[k] = n + 1 } else { m[k] = 1 }` the store takes the entry or the empty slot the
  lookup found (the value is written into the entry where the key was found), when
  nothing that could add or take out a key runs in between. A key sliced from a string
  for that (`let k = s[i:i + n]`) and used for nothing else is looked up with its bytes
  where they are, and made only when it is added. The k-nucleotide port runs in 2.15 s
  instead of 4.2 s (Go: 2.27 s).
- **`fs.readBytes` reads straight into the list**: a file that says its size (one that
  can seek, `/dev/stdin` redirected from a file too) gets a list with that much room and
  one more, so an `append` after it does not move it; anything else grows the list as it
  reads. Before, the bytes went through a growing buffer and were copied into the list.
  `fs.writeBytes` and `fs.appendBytes` write a `[UInt8]` from where the list keeps it
  instead of copying it first. Reading and writing a 254 MB file took 1 GB of memory and
  now takes 255 MB, and the reverse-complement port runs in 0.25 s instead of 0.40 s (C:
  0.17 s, 258 MB).
- **Branches that only pick a value become selects** (`csel`/`fcsel` on arm64, using the
  comparison's flags; `cmov` on x86-64; `select` in WebAssembly): `if r < p { hi = i }
  else { lo = i }` in a binary search, a clamp, a running minimum or maximum no longer
  pay for a mispredicted branch. With a faster `s += c.toString()` (a short string
  built a piece at a time becomes a growing one on its second append), the fasta port
  runs about 20% faster.
- **`Float32(x)` rounds in registers** (`fcvt` there and back on arm64, `cvtsd2ss` and
  `cvtss2sd` on x86-64, `demote`/`promote` in WebAssembly) instead of through a stack
  word: converting a 1536-number vector to `[Float32]` is about a third faster.
- **Raw byte writing is cheaper** (the `templates` package renders 10–19% faster with
  no change of its own): `@extern("sr_str_addr")`, which gives a value's address, is no
  longer a call and opens no borrow region; in `mem.ptr[T](a + b)` the address addition
  is not checked for overflow (a wrapped address faults anyway); and on macOS short
  copies (up to 32 bytes) are made without a loop.
- **Big lists reuse the memory of the ones dropped before.** A thread keeps up to 32
  freed big blocks (8 MiB in all, as before for its single spare), and a new or growing
  list takes the smallest one that fits, with all the room it has. Work that makes and
  drops the same big lists again and again (rendering a page, a request buffer) no
  longer maps fresh pages that the kernel must zero each time: the markdown package
  touches 9 times fewer new pages per render and spends 4 times less time in the kernel.
- **Faster byte loops** (found with the `markdown` package, which renders 6–10% faster
  with no change of its own):
  - `Int(xs[i])` and other number conversions of a plain value no longer open a borrow
    region, so the loop around them keeps no guard;
  - a function with more blocks is inlined (8 instead of 4) when the extra blocks are
    only panics;
  - a `c < 64` test before `x >> c` removes the shift's own range check (an unsigned
    byte, a `UInt16` or a `UInt32` is never negative);
  - `return true` inside a branch no longer reuses the branch's comparison, which kept
    the comparison from fusing with its jump;
  - on arm64: `and`/`orr`/`eor` with a constant mask use the immediate form, `x & ~y`
    is one `bic`, `x ^ -1` is `mvn`, `x & mask == 0` is `tst`, and a negated comparison
    branches on the opposite condition instead of making a `Bool`.
- **`RwLock` takes and lets go of the lock with one atomic operation** while no one
  waits, instead of locking a pthread mutex both times. Uncontended reads and writes
  are about 3 times faster (9 ns to 3 ns), level with Go's `sync.RWMutex`; with 8
  readers doing real work at once, a read costs what it costs in Go. A writer still
  goes first when it waits.
- **`Mutex.with { inout s -> … }` on a struct of several words is about 3 times
  faster** (20 ns to 6 ns): the struct is written back into its box, not copied
  into a new one each time (`RwLock.write` too).
- **Atomic operations on macOS use the single-instruction atomics of Armv8.1**
  (`ldaddal`, `casal`) instead of a load/store-exclusive loop: a `Mutex` that 8 tasks
  share is about twice as fast, and 12 times faster than Go's `sync.Mutex` there.
- The GitHub Actions workflow that `suraes new` writes gives its job a token that may only
  read the repository (`permissions: contents: read`), as the OpenSSF Scorecard asks.
- **`Float(x)` from a `Double` is about 35 times faster** (22 ns to 0.65 ns): the value is
  rounded to 32 bits by a store and a load in the machine's own single-precision format,
  inline, instead of a runtime call. The rounding of ties, overflow to infinity,
  subnormals and NaN is unchanged.
- **`json.decode` is faster on typical objects.** A string with no escape is copied in one
  step, an integer of up to 18 digits is read without making a string, whitespace and
  punctuation are read in place, and a decoder finds each field from where it found the
  last one (fields are usually asked for in the order of the text). With `crypto.hmacWith`
  copying its states and blocks in one scratch list, a jwt HS256 verification went from
  about 3.3 µs to 1.7 µs on an Apple M-series Mac (Go's golang-jwt: 1.67 µs).
- **ECDSA on P-256 is a machine-code kernel** on arm64 and x86-64 (Linux and macOS;
  `tools/kernels/p256.c`): the field in four 64-bit limbs with the reduction P-256's prime
  allows, Jacobian points, a table of 43 x 32 multiples of the base point for signed 6-bit
  windows (the layout of Go's and BoringSSL's), and a width-5 NAF of the key's scalar. On
  an Apple M-series Mac a verification takes 27 µs (Go's `crypto/ecdsa`: 33 µs on the
  same machine) and a signature 9 µs, 15 µs with the RFC 6979 nonce (Go: 14 µs). The
  `jwt` package's ES256 benchmark goes from 3,988 to about 30,000 verifications a second
  (Go's `golang-jwt`: 28,000). Signing stays constant-time in the key and the nonce: the
  base point's table is read under masks, and the inverse of the nonce is blinded by a
  fresh random factor. P-384, ECDH and Windows keep the portable code.
- **A `[Bool]` keeps one byte per element, not eight:** the same layout as `[UInt8]`
  (0 or 1), so a list of flags takes an eighth of the memory and of the memory traffic.
  A sieve of Eratosthenes over 50 million flags on an Apple M-series Mac (best of 5):
  370 ms to 201 ms when the list grows by `append` and 323 ms to 156 ms from
  `List.filled`; peak memory 539 MB to 54 MB and 401 MB to 51 MB. C (`bool[]`, clang
  -O2) takes 159 ms and 51 MB, Rust (`vec![false; n]`) 147 ms and 52 MB, so
  `List.filled` is level with C and about 6% behind Rust. On x86-64 under Rosetta the
  same sieve goes from 1.3 s to 0.55 s, level with C. Nothing changes in the language:
  indexing, slices, `json`, printing, tensors' `to_list` and `par_filter` give the same
  results.
- **`std.uuid.parse` is an SSE2 kernel on x86-64** (`tools/kernels/uuid_x64.c`; SSE2 is in
  the x86-64 baseline, so there is no CPU check and no second path), for both the System V
  and the Microsoft ABI, with the same accepted forms as the portable code. Under Rosetta on
  an Apple M-series Mac (indicative only: not native x86-64 timings) the 36-character text
  takes 5.3 ns, 32 digits 3.3 ns and `urn:uuid:` 5.1 ns, against 12.3, 11.3 and 12.9 ns for
  the portable code before and 17.7, 6.3 and 17.4 ns for Rust's `uuid` built for
  `x86_64-apple-darwin` (the Suraes figures include about 3 ns of loop). Only wasm32 keeps
  the portable code (about 8.5 ns), slower than Rust.
- **The Linux runtime waits for sockets without a system call:** each socket is
  registered in its worker's epoll once, edge-triggered, as on macOS (and as Go does),
  instead of re-armed with `epoll_ctl` before every wait; task timers are deleted lazily;
  and the thread state is read from glibc's slot directly instead of through
  `pthread_getspecific`. HttpArena's baseline test on arm64 Linux (5 cores): 307K to
  359K requests a second (+17%).
- **`std.compress` is faster on small inputs**, the size of an HTTP response: the hash
  tables are sized to the input instead of always 32K entries, the length and distance code
  tables are built once, and level 1 is a quick level, as in zlib-ng (fixed Huffman codes,
  with a stored block when that is smaller). Per call, on an Apple M-series Mac, a 2.6 KB
  JSON body takes 8.2 µs at level 1 (was 33.9 µs) and 23.1 µs at level 6 (was 40.4 µs); a
  5.2 KB one 14.9 µs and 43.1 µs (were 39.6 and 58.2 µs). Level 6's output is unchanged
  byte for byte, and a 53 KB body takes the same time as before. Level 1's output is about
  a third larger than before, the price of the fixed codes.

### Fixed

- **`m.toList()` of a map leaked its list, each time.** So did `let Point(x, y) = p` and `let .gone(id) = e`, a `let` that
  takes a struct or an enum apart: what they made is freed now. A server that did either grew for as long as it ran.
- **A list, map or string lent to a function that changes the same variable:** in `set(&w, w)`, or `s.fill(s.names)` with a
  `mutating fun`, the function could free the value that its other parameter still read. The same happened when it was
  called on a list that a loop was reading. The value now stays until the call ends.
- **A parameter stays as it was when the function changes the field it was given:** in `b.fill(b.items)`, an `append` to
  `items` (or `items[0] = x`, or a new key in a map) also changed the parameter. The field now gets a list of its own first.
- **Big-number products on x86-64 could crash a program.** For a modulus with an odd number of 64-bit words (an RSA key or a
  prime of an unusual size; not P-256, P-384, or RSA keys of 2048, 3072 and 4096 bits), the product wrote one word above its
  frame, over a register that its caller had saved. The result was right, but the caller could go on with a null pointer.
- **Llama 3.1, 3.2 and 3.3 read their positions right:** the numbers that stretch them (`rope_freqs.weight` of the model file) were
  ignored, so the model's choices were off, in short texts too. On 400 to 6,800 tokens of Llama 3.2 the probabilities of the next
  token now agree with llama.cpp's.
- `io.gguf(dir + "x.gguf")`, `io.loadNpy` and `io.saveNpy` never freed a path that was made for the call.
- **A program with tasks could stop for good on Linux without `epoll_pwait2`** (a kernel before 5.11 or a glibc before 2.35): one worker
  took the timer of another that slept, which was then never woken. About 1 of 100 runs of a program that makes and ends many tasks.
- **Several `suraes` started at the same moment** no longer mix up their checks of packages ("its files at commit … are not
  the ones suraes.lock records"): the names of their scratch files hold the number of the process.
- `.other` was called ambiguous when a module that the file did not import had an enum with a case of that name, as `std.fs` has.
- `@cfg` before a type, an extension, a constant, a protocol or a method did nothing, without an error: the declaration was there on
  every system. It works for all of them now, and before an `import` or a `typealias` it is an error.
- **Editors show the documentation of the functions of `std`** in the list of completions, also for the modules written in
  Suraes (`std.crypto`, `std.base64`, …): it was looked for in the file that is open.
- `fs.listDir` took time that grew with the square of the number of names: 4.9 seconds for a folder of 40,000 files, now
  34 ms.
- **`std.regex`: a `Regex` used on many texts no longer misses matches.** For patterns such as `[cC]at` and `(?i)cat`, what was
  found out about one text was kept by its address, and used for the next text when that one was put where the first had
  been: `find`, `isMatch`, `count`, `captures` and `replaceAll` could say that there is no match when there is one.
- **A parameter set to a constant later had that constant from the start.** In
  `for row in 0..=bottom { … }` followed by `bottom = -1` (a field of `self` in a `mutating`
  method, or an `inout` parameter) the loop never ran, and `let y = x * by` followed by
  `by = 2.0` gave `x + x`. There was no error; it was in every earlier version tried.
- **Options of tensor functions given by position** were not read: `batches(ds, 32, true)` did not shuffle, `x.argsort(true)` sorted
  upwards, `x.sum(0, true)` had the wrong shape, and `concat(xs, 1)` did not compile. By name they were right.
- `data.batches(ds).count` lost the memory of the batches.
- **`Linear.init(inputs: 3, outputs: 2)`** with the names written made a layer without sizes, which panicked when it was called.
- **A struct or tuple key with text in it, made in an `arena`,** can go into a map or set from outside the arena. The map kept text of the
  arena, which was gone after the block: `m[key] = v`, `m.insert(key, v)` and `s.insert(key)` ended in a crash or in wrong keys.
- **Arithmetic on a model changes the numbers in its lists too.** `m = m - lr * g` left a `layers: [Linear[?, ?]]` as it was,
  without an error, so those layers never learned. It also lost the memory of `lr * g` at every step.
- **`Params` works in generic code:** in a `fun train[M: Params](…)`, `opt.step(&m, g)` said that `M` does not implement
  `Params`, and `m - lr * g` that `*` does not apply. A protocol may extend `Params`, and `grad` and `valueAndGrad` take a
  generic loss function.
- **`m += g` and `m -= lr * g`** on a struct of floats and tensors, which were "not supported yet".
- **Two `suraes` commands at once in one project** no longer take each other's files: `suraes run` ended with
  `build/demo.order: No such file or directory`. A program is now put in its place in one step when it is linked.
- **`public extension T { … }` makes its members public**, and `internal extension` makes them internal, but for one with a
  mark of its own. The word `public` there was read and did nothing, and `internal extension` was refused.
- **Small lists passed to a call are freed in every case.** `open(b.id).gen(list)`, where `list` is a `let` with a list of a few structs and the
  call also reads a field of an object, lost the list that is made for the call; so did `if let x = f(list)` when it did not match.
- **`set.toList()` read in place is freed:** `set.toList().first()` lost the list.
- **A key made for `get` on a JSON value is freed.** `v.get("a{n}")` and `v.get(name(n))` lost the text of the key at
  every call; with a map this was right already.
- **`std.httpclient` no longer takes a token along to another server.** When an answer sent the request on to another scheme, host or port,
  `Authorization`, `Cookie` and `Proxy-Authorization` went there too. They are left out now, as in curl and browsers.
- **`std.httpclient` no longer sends a `POST` twice.** When a kept connection ended, or timed out, before the answer came, every request was
  sent once more on a new connection, also one that the server had seen: a message or an order could be made twice. Now only
  `GET`, `HEAD`, `PUT`, `DELETE`, `OPTIONS` and `TRACE`, requests that did not go out whole, and those with an
  `Idempotency-Key` are repeated; the others give an error.
- `(.bytes(part), n)` where a `(Value, Int)?` is asked for finds `.bytes` in `Value`, also when another enum has a case
  of that name. The same for a list where a `[Value]?` is asked for.
- **Operators on your own types call your methods.** `Money(cents: 150) + Money(cents: 275)` with an `add` gave
  `Money(cents: 150)`, without an error: `+`, `-`, `*` and `/` on a struct always worked on its floating-point fields one by
  one, as on the parameters of a model, whatever `add` said. They now call `add`, `sub`, `mul` and `div`; `%`, unary `-`, `@`, `+=` and
  `a[i]`, and operators on enums and classes, which were refused, work too.
- **A case with a named field and then a `.word`**, `.ended(id: "1", .done)`, stopped the compiler with `internal: field`.
- **`Comparable` follows a type's own `compare`.** `<`, `sorted`, `min` and `max` compared the fields in order and ignored a
  `compare` that said otherwise. Enums and classes can have an order now.
- **A sum of plain numbers is an `any P`.** `let xs: [any Value] = [0.1 + 0.2]` was an error ("expected `any Value`, found
  `Double`"), and so was a closure `{ it }` over `[1.0, 2.5]` that gives an `any Value`.
- **`Regex.capturesAll` works in WebAssembly.** A program that used it was built, but no engine loaded the module.
- **`take` and `inout` parameters of a function inside a block.** `fun up(take xs: [Int]) { xs.append(9) … }` declared inside
  another function changed the caller's list and freed parts of it twice or never; it now has a copy of its own. One
  with an `inout` parameter left the caller's variable as it was, or damaged memory: it is an error now (E0108),
  since a function value does not say what is `inout`. Declare it at the top level. 0.6 had both.
- **A closure without a value that ends in one leaked it.** `onOpen={ s -> open(s) }`, where `onOpen` is a `(Story) -> ()`
  and `open` gives an object, a list or a text: what it gave was never freed. 0.6 had this too.
- **A function kept in a tuple can be called there**: `ways[0].1(x)`. It was "not supported yet".
- **A closure kept by a function that is not known at the call.** A lambda given to a method through `any P` or a type
  parameter, or to a function value, was compiled as one that is only called. When the function kept it (with
  `take`), it read freed memory later. Such a lambda copies what it captures now.
- **`suraes fmt` indents a chain after a broken call.** In `.pressable(`, its arguments on lines of their own, `)`, the
  next `.testId(…)` went a level too deep, and the lines of `Column(…) [` below `fun f() =` one level too little.
- **A task that is cancelled, or that panics, frees what it holds on x86-64 too** (Linux, Windows, Intel Macs). A
  server there lost that memory with every task it cancelled. Programs are about 8% larger, as on arm64.
- **A caught panic could crash the program** when a function it passed owned a value of more than 8 words (a struct of
  nine strings), or, on Windows, one with a `Double` before a string.
- **A value given for `(any P)?`, or to a function value that takes `any P`.** `hub(bus: ear)` leaked the object
  made round `ear`, and what the callee kept could be freed under it; `f(ear)` for a `f: (any P) -> ()` too.
  Both now make an object that owns the value and is freed after the call, as `f(x: any P)` did.
- **Official packages that need the same package can be used together.** `push` and `jwt`, `push`
  and `oauth`, or `kafka` and `zstd` in one project were refused, as each release names the
  others at its own commit ("requested from two different sources"). Now one version serves all:
  the newest of those that work together (the same minor version before 1.0).
- **A `for` over an iterator and a variable that a closure changes, in one program,** could stop with an error in
  code that has neither ("operator `/` on `__Cell[Int]` is not supported"): the compiler numbered what it added
  for the one over what it had for the other.
- **A closure given to an optional or generic parameter outlives the call.** `Button(onTap: { save(draft) })` with
  `onTap: (() -> ())?`, and `keep({ … })` with `x: T`, freed what the closure had captured when the function
  around it returned; run later, the closure read memory that was used for something else. Only a parameter
  declared with a function type (`f: () -> ()`) can promise not to store it. `some({ … })` was right before, too.
- **`onPick={ i -> … }` for an optional function parameter knows the type of `i`.** It had to be written
  `{ i: Int -> … }` or `some({ i -> … })`.
- **Keys chosen to collide no longer make a map slow.** The hash of a `String` key has no secret,
  so the sender of a request could choose keys that all share a slot, and a `[String: T]` or a
  `Set[String]` made of them took a time that grew with the square of their number (32,000 keys:
  0.4 s). A map that sees keys collide far beyond chance now goes over to SipHash with a
  secret of its own (3 ms); other maps keep the fast hash, and the order of the keys stays. The
  same holds for maps with `Int`, struct and tuple keys.
- **Sets of structs and tuples no longer leak their keys.** `Set(list)`, and `insert`, `contains`
  and `remove` with a key read from a list, left a copy of the key behind.
- **A JSON object with many keys no longer takes quadratic time.** The reader compared every key
  with all before it to find duplicates: 40,000 keys (0.5 MB) took seconds, so a small request could
  keep a processor of a web server busy, also without a login. From 32 keys on it uses a hash table
  with a random secret, so nobody can choose keys that collide either: 80,000 keys take 25 ms
  instead of 7.5 s, and objects of 64 to 200 keys are read a third faster. For a duplicate the last value still wins, at
  the place of the first. Update a server that reads JSON from outside.
- **Windows: `Conn.shutdown` wakes a task that is already reading.** The read went on until the
  other side closed or the connection's timeout ran out; the web package's `server.stop(grace:)`
  took a minute because of it. A read after `shutdown` now reads the end there too, instead of
  failing.
- **A variable named like a module.** With `import address`, a parameter `address: String` could not be
  used as `address.startsWith(…)`: the error said that the module has no `startsWith`. The variable is
  meant now when the module has no such name.
- **Several tasks can wait for one socket.** With several tasks in `accept` on one listener, all but
  one tried again and again instead of sleeping, and a connection could be left waiting for ever.
- **`mem.call` with a small result.** `mem.call[Int32]` of a C function that returned a negative number
  could give it plus 2³² (C leaves anything above a result of 8, 16 or 32 bits).
- **`suraes app web` always failed** with "the ui package's page is not there": the tool it runs was not
  told where the `ui` package is.
- **WebAssembly: a panic crashed the program after its message** ("null function or function
  signature mismatch", exit code 134) when more than one `defer`, scope or task was on its
  way, so `joinResult()` never gave the panic of a task. It unwinds as on the other platforms now.
- **WebAssembly: `url.parse` failed on every address**, and what a program had printed was lost
  when it recursed too deep.
- **Values that were only half made leaked when the code left early.** `?`, `return`,
  `break` or `continue` in the last part of a tuple, a map or set literal, an enum value, a
  comprehension, the arguments of a call, `a + b`, `a == b`, `"{a} {b}"`, `xs[i]` or
  `x.unwrapOr(…)` kept the parts made before it, and the program ended with "memory leak".
  They are freed now, also in a `scope` with tasks and when the last part panics.
- **More places that kept a value:** the one a repeated key replaces in a map literal or a map
  comprehension; the message of `expect("… {x}")` when it was not needed; a list made for
  `par for x in make()`, with the copies of its elements; in a `scope` with tasks, the list
  that `Set([…])` or a lazy chain goes over.
- **A panic in the function given to `sortedBy`, `map` of an optional or a result, `mapErr`,
  `parMap`, `parReduce` or a lazy chain** frees what the method had made, and so does one
  while a short list of enum values with texts or lists in them is alive (AArch64, as for
  the rest of what a panic frees).
- **`b && total(ps)`, `b || total(ps)` and `x ?? total(ps)` could crash** when `ps` is a short
  list of plain values in a `let` and the right side did not run: the program freed a list
  that was never made.
- **The compiler ran out of stack on `m[key] = value`** when the values are `any Protocol`, and
  on a method that replaces a field of such a type in a generic class.
- **A declaration named like something of the language stands for it only where it is
  visible.** `fun List` or `fun print` in one module made `List.filled(…)` or `print(…)` an
  error in every module that did not import it, also in packages, and a `struct Error` in the
  main file did the same to `Error.msg(…)`. The other modules now get the language's.
- An error about a name of the main file used in another module says so, instead of naming a
  module `` and advising to mark it `public`.
- **Types of a module in a folder of a package.** In a package, `import inner.one` and then
  `one.T` was an `unknown type` for whoever used the package; functions of the module, and
  `import inner.one.{T}`, worked. The path of the import is now followed for types too.
- **Programs link with the current MinGW-w64 on Windows.** The runtime asked the C library
  for `_setjmp`, which only the old `msvcrt.dll` has, so with a MinGW-w64 made for the
  Universal C Runtime (the default of MSYS2 and WinLibs, and what GitHub's Windows runners
  have) every program stopped at `undefined reference to _setjmp`. The compiler now makes
  that code itself, and both C libraries work.
- **C functions with more arguments than registers.** From the ninth integer or float
  argument on (on x86-64 from the seventh integer), a C function called through `@extern`
  or `mem.call_va` got garbage; on Windows, a call through a pointer with more
  than four could overwrite the caller's variables. They now go on the stack as each
  platform wants them, and `import c` no longer refuses such functions.
- **A field assigned in a lambda leaked its old value.** In the lambda of `map`, `forEach`,
  `filter` and the like, `var p = o; p.inner = v` kept what `p.inner` held before, and the
  program ended with "memory leak"; in a function body it was freed. A `var` of such a
  lambda also kept its old value on `p = v` when the list the method reads happened to be
  declared at the same position in the function as `p` in the lambda.
- **Tasks that nobody joins no longer crash programs on Windows.** winpthreads could give
  the record of a detached thread to a new one while the old thread was still ending, and
  the new task then started without its data. Threads are now joined, by the next task to
  end, instead of detached.
- **Recursion that is too deep in a task is reported on Windows too.** Only the main thread
  kept enough of its stack for the message, so in a task the program ended without a word.
- **Programs for Windows link, run other programs, and reach the network again.**
  `--target x86_64-windows` had stopped linking (`posix_memalign`, which Windows does not
  have: the buffers of streams now come from `_aligned_malloc` there). `process.run` gave
  the program the wrong arguments (the addresses of its buffers, not of their text). Every
  connection of `std.net` ended in `connection timed out`: Winsock numbers the events of
  `poll` in its own way, and the wait asked for none it knows. And a wait with a time
  limit (`receive(timeout: …)`, `channel.withTimeout`) did not end in time: the nanoseconds
  of Windows are 4 bytes, and 8 were read.
- **macOS: closing a socket no longer hangs when a task starts to wait for it.** A `close()`
  (of a listener, for example) at the moment another task began its first wait in `accept` or
  `read` could block in the kernel for ever, and the process could not even be killed. The
  runtime no longer lets the two overlap.
- **A model file that was closed could still be read, which ended the program.** While
  `nn.linear` works on one weight, idle workers read the next one ahead of its use. They
  went on doing so after the file was let go of, so a program that opened GGUF files one
  after another (or dropped a model right after using it) could end with a segmentation
  fault. A weight is now forgotten, and its reading stopped, before its memory goes.
- **The state of an optimizer is freed with it.** `Adam`, `AdamW`, and `Sgd` keep two
  numbers (float64 on the CPU) for each parameter, and none was ever freed: a program that
  trains several models kept the state of every one. 400 small trainings took 368 MB, and
  now 21 MB.
- **Closing a stream ends the stages before it at once.** `close()` of a `std.channel`
  stream only took effect before the last stage when the next value came; without one, each
  stage stayed as a task that waits for ever (40 KB). `take(n)` left the stages before it
  the same way. **The source channel is closed at once too**, so a `send` to it panics from
  then on; before, the first one was still taken. `trySend` gives false.
- A stage of a stream whose function panics ends the stream. Its receiver waited for ever.
- A panic that a program goes on from (`joinResult`, `scope`) no longer keeps the text that
  was printed for it, 200 bytes or more each time.
- **A tensor taken out of a value made for the expression no longer stays.** In
  `model(x).logits.sum()`, `layers()[0] * 2.0`, `pair().0.T`, `(a ?? b).sum()`, or a
  branch or block used in the same way, the tensor was never freed: 3000 rounds of a small
  test took 68 MB, and now 3 MB. The same for a model or result used where it is made
  (`make().save(path)`, `Model.load(path)?.w`, `Model.load(path).isOk()`,
  `io.load_npy[T](path).isErr()`, `Config.default().name`).
- **Files that do not load no longer keep memory.** `Model.load(path)` with a missing or
  damaged parameter, and `io.load_npy[T](path)` with another shape, kept the whole file
  mapped, and their messages (also those of `io.gguf` and `mnist.load`) stayed. A program
  that handled such an error could end with "memory leak". `model.save` freed no `Float`
  parameter it had written.
- **`process.run` frees all it uses:** 16 bytes stayed for each program, and the copies of
  the arguments when one had a NUL byte.
- `suraes doc` listed the private methods and properties of enums and extensions, and `--check`
  asked for their documentation. It shows only the ones marked `public`, as for structs and
  classes; `--private` still shows all.
- `suraes doc` left the computed properties of types out of their pages. They have a section of
  their own.
- **Functions of the built-in modules can be imported by name.** After
  `import std.task.{spawnDetached}` or `import std.math.{sqrt}`, a direct call ended with
  "calling `sqrt` is not supported by Suraes yet"; only `math.sqrt(x)` worked. Now
  `sqrt(x)` works too, also under another name (`{sqrt as root}`), after
  `import std.math.*`, and for constants (`PI`), in every built-in module.
- **`http.serve` refuses a request that is cut off inside its headers.** A client that went
  away before the empty line at their end had its request handled as if it were whole; it
  now gets status 400 and the handler does not run, as for a body that is cut off.
- **A response whose body is cut off no longer keeps memory.** `http.get` and the others
  gave an error, as they should, but what had arrived of the body was never freed.
- **`parMap` and `par for` no longer keep memory at each call.** The small objects that their
  threads made were out of reach of the threads of the next call once they were freed, so a
  program that calls them again and again grew without end: 400 calls that make 128,000 lists
  each took 3.75 GB, and now 46 MB. A thread that starts goes on with the memory of one that
  ended. The compiler had this itself: `suraes test` with six test files of a big package took
  3.9 GB, and now 1.7 GB, as with one. `tests/native/parMapFree.sur`.

- **A thread of the app that called a Suraes library gives its memory back when it ends.** Its
  runtime state (`suraes_thread_attach`) and the small objects made on it were kept for good, so
  an app whose threads come and go grew with each one. A `.so` from `suraes build --lib` is now
  never unloaded (`-z nodelete`), as threads that called it run its code when they end.

- **A task is freed when it has ended and its `Task` is gone.** Each `spawn` and
  `task.spawnDetached` kept 160 bytes for good, so a server with a task for each connection
  grew without end. A `Task` is now counted like a `Channel`, and owns the task's result:
  - `t.join()` a second time gives the same result, as documented; a text or a list came back
    empty, read from memory that was already freed. So does `t.joinResult()` after a panic.
  - The result of a task that nobody joins is freed; it was reported as a memory leak.
  - A panic in a `par for` waits for its other threads, which still use the caller's values,
    before it goes on.

- **The value of an `arena`, `do` or `unsafe` block used at once is freed.**
  `count(arena { make() })`, `"{do { name }}"` or `(unsafe { items }).count` kept the value for
  good, which the program then reported as a memory leak when it ended. 0.6 had this too.
  `tests/misc/blockValues.sur`.

- **Reading a folder as a file on Linux gave a panic.** `fs.readBytes` of a folder on ext4 ended
  the program with an integer overflow (the system says such a folder is as big as a number can
  be); it is the error `Is a directory` again. A web server that serves files could be ended by it.

- **Three examples in the standard library's documentation did not compile:** `std.args`
  (`Opts.parse_args()`, not `parseArgs`), `std.ai.llm` (`io.write(piece)`; `print` takes
  no `end=`), and `std.date` (an unused variable).

- **A field read straight off an HTTP answer leaked the rest of it.** In
  `http.get(url).unwrap().body` (also `post` and `request` of `std.http`) nothing freed the
  headers and the body when no variable held the answer. `tests/cases/httpClient.sur`.

- **A local package reached two ways was refused** ("requested from two different sources")
  when each way wrote its path from another folder: `../contract` in the program and
  `../core/network/../contract` through a package. The paths are now compared without the
  steps back, so an app can be split into local packages that share others. Tested in the
  `project` scenario of `tests/run.sur`.

- **`match` on a slice did not free it.** In `match line[0:3] { … }` the slice is a new
  string (or list), but the `match` took it for a part of `line` and never freed it; a loop
  that reads lines this way kept growing. Other uses of a slice were not affected.
  `tests/misc/matchSlice.sur`.

- **`suraes_thread_attach` ran the program's start-up a second time in an executable.** A
  thread made by a package (with `pthread_create`) that attached itself started the runtime
  again, because only a library marked itself as started; the thread then crashed or hung.
  An executable now marks itself too, and a thread can attach once a task has run on the
  main thread. Found by the sqlite package's Android backend, which keeps one thread of its
  own; checked there (emulator, API 34 and 36) and with a macOS program that attaches a
  thread.

- **A task could miss that the other side of a socket closed** and wait until its timeout:
  when the last bytes and the close came together while it waited, a read took the bytes,
  the socket counted as emptied, and the wait after it waited for a change that had come
  already (kqueue and epoll tell of a close once). The scheduler now keeps the close in
  mind, and such a wait ends at once. Seen as a WebSocket whose server dropped it being
  noticed only at the next heartbeat; `tests/cases/netEofAfterBytes.sur` (9 slow waits in
  10 before, none now). Checked on macOS (kqueue); the epoll side is the same change, not
  run on Linux here.
- **A panic or `cancel()` in the block of a `scope` left its tasks running** while what
  they borrow was freed: a use after free. The scope's tasks are now cancelled and waited
  for first, as the reference says.
- Two tasks that panicked at the same moment, as the first panics of a program, could
  leave what their frames own unfreed.
- The message of a panic in a `scope`'s task leaked when the program went on.
- A temporary made with explicit type arguments (`size(Stack[Int](items: xs))`) leaked.
- A field named `to`, `save` or `num_params` that holds a function was not called:
  `self.to(x)` ran the built-in method of models instead and gave garbage.
- `T` of `extension Stack[T]` was an unknown name in the bodies of its methods
  (`Stack[T](items: …)`).
- **Data races through a function's arguments are compile errors** (E0601). A closure that
  reaches an object of a class that is not `Sync`, or changes a variable, was refused in
  a `spawn` body but accepted by a function that ran it in a task (`run { c.n += 1 }`,
  `channel.withTimeout`, `Stream.map`) and by `xs.parMap { … }`.
- A panic in a task leaked `take` parameters, the list a method such as `map` or
  `forEach` goes through and the one it makes, the value in `xs[i] = v` with `i` out of
  bounds, and the message of a detached task's panic.
- `xs.map { … }.toList()` with elements that are objects, lists, or strings leaked the
  first list.
- Two `suraes run` (or `test`, `bench`, `build`) that started in the same microsecond used
  the same temporary files: one failed, or ran the other's program.
- A method of protocol `P` that takes or returns `any P` crashed the compiler when a type
  with several fields implemented it: `any P` was read as `Self`.
- An `any P` used directly as a receiver (`make().area()`), or made for one argument of a
  call through `any`, leaked.
- The leak check after `main` reported the values of detached tasks that were still
  running; it now waits a moment for them, and checks nothing if they go on.
- A method whose parameters or result differed from the protocol it implements was
  accepted and crashed at run time; it is a compile error now.
- The result of an enum's static function used directly as a receiver
  (`Dir.all().count`) leaked.
- `@derive(X)` with `X` not a protocol the program knows is an error; it was silently
  ignored, so a typo such as `@derive(Jsn)` left the type without JSON support.
- A default method of a protocol that a type implements through a protocol extending it
  (`protocol Sized: Source`, `class Pair: Sized`) can be called, directly and through
  `any`; it was checked but then refused ("method `two` on `Pair` is not supported").
- **A small list passed to a call in a condition is freed on both branches**
  (`let s = [k, 2]; if !o.has(s) { return }`, also `if g(s) { … }`, `&&`/`||`,
  and `while` conditions): the list made for the call was freed only when the
  condition held, and leaked otherwise.
- **`assertEq(some(x), y)` with `y: T` no longer crashes the compiler** (an index out of
  bounds in the lowering of `==`): as with `==`, the plain value is compared as `some(y)`.
  Reported by the `cache` package's tests (`assertEq(some("a"), m[1])`).
- **A value set before a loop-style test could be lost on one way through an `if`**: the
  optimizer copied a block that starts with a constant into the block before it, to
  test there, while the constant was read after the block; on the way through the
  copy it was never set (`self.nodes[c].next = NONE` after an `if`/`else` stored
  garbage). The copy is made only when the test itself reads the constant.

- **Assigning through a call's result no longer leaks it** (`get(b).styles["k"] = v`,
  `get(b).xs[0] += 1`): the call runs once, the store reaches the object it
  returned, and that reference is let go with the scope. Before, the object stayed
  alive, the call ran twice, and an index store could land in a copy.
- **Output larger than the stdout buffer (64 KiB) is written whole**: it was written with
  one `write`, which a pipe may take only part of.
- **`x509.systemRoots()` finds Android's roots**: after `$SSL_CERT_FILE` and the bundle
  files of macOS and Linux, it reads Android's folders of one PEM file per root
  (`/apex/com.android.conscrypt/cacerts`, the updatable set of Android 14 and later, then
  `/system/etc/security/cacerts`), so `https` requests verify there without setting
  `SSL_CERT_FILE`. `x509.pemFolder(dir)` (new) reads such a folder.
- **An element taken straight from a list that `mem.transmute` made**
  (`mem.transmute[[D]](p)[0]`) stays alive: it was freed with the list, and writing to
  it later corrupted memory.
- **A `Mutex`, `RwLock`, `Atomic` or `Channel` that a call returned, or that is made in
  place, is let go after its method** (`self.at(i).with { … }` leaked the object that
  held it).
- **A panic frees what the functions it unwinds through own** (ADR 0002). Before, the
  locals, `inout` values and call arguments of every function between the panic and
  the task boundary (or a `defer`) leaked, so a program that caught a panic with
  `joinResult()` failed its leak check at the end of `main`. On arm64 and x86-64 (macOS,
  Linux and Windows) the compiler now writes a small table after each function: where its owned values
  are at each call that can panic, and how to free them. The panic walks the frames
  and frees them. It costs nothing while no panic happens. Programs are about 18 KB
  larger (the walker, and tables of about 3% of the code), and compiling is about 5%
  slower.
- **A computed panic message no longer leaks** (`panic("boom {n}")`): the text made for
  it was never freed.
- **The value of a `scope` block or of a closure called in place no longer leaks when
  it is passed straight to a function** (`report(scope { t.joinResult() })`).
- **A closure literal passed straight to `some`, `ok` or `err` keeps what it captures
  alive.** The three were declared as borrowing their argument, so the closure was made as
  one that cannot outlive the call: it held its captured objects without a reference, and
  `u.hook = some({ d.n += 1; d.n })` read freed memory once the function that made it
  returned. They now take their argument (`take x: T`), as the variant constructors do.
- **Memory no longer piles up during a call given a lambda.** The borrow region of a
  call looked inside the bodies of its lambda arguments, so `each { b -> let x = b[1]; … }`
  kept the whole call in a region and every value `each` overwrote waited in the release
  queue until it returned (the clickhouse package's `conn.stream(sql) { b -> … }` kept
  every block of a scan: about 1 GB). A lambda given to a program function is a closure
  with regions of its own; only the built-in methods that inline their lambda (`map`,
  `with`, …) still scan it.
- **Memory no longer piles up inside `Mutex.with` and the other methods that run their
  lambda in place** when the body is an `if`, a `match`, a loop or several statements:
  such a body opens the regions its own parts need, as a statement does, instead of the
  whole call being one region. A postgres client in a pool slot (`pool.with`) running a
  LISTEN loop grew by its 16 KB read buffer on every read (40,000 notifications: 654 MB,
  now 2.7 MB).
- **`self.fill(&self.buf)` no longer copies the list.** A field of a class object passed as
  `inout` while the receiver (or another argument) can reach the object got a reference of
  its own, so every `append` in the callee copied the whole list first (a socket reader
  copied its 4 MB buffer on each read). The copy is now made only when something the
  callee may run names a field on the place's path.
- **`UInt64` holds all 64 bits:** 0 to 18446744073709551615. It was a 63-bit type (0 to
  `Int.MAX`), so `UInt64.MAX` printed 9223372036854775807 and `UInt64.wrap(-1)` gave the
  same. Now it compares, divides (`/`, `%`), shifts (`>>` is logical) and checks overflow
  (a carry, a borrow, the high bits of a product) as unsigned; prints, formats and
  writes JSON as unsigned, and decodes JSON numbers up to 2^64 − 1; converts to and from
  `Double` as unsigned; and `UInt64(x)` to another integer type panics with the value
  shown unsigned when it does not fit. A literal above `Int.MAX`
  (`18446744073709551615`, `0xFFFF_FFFF_FFFF_FFFF`) is a `UInt64`, and
  `-9223372036854775808` is `Int.MIN`. `sort()`, `min()`, `max()` and `sum()` on
  `[UInt64]` and `wrappingAdd` and the other methods follow. C's `size_t` and 64-bit
  hashes and trace IDs now round-trip.
- **A JSON number above `Int.MAX` no longer leaks** the message of the integer parse that
  failed (the number was decoded right, as a float).

## [0.6.2] - 2026-12-20

### Security

- **`std.x509` and `std.tls` read an ECDSA signature only in its one DER spelling.** Longer lengths,
  needless zeros, negative numbers and bytes after the end were let through. Nobody could sign with
  them, but one signature could be written in several ways.
- **Caches and temporary files live in a folder of your own.** `suraes` keeps the
  runtime object, the programs of `ai`, `chat`, `agent`, `serve` and `transcribe`, and the
  programs of `run`, `test`, `bench` and `repl` in `suraes/tmp` of your cache folder
  (`$XDG_CACHE_HOME`, `~/Library/Caches` on macOS, `~/.cache` on Linux,
  `%LOCALAPPDATA%` on Windows) instead of `$TMPDIR`, which on Linux is usually the
  shared `/tmp`. Without a home folder it uses `suraes-$USER` in `$TMPDIR`, only if it is
  yours and not a link, and makes it private. The embedded programs get that folder as
  their `TMPDIR`, and disk tensors create their file only if it does not exist yet. The
  old `suraes-*` files in `/tmp` can be deleted.
- **`std.tls` checks more of a server's certificate chain**, as Go's `crypto/x509`
  does: the name constraints of each CA, the extended key usage (TLS server), the
  `pathLenConstraint` of each CA, and no critical extension it does not understand. A
  chain that breaks one of them is refused with the reason.

## [0.6.1] - 2026-12-20

0.6.0 was tagged but not published; 0.6.1 is the first release of 0.6, with these
changes on top of it.

### Added

- **`suraes new` makes a project ready for GitHub.** Besides `suraes.toml`, `src/` and
  `tests/`, it writes a `README.md` and a GitHub Actions workflow,
  `.github/workflows/ci.yml`, which installs Suraes with the
  [setup-suraes](https://github.com/ilhamelmujib/setup-suraes) action, checks the
  formatting, runs the tests and builds the program on Linux and macOS. The folder becomes
  a git repository, unless it is already inside one or git is not installed.

### Fixed

- **The x86-64 macOS compiler made AArch64 programs on Intel Macs.** It took the machine's
  architecture from `AppleARMPlatform.kext`, which macOS 15 also has on Intel, so
  `suraes run` and `suraes test` failed with "Bad CPU type in executable". On macOS the
  compiler now builds for its own architecture (so an x86-64 compiler under Rosetta makes
  x86-64 programs), and C headers are read with the same rule.

## [0.6.0] - 2026-12-20

### Added

- **`@json("key")` on the fields of an enum variant:** `.paid(@json("paid_at") paidAt: Int)`.
  Encoding, decoding, the schema and error messages use the key, as on struct fields;
  two fields of one variant with one key are an error.
- **An assignment on the line of an arm:** `.add -> total += 1`, `else -> x = 0`, in
  `when` (with or without a subject) and `select`. It is the block `{ total += 1 }`;
  before, it was a parse error and needed the braces.
- **`Conn.peerAddress()` in `std.net`:** the address of the other side of a connection
  (`203.0.113.7:51234`, `[::1]:51234`), for logs, rate limits and allowlists.
- **A field with a default may be missing from a record.** `@derive(Record)` reads a field
  that has a default only when the record has it, and keeps the default otherwise:
  `select id, title` fills a struct whose `done: Bool = false`. `RecordReader` has a new
  method for it, `hasField(at, name)`, with a default (yes) that readers by name override;
  readers that do not keep working as before.
- **Test helpers in `tests/`.** A file in `tests/` (or `benches/`) imports the modules of
  `src/` and, after them, those of its own folder, so helpers the tests share
  (`tests/fixtures.sur`, `tests/support/db.sur`) no longer have to live in `src/`. `src/`
  cannot import them.
- **`std.csv` reads and writes CSV a record at a time, and is much faster.**
  `csv.Reader.of(text)` and `csv.Reader.open(path)` read records with the options `sep`,
  `comment` (skip lines that start with a character), and `trim`, skip a byte order mark,
  and read a file in pieces of 64 KiB, so a file of any size takes the memory of a record;
  errors name the line. `reader.read(rec)` fills a reusable `csv.Record` without
  allocating, and `rec.int(i)` and `rec.double(i)` read numbers straight from the bytes.
  `csv.Writer` writes to a string or a file, record by record or field by field. `parse`,
  `read_table` and `format` take the same options and use the same code. On a 100 MB file
  (Apple M5) `Reader.read` takes 0.075 s on mixed quoted text and 0.137 s on narrow numeric
  text; Rust's `csv` (`ByteRecord`) 0.081 and 0.153 s, Go's `encoding/csv` 0.146 and
  0.387 s. `next()` and `parse`, which make a `String` per field, are slower than Go's and
  Rust's `StringRecord`. `@derive(Csv)` reads about 5 times and `to_csv` about 80 times
  faster.
- **A channel receive with a time limit:** `ch.receive(timeout=0.5)` waits at most that
  many seconds and gives `nil` if no item came; `ch.isClosed()` tells that from a closed
  channel. A green task waits on a timer of its worker and a thread on its condition
  variable, so a send or a close ends the wait at once. Before, code needed a timer task
  of its own (the nats and kafka packages have one).

### Changed

- **`std.uuid.parse` is a NEON kernel on arm64:** 2.3 ns for the 36-character text,
  1.7 ns for 32 digits, 2.5 ns with `urn:uuid:` (Rust's `uuid` on the same Mac: 4.3, 2.9
  and 4.8 ns). x86-64 and wasm32 keep the portable code (about 8.5 ns), slower than Rust.
- **Faster code from the optimizer.** A `prove` pass (after Go's) keeps what branches
  tell, `j >= 0` or a bounds check that passed, so a list index skips the way for negative
  indexes and a repeated check, the address and the load become one `ldr`, and `j - 1`
  of a `j` not negative needs no overflow check. Loops whose head compares with a constant
  are rotated, and on arm64 two to four results without floats (an optional, a small
  struct, a tuple) come back in x0–x3 instead of through memory. Insertion sort of small
  lists: 265 to 180 ms (C: 166); a function returning `Int?` in a loop: 95 to 80 ms.
- `csv.quote` quotes a field when it starts or ends with a space or a tab (before: any
  whitespace).

### Fixed

- **`std.uuid.parse` accepted control characters:** the bytes 0x10 to 0x19 in place of
  the digits 0 to 9, and 0x1a in place of the colons of `urn:uuid:`.
- **`json.schema` of an enum** no longer lists an optional (`T?`) field of a variant as
  required. Decoding accepts it missing, and the schema now says so, as for struct fields.
- **A type alias of a struct or enum works where a value is written.** `type Rec =
  inner.Rec` (or `typealias`), in a package or a module, can now make values
  (`kafka.Rec(x=1)`) and name cases in patterns (`p.Kind.bad ->`); before, the call
  failed with "calling `Rec` is not supported" and the pattern with a type mismatch
  between the alias and the type.
- **A private name of a module no longer hides a library function.** A private
  `fun zeros` in one module made `zeros(2, 3)` of `import std.ai.*` in another fail
  with "`zeros` is private".
- **A struct that contains itself** (`next: Node?`, or through another struct or a
  tuple) is an error that says to use a class or a list; before, the compiler crashed
  with a stack overflow.
- **`m.T` without `import m`** (`import m.*` alone does not bind `m`) is now the error
  "unknown type `m.T`" with the import to add; before, the type was silently unknown and
  a later error spoke of a type `?`.

## [0.5.0] - 2026-12-19

### Added

- **`@json("key")` on a field of a `@derive(Json)` struct or class**: its key in JSON when
  that is not a good name for the field, or not a name at all (`created_at`, `order-id`):
  `@json("created_at") createdAt: Int`. `json.encode`, `json.decode`, `json.schema` and the
  error of a missing field use the key. Two fields with the same key are an error.
- **Trailing lambdas in conditions.** `if xs.any { it > 3 } {`, `for x in xs.filter { it > 0 } {`,
  `when pool.with { c -> load(c) } {`: in the head of `if`, `while`, `for` and `when`, a
  `{` is a trailing lambda when the head goes on after its `}` to the body's `{` on the same
  line, and the body otherwise, as before (`if xs.isEmpty { return }`). They no longer
  need parentheses or a `let` first.
- **`std.uuid`: UUIDs (RFC 9562).** `v4()` (random), `v7()` (time-ordered, and increasing
  within the process from any thread, for database keys), `parse` (`8-4-4-4-12` in either
  case, 32 digits, braces, `urn:uuid:`), `fromBytes`/`fromWords`, and a `Uuid` of two words
  with `toString simple urn bytes words version isNil time compare` that works with `==`,
  sets and map keys. The runtime keeps a kilobyte of the system's random bytes per worker
  thread (`sr_random_u64`; asking the system for 16 bytes at a time costs 150 to 700 ns)
  and the last v7 stamp (`sr_uuid_v7_stamp`); `sr_str_addr` gives std modules a string's
  address without changing its count. On an M-series Mac `v4` takes 8 ns, `v7` 22 ns,
  `toString` 16 ns and `parse` 8 ns (Rust's `uuid` with `fast-rng`: 18.5, 44.5, 22.6 and
  3.8 ns; Go's `google/uuid`: 242, 214, 16.8 and 13.1 ns). Tested for every form and every
  bad character, on arm64, x86-64, Linux and WebAssembly (`tests/misc/uuid`).
- **`std.log`: structured logging.** `log.info().str("user", u).int("items", n).msg("…")`
  writes one line per event, as JSON (`{"level":"info","time":"…","user":…,"msg":"…"}`) or
  logfmt text, with levels `trace` to `error`, typed fields, and `Logger`s that carry
  fields of their own (written once). `SURAES_LOG=debug,text` sets the level and format;
  `setLevel setText setTime useStdout` set them in the program. A line is built in a buffer
  the thread keeps and goes out in one `write`, so an event allocates nothing and lines from
  threads do not mix. On an M-series Mac an event with three fields takes 447 ns to
  `/dev/null` (zerolog 502, zap 680, `log/slog` 848, Rust's `tracing` 813) and an event
  whose level is off 1.6 ns (zerolog 3.8; `tracing` 0.2) (`tests/misc/log`).

### Changed

- **Floats are turned into text about twice as fast.** The shortest digits that read back
  as the same number were found by calling `snprintf` and `strtod` once per digit count;
  now a number that is a whole number below 2^53 over a power of ten (most numbers
  programs print, such as `1.5`, `0.25` or `12.75`) is written without them (Clinger's
  fast path), with the same text as before. `print`, string interpolation, `json.encode`
  and `std.log` all use it: printing 3 million floats went from 4.2 s to 2.4 s. JSON
  strings with nothing to escape are copied whole.

### Fixed

- **`type` can be a name.** The older spelling of `typealias` made `type` a keyword
  everywhere, although the keyword list did not name it: a struct with `@derive(Json)` could
  not have a field `type`, a common JSON key (webhooks, MCP, JSON:API). `type` is now the
  older `typealias` only at the start of an alias (`type Name =`, `type Name[T] =`), which
  `suraes fmt --migrate` still rewrites; anywhere else it is a name. The other older
  spellings (`fn`, `pub`, `match`, `and`, …) are now listed in the reference
  ([01 §1.5](docs/reference/01-lexical.md#15-keywords)).
- **`pub` and `match` can be names** (a publisher, a regex match), in the same way: `pub` is
  the older `public` only before a declaration (`pub fun`, `pub struct`, `pub let`, …) or
  a field (`pub x: T`), and `match` the older `when` only in `match x {` and
  `match (a, b) {`; `match(…)` without a space is a call.
- **The other older spellings can be names too**: `fn` (a parameter `fn: (Int) -> Int`,
  called as `fn(x)`), `trait`, `mut`, `dyn`, `and`, `or` and `not` are the new word only
  where it can stand (`fn name(`, `trait Name`, `mut fn`, `dyn Shape`, `a and b`,
  `not ready`), and names elsewhere; after `fun`, `let`, `var` and `for` always. `none`
  stays `nil` everywhere. `suraes fmt` reads a line ending in `and`/`or` as continued only
  after a value, as the lexer does, and one ending in `not` as complete.
- **`none` can be a name.** It is declared as one where a name is (`let none = …`,
  `none: Int`, `Votes(none=2)`), and a value `none` is that name where it is in scope, the
  older `nil` elsewhere; patterns (`none -> …`) stay `nil`. `suraes fmt --migrate` leaves
  the `none`s of a file that declares the name as written.

## [0.4.0] - 2026-12-19

### Added

- **`std.base64` and `std.url`.** Base64 (RFC 4648, standard and URL-safe, padded or not,
  in MIME/PEM lines, strict readers) and URLs (RFC 3986: `parse` into a `Url` with several
  hosts and decoded credentials, `Parts` and `build` to change one,
  `percentEncode`/`percentDecode`, `parseQuery`/`encodeQuery`), so that packages stop
  writing both again (base64 was in six of them, URL parsing in ten). Base64 runs NEON
  machine code on arm64 and writes its result in place: 1 KB a million times encodes in
  78 ms and decodes in 142 ms (Rust's `base64` crate: 250 and 247 ms; Go: 441 and 355 ms).
  A `Url` keeps its text and where its parts are, as ada-url and Rust's `url` do:
  `url.parse` takes 46 to 103 ns for a typical URL (Go's `net/url`: 92 to 162 ns, Rust's
  `url`: 117 to 181 ns); `percentEncode` and `percentDecode` are level with Go and three
  times as fast as Rust; `parseQuery` is 6% slower than Go and a third faster than Rust.
- **Strings written in place by std modules.** The runtime gives std modules
  `sr_str_new` (a new string to fill in), `sr_str_new_ascii` (one that is known to be
  ASCII, so `count` and slices of it take constant time), and `sr_utf8_valid`.
- **`std.crypto.ed25519`: Ed25519 signatures (RFC 8032).** `publicKey`, `privateKey`,
  `generateKey`, `sign` (deterministic, from a 32-byte seed or the 64-byte seed and key),
  `verify` (strict and cofactorless as Go's `crypto/ed25519`: `S` below the group order,
  a canonical key, the encoding of `S B - k A` equal to `R`), and `verifier`/`verifyWith`
  for a key that checks many signatures. The work is one arm64 machine-code kernel
  (`tools/kernels/ed25519.c`: five 51-bit limbs, a signed radix-16 comb of 256
  base-point multiples for signing, an interleaved width-5/width-8 NAF for verification,
  SHA-512 and the scalar arithmetic inside); secrets use no branches or table indexes
  that depend on them. Other targets run a portable path in Suraes with the same results,
  about a thousand times slower. `tests/misc/ed25519` runs all of RFC 8032 section 7.1
  (the 1023-byte message included), 21 signatures made with Go, and the bad, malleable
  and non-canonical input that must be refused; 5,000 random signatures and verdicts
  were also checked against Go's offline. On an Apple M5
  (best of five runs, alternated; 32-byte messages): public key 5.0 µs, sign 5.6 µs,
  verify 16 to 19 µs (it moves with the layout of the program), `verifyWith` 9.7 to 11.1 µs,
  against Go 1.27 `crypto/ed25519` at 9.2, 11.3 and 24.4 µs and Rust `ed25519-dalek` 2.2
  at 7.2, 7.6 and 16.7 µs: faster at keys and signing, single-shot `verify` level with
  dalek (the doublings are the same work; a prepared key halves them). The kernel adds 12,900 lines of machine
  code words to `compiler/kernels.sur`.
- **`std.regex`: regular expressions with a linear-time search.** RE2 syntax (as Go's
  `regexp` and Rust's `regex`), leftmost-first matches, positions in characters, and
  `isMatch find findAll count captures capturesAll replace replaceAll replaceAllWith
  split escape`. It searches with a lazy DFA over the UTF-8 bytes, a literal prefilter
  (memchr, or a Teddy search of up to 8 sequences), and a backtracker for groups; the hot
  loops are arm64 kernels (NEON, `tools/kernels/regex.c`) with portable code elsewhere.
  Against Rust's `regex` 1.13 on an Apple M5 it is faster on 11 of 12 workloads (1.03×
  to 5.7×) and level on captures; a differential fuzzer checks it against Go's
  `regexp` (`tests/misc/regex`).
- **A String from bytes in memory, for std modules.** The runtime exports
  `sr_str_from_utf8(p, n)` (a new String of the `n` bytes at `p`, or 0 when they are
  not UTF-8) and `sr_str_from_utf8_unchecked(p, n)` (no check, for parts of a String
  cut at character boundaries). A module that reads a String's bytes directly, such as
  a parser or a regex engine, can return parts of it with one copy and no `[UInt8]`
  list in between (`tests/misc/strFromUtf8`).
- **Signing in `std.crypto`, and big numbers and curves on machine code.** `ec.sign`
  makes ECDSA signatures with the deterministic nonces of RFC 6979 (checked against its
  test vectors), and `rsa.signPkcs1`/`signPss` sign with an `RsaPrivateKey` (the Chinese
  remainder theorem, blinded exponents, the result checked before it is returned).
  `crypto.hmacKey`/`hmacWith` prepare an HMAC key once. Montgomery arithmetic in
  `std.crypto.bn` runs as machine code on arm64 and x86-64 without allocating, and the
  curves use a fixed-base table for their base point. On an M-series Mac: P-256 public key
  1,555 → 92 µs, P-256 ECDH 1,541 → 188 µs, P-384 public key 2,989 → 176 µs, RSA-2048
  verify 767 → 26 µs; P-256 sign 105 µs, verify 240 µs, RSA-2048 sign 697 µs. Same
  results on arm64 and x86-64 Linux and in WebAssembly (the portable code). TLS, x509,
  `postgres` and `jwt` pass unchanged.

- **`rsa.verifier(k)`** keeps the Montgomery context of an RSA public key for
  `verifyPkcs1With` and `verifyPssWith`: a key that checks many signatures (a JWT
  verifier) skips remaking it on every call. RSA-2048 verify: 26 → 16 µs.

- **A shared package cache and checksums in `suraes.lock`.** Git packages now live in one
  cache per machine, `~/.suraes/cache` (`$SURAES_CACHE` replaces it; delete the folder to
  clear it): a bare mirror of each repository and the files of each commit used, read in
  place by every project. A second project that uses the same package version fetches
  nothing, and a locked package builds with no network. `suraes.lock` also records
  `sum = "sha256:…"`, the hash of each package's files, and every build checks it, so a
  file changed in the cache (or a tag moved upstream and then fetched again) stops the build
  with a message instead of being used. Checking costs about 8 ms for a package of 40
  files (`postgres`: 44 files, 9 ms; `mongodb`: 28 files, 7 ms), against 0.3 s for a
  `suraes run` of a project that uses both. Old lock files get their sums at the next
  build, and `build/deps/` of older projects is no longer used.

- **`std.compress`**: `gzip`/`gunzip`, `zlibCompress`/`zlibDecompress`, raw `deflate`/`inflate`
  (levels 0 to 9) and `crc32`/`adler32`, written in Suraes. Its output is read by `gunzip`
  and Python's `zlib`, and it reads theirs, including gzip files of several members; at
  level 6 a 3 MB program shrinks to 1,024,016 bytes (`gzip -6`: 1,029,189). `maxSize` caps
  what damaged or hostile data can grow to. Its inner loops read and write the lists'
  memory directly: `inflate` makes 300 to 1,000 MB/s and `crc32` 1.5 GB/s.
  `filtered=true` (zlib's `Z_FILTERED`) writes short matches as literals, for data of
  differences such as PNG rows.

- **`std.file`: read-only files and fast reads.** `File.open(path, readOnly=true)` opens a
  file the program may not change (writes then fail with a clear error), and
  `f.readInto(&buf, offset, count)` adds bytes to a buffer without making a list. `readAt`
  and `writeAt` now read and write straight into the list (`pread`/`pwrite`, one system
  call): 64 MB in 1 MB pieces reads in 3 ms instead of 81 ms, and writes in 5 ms instead of 26.

- **Smaller WebAssembly modules**: `--target wasm32-wasi` links only the runtime functions
  and string constants that the program can reach (from `_start`, through calls, closures,
  `spawn` and runtime symbols), as the native linker already did. A hello world drops from
  1,382,305 to 95,904 bytes, a program with `import std.ai.*` and `zeros(2, 3)` from
  1,382,393 to 215,582 bytes, and one using `std.stats` to 103,357 bytes. `std.ai` and
  `std.stats` in the standard library cost nothing in a program that does not use them.

- **Lazy sequences**: `xs.lazy()` on a list, set, map or range gives a `Seq[T]`. Its steps
  (`map`, `filter`, `take`, `skip`, `takeWhile`, `skipWhile`, `enumerate`, `zip`) are fused
  into one loop with no lists in between, and `find`/`first`/`any`/`take` stop early, so
  `(1..).lazy().map { it * it }.find { it > 50 }` ends. A chain ends with a terminal
  (`toList`, `sum`, `count`, `first`, `find`, `any`, `all`, `reduce`, `fold`, `min`, `max`,
  `forEach`) or a `for` loop, in the expression that makes it. Storing a `Seq` is E0318.
  On 5 million integers `filter.map.sum` takes 3.3 ms lazy against 6.2 ms eager (a written
  loop: 3.2 ms).

- **Reference cycles are found when compiling** (E0408): classes that refer to each
  other through fields that are not `weak` (`Dept.staff: [Emp]` and `Emp.dept: Dept?`),
  and a class with a collection of its own objects and a parent (`children: [Node]` and
  `parent: Node?`). The error names the field to make `weak`. Trees, lists and binary
  trees are not reported; `@allow(cycle)` on a class allows a cycle on purpose.
  `SURAES_LEAKS=trace` now also prints the cycles among the leaked objects, with their
  fields (`` reference cycle: `Emp.dept` → `Dept`, `Dept.staff` → `Emp` ``).

- **`it` belongs to the lambda that uses it.** A lambda without parameters takes `it`
  only when `it` appears outside the lambdas inside it, so `run { xs.map { it * 2 } }`
  passes `run` a lambda without parameters (before, the outer lambda also took an `it`
  and the call failed with a type error).

- **Closures can change variables of their function**, also when they are stored,
  returned, or passed to a function (`fun counter() -> () -> Int { var n = 0; { n += 1; n } }`).
  Such a variable is kept in a shared, reference-counted cell: the function and its closures
  use the same one. Variables no closure changes are copied as before, and lambdas passed to
  built-in methods (`xs.forEach { total += it }`) still change them in place, with no cell
  (reference 04 §4.6). Using such a variable, or a closure that changes it, inside `spawn` or
  `par for` is a data race error (E0601).

- **`suraes = ">=0.3, <0.4"`**: a project or package can name the first Suraes it was not
  checked with. A Suraes at or past that bound (`0.4.0-dev` included) refuses to build
  it, or to add it as a dependency, and says why; `SURAES_ALLOW_NEWER=1` tries anyway.
  `suraes add NAME` no longer looks for an older version of an official package when
  the newest one was made for an older Suraes.

- **`suraes add redis`**: a name with no `--git` or `--path` is an official package from
  [suraes-packages](https://github.com/ilhamelmujib/suraes-packages). Suraes picks the
  newest release tag (`redis-v0.2.1`) that works with this Suraes, or the one asked for
  (`suraes add postgres@0.1.0`), and writes the full git line to `suraes.toml`.
  `SURAES_PACKAGES_REPO` points it at another repository (a mirror, or a local copy).

- **`deflate(data, last=false)`** in `std.compress` makes a piece of a stream that more
  pieces follow (zlib's `Z_SYNC_FLUSH`): it ends on a byte boundary, and the pieces put one
  after the other inflate as one stream. The image package compresses the rows of a PNG
  this way on several threads. Test: `tests/misc/deflatePieces.sur`.

- **Machine-code kernels for the image package on arm64.** Fifteen NEON kernels (JPEG
  Huffman decoding, inverse transforms, colour conversion and upsampling, JPEG encoding,
  resizing, PNG unfiltering, CRC-32, inflate, and image to tensor) are built into the
  compiler for the `@kernel` functions of `pkg.image`, whose portable bodies give the same
  bytes and run on other targets. Their C sources are in `tools/kernels/`
  (`sh tools/kernels/build.sh`, then `tools/kernels/install.py`). With them a 1080p JPEG
  decodes in 2.9 ms instead of 21 ms and a 4K thumbnail takes 2.2 ms instead of 37 ms
  (M-series Mac). The runtime exports `sr_t_uninit3` and `sr_t_data` so the codecs fill a
  tensor in place, and a big byte list of zeros takes fresh pages instead of being
  cleared.

### Changed

- **`std.crypto`: SHA-256, HMAC and PBKDF2 run on the processor's SHA instructions.** On
  arm64 (all Apple chips; Linux when the kernel reports SHA2) and on x86-64 with SHA-NI
  (Linux and macOS; found at run time, other CPUs and Windows keep the portable code), the
  blocks are machine code. `sha256` of 50 MB takes 30 ms instead of 392 ms (1.7 GB/s), and
  `pbkdf2` with 15,000 rounds 1.4 ms instead of 22 ms (M-series Mac). The x86-64 kernels were
  checked under QEMU with SHA-NI and without it (same output as the arm64 build). The
  mongodb package's SCRAM login, which was mostly this PBKDF2, now takes about 3.6 ms instead
  of 19 ms to connect.

### Breaking

- Class declarations that make a reference cycle are an error (E0408, above). Make the
  reference back `weak`, or put `@allow(cycle)` on the class.

- An `it` lambda inside another `it` lambda (`rows.map { it.map { it * 10 } }`) is an
  error (E0112), since a reader cannot tell the two apart. Name the parameter of one of
  them: `rows.map { row -> row.map { it * 10 } }`.

- A closure stored in a variable that reaches a class object which is not `Sync` can no
  longer be called inside `spawn` or `par for` (E0601): two tasks could change the object
  at the same time. Put the shared state in a `Mutex` or an `Atomic`.

### Fixed

- **`break` and `continue` in a `for` over a small list held in a `let`.** A list literal
  of up to 8 elements kept in variables had its `for x in xs` loop written out once per
  element, so a `break` or `continue` in the body bound to the enclosing loop, or failed
  with "`break` outside of a loop" when there was none. Such a list now stays a list
  when its loop body has a `break` or `continue`; loops without them keep the speed
  (`tests/misc/forLiteralBreak`).
- **Memory grew without bound when one thread made small objects and another freed
  them.** A freed small block went on the free list of the thread that freed it, so the
  thread that made the blocks (the reader task of a network client: nats, mqtt, grpc,
  amqp) never got them back and took new memory for ever: an AMQP consumer of 1,000,000
  messages with at most 1,000 alive peaked at 364 MB. Blocks now belong to the thread
  whose bump chunk they come from (chunks are aligned, with an owner record in the first
  word, as in mimalloc); a free from another thread pushes the block on the owner's
  lock-free list for its size, and the owner takes the whole list at once when its own list
  is empty. The one-thread path is unchanged, and a thread that ends hands its blocks to
  the main thread. Three million lists made by a task and freed by the main task: 697 → 4 MB.
- **A list literal passed to `extend` on a class field was freed twice.**
  `o.buf.extend([UInt8(p), 7])` (a field of a class, of a struct in a class, or of the
  `inout` value of `Mutex.with`, with a call in the literal) crashed, or stopped
  `SURAES_LEAKS=strict`: the call is evaluated before the receiver, so the literal was made
  first and dropped by the caller, and `extend` freed it again as a literal that gives its
  elements away. `extend` now treats such a value as one that is not its own
  (`tests/misc/extendLiteralClassField`).
- **A small list literal held in a variable and stored in a struct, class, or enum leaked.**
  `let b = [5, 1]` followed by `Plain(b=b)` (or `var b`, `[UInt8]`, an enum payload, a
  tuple element) left the list's block unfreed, and the program ended with "memory leak: 1
  block(s)". A literal of up to 8 numbers that is only read by index is kept in variables;
  when it was used as a value its copy was made with a hidden local in the frame of the
  `Plain(...)` being built, which is dropped without running, so the copy made for the
  field shared a list that nothing released. It is now a new list that the field owns
  (`tests/misc/listLetFieldLeak`).
- **`SURAES_LEAKS=strict` showed "recursion too deep" instead of the leak report.** The
  report's own strings were checked as blocks freed twice, and that message made and freed
  strings again. Checking stops when `main` returns, and the message does not check itself
  (`scLeak` runs it).
- **Memory of green tasks goes back to their worker.** A task's small objects came from
  free lists of its own: a block that one task made and another freed stayed on the second
  task's list, out of reach of the first, and what a task kept there was lost when it
  ended. A server whose reader tasks make requests that other tasks answer grew without
  bound (a gRPC server: 300 MB after a million calls). The lists now belong to the worker
  thread, as Go's caches belong to its P; the tasks of a worker run one at a time and never
  switch inside an allocation. A producer and a consumer task with short tasks alongside:
  452 → 37 MB at the peak (`tests/native/crossTaskFree`).
- **An assignment inside `Mutex.with` / `RwLock.write` frees the old value.** `s.buf = b`,
  `s = St()` or `m = [:]` on the lambda's `inout` parameter left the old value allocated
  until the program ended (`tests/misc/lockedAssignFrees`).
- **`o == x` with `o: T?` and `x: T`** (`r.ok()?.name == "a"`) crashed the compiler with an
  index out of bounds; `x` is now compared as `some(x)`, on either side
  (`tests/misc/optionEqualsValue`).

- **Closing a socket wakes a task that waits on it.** A task blocked in `read`, `readInto`
  or `accept` while another task closed that connection or listener could sleep for ever:
  on Linux every time (a closed socket leaves epoll without an event), on macOS when the
  close came just before the wait began (8 of 15 runs of a test that closes 400 reading
  connections). The close now wakes the waiter, and a wait that starts after it ends at
  once, so the call returns an error. A new socket that gets a closed one's number starts
  with its waits cleared, so a `connect` that has to wait for the connection is not taken
  as done at once; so does a descriptor the runtime did not make (a package's own
  `socketpair`, as `mcp` starts a server with) the first time a task reads, writes or
  waits on it. Tests: `tests/misc/netCloseWakes.sur`, `tests/misc/netForeignFd.sur`.

- **Lightweight tasks no longer wake sleeping workers for nothing.** A task spawned
  while workers slept woke one without counting it, so the count of workers looking for
  work went below zero and stayed there: from then on every busy worker woke all the
  sleeping ones, over and over. A web server that starts 256 tasks did this for its whole
  life; on macOS its 99th percentile latency drops from about 1.25 ms to 0.92 ms and the
  same requests take less system time. Each worker also polls into a buffer of its own
  instead of allocating one each time.

- **macOS: a socket is registered with the kernel once, not on every wait.** A task that
  waited for a socket added it to the worker's kqueue and took it out again, and armed a
  timer event for its timeout: two `kevent` calls for each request a web server answered.
  Now a socket stays registered (edge-triggered) from its first wait until it is closed,
  and timeouts live in the scheduler's own timer heap, as on Linux. Reads and writes
  remember whether the socket was drained, so a task waits only after the kernel said
  there was nothing more, and closing a socket wakes a task still waiting on it rather
  than leaving it asleep. A plaintext web server spends 21.7 µs of CPU per
  request instead of 25.7, and makes fewer `kevent` calls than actix-web for the same
  requests. The table of registered sockets is mapped zeroed memory, so it costs
  nothing until used.

- **JSON text is written without a new buffer each time.** `json.encode` (and
  `@derive(Json)` types) allocated a buffer, grew it, copied it into the string and freed
  it for every text; each thread and task now keeps its last buffer for the next one.
  A web server answering with JSON spends less user CPU per request than actix-web.

- **`m.x(…)` calls the module's `x` when a local variable is also named `x`.** With
  `let text = bytes`, `net.text(text)` failed with "a value of type `[UInt8]` cannot be
  called", for library modules and the program's own modules alike.

- **A type named `List`, `Map` or `Set` is refused** (E0202). `List()`, `Map()` and `Set()`
  always made the built-in collection, so such a class or struct was never made: its fields
  read as garbage, and the program crashed when it ended (`recursion too deep`). Other
  built-in names (`Task`, `Channel`, `Range`, …) may still be reused.
- **WebAssembly: maps with struct or tuple keys, and values a `scope` keeps for its tasks**,
  no longer stop the program with `null function or function signature mismatch` when they
  are freed: the helpers the runtime calls through a pointer now have the type it calls them
  with, which WebAssembly checks on every such call.

## [0.3.0] - 2026-12-18

### Security

A security audit found ways for code without `unsafe`, or input from outside the
program, to corrupt memory or reach past what a feature promised. They are fixed below;
some fixes reject programs that compiled before (see "Migrating" at the end of this
section).

- **`@extern`, `@kernel`, `@export`, and `@variadic` need `unsafe`.** They are allowed
  only on an `unsafe fun`, and a call to an `@extern` or `@kernel` function, or using one
  as a value, goes inside `unsafe`. Before, a package could call `system()` or replace a
  runtime symbol with no `unsafe` in sight, so searching for `unsafe` missed it.
- **Tasks share only `Sync` objects.** The reference promised this, but the checker only
  rejected `py.Object`: two tasks could change the same list of a class object, call its
  methods from `par for`, pass it through a `Channel`, or take it out of a `Mutex` with
  `m.with { c -> c }`, then crash or corrupt memory. A class is `Sync` when each field is
  a `let` field or a `Mutex`, `RwLock`, `Atomic`, or `Channel` (and what it holds is
  `Sync`); a `spawn`, `par for`, or `spawnDetached` body may not use an outside variable
  that reaches any other class (E0601). A `Mutex` or `RwLock` may hold any class, but
  `with`, `read`, `write`, and `get` may not return one that is not `Sync`.
- **`suraes run --sandbox` denies what it does not allow.** Its profile started from
  "allow everything" and took a few things away, so a sandboxed program could read
  `/etc` and `/Volumes`, list other users' folders, send signals to other processes, and
  reach unix sockets and system services. It now starts from "deny everything" and allows
  only the program itself, the `--allow` folders, the terminal, the Metal GPU, and, with
  `--net`, TCP, UDP, and name lookups.
- **`Chat` asks before every tool it was not told to trust.** `confirmTools` listed the
  tools that needed consent, so a tool added later, or forgotten in the list, ran without
  asking. `Chat.allowTools` now lists the tools that run freely; every other tool needs
  `confirm`, which refuses by default. `confirmTools` still forces consent for a tool.
- A `drop()` that stores `self` somewhere panics when it returns, instead of freeing
  memory that is still referenced (for heap objects and for objects made in an `arena`).
- Inside an `arena`, a string key written to a map or set from outside
  (`counts["apple"] = 1`) was released twice: the map kept freed memory and showed another
  string's text.
- A field of a class object changed while the object is reachable another way stays
  valid: `addTwice(&b.items, b)` where the callee sets `b.items = []` crashed, and
  `b.items.append(reset(b))` where `reset` replaces `b.items` appended to the freed list.
  The callee now changes a copy that is written back, and the arguments of such methods
  run first.
- Strings from outside the program (arguments, `fs.listDir` names, GGUF metadata, OS
  messages) with broken UTF-8 get U+FFFD for each broken part; the string methods read up
  to 3 bytes past the end of a cut sequence.
- A shift by a negative count, or by the type's width or more, panics: the machine used
  the count modulo 64, so `1 << 65` was 2, and `Int8(1) << 7` panicked while `1 << 63`
  did not. Bits shifted out are now dropped for every integer type, as in Rust
  (`Int8(1) << 7 == -128`). A literal count (`x << 3`) needs no check at run time.
- Freeing a long chain of class objects (a linked list of millions of nodes) overflowed
  the stack, because each destructor destroyed the next object from inside itself.
  Nested destructors are now counted; past 256 the next objects wait in a queue that the
  outermost destructor runs in a loop. `drop()` still runs once for each object.
- Recursion without end inside a task killed the program with SIGILL; it is now the
  stack-overflow panic (exit code 101), as on the main thread. On arm64, a function with
  a stack frame of 16 KB or more touches each page of it before using it, so an overflow
  cannot jump past the guard page into other memory.
- In `b.items[1] = f(b)` and `b.items[1] += f(b)`, where `f` replaces `b.items`, the
  right side runs first, then the place is looked up: the value goes into the list
  `b.items` holds afterwards, and an index it does not have panics. `+=` read the old
  element before the call and wrote the sum into the new list.

#### Migrating

- `@extern fun f(…)` → `@extern unsafe fun f(…)`, and calls to it inside `unsafe { … }`;
  the same for `@kernel`, `@export`, and `@variadic`.
- A class used by several tasks: declare the fields that never change with `let`
  (`let name: String`), and put the ones that change in a `Mutex` or an `Atomic`; or give
  each task a struct copy. A class kept in a `Mutex` is used only inside `with`.
- A `Chat` with tools: list the tools that may run without asking in `allowTools`
  (`Chat(…, allowTools=["search", "readFile"])`); the others need `confirm`.
- A program run with `--sandbox` that needs a file outside its folder: pass the folder
  with `--allow DIR`.

### Added

- **`std.tls` speaks TLS 1.2** to servers without 1.3: ECDHE (X25519, P-256, P-384)
  with AES-128-GCM, AES-256-GCM or ChaCha20-Poly1305, server keys RSA (PKCS #1 v1.5 or
  PSS signatures) or ECDSA, the extended master secret when the server has it, and the
  TLS 1.3 downgrade check. No CBC, RC4, RSA key exchange, or SHA-1 signatures. Checked
  against OpenSSL in every suite, group and signature, with and without the extended
  master secret, and against public servers. The postgres and redis packages reach TLS
  1.2 servers through it.
- **`std.tls`: a TLS 1.3 client written in Suraes**, with no C library:
  `tls.connect(addr, Config(serverName=…))`, or `tls.client(conn, cfg)` on a connection
  already open. It has X25519, P-256 and P-384 key exchange (with HelloRetryRequest), the
  AES-128-GCM, AES-256-GCM and ChaCha20-Poly1305 suites, and ECDSA and RSA (PKCS #1,
  PSS) certificates. It checks the chain against the system's roots or given ones, and
  the host name. The `TlsConn` has `net.Conn`'s methods, the non-blocking ones
  included, plus `serverEndPoint()` for SCRAM channel binding. Checked against OpenSSL
  and public HTTPS servers.
- **Unix-domain sockets in `std.net`**: `net.listen("/tmp/app.sock")` and
  `net.connect(path)` (or `unix:` and a relative path) work as TCP's do, with the same
  `Conn`. The listener's `address` is `unix:` and the path, and `close` removes the
  socket file. Not on Windows.
- **`std.x509`**: certificates from PEM or DER (`parsePem`, `parseCert`), chain checks
  (`verifyChain`), host names (`matchesHost`), and the system's roots (`systemRoots`).
- **`std.crypto` gains `sha512`, `sha384`, `hmac(h, key, data)` over SHA-256/384/512, and
  HKDF** (`hkdfExtract`, `hkdfExpand`), with the `Digest` enum.
- **`crypto.sha1(data)`**, for the protocols that name it (Redis script digests, the
  WebSocket handshake, Git object ids); not for signatures or passwords.
- **`s.byteCount()`**: the size of a string's UTF-8 encoding in bytes, without making
  the bytes (constant time).
- **`m.reserveCapacity(n)` on maps**: room for `n` entries at once, so a map filled to a
  size known in advance does not grow its storage on the way.
- **`net.textOr(bytes, from, to, &bad)`**: `net.text` without an optional, `""` with
  `bad` set when the bytes are not UTF-8, for loops that read many values: the string
  goes straight into a list or map, with no reference counting on the way.
- **`std.crypto.aes`**: AES-128-GCM and AES-256-GCM. On arm64 (AESE/PMULL) and x86-64
  (AES-NI/PCLMULQDQ) the work runs as machine-code kernels, at about 2.3–2.7 GB/s on an
  M-series Mac. `aes.hardware()` says whether the instructions are there; without them
  a portable version runs, and TLS prefers ChaCha20.
- **`std.crypto.chacha`, `.x25519`, `.ec`, `.rsa`, `.bn`**: ChaCha20-Poly1305 (RFC 8439),
  X25519 (RFC 7748), P-256/P-384 ECDH and ECDSA verification, RSA PKCS #1 v1.5 and PSS
  verification, and the constant-time Montgomery arithmetic beneath them.
- **A protocol's static function through a type parameter**: `T.make(i)` in
  `fun many[T: Make](k: Int)` calls the `make` of the type each instance is made for,
  a built-in type's from its extension.
- **`@derive(Record)` and `std.record`**: a struct read from any record reader (a
  database row) with `T.fromRecord(reader)`, each field by position and name. The
  `postgres` package's `db.queryAs(sql)` reads results into the program's structs
  while the rows arrive.
- **`bytes.int16BE(at)`, `int32BE(at)`, `int64BE(at)`** read a signed big-endian
  number from a `[UInt8]` (a field of a binary format) with one bounds check and one
  load, the bytes reversed by one instruction (a new `Bswap` operation in the arm64,
  x86-64, and WebAssembly backends).
- **`xs.reserveCapacity(n)`** makes room for `n` elements at once, so a list that grows
  to a size known in advance is not moved on the way (appending 10,000 elements after
  it: 2 allocations).
- **Many packages in one repository.** A git dependency can name a folder of the
  repository: `redis = { git = "…", tag = "redis-v0.1.0", dir = "redis" }`, or
  `suraes add redis --git URL --tag redis-v0.1.0 --dir redis`.
- **`suraes = ">=0.3"`** in `[package]` says which Suraes a project or package needs. An
  older Suraes refuses to build it, or to add such a dependency, and names both versions.

- **`suraes transcribe --mic --live`** writes the text while it is spoken: about once a
  second a JSON line `{"live": "all the text so far", "final": false}`, and after Enter
  the last one, read from all of the recording, with `"final": true`. The language
  (`--language auto`) is found again while there is little speech, then kept; a talk of
  more than 20 seconds is read from its last piece only. Silence writes nothing (Whisper
  imagines words, such as "Thank you.", for it), and labels such as "[Music]" are left
  out.
- **`Audio.readWav` reads a WAV file that is still being written** (a recording): its
  data chunk says 0 bytes, and its data goes to the end of the file, in whole frames.

- `std.crypto`: `sha256`, `hmacSha256`, `pbkdf2`, `hashPassword` and `checkPassword`
  (PBKDF2-SHA256, 600,000 rounds, a random salt), `randomBytes` from the operating
  system, `equal` in constant time, `hex` and `fromHex`. Checked against Python's
  hashlib and hmac.
- `std.date`: `DateTime` from a `time.now()` timestamp in the local time zone, in UTC,
  or at an offset (`year month dayOfMonth hour minute second weekday`, `iso()`),
  `startOfDay("yyyy-mm-dd")`, `addDays`, `parseDay`, and the civil-day arithmetic.
- `std.file`: a `File` that stays open, read and written at any offset (`readAt`,
  `writeAt`, `size`, `truncate`, `sync`), for databases and logs.
- `std.fs`: `appendText`, `appendBytes` (add to the end of a file, creating it), `rename(from,
  to)` (replacing `to` at once, also on Windows), and `sync(path)` (to the disk, for a
  file or a folder), so a program can keep a journal that survives a crash: append,
  sync, and replace a snapshot by writing a new file and renaming it. They run under
  WASI too.
- `std.ai.whisper`: speech to text with Whisper models (the `ggml-*.bin` files of
  whisper.cpp; the first load writes a GGUF copy next to the file, which later loads
  map). `Whisper.load(path, device)`, `transcribe(audio)`, and `segments(audio)` with
  start and end times: long audio is read 30 seconds at a time, and the timestamp rules
  of OpenAI's Whisper place each window after the last whole piece, so no word is cut;
  a window the model finds silent (no-speech probability above 0.6 and mean
  log-probability below -1, as in OpenAI's Whisper) writes no made-up text.
  On 95 s of speech with `ggml-base.en.bin`: 1.3% word error rate (whisper.cpp: 1.7%).
  Multilingual models hear 99 languages (large-v3: 100, `LANGUAGES`): `language="id"`,
  or found from the first 30 seconds (`detectLanguage`), and `translate=true` for
  English text. `prompt=` gives text that comes before the speech (names, terms).
- `suraes transcribe file.wav…`: the text of speech in WAV files, plain, with
  timestamps (`--timestamps`), as SubRip subtitles (`--srt`), or as JSON lines
  (`--json`); the model from `--model` or `$SURAES_WHISPER_MODEL`; `--language CODE`
  (default `auto`), `--translate`, and `--prompt TEXT` (names and terms the speech may
  contain, Whisper's initial prompt; the same tokens as whisper.cpp's `--prompt`). `--mic` records the
  microphone until Enter and writes its text (macOS).
- `std.ai.audio`: WAV files (8- to 32-bit integer and float samples, extensible
  format, any rate and channels), `mono()`, band-limited `resampled(rate)`, and the
  log-mel spectrogram of Whisper (`logMel`, `melFilters`), equal to Whisper's own to
  1e-5. `Recording.start(path)` records the microphone into a 16 kHz WAV file until
  `stop()` (macOS, AVFoundation through the Objective-C runtime).
- `suraes serve --adapter file.safetensors` serves the model with a LoRA adapter from
  `Adapter.save`.
- `tools/modeleval.sur --against NAME`: a gate after training. Each model is compared
  with an earlier result task by task (`std.stats.compare`, paired bootstrap), and the
  run fails unless the model is better beyond the noise.
- `suraes serve`: a local model behind an OpenAI-compatible HTTP API
  (`/v1/chat/completions` with streaming and usage, `/v1/completions`, `/v1/models`,
  `/health`), so OpenAI SDKs, Open WebUI, and editor extensions use a GGUF model on this
  machine. Sampling options, stop sequences, thinking as `reasoning_content`, OpenAI
  error objects; a client that disconnects stops its answer. Listens on 127.0.0.1:8080
  by default.
- `std.net`: TCP sockets. `net.listen(addr)` gives a `Listener` (`accept()`, `address`),
  `net.connect(addr)` a `Conn` (`read`, `write`, `writeText`, `shutdown`, `close`);
  both close themselves when their last reference goes away and may be shared by
  tasks. `net.text(bytes)` turns bytes into a `String` when they are valid UTF-8. The
  module is written in Suraes over a few runtime functions. The redis-with-llm sample
  now uses it instead of its own 258 lines of `unsafe` socket code.
- `std.http` streamed responses: `req.startStream(status, headers)` and
  `req.send(text)` send a chunked body piece by piece (server-sent events), and return
  `false` once the client has gone away.
- `Llm.chat(messages, thinking=false)` starts the answer of Qwen 3 / Qwen 3.5 after an
  empty thinking block, like `Chat(thinking=false)`.
- `suraes ai "request" [file.sur]`: a local model (a GGUF file: `--model`, or
  `SURAES_AI_MODEL`) writes a program for the request, with website/llms-full.txt as its
  system message. The program is checked, built, and run; when it does not compile or
  stops with an error, the model sees the errors and writes it again (at most three
  rounds). With a file, the model changes that program and the file is replaced,
  formatted, when the program works. `--no-run`, `--cpu`, `--rounds N`. The program of
  the command is embedded in the compiler (compiler/assets/ai.sur) and built once.
- `suraes chat`: a conversation with a local model (`--model` or `SURAES_AI_MODEL`) in
  the terminal, the answer shown as it is written; `/reset`, `/exit`, and `"""` for a
  message of several lines. `--think` lets Qwen 3 and Qwen 3.5 think (shown dimmed).
  `--reference` gives the model the language reference, read once for each model and
  then kept in a cache file. `--json` speaks JSON lines for editors (requests `send`,
  `stop`, and `reset`; events `loading`, `ready`, `thinking`, `piece`, `done`, `reset`,
  `error`). `Chat.thinking = false` answers
  without thinking.
- The VS Code extension (0.2.0) has a chat panel in the activity bar: a conversation
  with a local model through `suraes chat --json`, with the open file or the selection
  as context, answers in Markdown with highlighted code (Copy, Insert, New file), a
  stop button, and the language reference by default.
- `Llm.saveCache(path)` and `Llm.loadCache(path)`: the cache of a model (its tokens and
  their keys and values) in a safetensors file, so that a long prompt that every run
  starts with is read once. `suraes ai` keeps the cache of its system message in
  `$TMPDIR` (about 640 MB for Qwen3-8B): a request then takes about 4 s instead of 15.
- `std.ai.llm` loads the `qwen35` architecture (Qwen 3.5, Ornith 1.5): `DeltaNet`
  blocks (a gated delta net, a linear attention whose state has a fixed size) between
  blocks of gated attention with rotary positions on part of each head. The greedy
  output of Ornith-1.5-9B (Q6_K) on the GPU is the same token for token as llama.cpp's;
  decoding runs at 19.2 tokens/s (llama.cpp: 18.65), a prompt of 64 tokens at 348
  tokens/s (274), one of 512 at 404 (414). The states of the `DeltaNet`
  blocks are kept at a few positions, so the cache is reused for prompts that start
  like earlier ones, and `saveCache`/`loadCache` save them. New kernels:
  `nn.causalConv`, `nn.deltaRule`, `nn.rope(…, dims=)` (rotary positions on the first
  values of a head), all on the GPU; slices of the last axis stay on the GPU. The
  `qwen35` pre-tokenizer keeps combining marks in words.
- `suraes ai` and tools/modeleval.sur run Qwen 3.5 models (Ornith 1.5) without
  thinking (an empty `<think>` after the prompt, as their template does). On the
  model eval Ornith-1.5-9B Q6_K passes 37 of 50 tasks (Qwen3-8B: 40).
- `Llm.load(device=auto)` takes the GPU when the model is at most three quarters of
  `gpuMemory()` (was half): a 9B model in Q6_K runs on the GPU of a Mac with 16 GB.
- A model with DeltaNet blocks keeps the state at the end of the part a prompt shares
  with the last one, so a third prompt that starts the same way (the same system
  message) does not read that part again.
- A number with a GPU tensor (`x * 0.5`, `1.0 - x`) runs on the GPU, the number given to
  the kernel as an argument: it was computed on the CPU after waiting for the GPU
  (about 0.2 ms each time).
- Decoding attention over heads of 256 values (Qwen 3.5) runs split over chunks of keys,
  like heads of 64 and 128, with float32 output: it converted the whole float16 cache
  to float32 at each token, and its float16 output turned the rest of the model to
  float16.

- Leak checks. `SURAES_LEAKS=1` makes the runtime count the blocks of program values,
  and when `main` returns it reports the ones not freed and exits with code 1
  (`SURAES_LEAKS=trace` lists them, with their addresses and a count by size;
  `SURAES_LEAKS=strict` also stops with code 134 when a block is freed twice). `SURAES_MAX_RSS=bytes` limits the peak memory the
  same way. `suraes test` fails a test that leaks, and `std.testing` has
  `assertNoLeaks { … }`, `allocsPerRun { … }`, and `liveBlocks()`. The test suite runs
  every program with the check; `@@@ leaks N` records the known leaks of a test that
  are still to be fixed, and `@@@ max-rss` limits its memory.

- The `disk` device in `std.ai`: `x.to(disk)` keeps a tensor's data in a file on a disk
  (the folder of `useDisk(dir)`), mapped into memory, so the operating system can drop
  its pages when memory runs short instead of writing them to swap. Operations read it
  like a CPU tensor; `.to(cpu)` copies it back. The file is removed as soon as it is
  mapped (Linux and macOS).
- Weights streamed from the disk. A tensor of a GGUF model file in a block format moved
  `.to(disk)` stays in the file and is read, past the file cache and on eight threads,
  into a cache of `diskCache(bytes)` when an operation needs it; `prefetch(x)` starts
  the read in the background and `diskStats()` reports the reads. `Llm.load(path,
  memory=some(bytes))` keeps the feed-forward weights of the last blocks on the disk
  when the model does not fit, reading each block while the one before it runs; the
  answers are the same as with all weights in memory. The pages of streamed weights are
  dropped from the file cache, so the memory limit holds, and on the GPU a model file
  that streams is not wrapped whole (its kept weights are copied). `g.bytes(name)` gives
  the bytes of a tensor in a GGUF file. Qwen2.5-0.5B in float16 on an M5
  with 100 MB for the weights read 4.4–4.7 GB/s from the internal SSD.
- `Int.MAX`/`Int.MIN` (and the same on every integer type), `Char.uppercased()`/
  `lowercased()`, `String.reversed()` (by characters), and on lists `distinct()` (the
  first of equal elements, in order), `flatMap(f)`, and `flatten()` for a list of lists.
- Errors for what other languages write: `val`, `?:`, `cond ? a : b`, `throw`,
  `for (x in xs)`, `xs.length`, `s.toUpperCase()`, `null`, `0..n` and others say how
  Suraes writes it (code E0111, or a note "did you mean …?"), with the fix in
  `suraes check --json`.
- Gradient accumulation: `opt.accumulate(grads)` adds gradients to the optimizer's sums
  and `opt.step(&model)` makes one step from their mean, so several batches make one
  step with the memory of one (on the GPU the sums stay there: one kernel per
  parameter). `examples/25-code-adapter.sur` takes 4 windows a step.
- `TokenData` in `std.ai.llm`, for training on a corpus: `TokenData.build(tokenizer,
  texts, path)` tokenizes texts once and keeps the tokens in a `.npy` file,
  `TokenData.cached` reads that file when it exists, `split(heldOut)` sets the end apart
  for evaluation, and `windows(length)` cuts the tokens into shuffled pieces of one
  length. `meanLoss(adapter, model, windows)` is the mean `adapterLoss` over windows,
  without gradients. `examples/25-code-adapter.sur` trains an adapter on Suraes sources
  with them and prints the held-out loss as it goes.
- `AdamW` in `std.ai.optim`: Adam with decoupled weight decay (`weightDecay`, 0.01 by
  default). `Adam`, `AdamW`, and `Sgd` take a learning-rate schedule (`warmup` steps of
  linear rise, then a cosine down to `minLr` at step `steps`; `opt.lr` is the peak and can
  be set between steps) and clip the gradients of each step together to an L2 norm of at
  most `maxNorm`. On the GPU the norm and the factor stay there, so clipping adds no wait.
- `nn.half(x)` keeps a tensor's values in float16 on a GPU (the type stays `Float`):
  `nn.linear`, `nn.rmsNorm`, `nn.rope`, `nn.attention`, `nn.swiglu`, `nn.silu`,
  `nn.crossEntropy` and `+`/`-`/`*`/`/` read and write float16 after it, and their
  steps inside `grad` read the kept float16 values and give float16 gradients (those
  of float32 tensors, such as parameters, stay float32).
  `Llm.logits` and the adapter losses use it, which makes a LoRA training step of
  Qwen2.5-0.5B on an Apple M5 about 20% faster at 512 tokens (243 ms to 196).
- `Llm.load` reads `qwen3` models (the dense Qwen 3 models: each query and key head
  normalized before the rotary positions). On Qwen3-0.6B in float32 the greedy tokens
  for 20 prompts are the same as llama.cpp's and the first logits differ by at most
  1e-4; on the GPU of an Apple M5 its `Q8_0` file reads a 512-token prompt at about
  5400 tokens per second (llama.cpp with Metal: about 5140) and generates about 155
  (149).
- Low-rank adapters (LoRA) for language models in `std.ai.llm`: `Adapter.of(model,
  rank, targets)` puts a pair of small matrices beside the chosen projections of each
  block, `adapterLoss` and `answerLoss` (a prompt that is read, an answer that is
  learned) are differentiated with respect to the adapter, `Llm.logits(tokens,
  adapter)` gives the logits of a whole sequence, and `model.use(adapter)` adds the
  pairs when the model generates. The model's weights stay packed in the mapped file.
  On an Apple M5 GPU a training step of Qwen2.5-0.5B-Instruct `Q8_0` with a rank-8
  adapter takes about 27 ms for 64 tokens, 75 for 256, and 146 for 512, all of it on
  the GPU (mlx_lm, measured beside it: 30, 83, and 171)
  (`examples/24-adapter.sur` teaches it three new answers in about 2 s).
- The backward step of `nn.attention` on the GPU runs in tiles on the simdgroup
  matrices (as flash attention 2), in float32: about 2 ms for a layer of
  Qwen2.5-0.5B's size over 512 tokens, from 13.
- On a GPU with the Metal tensor API, attention over a prompt of float16 values with heads
  of 64 runs on fragments of the matrix units held in registers (a simdgroup per 16 rows,
  the softmax in registers), forward and backward: a layer of Qwen2.5-0.5B's size over
  512 tokens, about 138 µs to 72 forward and 475 to 415 backward.
- Under `grad`, attention on fragments keeps the log of each row's sum of exponentials
  from the forward step, so the backward step by query rows needs no running sums: about
  240 µs to 105 for a layer of Qwen2.5-0.5B's size over 512 tokens.
- The gradient `dx` through a `Q8_0` or `F16` weight is written or added a tile at a time
  through cooperative tensors: the down projection of Qwen2.5-0.5B over 512 rows, about
  553 µs to 485 alone.
- The gradient `dx` through a `Q8_0` or `F16` weight is pipelined for longer prompts too
  (tiles of 128 rows), and on one threadgroup tile in place of two: the next outputs of
  the weight are loaded into registers while the matrix units work, and a smaller tile
  keeps more threadgroups on each core. A LoRA step of Qwen2.5-0.5B over 512 tokens:
  about 6 ms shorter (2 at 256).
- A long prompt (more than 64 rows) of float16 values times a `Q8_0` or `F16` weight is
  pipelined in the same way: the up and down projections of Qwen2.5-0.5B over 512 rows,
  about 465 µs to 436 and 476 to 447.
- The two matrices of a low-rank adapter on the GPU: `x · a` (few outputs) on a
  simdgroup per row (26 µs to 16 over 512 rows), and `(x · a) · b` with 32-bit indices
  and vector loads (68 µs to 22). The forward pass of `nn.crossEntropy` reads the logits
  once, with a running maximum (2.7 ms to 1.4 for 512 rows of Qwen2.5-0.5B's 151936).
- The gradient `dx` of a short prompt (up to 64 rows) through a `Q8_0` or `F16` weight
  is pipelined in the same way, and split over fewer threadgroups (parts of at least 2048
  outputs: fewer float32 atomics, and more of `dx` written in half precision at once). A
  LoRA step of Qwen2.5-0.5B over 64 tokens: about 35 ms to 29 (mlx_lm: 31).
- A short prompt (up to 64 rows) of float16 values times a `Q8_0` or `F16` weight with few
  outputs runs on a pipelined kernel on the matrix units: the weight's next inputs are
  loaded while the current ones are multiplied, and many inputs (as in the down
  projection of a block) are split over two threadgroups. The down projection of
  Qwen2.5-0.5B over 64 rows: about 137 µs to 98; the forward pass of a 64-token LoRA
  step: 12.6 ms to 11.3.
- `Adam.step` updates float32 parameters on the GPU in place of the CPU, with the
  moments kept there: a step no longer waits for the GPU to finish, and a LoRA step of
  Qwen2.5-0.5B is 2–4 ms shorter (about 34 ms for 64 tokens, 82 for 256, 167 for 512).
- On a GPU with the Metal tensor API (Apple M5) the backward step of `nn.attention`
  runs on the matrix units, attention reads and writes float16 values there for a
  sequence of any length, and the gradients of a low-rank adapter's small matrices
  have their own kernels: a LoRA step of Qwen2.5-0.5B takes about 39 ms for 64 tokens,
  88 for 256 and 174 for 512 (196 before; mlx_lm on the same machine: 31, 84 and 179).
- Faster training steps on the GPU (a LoRA step of Qwen2.5-0.5B over 512 tokens: 375 ms
  to about 245): a prompt's attention without padded keys runs in tiles, `dx` of a
  linear over many rows in tiles of 128 rows, a new gradient is written by the first
  step that makes it instead of being filled with zeros and added to, the gradient of
  `x + y` is passed on rather than copied, the key and value gradients of attention
  split over the query heads, and small weights over many rows (the matrices of an
  adapter) use the simdgroup matrices.
- `nn.crossEntropy` of GPU logits runs on the GPU, forward and backward, and inside
  `grad` so do `+` and `-` where the differentiated operands have the result's shape
  (a bias added to a tracked tensor) and `nn.linear` with a float32 weight of few
  inputs.
- `T.load(path)` reads lists of tensors and of structs with as many elements as the
  file has, so a struct whose lists were filled at run time loads back whole.
- Gradients for the transformer kernels of `std.ai.nn` (Phase 6i): inside `grad`,
  `nn.linear`, `nn.linears`, `nn.rmsNorm`, `nn.layerNorm`, `nn.rope`, `nn.attention`,
  `nn.swiglu`, and `nn.silu` are recorded with their own backward steps, so a
  transformer built from them can be trained. The gradient of `x` goes through a packed
  weight from a model file a row at a time. A two-layer model has the gradients of the
  same model built from the tape's own operations to 1e-4. On the GPU the backward steps
  of these kernels (and of reshapes and same-shape `+`/`-`) run there, with the gradients
  in GPU memory: a transformer layer of Qwen2.5-0.5B's size over 512 tokens takes about
  25 ms forward and backward (4 s on the CPU).
- The GPU on Apple chips (Metal), driven from Suraes through the Objective-C runtime:
  `x.to(gpu)` (or `auto` when a GPU is there) keeps a tensor in memory the GPU and the CPU
  share, and arithmetic, unary functions, `matmul`, taking and writing rows, `nn.linear`
  (all GGUF block types, read in place from the mapped file), `nn.rmsNorm`, `nn.rope`,
  `nn.attention`, `nn.swiglu`, and `nn.silu` run as Metal kernels, queued and sent in
  batches; reading a value waits for them. Other operations run on the CPU and give a
  tensor on the GPU. Results are on the operands' device; a CPU and a GPU operand give a
  GPU result. `.to(device)` on a struct or tuple moves each tensor in it. `gpuName()` and
  `gpuMemory()` describe the GPU.
- `Llm.load(path, device = gpu)` (or `auto`: the GPU when the model fits in half its
  memory). On an Apple M5, Qwen2.5-1.5B-Instruct generates about 109 tokens per second
  on the GPU with `Q4_K_M` (78 on the CPU; llama.cpp with Metal: about 106) and about 75
  with `Q8_0` (48; llama.cpp with Metal: about 73). On chips with the Metal 4 tensor API
  (M5, A19, and later) prompts run on the matrix units of the GPU cores, and attention
  over a prompt runs in tiles on the matrix units too: a 64-token prompt at about 1950
  tokens per second (llama.cpp with Metal: about 1530), a 512-token prompt at about
  3000 (2620); Qwen2.5-0.5B-Instruct `Q8_0` at about 9300 (9090). A long prompt goes to
  the matrix units in half precision once for all the weights that read it, and the
  feed-forward block `nn.linear(nn.swiglu(nn.linear(x, gate), nn.linear(x, up)), down)`
  is one call that makes the swiglu in half precision for `down`.
  `SURAES_GPU_TENSOR=0` turns the tensor API off.
- Writing rows of a tensor: `x[a:b] = v`.
- `benchmarks/llm/run.py --gpu` adds a GPU row.
- Quantized model files run without converting their weights: GGUF tensors of the block
  types `Q4_0`, `Q5_0`, `Q8_0`, `Q4_K`, and `Q6_K` (and `F16`, `BF16`) asked for as
  `Float` stay in the mapped file, `nn.linear` reads their blocks directly (each input
  row quantized to 8 bits, as llama.cpp does), and taking rows unpacks only those rows.
  Qwen2.5-0.5B-Instruct `Q4_K_M` takes about 420 MB and generates about 175 tokens per
  second on the four performance cores of an Apple M5 (llama.cpp: about 165, with 735 MB).
- Prompts on the matrix unit: on chips with SME (Apple M4 and later), `nn.linear` with
  8 rows or more decodes the weight 32 rows at a time to float32 and multiplies it with
  float32 outer products. A 64-token prompt of Qwen2.5-0.5B-Instruct `Q4_K_M` runs at
  about 930 tokens per second on an Apple M5 (llama.cpp with Accelerate: about 740), and
  the first token comes after about 70 ms.
- Hand-written arm64 vector code for the runtime's dot products (`sdot`), input
  quantization, block decoding, float32 arithmetic, `swiglu`, and attention: runtime functions marked `@kernel("name")` get
  the code of `compiler/kernels.sur` in place of their portable bodies.
- `nn.linears(x, [w1, w2, …])`: the `nn.linear` of each weight, as a list of tensors, in
  one pass over the threads. `std.ai.llm` computes a layer's queries, keys, and values at
  once. `nn.swiglu(nn.linear(x, a), nn.linear(x, b))` is one pass as well (each thread
  makes the same outputs of both linears and their `swiglu`), and so is
  `nn.linear(nn.swiglu(gate, up), w)`, without a tensor for the `swiglu`.
- Faster generation: while one thread works between two linears (norms, rotary
  positions, attention), the others read the next weights into the cache; the memory of
  freed tensors is kept for the next tensors of the same size; and each thread takes
  fewer, longer runs of a weight. On the four performance cores of an Apple M5,
  SmolLM2-360M-Instruct `Q8_0` generates about 200 tokens per second (llama.cpp: about
  195) and Qwen2.5-0.5B-Instruct `Q8_0` about 151 (llama.cpp: about 149); both read their
  weights at close to the cores' memory bandwidth.
- `nn.swiglu(gate, up)`: `silu(gate) * up` in one pass, with llama.cpp's float32 `exp`
  on arm64.
- `std.ai.llm`: language models from GGUF files on the CPU. `Llm.load(path)` reads the
  weights and the tokenizer (architectures `llama` and `qwen2`); `generate(prompt)`,
  `chat(messages)`, and `ask(question)` pass each piece of text to a lambda as it is
  generated and return the answer, with a key-value cache so each token costs one step.
  `Sampler` chooses tokens like llama.cpp (temperature, top-k, top-p, repetition
  penalty, seed). With greedy sampling, the tokens for 20 prompts equal llama.cpp's on
  Qwen2.5-0.5B-Instruct and SmolLM2-360M-Instruct (float32), and the first-step logits
  differ by at most 4.1e-5. The model is built from the layers `Embedding`, `RmsNorm`,
  `LayerNorm`, `Attention`, `FeedForward`, and `Block`, structs with `dim` generics.
- Transformer kernels in `std.ai.nn`: `linear(x, w)` (`x @ w.T` without transposing the
  weight), `rmsNorm`, `layerNorm`, `rope`, `attention` (causal, grouped queries), and
  `silu`. They read float32 data in place, split the work over the threads, and give the
  same result for any number of threads.
- Example 22 (`examples/22-local-llm.sur`) and chapter 13 of the tutorial, "Local
  language models".
- Typed answers from language models: `model.askAs[T](question)` and
  `generateAs[T](prompt)` return a `T`; each token is chosen among those that keep the
  text valid JSON for `T`, so the answer always decodes (`generateJson(prompt, schema)`
  for a schema given as text). On a model with random weights, 100 sampled answers of a
  struct with enums, lists, optionals, numbers, and tuples all decode.
- `@tool` on a function makes `nameTool()`, a `Tool` with the function's doc comment and
  the JSON Schema of its parameters, and `Chat` keeps a conversation in the model's
  cache and runs the tools the model calls (Qwen 2.5's format). `model.stop` takes an
  `Atomic[Bool]` that stops a generation from another task. Example 23
  (`examples/23-agent.sur`): a local model that calls two functions and fills in a
  struct.
- `suraes check --json`: every error as one JSON object per line, with its position,
  code, message, notes, a link to the code's page, and a `fix` (a replacement) for old
  syntax and unused `let`s. The language server sends the codes too.
- Stable error codes (`E0101` … `E1001`): `suraes explain` lists them, and
  docs/errors/ has a page per code with a wrong and a right example (the tests check
  both).
- The grammar in GBNF, the format of llama.cpp and other local runtimes, generated from
  reference 02 by `tools/gengrammar.sur` (docs/reference/suraes.gbnf): it accepts the
  examples and the standard library, and checks a 1,500-line file in about a second.
- llms.txt and llms-full.txt on the website: Suraes in one file of about 4,000 tokens for
  a model that writes Suraes, with programs that compile.
- `tools/modeleval.sur`: 50 small tasks for a local model that writes Suraes, with up to
  three rounds of `check --json` feedback; the scores are in benchmarks/modeleval/.
- `generate`, `chat`, `ask`, and `generateJson` keep the part of the cache that the new
  prompt starts with: a long system message is read once, not again for every question.
- `json.schema[T]()`: the JSON Schema of a type, written at compile time, with the `///`
  comments of types and fields as descriptions.
- Type arguments written at a call of a program's generic function or method:
  `parse[Config](text)`, `box.read[T]()`, with default and named arguments.
- The `smollm` pre-tokenizer of SmolLM 2 in `std.ai.text` (equal to Hugging Face
  `tokenizers` on the 1,000-line test text).
- A struct or class with a `call` method can be called like a function: `layer(x)`.
- A trailing lambda goes to the last parameter when the parameters before it have default
  values, as in Kotlin: `model.ask(question) { piece -> … }` for
  `ask(question, maxTokens = 256, …, onPiece)`.

- GGUF model files: `io.gguf(path)` maps the file and gives its metadata (`g.string(key)`,
  `g.int(key)`, `g.strings(key)`, …) and tensors (`g.tensor[Float16[?, 896]](name)`, sizes
  outermost first). Tensors in the file's dtype use its bytes; `Q8_0` and `Q4_0` blocks are
  converted. Reading the 151,936-token vocabulary of Qwen 2 takes 21 ms.
- `std.ai.text`: tokenizers read from GGUF files, byte-pair encoding over bytes (GPT-2,
  Llama 3, Qwen 2) and SentencePiece (Llama 2), with control tokens, `decode`, and
  `piece(id)` for printing tokens one at a time; and `chatml(messages)` for chat prompts.
  The ids equal those of Hugging Face `tokenizers` and SentencePiece on 1,000 lines of
  mixed text for all four vocabularies. It is the first part of std.ai written in Suraes.
- Loading a `.npy` or safetensors file maps it into memory: its tensors use the file's
  bytes, and the operating system reads only the parts that are used. Loading a 16 MB
  `.npy` file 3000 times takes 0.89 s instead of 6.7 s. Saving writes a new file in place
  of the old one, so tensors still loaded from the old file are not changed.
- Tensor operations use every core. Matrix products (split by rows, or by columns for
  a vector times a matrix) and their gradients, element-wise operations, and dtype
  conversions run on a pool of worker threads above a size threshold; the results are
  bit-for-bit the same as on one thread. A 2048×2048 matrix product takes 0.37 s
  instead of 1.57 s on a 10-core machine, and training a small MLP is 2.8 times faster.
  `SURAES_THREADS=n` sets the number of threads.
- Windows: `suraes build --target x86_64-windows` makes a Windows `.exe` (x86-64) that
  needs no extra DLLs. It is linked with MinGW-w64 (`x86_64-w64-mingw32-gcc` from Linux or
  macOS, `gcc` from MSYS2 on Windows). The runtime runs on the Windows API: files,
  folders, processes, threads, sockets for `std.http` (Winsock), C libraries
  (`LoadLibrary`), and the stack overflow panic. The test programs pass on Windows
  (`tests/run.sur -- --target x86_64-windows`, run with Wine in CI).
- Slow code is a compile error. Patterns that were measured to make a program tens to
  hundreds of times slower are rejected with the faster way to write them:
  `xs.removeAt(0)` or `xs.insert(0, x)` in a loop (use a `Deque`), searching a list that
  grows in a loop with `contains`/`indexOf` (use a `Set` or a map), `m.keys().contains(k)`
  (use `m.containsKey(k)`), and `s.chars()[i]` in a loop (call `chars()` once).
  `@allow(slow)` on a function keeps a slow pattern on purpose. The compiler, its tools,
  and the libraries pass the check with no exceptions.

- `?.` reads properties too: `name?.count`, `xs?.first`, and computed properties such as
  `shape?.area`. `suraes fmt --migrate` now rewrites `x?.len()` to `x?.count`.
- `first` and `last` are properties of lists and of `SortedMap`: `xs.first`, `xs.last`.
  On lists, `first()` and `last()` still work, and `suraes fmt --migrate` rewrites them.
  On `SortedMap`, `m.first()` is an error that says to write `m.first`.

### Changed

- **`std.http` speaks HTTPS through `std.tls`; libcurl is gone.** `http.get`, `post`,
  and `request` on an `https://` URL connect with the TLS client written in Suraes
  (1.3, or 1.2; certificates checked against the system's roots, or `$SSL_CERT_FILE`),
  and parse the response with the same code as `http://`. Nothing has to be installed
  for HTTPS any more. Servers that offer only TLS 1.1 or older, or only CBC or RC4
  suites, are refused (libcurl reached them before).
- **`bytes.addAll(s.bytes())` copies the string's bytes straight into the list**, with no
  list in between (a protocol encoder writes many words this way).
- **A big list (64 KB to 8 MB) freed on a thread is kept for the next one of the same
  size** on that thread, instead of going back to the system: a value read again and
  again (a 1 MB reply) no longer takes fresh pages, and faults them in, each time.
- **`time.now()` allocates nothing** (it read the clock into a `malloc`'d block).

- **Tasks are lightweight on macOS and Linux** (M:N). `spawn` no longer starts a thread: tasks run
  on as many worker threads as there are cores (`SURAES_WORKERS=n` sets the number),
  each with a stack of its own (64 MiB reserved, a 16 KiB page used to start). A task
  that waits for a channel, a `Mutex` or `RwLock`, `join`, `time.sleep`, or a socket of
  `std.net` or `std.http` parks, and its worker runs another task without a call to the
  system. Each worker has a kqueue (Linux: an epoll, and a heap of timers): a socket a
  task waits for becomes non-blocking, and its event wakes the worker of that task; a busy worker takes the events of many tasks
  at once, and wakes another when they would wait too long for it. 100,000 tasks that
  each sleep a second take 2.9 s. 16 tasks sharing 8 PostgreSQL connections: 32,000
  one-row queries in 177 ms instead of 212 (deadpool-postgres on tokio: 198), and 3,200
  queries of 100 rows in 34.9 ms instead of 37.7. On Linux (arm64, in Docker on the
  same machine): 100,000 sleeping tasks take 1.5 s instead of 6.0, and the pool runs
  in 238 ms and 40.8 ms instead of 279 and 49.8 (deadpool-postgres: 268 and 45.3).
  Programs do not change. Each stack is two mappings, so Linux's default
  `vm.max_map_count` (65,530) allows about 32,000 tasks at once, as it did threads.
  Windows keeps a thread per task, and so does any system with `SURAES_TASKS=threads`.
- A `Channel` hands an item straight to a receiver that waits, so a receiver that comes
  later cannot take it first and leave the woken one with nothing to do.
- Tasks no longer wait for each other to count references. Once a program had started
  a task, every reference to a class object taken or given back, and every one to a
  `Mutex`, `Atomic`, `RwLock`, or `Channel`, went through one lock shared by the whole
  program; they now use atomic instructions. A `Channel` wakes one waiting receiver per
  item (and one waiting sender per free place), after it has let go of its lock, instead
  of waking every waiting task. 16 tasks sharing 8 PostgreSQL connections through a
  `Channel` and `Mutex`es: 32,000 queries in 212 ms instead of 385, with a quarter of the
  time in the system.
- `Int(x)` of a `Double` takes the integer part from the number's bits instead of
  calling the C library's `fmod` and `llrint`: 4.6 times faster (10 million conversions
  in 42 ms instead of 195 ms). Comparing two strings that are the same str returns at
  once.
- A list of structs or tuples of 2 to 16 words keeps its elements in the list itself,
  one after the other, instead of a heap box per element. Appending 100 rows of three
  fields now takes 6 allocations instead of 106, and building, updating, filtering, and
  sorting a list of a million 3-field structs runs in 32 ms instead of 40 ms. A list
  literal stores its elements straight into the new list, without a capacity check
  per element.
- GPU tensor data of more than 1 MiB takes its own size rounded up to whole pages,
  not the next power of two: with its 16-byte header, a 2 MiB key or value cache took
  4 MiB, so the cache of a model used twice the memory it needed. A freed block is
  reused for any request it holds with less than twice the room. `suraes serve` with
  Qwen2.5-Coder 1.5B and a 4096-token context now stays at 194 MB, down from 322 MB.
- A `[UInt8]` keeps one byte per element, not a word: 50 million bytes take 51 MB,
  not 401 MB. `str.bytes()`, `fs.readBytes`, `fs.writeBytes`, HTTP bodies, and
  `std.net` reads and writes copy their bytes in one go instead of one element at a
  time. The list header records the element size, so the runtime's list functions
  work on both kinds; generated code that knows the type reads and writes single
  bytes.
- A local list, map, set, struct, or tuple passed to a function or stored for the
  last time is moved, as the reference says, not shared: before, `let m = load()`
  then `Server(model=m)` kept `m` alive to the end of the function, so the first
  change to the stored value copied it. The move is made when the use is the
  variable's only one in the rest of its block, no closure captures it, and nothing
  in the statement can skip the use or leave early. `suraes serve` keeps the model
  in a `Mutex` and no longer copies its caches: it stays at 322 MB after requests,
  not 770 MB.
- A struct field of a class object passed `inout`, or changed by a `mutating` method, is
  copied first only when another argument could reach an object of a class on the path
  to that field. Before, any argument that could reach any object caused the copy, and a
  lambda counted as one, so `holder.model.chat(messages) { piece -> … }` copied the
  model's caches on every call. A lambda now counts only through the variables it
  captures.
- `Atomic` is lock-free: `load`, `store`, `add`, and `compareSwap` are single atomic
  instructions (a new `atomic_cas` kernel: `ldaxr`/`stlxr` on arm64, `lock cmpxchg` on
  x86-64), not a mutex taken for each call.
- The leak check's counts of live blocks are kept in 64 counters on separate cache
  lines, one picked by each thread, and summed when read: threads that allocate at
  the same time no longer fight over one word. With the two changes above, a
  Redis-protocol server with 50 clients answers about 1.5 times more requests per
  second without pipelining, and 3 times more PINGs with 16 per write.
- Reference counts of strs, lists, maps, and sets change with atomic adds once tasks
  run, not under one lock that every thread shared. On a Redis-protocol server with
  50 clients, 10–15% more requests per second. Class objects (with weak references)
  still use the lock.
- **A leak is an error in every program.** When `main` returns, every string, list,
  map, set, object, and closure the program made must have been freed, or it reports
  `error: memory leak: …` and exits with code 1. Before, only `suraes test` and runs with
  `SURAES_LEAKS=1` checked. It holds for built programs and the compiler itself, and it
  cannot be turned off; `SURAES_LEAKS=trace` shows the blocks. Counting costs a plain add
  per allocation and free while one thread runs (about 5% on binary-trees, the benchmark
  that does little else; it was about 30% with `SURAES_LEAKS=1`). The test runner's
  `@@@ leaks N` allowance is gone.

- Faster generation with a long prompt on a GPU: the key and value cache of `Llm` is kept
  in half precision, and `nn.attention` of a few rows reads each key and value once for
  all the query heads that share it, split over chunks of 128 keys that run in
  parallel. Qwen3-8B at 4,400 tokens of context: 46 ms a token instead of 78. Writing
  rows into a float16 tensor on the GPU (`keys[i:j] = x`) stays on the GPU.

- The runtime counts references to its strs too, so the strs it makes (names, paths,
  messages, JSON text) are freed when no longer used instead of kept until exit. Inside
  the runtime, `@borrowed` marks a function whose str result is not its own (keeping it
  takes a reference) and `@keeps` one whose str arguments must outlive the call.

- `Adam`'s `weight_decay` is now `weightDecay`, like every other name in the library.

- Faster generation: `.argmax()` of a float32 tensor runs vector code, slices whose
  steps are 1 are copied as runs of memory, attention uses the threads from shorter
  contexts, and each kernel hands one chunk to each thread.
- Tensor operations use one thread per performance core by default (on Apple chips the
  fast cluster): waiting for the slower cores made short operations slower. The worker
  threads wait for the next job by spinning briefly before they sleep.
- Faster tensor basics: `x[i]` with integer indices copies a contiguous block, and
  `+ - * /` on float32 tensors of the same shape (or a bias of the last dimensions)
  compute in float32 directly, with the same results as before.
- Writing a row of a tensor that nothing else holds (`cache[i] = row`) changes it in
  place instead of copying the whole tensor (2,000 rows of a 4096 × 2 × 64 cache: 0.11 s
  before, 0.002 s now), and a row of the same dtype is copied as a block.
- `nn.rmsNorm` and `nn.swiglu` split their rows over the threads, and `nn.rope` keeps its
  angles for the next call; the results are the same as before.
- Reference 07 §7.6 marks the parts of `std.ai.nn`, `std.ai.optim`, `std.ai.data`, and
  `std.ai.io` that are planned (`Conv2d`, `AdamW`, `npz`, ONNX, …) instead of listing them
  as if they existed.
- Tensors are stored at the width of their dtype: `Float16` and `BFloat16` in 2 bytes
  per element (rounded to nearest, ties to even, instead of keeping `Float` precision),
  `Int8`, `UInt8`, and `Bool` in 1 byte, `Int16` in 2, `Int32` in 4. A `Float16` model
  takes half the memory of a `Float` one. Values outside an int dtype's range are
  saturated (`(x * 1e10).cast[Int32]()` was stored unchanged). Arithmetic still widens
  to `Float`/`Float64`. `.npy` files keep `Float16` (`<f2`), safetensors files keep
  `F16` and `BF16`, and both are read and written without converting the data.
- Faster numeric loops:
  - Loops over `[Double]` lists in the shape of a matrix product
    (`c[i * n + j] += a * b[k * n + j]`) run eight elements at a time with arm64
    vector instructions, after one check that covers every index. The results
    are the same bits as before, and the loop runs as written when the check
    fails.
  - Loop-invariant code moves out of loops.
  - The copy-on-write check of a list changed in a loop is made once before the
    loop.
  - `xs[i] op= v` takes the element's address once.
  - Division and remainder by a constant are a multiplication on arm64.
  - `List.filled` fills in one go.
  - Big lists grow in place.

  A 500 × 500 matrix product went from 561 ms to 16 ms.

- Faster text processing:
  - `for w in s.split(" ")` (a one-byte separator) makes the parts one at a time
    instead of a list of all of them first.
  - `m[w] = f(m.get(w) ?? d)` looks the key up once. In such a split loop, the
    map is searched with the bytes of the part, and a string for it is made only
    when the key is new.
  - `s += t` with a short `t` copies it in place without a call. A growing string
    keeps its capacity in front of it and grows with `realloc`.
  - Str keys are hashed and compared eight bytes at a time. A map keeps keys of up
    to 7 bytes next to its table, so finding one reads no key.
  - `m.get(k)` returns its value without going through memory.
  - `s += t` in a row (`s += w`, then `s += " "`) keeps the length in a register.
  - `x % 2^k` and `x / 2^k` are a mask and a shift when `x` is never negative,
    and four instructions otherwise.

  Counting the words of a 3-million-word text (the `wordfreq` benchmark) went from
  165 ms to 32 ms (C: 35 ms).

- Faster loops over lists of structs:
  - `xs[i] = v` with a struct that holds nothing to release writes the new
    fields into the element's box instead of making a new box and freeing the
    old one.
  - Fields of a list element are read once while nothing writes them, and the
    element's address is read with one instruction on arm64.
  - A bounds check is dropped where the index is never negative and already
    known to be less than the count (`for i in 0..<xs.count`, also through
    inner loops that change neither), and `i + 1` there is not checked for
    overflow.
  - Float constants are made once before a loop instead of at each use, and equal
    constants are made once.
  - A small list of 1 to 8 elements made from a list literal (`var b = [...]`) and
    used only with constant indexes, `count`, `for x in b`, and loops over
    `0..<b.count` lives in variables instead of memory; those loops (up to 16
    rounds) are written out. Passing it to a function still passes a list.
  - A loop without calls works on its own copies of the variables it shares with
    the rest of the function, so a value that lives across a call elsewhere can
    still use any register inside the loop.
  - The register allocator gives registers to the values used most often for the
    length of their life, so short temporaries are no longer spilled to keep
    long-lived values in registers.

  - On arm64, pairs of the same float operation in a loop run as one two-lane
    operation (SLP vectorization): the `x` and `y` of every body in an n-body step
    live in one vector register, and two square roots or divisions take one
    instruction. Fused multiply-adds stay fused the same way, so results are
    exactly those of the scalar code.
  - Vector registers can use the callee-saved v8–v15 in loops without calls, a
    loop-carried value gets its new value in a fresh variable so the old and new
    values never share a register, and liveness is tracked per segment.

  - Unroll-and-jam (arm64): an outer loop over a vectorized inner loop, as in a
    matrix product (`for k { let aik = a[…]; for j { c[…+ j] += aik * b[…+ j] } }`),
    runs eight of its iterations at once, so each element of `c` is loaded and
    stored once for several multiply-adds, and the loop around it does four rows at
    a time, so each element of `b` is loaded once for all of them (the `aik` of two
    rows share a vector register: multiply-adds by one lane). Every index is checked
    before a group of rows is computed, and every element gets the same operations
    in the same order, so results and panics are those of the loop as written.

  - `for w in s.split(" ")` with a map lookup of `w` finds the next separator and
    a key of up to 7 bytes inline, a word at a time (the other separators of that
    word are used for the next parts without reading it again); a short str key's
    hash takes one multiplication. On arm64, constants that take several
    instructions to build are made before a loop and kept in a register, and a
    value live only across calls on slow paths may use a register those calls do
    not keep (it is stored before such a call and loaded after it). Loops whose
    calls are all on slow paths get their own copies of the values they use, so
    those values have registers in the loop.

  The `nbody` benchmark went from 64 ms to 17.4 ms (C: 28 ms, Rust: 18.8 ms), and
  `matmul` from 17 ms to 7.2 ms (Rust: 16.6 ms), and `wordfreq` from 33.7 ms to
  25.9 ms (Rust: 49 ms).

- `s += t` on a string and `xs += ys` on a list (also written `s = s + t`) add in
  place when the variable is the only owner, so building a string or a list this way
  in a loop takes linear time instead of quadratic: 200,000 `s += "x"` take 4 ms
  instead of 320 ms.
- Programs use less memory:
  - Enum cases without fields (`.leaf`, `.red`) are one shared value instead of a
    new allocation each time.
  - An `arena` in a loop reuses the memory of the previous rounds instead of giving it
    back to `malloc` and asking again (which fragmented the heap).
  - The storage of big maps comes straight from the operating system and goes back to
    it when the map grows or is freed.

  The `trees` benchmark now peaks at 7.9 MB instead of 12.5 MB and runs in 25 ms
  instead of 42 ms. The `hashmap` benchmark peaks at 22.6 MB instead of 33.9 MB.
- Programs that do not use Python no longer link the code that flushes Python's
  output at exit, so they are smaller.
- Smaller programs and less memory at start-up on macOS:
  - Functions are no longer padded to keep their offset modulo 4 KB in the object
    file. The benchmark program's code went from 116 KB to 46 KB.
  - The runtime copies, fills, and compares memory itself, so the dynamic loader binds
    four fewer functions and uses one page less of stack.
  - The runtime's first allocations are small enough for `malloc` to place them in
    pages the C library already uses; bigger blocks it keeps for the whole run (the
    signal stack, later bump blocks) come from one region of fresh pages. The output
    buffer starts at 1 KB and grows to 64 KB once a program prints more.
  - C functions are called through the GOT instead of linker stubs, the GOT shares
    the data page, and the code that runs at start-up is placed first.

  - C functions that a typical program never calls (thread locks and keys, unwinding a
    panic, giving memory back, `malloc_size`) are looked up with `dlsym` on first use
    instead of being bound at start-up: a program imports 9 C functions, as many as
    the same program in C.

  An empty program now peaks at 1.30 MB and starts with fewer instructions than the
  same program in C (1.33 MB).

### Fixed

- **`std.http` redirects**: a relative `Location` from an `https://` server was followed
  over `http://`; it keeps the scheme now (also for `//host/path`). An IPv6 address is
  written in brackets in the `Host` header and in redirects, and interim `1xx`
  responses (`100 Continue`, `103 Early Hints`) are skipped instead of being returned.
- **A server whose chain ends in a self-signed CA that is not trusted** was refused with
  "the certificate chain is too long" (the CA counted as its own issuer, eight times);
  it is now "the certificate is not signed by a trusted authority".
- `m.items()` on a map made for the call (`["k": [1]].items()`) leaked the map, as
  `keys()` and `values()` no longer did.
- `Result.map` leaked the old value when it held a list, map, or string: the closure's
  result replaced it without freeing it. Found by a sample's leak check.
- Values made in a loop inside a `scope` leaked. A `loop { }` that starts no task now
  frees its values each time round, as `for` and `while` did. When the loop does start
  tasks, a value of its body (an object given to `spawn`, say) is handed to the
  scope, which frees it after its tasks have ended. Before, the value was never freed.
- Five leaks found by the new samples, each now an error: a struct of several words
  received from a `Channel` (by `receive`, `for`, or `select`) left its box behind;
  `if let` and `when` inside a `scope` did not free what their patterns copied (now
  freed when no task is started there); a `?` inside a list or map literal leaked the
  literal built so far; `?` or `return` inside an `arena` left variables from outside it
  unfreed; and `xs.extend(ys[a:b])` leaked the slice.
- The error for a data race in `par for` suggested `xs.par_sum()` and `.par_map(…)`,
  spellings that are gone; it now names `xs.parSum()` and `xs.parMap { … }.sum()`.
- Setting a field of a struct kept in a map (`pages[k].doc = d`) leaked the old box of the
  value; `suraes doc --std` leaked 31 blocks this way.
- A library struct built in an argument list (`handle(http.Request(…))`) was not freed,
  nor was a response whose `text()` or `isSuccess()` was taken right away
  (`f().text()`).
- `main` returning `err` skipped the leak check, and did not free the error.
- More values made for one use are freed: a closure called right away (`makeAdder(1)(2)`,
  `curry(1)(2)(3)`), a custom error turned into `Error` by `?` or by `Error.msg`, and the
  result of `map`, `mapErr`, `orErr`, or `context` passed straight on.
- `generateJson` with an integer range (`minimum` 6, or −15 to −11, or 100 to 120) let
  the model start the number with a digit that could not lead into the range ("5" for
  a minimum of 6), then failed with "no token continues the JSON value". Each digit is
  now allowed only when some longer number that starts with it is in the range.
- A class field that holds a `Mutex`, `Atomic`, `RwLock`, or `Channel` (as `Llm` does)
  could not be assigned: the compiler recursed without end and crashed.
- `s.clone()` of a `String` gave a list of characters (`[Char]`); it is a `String`.
  `(a + b).toStr()` no longer leaks the string made for it.
- An import of a module that does not exist (`import server.{handle}` with no
  `server.sur`) is an error that names the missing file. Before, it was skipped, and
  the first use of a name from it failed with "calling `handle` is not supported".
- `suraes test file.sur` and `suraes bench file.sur` inside a project use the modules of
  its `src/` and its packages, as `suraes test` does.
- A slice of a list made for one use (`f()[a:b]`) was copied as if it were one element:
  the copy leaked, and the list it came from was released twice.
- `http.get`, `http.post`, `http.request`, and `http.serve` leaked memory on every
  request, on both sides: the url, method, body, and headers of a request, the block the
  answer comes back in, the request a handler was given, the response it returned, the
  handler itself, and the hints of each name lookup. Strings the runtime makes from a
  buffer (bodies, header lines, Python and file text) took one reference too many and
  were never freed. A client and a server now run with no leaks.
- `x.toList().map { … }` of a tensor leaked the list. Slicing rows of a float16
  tensor on the GPU (`x[a:b]`) keeps it in float16, on the GPU.

- More values made for one use are freed, the `std.ai.llm` test now leaks 20 blocks where
  it leaked 2791: a str key of `m.get(k)` (`m.get(a + b)`), a list slice `xs[a:b]` passed
  or returned, `a + b` on lists (also inside a longer sum), the receiver of `f().chars()`
  and similar str methods, the arguments of `std.fs` functions, default arguments
  (`targets: [String] = ["q", "v"]`), a variable passed to a closure, the value
  `Option.map` reads, the keys of `gguf.int(…)` and `g.shape(…) != nil`, the names and
  path of `model.save(path)` and `T.load(path)`, and the old box of a list element when
  a field deep inside it is set (`a.layers[1].v[0].b = x`). `lit(s)` in the runtime no
  longer keeps an extra reference to `s`.
- Leaks on the GPU and in `grad`, the GPU test now leaks 1 block where it leaked 1912:
  the local variables of `unsafe` functions are freed (except in a runtime arena:
  `@opensArena`/`@closesArena` mark the functions that open and close one), the
  selector and class names passed to Objective-C and Python are freed, and so are the
  temporary memory of the backward pass of `@`, of float conversions, of GPU fills
  and copies, the shape list of `gguf.tensor[T]` and `load_npy`, and a str in
  `s += "{…}"` whose value contains an `if`.
- With `maxNorm`, an optimizer step whose gradients are not finite (an overflow of
  float16 values) is skipped, on the CPU and the GPU. Before, the factor `maxNorm / ∞`
  turned them into NaN, and the parameters stayed NaN from then on.
- `SURAES_LEAKS=trace` keeps a table the size of the live blocks: freed entries are
  reused, so a program that makes many blocks no longer slows down and grows (a
  JSON-typed generation test: 21 s and 51 MB instead of minutes and 1.5 GB).
- Assigning to an `inout` parameter, to `self` in a `mutating` function, or to a field
  of a struct in a variable (`f.bytes = x`) frees the old value.
- A value taken out with `xs.removeLast()`, `xs.removeAt(i)`, or `m.remove(k)` and not
  used is freed, also as the last statement of a block whose value is not used.
- The strs made by `toStr()`, `uppercased()`, `lowercased()`, `trim()`, `replace()`,
  `repeat()`, and `s[a:b]` are freed when used only once, as in `s += c.toStr()` or
  `f(s.trim())`. Typed output in `std.ai.llm` leaked millions of them per run.
- A closure written as an argument (`apply({ x -> x * 2 }, 5)`) and the values made for
  `assertEq` are freed after the call.
- Indexing a map made in place (`counts()["a"]`) copies the value out and frees the
  map, and a key made in place (`m["k{i}"]`) is freed after the lookup.
- `some(x)`, `ok(x)`, and `err(x)` passed straight to a function are freed after the
  call. Training an adapter leaked one copy of it per step (`Llm.hidden` takes
  `some(adapter)`), until the GPU ran out of memory regions.
- Names and messages that the tensor and Python runtime copy to the heap
  (`model.save` names, error messages) have a count word of their own. Releasing such a
  copy used to change the 8 bytes before it, which could be the size of a tensor in a
  shape (`model.save` then wrote a wrong header, now and then).
- More temporaries are freed: `zip` (its pairs are copies now), `first`, `last`,
  `get`, `find`, `min`, `max`, `reduce`, and `fold` on a list made in place; an index
  or a field of a value made in place (`make()[0].name`, `pair().0`); `a ?? b` used
  once. `sortedBy` frees its keys, `reduce`/`fold` the accumulators they replace, and
  `contains`/`indexOf` the value they look for.
- A list made in place no longer leaks when a list method is called on it:
  `[…].map { }`, `make().filter { }`, `flatten`, `flatMap`, `distinct`, `groupBy`,
  `take`, `skip`, `chunked`, `windowed`, `enumerate` free it afterwards, and their
  results free in turn when used once (`xs.take(2).count`). `distinct` no longer
  allocates for struct elements and reports elements that cannot be map keys (like
  `Set`) instead of comparing them by address.
- An `Error` no longer leaks its message: it is counted like a `String` (copies retain
  it, drops release it), so `err(Error.msg("…"))`, a failed `parseInt`, `?`,
  `context`, `mapErr`, `orErr`, and `unwrapOr` free what they no longer use.
- `json.decode` no longer leaks: it frees its parse tree (it kept all of it, about
  1.7 KB for a small struct), the text when it is made in place, and on failure the
  part already decoded and the partial tree. `null` in a `json.Value` is one shared
  object, as for other variants without fields.
- A `String` key made in place no longer leaks: `m["k{i}"] = v`, `m.insert(…)`,
  `s.insert("a" + b)`, `contains`, `remove`, map literals and comprehensions, `Set(xs)`,
  `groupBy`, and sets and maps decoded from JSON or Python kept one reference too many
  (the map keeps its own). `m.keys().count` (and `values`, `items`) frees the list.
- Long GPU runs no longer stop with "too many GPU memory regions": a size class kept at
  most 64 free blocks and lost the others, so a program that freed many tensors of one
  size at once (a training step followed by an evaluation) made the pool take new memory
  every time. The free lists now grow.
- `x.to(auto)` of a weight in a model file that the CPU had already unpacked (as `w * 1.0`
  does) gave a copy of its float32 values in memory the GPU cannot use, and its products
  ran on the CPU; it now takes the weight's packed blocks, as the first `to(auto)` does.
- `grad` of a function with a struct argument that holds a `nil` optional (such as an
  `Llm` without an adapter) no longer crashes: the optional's empty part was converted
  as if it held a value.
- `import std.ai.llm.{toolParameters}`: a function of a library module written in
  Suraes can be imported by its lowerCamelCase name (the import looked for the internal
  snake_case name of the built-in functions).
- `x.to(device)` of a struct with a list keeps the list's own reference: before, the
  moved copy shared the list without one, and the original's list could be freed (in
  `grad(f)(model.to(gpu))`, `model`'s lists were empty afterwards).
- `concat` along an inner axis is recorded inside `grad`; before, its gradient was lost
  (zero). An operation inside `grad` on GPU tensors keeps its place on the tape; before,
  the gradients of GPU tensors were zero. A float argument of an `nn` kernel (`eps`,
  `theta`) can be written as a literal inside a differentiated function.

- The arguments of a call are evaluated before a `mutating` receiver or an `inout`
  argument is read, as the reference says: in `c.add(c.bump())` the change `bump` makes
  is kept. Before, `c` was read first and the call's result overwrote the change; in
  `std.ai.llm` this made a generation that reused the cache see the tokens of the one
  before it.
- A program's own method in an `extension Int` (or `Double`) with a lowerCamelCase name,
  such as `isEven`, is called on a number literal (`4.isEven()`); before, the call looked
  for a library method `is_even`.
- A `for` loop over a list of tensors (`for w in weights`) no longer frees the list's
  tensors when the loop ends.
- Two modules of a program may import the same names from a module (`Gguf` from
  `std.ai.io` in both); before, the second import was reported as a second definition.
- A tensor taken from a result and used once, as in `print(io.load_npy[Float[?]](p)?)`,
  is freed.
- The types of `std.ai` modules can be written with the module name (`io.Gguf`,
  `fun f(g: io.Gguf)`) like `json.Value`; before, the type was not found.
- Static functions of types in standard modules written in Suraes are called in
  lowerCamelCase (`Tokenizer.fromGguf(g)`), like their methods.
- `T.load(path)` no longer leaks: the tensors read from the file and the default values
  they replace are freed. `io.load_npy` with a different dtype frees the tensor it
  converted from.
- Tensors were never freed: a training loop grew by kilobytes per step, and
  `x = x @ w + b` repeated 100,000 times kept about 100 MB. Tensors are now reference
  counted, and so are their data buffers (a `reshape` or `detach` shares its data
  with the original); the last reference frees them. Temporaries are freed once used:
  the intermediate results of an expression (`relu(l(x))`, `(a + b).sum()`), the
  arguments, traced copies, and result of `grad`/`valueAndGrad`, the parameters an
  optimizer step replaces, the rows of `for row in t`, a tensor replaced by
  `t[i] = v`, and the lists made for shapes and indexes. A training loop with `grad`,
  `Linear`, and `Adam` now runs in constant memory.
- Enum values were never freed, and neither were some temporaries, so long-running
  programs grew without bound; the language server reached tens of gigabytes after a few
  hours of editing. Enum values with fields are now reference counted (copies share them,
  the last reference frees them and their fields), and these temporaries are freed once
  used: an enum value made for a comparison or an argument (`t == Tok.op(".")`), the
  text appended by `s += "{x}"`, a list made by `map`/`filter`/`sorted`/`chars`/`split`
  and read once (`xs.map { … }.join("")`, `s.chars()[0]`), an element taken out of a list
  literal (`[["a"], ["b"]][i]`), the collection of a `for` loop left by `return`, the
  parts of `let (a, b) = f()`, and `let _ = f()`. Each edit in the language server now
  keeps about 15 times less memory. `json.Value.get`/`at` give the caller its own
  reference. Matching an enum value in an immutable variable binds its fields without
  new references, so recursive enum code (the `trees` benchmark) is as fast as before.
- Lists and maps of structs, tuples, and other values of more than one word never freed
  the boxes of their elements: a program that made such lists in a loop kept all of
  them in memory. Each list or map now owns its elements' boxes; they are copied with
  it and freed with it, when an element is overwritten, or when it is taken out. A
  field of such an element (`bodies[i].vx -= d`) is written in its box instead of a
  new box being made for every write: an n-body simulation of 1,000,000 steps went
  from 0.86 s and 1.5 GB to 0.10 s and 1.4 MB.
- `xs.clear()`, `xs.truncate(n)`, and `m.clear()` free the lists and maps inside the
  elements they remove.
- `s += xs[i]` builds a string in place like `s += t` (it was quadratic).

- `suraes fmt` indents `when` arms that start with `.case` and the body of a lambda
  whose parameters end a line (`xs.map { x ->`) correctly.
- `asStr()`, `asList()`, and `asMap()` on a `json.Value` give the caller its own
  reference. Before, freeing the result freed the text inside the value, so a later
  read of the value could crash (`tools/benchpage.sur`, and with it the website build,
  did).

## [0.2.0] - 2026-12-11

A new, easier-to-read syntax: `{ x -> x + 1 }` and trailing lambdas, `Int` and
`String`, `[k: v]`, `0..<n`, `extension`, lowerCamelCase names, and `let … else`.
`suraes fmt --migrate` rewrites 0.1 code. Lists, maps, and sets are copy-on-write,
strings are freed, and Suraes is first on every benchmark in `benchmarks/`.

### Added

- Sites from `suraes doc --pages` have a search: Cmd+K (Ctrl+K) or `/` opens it, and it
  finds pages, their sections, and the API reference. In `suraes doc` output, Cmd+K
  focuses the search box too.
- The home page shows the language at work: the example types itself, runs and
  prints a falling loss curve, then a one-letter bug is introduced and the compiler
  catches the shape error before anything runs. Sections fade in as they scroll
  into view, and the benchmark bars grow.
- `let PAT = e else { … }` binds a pattern for the rest of the block or leaves it:
  `let user = find(users, id) else { return "unknown user" }`. The `else` block must
  not finish (type `Never`).
- `if let x { … }` and `while let x { … }` are short for `if let x = x { … }`.
- `0..<n` is a range without its end, like `0..n`, also in patterns.
- `match { cond => …, else => … }` without a value runs the first arm whose
  condition holds, like an `if`/`else if` chain.
- Computed properties: `var area: Double { w * h }` in a struct, class,
  enum, trait, or `extend` block, read as `r.area`. They compile to method calls.
- Inside a method, fields and methods can be used without `self.`: `x * k` means
  `self.x * k`. A local variable or parameter with the same name takes precedence.
- `extension` is another spelling of `extend`. `extension Trait { … }` gives its
  methods and computed properties to every type that implements the trait; a
  conforming type may not redefine them.
- Constrained extensions: `extension [Int] { … }`, `extension Stack[Int] { … }`, and
  `extension List[T] where T: Ord { … }` apply only to matching instances; the
  `where` bounds hold inside the extension.
- Enum cases may be named by keywords: `enum Token { if, for, ident(String) }`,
  used as `.if` or `Token.for`.
- Trailing lambdas: `xs.map { it * 2 }`, `xs.fold(0) { acc, x -> acc + x }`.
- Map literals and types with square brackets: `["a": 1]`, `[:]`, `[String: Int]`
  (the brace forms still work).
- `suraes fmt --migrate` rewrites old syntax the new way: `int` → `Int`, `str` →
  `String`, `float` → `Double`, `{k: v}` → `[k: v]`, `{}` → `[:]`, `0..n` → `0..<n`,
  `extend` → `extension`.
  Every other lambda is written in place: `let f = |x| x + 1` → `let f = { x -> x + 1 }`,
  `|| 5` → `{ 5 }`; lambdas inside string interpolations are rewritten too.
  A lambda as the last argument becomes a trailing lambda:
  `xs.map(|x| x * 2)` → `xs.map { it * 2 }`, `xs.fold(0, |a, x| a + x)` →
  `xs.fold(0) { a, x -> a + x }`.
  Library calls get their lowerCamelCase names: `xs.len()` → `xs.count`,
  `s.is_empty()` → `s.isEmpty`, `x.to_str()` → `x.toString()`, `s.parse_int()` →
  `s.parseInt()`, `assert_eq(a, b)` → `assertEq(a, b)`,
  `import std.ai.nn.{cross_entropy}` → `{crossEntropy}` (this needs the file to
  type-check).
  With `--program main.sur`, the given files are checked together as the modules of that
  program (for modules that cannot be checked on their own).
  Inside methods, `self.` is left out where the name alone means the same member
  (`self.n * 2` → `n * 2`; kept where a local variable has that name).
- `count` and `isEmpty` properties on `Deque`, `Heap`, `SortedMap`, and `Counter`, as on
  lists, maps, and sets (`fmt --migrate` rewrites `q.len()` → `q.count`).
- Lambdas `{ x -> x + 1 }`, `{ it * 2 }`, and `{ 5 }` can be written wherever an
  expression can (`let f = { x: Int -> x + 1 }`, `apply({ x -> x * 2 }, 4)`), not only
  after a call. An old map literal `{k: v}` there is an error that names `[k: v]`.
- Capitalized type names: `Int`, `Double`, `Float` (32-bit), `String`, `Bool`, `Char`,
  `Int8`…`Int64`, `UInt8`…`UInt64`, `Float16`, `BFloat16`, also in conversions
  (`Double(n)`) and tensor types (`Float[B, 784]`).
- Library names in lowerCamelCase: `s.startsWith(p)`, `m.containsKey(k)`,
  `fs.readText(path)`, `assertEq(a, b)`, `valueAndGrad(f)`, `x.toString()`, and the
  properties `xs.count` and `xs.isEmpty` on lists, maps, sets, and strings. Imports
  from the libraries take them too (`import std.ai.nn.{crossEntropy}`), and the
  messages of `assertEq` and `assertClose` use the new names.

### Changed

- Lists, maps, and sets are copy-on-write, as the reference describes: `let b = a`, a
  field read, or a `take` argument adds a reference, and the data is copied only when
  a shared collection is modified. Before, every copy copied all the elements.
- Enum cases are `lowerCamelCase` throughout the standard library, the compiler, the
  examples, and the documentation: `json.Value.null`, `.num(x)`, `.obj(fields)`.
  Printed enum values and `@derive(Json)` tags use the case names, so they are
  lowercase too (`circle(radius: 1.0)`, `{"circle": 1.0}`). A library case in the old
  spelling (`json.Value.Null`) is an error that names the new one, and
  `suraes fmt --migrate` rewrites it.
- File names have no underscores: `prelude/std.sur`, `tests/typeErrors/`,
  `tests/misc/strRefcount.sur`, and numbered examples like
  `examples/04-control-flow.sur`.
- **The older syntax is an error** that names the new spelling, with a note to run
  `suraes fmt --migrate`: `|x| x + 1` (write `{ x -> x + 1 }`), `{k: v}` and `{K: V}`
  (write `[k: v]`, `[:]`, `[K: V]`), the lowercase type names `int`, `str`, `float`,
  `f32`, … (write `Int`, `String`, `Double`, `Float`, …), `0..n` and `..n` (write
  `0..<n`, `..<n`), and `extend` (write `extension`). The bootstrap seeds, the compiler,
  the libraries, the tests, and the documentation use only the new syntax, and the code
  that `@derive` and `suraes test`/`bench` generate does too. A lambda cannot declare its
  return type; use a named `fn` for that.
- The coding conventions ([docs/coding-conventions.md](docs/coding-conventions.md)):
  lowerCamelCase names, trailing lambdas with `it` for short ones,
  computed properties for cheap values, `let … else` for early exits, and parentheses
  around a trailing lambda in a condition (`if (xs.any { it < 0 }) { … }`).
- Messages use the new type names: `expected `Int`, found `String``, `[String: Int]`,
  `Float[2, 3]`. A printed map looks like its literal, `["a": 1]` (empty: `[:]`), and so
  does a range, `0..<10`. The
  compiler, runtime, libraries, tests, examples, and the code in the documentation are
  written in the new syntax.
- The compiler, runtime, tools, tests, examples, and the code in the documentation name
  their own functions, methods, fields, and variables in lowerCamelCase (`parseLine`,
  `fileName`). Fields read by `@derive(Json)`, `@derive(Args)`, and `@derive(Csv)` keep
  their names, because the names are the keys and flags. The generated code is the same.
- A variable that is never read is a compile error, as in Go: `let`, `var`, `for`, and
  the names bound by patterns must be used, or be named `_` or start with `_`.
  Assigning is not reading. Parameters are not checked, the error comes after all other
  errors, and the REPL does not report it. The editor (LSP) shows every unused variable.
- Programs start with less work: the locks and the `import c` state are created when
  the first thread starts or the first C function is called, and the main stack's
  bounds come from `getrlimit` instead of three pthread calls. An empty program
  imports 15 C functions instead of 19.
- On arm64, `a * b + c`, `c - a * b`, and `a * b - c` on floats use one fused
  multiply-add (rounded once), as Go and C compilers do. The Mandelbrot benchmark
  went from 0.068 s to 0.056 s. The last bit of a float result can now differ from
  x86-64 and WebAssembly; `std.ai` tensor functions never fuse, so seeded programs
  compute the same tensors on every target.
- Maps and sets with int keys find nearby keys in nearby memory: as in Python, an int
  key is (almost) its own hash, and only keys that collide fall back to a well-mixed
  hash. Dense and small-stride keys are 2 to 3 times faster; the hashmap benchmark
  went from 0.036 s to 0.015 s. Order and results are unchanged.
- On macOS, executables only contain the runtime code they use: objects mark every
  function and string as its own piece and the linker drops the unused ones. An empty
  program is 158 KB instead of 580 KB, imports 19 C functions instead of 87, and
  starts about 0.13 ms sooner.
- On macOS, `suraes build` links with the system linker (`ld`) directly instead of
  through `cc`, which makes a build about 10 ms faster. Executables now run on macOS 11
  and later (set `MACOSX_DEPLOYMENT_TARGET` to change it). With `CC` set, with
  `--link` files, or when `ld` cannot be found, `cc` is used as before.
- `suraes doc` and `suraes doc --pages` use the Suraes colors (ink, brass, and paper)
  and dark code blocks.
- Faster code, with the same results and all checks kept:
  - `and`, `or`, and `not` in `if`/`while` conditions branch directly instead of
    computing a bool;
  - loops end with their condition (loop rotation), and `x * 2.0` becomes `x + x`;
  - on arm64, float registers are copied with a vector move (which Apple cores do
    for free), shifts by a constant use the immediate form, functions that call
    nothing and need no stack have no frame, and an early `return` of a parameter
    (`if n < 2 { n }`) runs before the frame is set up;
  - small recursive functions are inlined into their own calls three levels deep
    (`fib` is 2× faster), and the inliner no longer mistakes a forward jump for a loop.
- Maps and sets with int keys are faster: the index table grows at half full (shorter
  probes), the int-key lookup calls nothing (so it runs without a frame), and growing
  rehashes int keys without a call per entry.

### Fixed

- Strings are freed. A `str` now carries a reference count, so text built in a loop
  (interpolation, `+`, `display()`, a computed property) no longer stays in memory
  until the program ends: a loop that made two million short strings used 129 MB and
  now uses 1.5 MB. String literals and strings made in an `arena` are never counted.
- `Int32.tryFrom(n)` and `x.expectShape[?, 4]()` work in their lowerCamelCase spelling
  (before, only `try_from` and `expect_shape` did).
- Error messages and panics name types as they are written: `300 does not fit in
  UInt8`, `Int32 has no static function …`, not `u8` or `i32`.
- Methods and properties on a `const` value (`NAMES.count`, `NAMES.map { … }`) compile.
- `suraes fmt --migrate` renames library calls after `?.` (`v?.as_float()` →
  `v?.asFloat()`) and static library functions (`UInt8.try_from` → `UInt8.tryFrom`);
  it no longer turned the latter back into snake_case.
- Reference 05 §B.1 described tasks as green threads over epoll; it now describes what
  the runtime does (one OS thread per task) and lists lightweight tasks as planned.

## [0.1.0] - 2026-12-10

The first release. The reference has no provisional parts left; the larger designs
are marked "planned after 0.1".

### Added

- `Atomic[int]` and `Atomic[bool]`: `add`, `load`, `store`, and `compare_swap`.
- `RwLock[T]`: many readers with `read(|v| …)`, one writer with `write(|inout v| …)`.
- `task.spawn_detached(|| …)`: a task that no `scope` waits for.
- A panic in a task cancels the other tasks of its `scope`; they stop at
  `task.check_cancel()` or `time.sleep(…)`, running their `defer` blocks.
- `std.collections`: `Deque`, `Heap`, `SortedMap`, and `Counter`, written in Suraes
  (`std/`) and embedded in the compiler.
- `List.group_by(key)`: a map from each key to the elements that have it.
- `assert_close(a, b, tol=1e-5)` for floats and tensors.
- `std.csv` (`parse`, `format`) and `@derive(Csv)`: `T.from_csv(text)` and `T.to_csv(rows)`.
- `std.args` and `@derive(Args)`: `T.parse_args()` reads the command line into a struct,
  with `--help` generated from the doc comments.
- `suraes bench` times `@bench` functions.
- Class objects are reference counted and freed with their last reference. `weak T?`
  fields do not keep their object alive and read `none` once it is freed.
- The `Drop` trait on classes: `drop()` runs when the last reference goes away.
- `select { x = ch.recv() => …, else => … }` waits on several channels; `select` is a
  reserved keyword.
- Test fixtures: a `@test` parameter is filled by the `@fixture` function of the same
  name, and dropped after the test.
- `std.testing.snapshot(value)` compares a value with a saved snapshot;
  `suraes test --update` replaces snapshots that changed.

### Changed

- `par_sum` and `par_reduce` run on several threads. `par_reduce` needs an associative
  function with `init` as its identity, as documented.
- The end of a `scope` waits for all its tasks before propagating a panic (it used to
  stop at the first one).
- Type arguments of generic structs and classes are checked against their bounds:
  `Heap[P]()` is an error when `P` is not `Ord`.
- Values that `match` and `if let` copy out of a place are freed at the end of the arm.
- Overwriting a field or element (`obj.f = v`, `xs[i] = v`, `m[k] = v`) releases the
  old value; while it may still be borrowed, it is released when the borrow ends.
- A value made by a call and only lent (as an argument or receiver, printed, compared,
  or discarded) is freed after its use.
- Closures are reference counted: a closure and the copies of what it captures are
  freed with its last reference.
- Temporaries that are the receiver of a built-in method (`make().len()`), literals
  passed as arguments, and values matched by `if let`, `while let`, and `match` are
  freed; so are the values a `while let` pattern copies, after each iteration.
- Overwritten fields and elements are also released once tasks have started (each
  thread counts its own borrows) and inside an `arena`.
- `drop()` runs for objects created inside an `arena` when the arena ends, newest first.
- `Drop` on a struct is an error that suggests a class or `defer` (it used to be an
  error for every type).

### Fixed

- Storing a class object created inside an `arena` in an object from outside left a
  dangling reference; it now panics.
- `ch.recv()` no longer leaks a word of memory per call.
- `suraes test` failed to compile a file with a function named `a` or `k`.
- A `match` pattern with alternatives that bind a list (`.A(xs) | .B(xs)`) freed the
  list twice.

## [0.1.0-beta.1] - 2026-12-10

The first beta. The development history up to this release is described per phase in
`docs/internals/`.

### Added

- Format specs with width, alignment, fill, zero padding, `e`, and `%`:
  `"{n:>8}"`, `"{x:.2e}"`, `"{rate:.1%}"`.
- Ranges are values of type `Range[int]`: `let r = 1..=5`, printed as `1..=5`, with
  the list methods (`(1..=4).sum()`).
- Functions can be declared inside a block; they may use the variables around them and
  call themselves.
- Method calls after `?.`: `user?.name()`, `xs?.first()?.shout()`.
- Type parameters in constructor calls inside generic code: `Set[T]()`, `Map[K, V]()`.
- Generic type aliases: `type Pair[T] = (T, T)`, `type Batch[B: dim] = f32[B, D]`.
- Default values that are closures: `fn apply(x: int, f: fn(int) -> int = |v| v * 2)`.
- `extend` on built-in types (`int`, `float`, `bool`, `char`, `str`, `List[T]`,
  `Map[K, V]`, `Set[T]`), including traits and `dyn Trait` values.
- `a.is_same(b)` checks whether two class values are the same object.
- Structs, tuples, enums, and options as map keys and set elements, and `clone()` on
  maps and sets.
- Ordering of tuples, options, and lists, and `@derive(Ord)` for structs: `<`, `sort`,
  `min`, and `max` compare them field by field.
- `@derive(Default)` and `T.default()`.
- `par_map` and `par_filter` run on several threads.
- Library types can be constructed through their module: `http.Response(status=404)`.
- `t.to_list()` on tensors gives typed nested lists (`f32[2, 3]` → `[[float]]`).
- Release archives per platform (`tools/release.sh`), built and published by the CI
  pipeline for every `v*` tag, and `suraes version`.
- A VS Code extension (`editors/vscode/`): syntax highlighting, the language server
  client, and Run File and Test File commands.
- A logo: an S of two circles crossed by two brass bars, in ink and brass
  (`docs/design/logo.md`).
- The website, published with GitLab Pages: a tutorial, the language reference, the
  standard library API, benchmarks, and a playground that compiles and runs programs in
  the browser with the WebAssembly build of the compiler (`website/`).
- `suraes doc --pages dir` builds a website from a folder of Markdown files, and
  `suraes doc --home url` links API documentation back to a website.
- The `wasm32-wasi` target: `suraes build --target wasm32-wasi` writes a WebAssembly
  module with the program and the runtime, which runs in browsers and in Node.js
  (`tools/wasm/`). The compiler itself runs as WebAssembly.
- `defer` blocks run when a panic unwinds the stack, innermost first, with the
  current values of the variables they use.
- A panic in a task ends only that task: `task.join_result()` returns it as `err`, and
  `task.join()` and the end of a `scope` propagate it to the joining task.
- `process.exit(code)` ends the program with an exit code.
- `suraes doc`: HTML API documentation generated from doc comments, with search,
  highlighted signatures, KDoc-style tags, and declaration links; `--check` reports
  undocumented public declarations and broken links. The whole standard library is
  documented (`suraes doc --std`), and editor hover shows the tags as sections.
- Missing standard library methods: `int.mod`, `pow`, `clamp`, `saturating_add`,
  `saturating_sub`, `hash`, `T.wrap`, `T.try_from`; `float.clamp`, `is_finite`;
  `str.repeat`; and `len`/`contains` on range expressions.
- Recursive structs (a struct with a list of itself, such as a tree node).
- Coding conventions ([docs/coding-conventions.md](docs/coding-conventions.md)) and a
  doc comment standard based on KDoc ([docs/doc-comments.md](docs/doc-comments.md)).
- `CONTRIBUTING.md`, this changelog, `.editorconfig`, and a GitLab CI pipeline that
  bootstraps the compiler and runs the test suite on Linux.
- Values are freed according to ownership: lists, maps, and sets are freed when their
  owner goes out of scope or is overwritten, small objects are reused through size-class
  free lists, and `for` loops no longer copy the collection they iterate (Phase 4.2b).
- Cross-block common subexpression elimination, including floating-point operations
  (Phase 4.2b).
- Per-module namespaces: top-level names only need to be unique within a module, and
  imports can be renamed with `import m.{x as y}` (Phase 4.1).

### Changed

- **Breaking:** an unused `Result` is an error; write `let _ = f()` to discard one.
- **Breaking:** implementing `Drop`, and `@derive(Csv)` or `@derive(Args)`, are errors
  until they are implemented.
- The command is now `suraes` (was `suraesc`), one tool for building, running, testing,
  formatting, and documenting, like `go` or `zig`. The compiler's entry point is
  `compiler/main.sur`, and the bootstrap seeds are `bootstrap/seed/<target>/suraes.o`.
- `suraes run` exits with the program's exit code (it used to exit with code 1 and
  print `program exited with code N`).
- **Breaking:** the `std.math` constants are upper case, following the naming
  conventions: `math.PI`, `math.E`, `math.INF`, `math.NAN` (were `pi`, `e`, `inf`, `nan`).
  Using an old name reports a hint with the new one.
- **Breaking:** `Error.cause` is removed; errors carry their cause in the message
  (`Result.context`).
- All text in the repository is in English: comments, documentation, compiler
  diagnostics, runtime messages, and test output.
- Repository layout: the compiler moved from `selfhost/` to `compiler/`, the embedded-file
  generators to `tools/`, and the documentation into `docs/reference/` (language
  reference), `docs/design/`, and `docs/internals/`.
- Faster code and a faster compiler: linear-scan register allocation, multi-block
  inlining, dictionary-style maps, and a bump allocator for small objects (Phase 4.2).

### Fixed

- `Model.load` works when fields have no default values.
- Fields left out when constructing a library type take their defaults (it was an
  internal error).
- Using a `py.Object` inside `spawn` or `par for` is an error, since it is not `Send`.
- `float(x)` and `f32(x)` inside a differentiated function no longer cut the gradient.
- `io.load_npy` checks the dtype and shape when its type argument is inferred.
- The language server checks a module as part of the program that imports it, so
  methods added by other modules with `extend` no longer show as errors.
- `suraes test` reports the line of a test that returns an error (it pointed past the
  end of the file).
- `Channel.send` on a closed channel panics instead of delivering the value.
- `wrapping_add`, `wrapping_sub`, and `wrapping_mul` wrap at the width of the integer
  type (they wrapped at 64 bits for every type).
- A `static var` whose initial value is not a scalar literal is now rejected at compile
  time instead of crashing at run time.
