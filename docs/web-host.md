# WebAssembly: what a host provides

A `wasm32-wasi` program imports WASI preview 1 (`wasi_snapshot_preview1`) for files, clocks and output,
and from the module `env` some arithmetic and the functions below: for tasks, and for the network.
`tools/wasm/host.mjs` is the reference; `ui/web/loader.js` of the `ui` package is the host in a page.

The program's exports: `memory`, `_start`, `sr_wasm_flush()` (writes the output the program has kept;
a host calls it after a trap, before it reports the failure), and `sr_wasm_task_run` in programs that
can start tasks. An address above 2 GiB arrives in JavaScript as a negative number: use `p >>> 0`.

## A debugger

Only a program built with `SURAES_DEBUG_BUILD=1` imports these two. A host without a debugger returns -1 from
`debug_say` and 0 from `debug_take`; then the program runs as any other.

| import | meaning |
|---|---|
| `debug_say(p: i32, n: i32, mail: i32) -> i32` | Suspending. The `n` bytes at `p` are lines for the debugger (the protocol at the top of runtime/debug.sur, without its first line, `hello`). The host copies them before it waits, and returns 0 once the debugger said how to go on (a line that begins with one of `g o i u k q`), or -1 when there is no debugger. At `mail` it writes the 32-bit number 1 whenever a line came from the debugger. |
| `debug_take(p: i32, cap: i32) -> i32` | Copies lines that came from the debugger to `p`, whole ones, at most `cap` bytes, and returns how many bytes; 0 when there are none left. |

`tools/wasm/host.mjs` gives a host a debugger through `runWasi`'s option `debugger`, an object with `async say(bytes, mail, view)` and `take(p, cap, u8)`; tests/dap/web_host.mjs is one that talks to `suraes dap` over a TCP connection.

## Tasks

WebAssembly runs one thing at a time. The tasks of a program (`spawn`, `par for`) and the bodies of its
generators each get a stack of their own, and the host switches between the stacks with JavaScript
Promise Integration (JSPI): a function given to `WebAssembly.Suspending` leaves the stack that calls it
until its promise is resolved, and other stacks run meanwhile. `s` is the number of a stack.

| import | meaning |
|---|---|
| `task_start(s: i32) -> i32` | Suspending. `s` 0 only asks: 1 if the host can switch stacks. Otherwise it starts stack `s`: once the caller has been left (after an `await`), it calls `WebAssembly.promising(exports.sr_wasm_task_run)(BigInt(s >>> 0))`, does not wait for its promise, and returns 1. |
| `task_wait(s: i32, ms: f64) -> i32` | Suspending. Returns 0 after `task_wake(s)`, or after `ms` milliseconds (negative: no limit). It may return early. |
| `task_wake(s: i32)` | Ends the wait of stack `s`; nothing if it does not wait. |

A host with stacks must:

1. enter the program through `WebAssembly.promising(exports._start)`;
2. let several stacks wait at once, in `task_wait` and in every other suspending import. (The compiler
   keeps the globals of the running stack around every call of the host.);
3. start a task only after the caller has been left, as above. V8 keeps a piece of its own stack for
   each one started inside a call that has not returned, and overflows after about 1,500;
4. end the program when a task exits (`proc_exit`) or traps: the promise of `sr_wasm_task_run` is
   rejected. After that no wait is resolved any more;
5. let timers and events in: tasks that wake each other do so in microtasks, so after about 10 ms of
   these one wake has to go through a timer or a message. A page does not paint otherwise.

A host without JSPI returns 0 from `task_start` and -1 from `task_wait`. Then a task runs to its end where
it is started, a wait for something only another task can do is a panic, so is a generator, and a sleep
looks at the clock until it is over.

What a program notices: tasks take turns, and nothing interrupts one. Others run when a task waits
(for a channel, a lock, another task, the time, the host), or calls `isDone()` or `checkCancel()`; a
loop that only computes, or looks at an `Atomic` again and again, keeps everything else waiting. A task
that has started and not ended takes 512 KiB of the module's memory for its stack (reserved, and used only as
far as calls go, though a browser may count all of it), so a program with a thousand waiting tasks
needs 512 MiB, and 4 GiB is the most a module can have. The stack is used again when the task ends. A
task that recurses too deep ends the program with a panic.

## The network

A `wasm32-wasi` program has no sockets. `http.get`, `http.post`, `http.request` (`std.http`) and
`std.httpclient`'s `Client` ask the host to make the request instead, through seven imports of the
module `env`. A browser page makes it with `fetch` (`ui/web/loader.js` of the `ui` package is one
host); `tools/wasm/host.mjs` provides them so that every request fails at once with a message. A program
that makes no request imports none of them; a host that does not provide them cannot instantiate a program
that does (give it stubs that return -1, as `tools/wasm/host.mjs` does).

All numbers are `i32` (pointers are offsets into the module's memory), the timeout is an `f64`.

| import | meaning |
|---|---|
| `http_start(method, ml, url, ul, headers, hl, body, bl, timeoutMs: f64, flags) -> handle` | Starts a request. Strings are UTF-8 (`method`, `url`), `headers` is lines `name: value` ended by `\n`, `body` is bytes. `timeoutMs` (0: none) limits the wait for the head and between two pieces of the body. `flags` bit 0: send credentials (cookies) to other origins. Returns a handle (>0) at once, or 0 or less when the host cannot start it. |
| `http_status(h) -> i32` | 0 while the head has not come; then the status (100 to 599); -1 for a failure. |
| `http_headers(h, buf, cap) -> i32` | The lowercase headers as `name: value` lines; the length (the bytes were written when it is at most `cap`). |
| `http_chunk(h, buf, cap) -> i32` | The next piece of the body, up to `cap` bytes: the length; 0 at the end; -1 for a failure; -2 when none has come yet. |
| `http_wait(h)` | Waits until there is news of the request (the head, a piece, the end, a failure). A browser makes it wait without returning (JavaScript Promise Integration). |
| `http_close(h)` | Ends the request (aborts it if it runs) and forgets the handle. |
| `http_error(h, buf, cap) -> i32` | The text of the failure of `h`: its length. |

The runtime calls `http_wait` while it waits for a request; the other tasks of the program run
meanwhile.

What a browser host cannot give, and the library does not promise: redirects are followed by the
host, cookies and headers the browser owns are not under the program's control, a server the page may
not read from (CORS) looks like a failed connection, and a request cannot be cancelled from another task.

## WebSocket

The `websocket` package (suraes-packages) uses the host's own WebSocket when the program is
WebAssembly: a browser cannot open sockets, and its WebSocket does the handshake, the masking,
the pings and the closing handshake itself. The package declares these imports of `env` with
`@extern` under `@cfg("wasm32")`; a program that does not use the package does not import them.
All values are `i32` but the time limit of `ws_wait` (`f64`); addresses must be read as unsigned (`p >>> 0`).

| Import | Meaning |
|---|---|
| `ws_open(url, urlLen, protocols, protocolsLen) -> h` | Starts a connection to the UTF-8 URL; `protocols` is the offered subprotocols joined by `,` (length 0: none). Returns a handle above 0, or -1 when the host refuses the URL at once. Does not wait. |
| `ws_state(h) -> s` | 0 connecting, 1 open, 2 closed after it was open, -1 failed before it opened (or no such handle). |
| `ws_wait(h, ms: f64)` | Suspending. Ends at the next news of `h` (it opened, a message came, it closed, it failed) or after `ms` milliseconds (below 0: no limit). Several handles may wait at the same time (one per task). A host must also end the wait of a socket that it closed without an event (WebKit does that for a port it blocks: look at `readyState`). |
| `ws_recv(h, buf, cap, meta) -> n` | The next whole message: copies it to `buf`, writes its kind as a `u32` at `meta` (0 text as UTF-8, 1 binary), takes it off the queue and returns its length. When it is longer than `cap`: returns its length and leaves it queued (call again with room). -2: nothing has come yet. -1: nothing has come and the socket has ended (or no such handle). |
| `ws_send(h, kind, p, n) -> r` | Sends one message (kind 0: UTF-8 text, 1: binary). 0, or -1 when the socket is not open. |
| `ws_close(h, code, reason, reasonLen)` | Starts the closing handshake with the code (a browser takes 1000 and 3000 to 4999 only) and the UTF-8 reason. The end comes as news: `ws_state` 2. |
| `ws_code(h) -> code` | The close code the host saw (1006 when the connection ended without a close frame). |
| `ws_info(h, what, buf, cap) -> n` | A text of the socket as UTF-8, its length returned (copied only when it fits `cap`): 0 the subprotocol the server chose, 1 the close reason, 2 why it failed. |
| `ws_release(h)` | The program is done with the handle; the host closes the socket if it is still open and forgets it. |

What a browser cannot do, and what the package answers: headers on the handshake (an error from
`connect`, with the text that says so), ping and pong frames (an error from `ping`), close codes
other than 1000 and 3000 to 4999 (an error from `close`), its own certificate roots or
`tlsInsecure` (an error from `connect`). A refused handshake, a missing server and a refused
subprotocol all look the same to a page: one failure without a reason.

After `proc_exit` or a trap no wait is ended, as for `http_wait` and `task_wait`.

## C code in the program

`suraes build --target wasm32-wasi --link x.o` links relocatable WebAssembly objects into the program:
what `clang --target=wasm32 -c` writes, or `wasm-ld -r` when it joins several. A package names the
objects it brings in its `suraes.toml`, by their paths in its folder:

```toml
[link]
wasm32 = ["wasm/sqlite3.o"]
```

The program calls their functions with `@extern("name")`, or through `dlopen` (any path) and `dlsym`.
The functions the objects need and do not define (`malloc`, `memcpy`, `open`, `nanosleep`...) are those
of the runtime (`runtime/wasi.sur`); a name that nobody defines is an error of the build. C code runs on
the stack of the task that calls it, 512 KiB in a task that was spawned, and only the entry is
checked: 128 KiB must be free there. Other tasks run while C code waits in `nanosleep`, so an object must
bear being entered again at that point.

Not supported, and an error of the build: archives (`.a`), global variables of WebAssembly, start functions
(C++ constructors), passive data segments (threads). Not checked: a C function that calls a Suraes function
through a pointer fails when it runs, because the two pass numbers differently, and a variadic
function of the runtime (`open` with a mode) gets the address of the extra arguments in their place.
