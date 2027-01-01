# 05 — Errors and Concurrency

## Part A: Errors

Suraes distinguishes two kinds of failure:

| Kind | Examples | Mechanism |
|---|---|---|
| **Expected**: a normal part of the program | Missing file, invalid input, dropped network connection | `Result[T, E]` or `T?`. Must be handled |
| **Bugs**: should never happen | Out-of-bounds index, overflow, `unwrap()` on `nil`, failed assertion | **panic** |

**There are no exceptions.** Whether a function can fail is always visible from its return type.

### A.1 `Result` and the `?` operator

```suraes
fun readConfig(path: String) fails -> Config {
    let text = fs.readText(path)?         // on err → return err from this function immediately
    let cfg = parse(text)?
    ok(cfg)
}
```

- `expr?` on a `Result[T, E]`: if `ok(v)` → the result is `v`. If `err(e)` → the function immediately executes `return err(e)`. If the function returns another error type, `e` is converted to it: to `Error` from any type that implements `Error`, and to any other type through the `Into` protocol (below).
- `expr?` on a `T?` (in a function returning an optional): if `nil` → `return nil`.
- Using `?` on a `Result` in a function that does not return a `Result` is a **compile error**, with a suggestion to write `fails`.
- **The built-in `protocol Into[T] { fun into() -> T }`** says how one type becomes another. A layer of a program that has its own errors writes the conversion once, and `?` applies it:

  ```suraes
  extension StoreError: Into[ServiceError] {
      fun into() -> ServiceError = when self {
          .notFound(id) -> .missing("post {id}")
          .offline(_) -> .unavailable
      }
  }

  fun title(id: Int) fails ServiceError -> String {
      let post = store.load(id)?          // a StoreError becomes a ServiceError
      ok(post.title)
  }
  ```

  A type converts to one other type this way, as it implements any generic protocol once; where another is needed, `mapErr` says so in place. The program may also call `into()` itself.
- **`fails`** after the parameters says that a function can fail, and `->` only what it gives when it does not:

  ```suraes
  fun getAll() fails -> [Ad]                  // Result[[Ad], Error]
  fun remove(id: String) fails                // Result[(), Error]
  fun rows(sql: String) fails PgError -> [Row]
  fun retry(times: Int, job: () fails -> Int) fails -> Int
  enum Intent { storyLoaded([Story]) fails, sent(Ad) fails, closed }
  ```

  It is the same type as `-> Result[T, E]`: the caller uses `?`, `when` or a method of `Result`, and nothing is thrown.
  A case of an enum marked so carries the result, of one value. Without a type, `fails` means the type **`Failure`**
  where the file declares or imports one by that name, and `Error` elsewhere. An app names its own error once,
  `public typealias Failure = AppError`, and its files import `Failure`. `suraes fix` writes `fails`.
- **`T fails`** is that type in any other place, a parameter, a field or a `let`, and **`fails`** alone the one that carries
  nothing. So a case that says more than how it went names each part:

  ```suraes
  enum Intent {
      loaded(Ad fails, now: Int)              // Result[Ad, Error]
      deleted(id: String, fails)              // Result[(), Error]
      saved(Page fails PgError, at: Int)      // Result[Page, PgError]
  }
  fun shown(r: Ad fails) -> String = when r { ok(ad) -> ad.title, err(e) -> e.message() }
  ```

  After brackets, `(A, B) fails` is a function that can fail; a tuple is written `Result[(A, B), E]`. Before `->` it is
  the function that fails: `fails -> T`, never `-> T fails`.
- **A value given back is `ok(value)`.** Where a function or a closure gives back a `Result[T, E]`, a `T` stands for `ok(value)`: as its last value, as that of a branch of an `if` or an arm of a `when` there, and after `return`. `T` may also be optional or a protocol type (`nil`, and `x` for `some(x)`, work as elsewhere). A `Result` is passed on as it is, and an error is always written: `err(…)`. In other places (an argument, a `let` with a type) `ok(x)` is written, and so is an `ok` whose value is itself a `Result`.
  ```suraes
  fun ageOf(s: String) fails String -> Int {
      let n = s.parseInt() else { return err("not a number") }
      if n == 0 {
          return 1                        // ok(1)
      }
      n                                   // ok(n)
  }
  ```
- **`let x = r else { e -> … }`** takes the value of a `Result`, or leaves with the error at hand; without the name, `else { … }`, where the error does not matter ([3.6](03-types.md#36-optionals-t)):

  ```suraes
  let conn = net.connect(addr) else { e -> return err(.connect("{addr}: {e.message()}")) }
  let n = s.parseInt() else { continue }
  ```
- **The same holds wherever a `Result` is asked for:** an argument, a case, a field, an element of a list or map, a default
  value, an assignment, a `let` with a type. `()` stands for `ok(())` there. A `Result` is passed on as it is:

  ```suraes
  enum Intent { storyLoaded([Story]) fails, saved() fails }

  store.send(.storyLoaded(stories))       // .storyLoaded(ok(stories))
  store.send(.storyLoaded(api.stories())) // the Result of the call
  store.send(.saved(()))                  // .saved(ok(()))
  store.send(.saved(err(.offline)))
  ```
- **Nothing to give back is `ok(())`.** Where a `Result[(), E]` is asked for, code that ends without a value gives `ok(())`: at the end of a function or closure, of a branch of an `if` or an arm of a `when` there, and at a bare `return`. Writing `ok(())` is allowed too.

  ```suraes
  fun save(user: User) fails {
      if user.name.isEmpty {
          return                          // ok(())
      }
      let text = json.encode(user)
      fs.writeText("user.json", text)?
      log("saved")
  }                                       // ok(())
  fun forget(id: String) fails {
      db.delete(id)?                      // how many went is not read: ok(())
  }
  ```

  The last line may be a call whose value nobody reads, as in the middle of a function; a `Result` there still has to
  be used, so it needs its `?`.

- **`Result` values must be used.** Ignoring one is a compile error. Use `let _ = f()` to discard it deliberately.

### A.2 The `Error` protocol and the `Error` type

```suraes
protocol Error: Debug + Sendable {         // Display derived automatically from message()
    fun message() -> String
    fun cause() -> Error? = nil
}
```

- **`Error` as a type** (without `any`) means "any error", boxed on the heap like `anyhow` in Rust. Any error type that satisfies the `Error` protocol is converted to this type automatically by `?`.
- `Result[T]` = `Result[T, Error]`.
- Libraries should use specific error types (enums). Applications usually only need `Error`.
- Creating an error quickly: `err(Error.msg("age must not be negative"))`.
- Adding context: `fs.readText(p).context("reading configuration {p}")?`.

### A.3 Converting between `T?` and `Result`

| From | To | How |
|---|---|---|
| `T?` | `Result[T, E]` | `x.orErr(e)` |
| `Result[T, E]` | `T?` | `r.ok()` |
| `Result[T, E]` | `Result[U, E]` | `r.map { x -> … }`, or `r.andThen { x -> … }` with a step that may fail itself: `fs.readText(p).andThen(xml.parse)` |
| `Result[T, E]` | `Result[T, E2]` | `r.mapErr { e -> … }` or `r.orErr(e2)` |

### A.4 Panics

- `panic("message")` stops the **current task** and prints the message together with a stack trace.
- A panic in `main` (or in a task joined by main) terminates the program with exit code 101.
- `defer` and `drop` still run during a panic (unwinding).
- Panics **cannot be caught** in ordinary code. The exception is `task.joinResult()`, which returns a child task's panic as `err(Panic)` (§B.2). This rule prevents panics from being abused as exceptions.
- `assert(cond, "message")` → panics if false. `debugAssert(…)` is active only in debug builds.

## Part B: Concurrency

**Principles:**
1. **No data races.** Guaranteed by the compiler, not merely by convention.
2. **No "function coloring"** (`async`/`await`). Every function can be called from any task.
3. **Structured.** A child task cannot outlive the scope that created it, unless it is explicitly detached.

### B.1 Execution model

- A **task** is started by `spawn`, and `join()` (or the end of its `scope`) waits for it. On macOS and Linux tasks are lightweight: they run on a few OS threads, as many as there are CPU cores (`SURAES_WORKERS=n` sets the number), and a task that waits lets its thread run other tasks. Each has a stack of its own (64 MiB reserved, of which it uses only the pages it touches), so 100,000 tasks fit (on Linux, as many as `vm.max_map_count` allows: each stack is two mappings, about 32,000 with the default of 65,530). On Windows each task runs on its own OS thread, and thousands of tasks are fine; `SURAES_TASKS=threads` does the same on macOS and Linux. For many small pieces of work, use `par for` or `parMap`, which split the work over as many threads as there are CPU cores.
- **Waiting** (a channel `receive()`, a `Mutex`, `join()`, a socket of `std.net`, `std.http`, or a package built on them, `time.sleep`) blocks only the task that waits, so the other tasks keep running. On macOS and Linux the network is non-blocking underneath: the waiting task is parked, and the operating system's event queue (kqueue, epoll) wakes it. I/O code is written in the ordinary (synchronous) style, without `await`. A call that blocks in the operating system itself (a file read, `process.run`, a C function) holds its thread until it returns; the other threads go on.
- A call into C or Python runs on the thread of the task that makes it.

### B.2 `spawn` and `scope`

```suraes
let sizes = scope {
    let a = spawn fetchLen(urlA)          // Task[Result[Int]]
    let b = spawn fetchLen(urlB)
    [a.join(), b.join()]
}                                         // ← every task in this scope is GUARANTEED to have finished here
```

- `spawn expr` / `spawn { … }` creates a task and returns a `Task[T]`. **`spawn` is valid only inside a `scope` block.** Elsewhere it is a compile error, with a suggestion to use `scope`.
- `task.join()` waits for the result:
  - if the child task panicked, `join()` propagates that panic;
  - `task.joinResult()` returns a `Result[T, Error]` (the panic message as the error) if you want to handle the panic.
- **Inside a `scope`**, tasks may **borrow** outer variables read-only without copying, because the scope guarantees that the tasks finish before those variables go away.
- **Outside a `scope`**, `task.spawnDetached { … }` starts a task that may outlive its creator. Its closure **copies** the variables it captures, and their types must be `Sendable`. Nothing waits for a detached task unless it is joined; when `main` returns, the program ends.
- A task may not use a variable from outside whose type is not `Sendable`, such as a `py.Object`; this is a compile error.
- If a task in a `scope` panics, the other tasks of the scope are **cancelled**, and the panic is propagated to the owner of the scope when all of them have ended (or to the task that joins it, with `join()`).
- The same goes for a panic in the block of the `scope` itself: its tasks are cancelled and waited for before what they borrow is freed. Only a panic that ends the program (nothing further out has a `defer` or joins the task) does not wait.
- `t.cancel()` asks a task to stop, and `t.isDone()` tells whether it has ended. A task stopped by `cancel()` is not a failure of its scope; `t.join()` then panics and `t.joinResult()` gives `err("cancelled")`.
- Cancellation is cooperative: a cancelled task stops at `time.sleep(…)`, at a wait on a channel (`receive`, a `send` to a full channel, `select`), at a wait on a socket (with green tasks), or when it calls `task.checkCancel()`, unwinding like a panic (its `defer` blocks run). Tasks in a scope nested inside a cancelled task are cancelled too.

### B.3 `Sendable` and `Sync`

| Protocol | Meaning | Implemented by |
|---|---|---|
| `Sendable` | The value may be moved to another task | **All value types** (structs, enums, lists, tensors, …) automatically, if the objects they hold are `Sync`. Classes only if `Sync` |
| `Sync` | The object may be **shared** by several tasks | `Mutex[T]`, `RwLock[T]`, and `Atomic[T]` (any `T`); `Channel[T]` if `T` is `Sync`; classes whose fields are each a `let` field or a `Mutex`, `RwLock`, `Atomic`, or `Channel`, and hold only `Sync` objects |

Because value types are always (logically) copied when they move between tasks, **two tasks can never modify the same data** except through a `Sync` type. This is the source of the data-race-freedom guarantee. The compiler checks it:

- A `spawn`, `par for`, or `task.spawnDetached` body may not use a variable from outside that reaches an object of a class that is not `Sync`: `` `c` reaches an object of class `Counter`, which is not `Sync` `` (E0601).
- The same holds for an argument that a function uses in a task. With `fun run(take f: () -> ()) { … task.spawnDetached { f() } }`, the call `run { c.n += 1 }` is an error, also when `run` hands `f` on to another function that starts the task; so are a value for a parameter of a generic type (`later(c) { … }`) and the closures of `parMap`, `parFilter`, and `parReduce`. Not followed yet: a closure kept in a field or a list or returned by a function, and a call through `any P` or a type parameter.
- A `Mutex[T]` or `RwLock[T]` may hold any class, since only one task at a time reaches it. `with`, `read`, `write`, and `get` may therefore not return an object of a class that is not `Sync`: it would leave the lock.

```suraes
class Config {                  // Sync: never changes, except through its atomic
    let name: String
    let size: Int
    hits: Atomic[Int] = Atomic(0)
}

class Counter {                 // not Sync: `items` can change
    items: [String] = []
}

let c = Config(name: "cfg", size: 3)
let m = Mutex(Counter())
scope {
    spawn { c.hits.add(1) }                              // OK
    spawn m.with { inout k -> k.items.append("x") }      // OK: under the lock
}
```

### B.4 Data parallelism: `par for` and `parMap`

```suraes
var out = List.filled(n, 0.0)
par for i in 0..<n {
    out[i] = heavy(xs[i])          // OK: each iteration writes to its own index
}

var total = 0.0
par for i in 0..<n {
    total += xs[i]                 // ERROR: `total` is modified by many parallel iterations.
}                                  //        Use xs.parSum() or .parMap(…).reduce(…)
```

Rules for the body of a `par for`:
- Outer variables may be **read**.
- Outer variables may be **written** only in the form `v[i] = …` or `v[i] op= …`, where `i` is the loop variable itself, unmodified. This proves that the written indices do not overlap.

Functional alternatives: `xs.parMap(f)`, `xs.parFilter(f)`, `xs.parSum()`, `xs.parReduce(init, f)`. `parReduce` needs an associative `f` with `init` as its identity (`0` for `+`); it runs in parallel when the result has the element type and the elements are numbers.

Tensor operations (`@`, `+`, `.sum()`, …) are **already parallel automatically** on CPU/GPU, so they do not need `par for`.

### B.5 Channels and shared state

```suraes
let ch = Channel[Int](capacity: 16)
scope {
    spawn {
        for i in 0..<5 { ch.send(i) }
        ch.close()
    }
    for v in ch { print(v) }       // iteration stops when the channel is closed and empty
}

let cache = Mutex[[String: Float]]([:])  // a Mutex containing a map
cache.with { inout m -> m["a"] = 1.0 }  // exclusive access inside the closure; the lock is released automatically

let hits = Atomic(0)
let config = RwLock(["mode": "fast"])
let mode = config.read { c -> c["mode"] }   // many readers at once
config.write { inout c -> c["mode"] = "safe" }  // one writer, alone
```

- `Channel[T]`: `.send(v)` (waits while a bounded channel is full), `.trySend(v)` (never waits: `false`, and the value dropped, when the channel is full or closed; `.trySend(v, timeout: s)` waits at most `s` seconds for room, and a negative `s` as long as it takes, still without the panic of `send` on a closed channel), `.sendLatest(v)` (never waits either: when the channel is full, its oldest item is dropped for `v`), `.receive()` (the next item, or `nil` once the channel is closed and empty), `.close()`, and `.isClosed()`. `.receive(timeout: 0.5)` waits at most that many seconds and gives `nil` if nothing came; after a `nil`, `.isClosed()` tells a closed channel from a time-out. A timed wait parks only its task, as any other wait.
- `Mutex[T]`: the data can be accessed only through `.with { inout v -> … }`. A lock **cannot be left held by mistake**, because there is no guard object that could leak.
- `Atomic[Int]`, `Atomic[Bool]`: `.add(1)` (returns the previous value), `.load()`, `.store(v)`, `.compareSwap(current, new)` (whether it replaced the value).
- `RwLock[T]`: `.read { v -> … }` for many readers at once, `.write { inout v -> … }` for one writer, and `.get()`. Waiting writers go before new readers.
- `select` waits on several channels at once:

  ```suraes
  loop {
      select {
          j = jobs.receive() -> when j {
              some(job) -> run(job)
              nil -> break             // every channel is closed and empty
          }
          c = control.receive() -> apply(c)
          else -> idle()               // optional: run this instead of waiting
      }
  }
  ```

  Each arm receives from one channel; its name is `T?`. The arm of a channel that has an item runs with `some(item)`; when several have one, the choice rotates so that no arm is always preferred. A name is `nil` only when every channel of the `select` is closed and empty; then the first arm runs. With `else`, `select` does not wait: `else` runs when no channel has an item (and not every channel is closed).

- `channel.map(addresses, atOnce: 8) { client.get(it) }` (`std.channel`) does work that waits for each element of a list, with so many on their way at the same time, and gives the results in the order of the list. A slow one holds up none of the others. (`parMap` is for work that computes: one for each core.)
- `std.channel` builds on channels: `channel.after(s)` and `channel.ticker(s)` are timers that `select` waits on (close a ticker to stop it), `channel.withTimeout(s) { … }` gives the result of work or `nil` (cancelling it) when it takes longer, `channel.Broadcast[T]()` gives each value to every subscriber, `channel.watch(x)` holds a value whose subscribers get it as it changes (the latest only), and `channel.stream(ch)` chains operators over a channel (`map`, `filter`, `scan`, `take`, `debounce`, `throttle`, `merge`, `zip`), each stage a task of its own:

  ```suraes
  let state = channel.watch("idle")
  let changes = state.subscribe()
  state.set("busy")
  print(changes.receive())          // some("busy")

  let queries = channel.stream(keys).debounce(0.3).filter { it.count >= 2 }
  ```

### B.6 Shared state at the top level: `static let`

`static let name: T = value` declares a value that the whole program shares, as Kotlin's
top-level `val` and `object`, Swift's `static let`, Go's package variables and Rust's
`static` with `LazyLock` do:

```suraes
class Registry {
    names: Mutex[[String]]
}

static let hits: Atomic[Int] = Atomic(0)
static let registry: Registry = Registry(names: Mutex([]))
static let limits: [String: Int] = ["upload": 10, "query": 100]

fun handle(name: String) {
    hits.add(1)
    registry.names.with { inout ns -> ns.append(name) }
}
```

- The value is made on first use, once, by whichever task reads it first; other tasks
  that read it meanwhile wait for it. It is released when `main` returns.
- It can be read anywhere, without `unsafe`, and is never given a new value. What it
  holds changes only through a `Mutex`, `RwLock`, `Atomic` or `Channel`, so its type may
  not reach a class that is not `Sync` (B.3): there is no data race on it.
- Its value is computed when the program runs, so it may call functions, unlike a
  `const`. It may not read itself (the first use would wait for itself).
- `static var` (low-level code, [grammar](02-grammar.md)) is a plain mutable number, bool or
  char, changed only inside `unsafe`.

### B.7 Generators

`iter.generate` (in `std.iter`) makes an iterator from a function that hands over its
values one at a time with `out.yield(x)`:

```suraes
import std.iter
import std.iter.{Generator, Out}

fun fibonacci() -> Generator[Int] = iter.generate { out ->
    var a = 0
    var b = 1
    while true {
        out.yield(a)
        let next = a + b
        a = b
        b = next
    }
}

fun main() {
    print(fibonacci().take(8).toList())     // [0, 1, 1, 2, 3, 5, 8, 13]
}
```

- **Lazy.** The body starts at the first `next()` and stops in each `yield` until the next
  value is asked for. The generator ends when the body returns. A `Generator[T]` is an
  `Iterator[T]`: `for` and the operators of `std.iter` take it, and it can be stored and
  returned.
- **A step is a call.** The body runs in the task that calls `next()`, on a stack of its own.
  No task or thread starts, so the body may use what is around it without the rules of
  `spawn`, and it may yield from any depth: give `out` (an `Out[T]`) to a recursive function.
  It may wait, on a channel for example; the task that asked waits with it.
- **Stopping.** A generator that is dropped before its end, or on which `stop()` is called,
  ends in the `yield` it waits in: its `defer` blocks run and what it holds is freed.
  (In WebAssembly the objects the body holds are not freed yet, as with a panic.) `out.yield` in such a `defer` block does nothing.
- **A panic** in the body runs its `defer` blocks and goes on in the code that called
  `next()`.
- **Not allowed** (each is a panic): `yield` outside the body of its own generator (in a task
  or another generator inside it), `next()` from the generator's own body, and making a
  generator inside an `arena` (one made outside may be read there).
- Generators run on macOS, Linux and Windows, and in WebAssembly on a host with JavaScript Promise Integration ([the contract](../web-host.md#tasks)); on a host without it the first `next()` is a panic.

### B.8 Cold streams: `std.flow`

A channel is *hot*: its values come whether or not anyone listens, and each goes to one receiver. A `flow.Flow[T]` is *cold*: it describes values that come over time, does nothing until it is collected, and runs anew for each collection (Kotlin's `Flow`).

```suraes
import std.flow

let ticks = flow.make { out: flow.Out[Int] ->
    var n = 0
    loop {
        time.sleep(1.0)
        out.emit(n)?        // `?`: the collector wants no more, or failed
        n += 1
    }
    ok(())
}
print(ticks.map { it * it }.take(3).toList())   // ok([0, 1, 4]), after 3 s

let results = queries                            // a Flow[String] of what is typed
    .debounce(0.3)
    .distinctUntilChanged()
    .flatMapLatest { q -> search(q).retry(2, delay: 0.5).catch { _ -> flow.of([]) } }
results.collect { r ->
    show(r)
    ok(())
}?
```

- **Made with** `flow.make { out -> … }`, `flow.of(list)`, `flow.from(channel)`, `flow.every(seconds)`, `flow.fail(error)`. **Run with** `collect`, `forEach`, `toList`, `fold`, `first`, or `stream()` (in a task of its own, as a hot `channel.Stream`). These return a `Result`: a flow ends well or with an `Error`.
- **Operators**: `map`, `tryMap`, `filter`, `onEach`, `scan`, `take`, `takeWhile`, `distinctUntilChanged`, `flatMap`, `throttle`, `retry`, `retryWhen` and `catch` run in the collecting task, as plain calls of closures, one value at a time: a slow collector slows the source down. `merge`, `zip`, `combineLatest`, `flatMapLatest`, `debounce`, `timeout`, `buffer` and `conflate` run the flow before them in a task inside a `scope`, so nothing is left running when `collect` returns.
- **Errors**: `retry` and `catch` see the errors of what comes *before* them only; an error of the collector, or of a later operator, passes through. A panic is not an error: it ends the collection.
- The functions given to operators may run in another task, so they follow §B.3: no changing of outer variables, and only `Sync` objects. The function given to `collect`, `forEach` or `fold` runs in the caller's task and may do both.
