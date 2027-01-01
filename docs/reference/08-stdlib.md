# 08 — Standard Library Outline

Principle: **"batteries included" for general-purpose and AI needs.** Things that usually require third-party packages in other languages (JSON, HTTP, CLI arguments, testing, tensors) are already available in `std`.

**lowerCamelCase names.** Library functions and methods are written in lowerCamelCase: `s.startsWith(p)`, `m.containsKey(k)`, `fs.readText(path)`, `assertEq(a, b)`, `x.toString()`. Lists, maps, sets, and strings have two properties: `xs.count` (the number of elements) and `xs.isEmpty`. The older snake_case names (`starts_with`, `to_str`, `len()`) still work, and `suraes fmt --migrate` rewrites them. A program's own method with a lowerCamelCase name takes precedence. Python and C functions keep their own names, and so do, for now, the parameter names of library functions (`content_type=`), the methods made by `@derive` (`from_csv`, `parse_args`), and `std.unsafe` (`size_of`).

| Module | Main contents |
|---|---|
| *prelude* | See the official list in [06 §6.1](06-modules-tooling.md#imports) |
| `std.str` | `String` methods: `count split splitOnce splitWhitespace lines trim trimStart trimEnd removePrefix removeSuffix uppercased lowercased reversed replace find contains startsWith parseInt parseDouble chars bytes hash` |
| *(char)* | `Char` methods: `isLetter isAlphanumeric isNumeric isWhitespace isUpper isLower isAscii isAsciiDigit isAsciiAlphanumeric isAsciiHexdigit uppercased lowercased toString`, and `digitToInt(radix) -> Int?` (radix 2..=36; panics otherwise) |
| `std.collections` | `List`, `Map`, `Set` (built in); `Deque`, `Heap`, `SortedMap`, `Counter` (see [below](#stdcollections)) |
| `std.iter` | Methods of lists and other built-in collections, without an import: `map filter compactMap partition reduce sum min max sorted sortedBy enumerate zip take skip chunked windowed any all count find firstIndex first last join`, on lists also `distinct flatMap` and, for a list of lists, `flatten`, plus `parMap parFilter parSum parReduce`, and `groupBy(key) -> [K: [T]]`. With `import std.iter`, for every type that implements `Iterator[T]`: the lazy `map filter take skip takeWhile enumerate zip chain`, and `toList fold forEach count first last find any all`; `generate { out -> out.yield(x) }` makes such an iterator (a `Generator[T]`, [05 §B.7](05-errors-concurrency.md#b7-generators)) |
| `std.math` | `sqrt exp log sin cos`; constants `PI E INF NAN`. The rest are methods of the numbers: `x.abs()`, `a.min(b)`, `x.clamp(lo, hi)`, `x.pow(y)`, `x.log2()`, `x.log10()`, `x.tan()`, and the angles `x.asin()`, `x.acos()`, `x.atan()`, `y.atan2(x)` |
| `std.random` | `Rng(seed: …)` (xorshift64*; without a seed, from the clock) with `next nextInt uniform normal choice shuffle bits`; also for random tensors (`randn(3, rng: &r)`, 07 §7.3) (see [below](#stdrandom)) |
| `std.crypto` | `sha1 sha256 sha384 sha512 Hasher hmacSha256 hmac hkdfExtract hkdfExpand pbkdf2 hashPassword checkPassword randomBytes equal hex fromHex`: hashes, signatures, key derivation, password storage, and secure random bytes; `std.crypto.aes` (AES-GCM), `.chacha` (ChaCha20-Poly1305), `.x25519`, `.ed25519` (EdDSA signatures), `.ec` (P-256, P-384), `.rsa` (see [below](#stdcrypto)) |
| `std.stats` | `compare(a, b)`: paired scores → mean difference, 95% interval, `verdict` (better, worse, same); `mean(xs)` (see [below](#stdstats)) |
| `std.fs` | `readText readBytes writeText writeBytes appendText appendBytes rename sync exists remove listDir mkdir`; `info(path)` → `Info` (`kind size onDisk changedAt mode id`), `entries(folder)`, `walk(folder, into:)` → `Entry` (`path name kind depth error`): everything in a folder and the folders in it; `copy`, `removeFolder`, `realPath`, `makeLink`, `linkTarget`; for files that must survive a crash, write a new file, `sync` it, then `rename` it over the old one |
| `std.fs.watch` | `Watcher.open(folder, skip: [names], deep: true)` → `Watcher` (`next() wait(seconds) close()`, and `for paths in watcher`): the paths that change in a folder and the folders in it, as the system tells of them |
| `std.progress` | `start(total:, label:)` → `Bar` with `advance setDone say tick log finish`: a live line on a terminal, plain lines in a log (see [below](#stdprogress)) |
| `std.io` | `readLine() -> String?`, `read(n) -> String?` (standard input), `write(s)`, `flush()`, `isTerminal()`, `terminalWidth()` (standard output) |
| `std.json` | `encode`, `decode[T]`, dynamic `Value`, `@derive(Json)` |
| `std.json.text` | `pretty`, `compact`, `find`: JSON as text, with its numbers left as written (see [below](#stdjson)) |
| `std.xml` | `parse`, `read`, `escape`, `entity`; `Element` (`name`, `attributes`, `nodes`, `children`, `text`, `attribute`, `first`, `all`, `textOf`, `toString`) and `Node`: XML documents in UTF-8, read whole and safe for text from strangers |
| `std.csv` | `parse`, `format`, `quote`; `Reader` (`of`, `open`, `next`, `read`) and `Record`, `Writer`: CSV by record, from or to a string or a file, with `sep`, `comment`, `trim`; `@derive(Csv)` (see [below](#stdcsv)) |
| `std.regex` | `compile(pattern)` → `Regex` (`isMatch find findAll count captures capturesAll replace replaceAll replaceAllWith split`), `escape`: RE2 syntax, a linear-time search (see [below](#stdregex)) |
| `std.record` | `Record` and `RecordReader`: values of the program's structs read from records (database rows) with `@derive(Record)` (see [below](#stdrecord)) |
| `std.args` | Command-line parsing with `@derive(Args)` (see [06 §6.2](06-modules-tooling.md#62-entry-point)) |
| `std.http` | `get post` client and a simple server |
| `std.httpclient` | `Client` (`get post send download`), `Call` (`cancel`), bodies (`body textBody jsonBody fileBody formBody multipartBody`, parts `field filePart dataPart`): an HTTP/1.1 client for apps that keeps its connections (see [below](#stdhttpclient)) |
| `std.net` | TCP and unix sockets, and datagrams (`udp(addr)` → `Udp`: `send sendToAll receive join`; `addresses()`): `listen(addr)` → `Listener` (`accept()`, `address`), `connect(addr)` → `Conn` (`read readInto write writeText trySend tryReadInto wait setTimeout peerAddress shutdown close`), `text(bytes)`, `textOr(bytes, from, to, &bad)` (see [below](#stdnet)) |
| `std.tls` | `connect(addr, Config(serverName: …))`, `client(conn, cfg)`, `clientOver(conn, cfg, carrier)` → `TlsConn` (the methods of `net.Conn`), `server(conn, ServerConfig(identity:))`, `selfSigned identity`: a TLS 1.3 and 1.2 client and a TLS 1.3 server written in Suraes (see [below](#stdtls)) |
| `std.x509` | `parsePem parseCert verifyChain matchesHost systemRoots bundledRoots`: certificates (see [below](#stdtls)) |
| `std.channel` | `map(xs, atOnce: 8) { … }` for work that waits, a few at a time; `after`, `ticker`, `withTimeout`, `Broadcast`, `watch`, and `stream` with `map filter scan take debounce throttle merge zip` over channels (see [05 §B.5](05-errors-concurrency.md)) |
| `std.flow` | `make of from every fail` → `Flow[T]`, a cold stream: `map tryMap filter onEach scan take takeWhile distinctUntilChanged flatMap flatMapLatest merge zip combineLatest debounce throttle timeout buffer conflate retry retryWhen catch`, run by `collect forEach toList fold first stream` (see [05 §B.8](05-errors-concurrency.md)) |
| `std.time` | `now()` (seconds since 1970, as a `Double`), `steady()` (seconds of a clock that only goes forward: how long something takes), `sleep(seconds)` |
| `std.date` | `local(t)`, `utc(t)`, `at(t, offset)` → `DateTime` (`year month dayOfMonth hour minute second weekday offset`, `day() clock() iso() toString()`); `parse(text)` (ISO 8601, RFC 3339, and the dates of mails, HTTP and RSS) → timestamp; `startOfDay("yyyy-mm-dd")`, `addDays`, `parseDay`, `offsetAt(t)`, `daysFromCivil`, `civilFromDays`: calendar dates and the local time zone for `time.now()` timestamps |
| `std.file` | `File.open(path, create: true, readOnly: false)` → `File` (`size() readAt(offset, count) readInto(&buf, offset, count) writeAt(offset, bytes) sync() truncate(size) close()`, closed by `Drop` too): reading and writing at any offset in a file that stays open, for databases, logs, and files sent in pieces; `readInto` adds to a buffer without making a list |
| `std.compress` | `gzip gunzip deflate inflate zlibCompress zlibDecompress crc32 adler32`: DEFLATE (RFC 1951), gzip (RFC 1952) and zlib (RFC 1950) data, read and written in Suraes (see [below](#stdcompress)) |
| `std.zip` | `open`, `read`; `Archive` (`entries`, `names`, `entry`, `has`, `bytes`, `text`, `extract`), `Entry` (`name`, `size`, `packedSize`, `crc`, `mode`, `isFolder`, `isLink`); `create`, `Writer` (`add`, `addFolder`, `addAll`, `finish`): ZIP archives, also over 4 GB, safe for those from strangers |
| `std.base64` | `encode decode encodeInto decodeBytes`: base64 (RFC 4648), standard and URL-safe, with or without padding, in lines (MIME, PEM), strict readers (see [below](#stdbase64)) |
| `std.bytes` | `Reader` (`uint8 uint16 uint32 int64 float32 float64 bytes text float32s int32s …`, `at left skip`), `Writer`: numbers in binary data, either byte order (see [below](#stdbytes)) |
| `std.url` | `parse` → `Url`, `build(Parts)`, `percentEncode percentDecode parseQuery encodeQuery`: URLs (RFC 3986), percent-escapes and query strings (see [below](#stdurl)) |
| `std.decimal` | `exact parse of scaled near` → `Decimal` (`rounded fixed shared compare abs toDouble toInt toString`), `Rounding`: exact decimal numbers for money (see [below](#stddecimal)) |
| `std.uuid` | `v4 v7 parse fromBytes fromWords` → `Uuid` (`toString simple urn bytes words version isNil time compare`): UUIDs (RFC 9562) (see [below](#stduuid)) |
| `std.unicode` | on `String`: `graphemes graphemeCount firstGraphemes nfc nfd nfkc nfkd`; `graphemeBreaks combiningClass`: user-perceived characters (UAX #29) and normalization (UAX #15) (see [below](#stdunicode)) |
| `std.log` | `trace debug info warn error at` → `Event` (`str int float bool msg send`), `logger()` → `Logger`, `setLevel level enabled setText setTime useStdout`: structured logging as JSON lines or logfmt (see [below](#stdlog)) |
| `std.env` | `args()`, `var(name) -> String?` |
| `std.process` | `run(cmd, args) fails -> Int`: runs a program (looked up in `PATH`) with the same stdin/stdout/stderr, waits for it, and returns its exit code; `output(cmd, args, input: [], env: [:], dir: "", timeout: 0, maxOutput: 64 MiB)` → `Output` (`code out errors text() errorText()`): what it printed, with a time and a size limit after which it is killed; `start(cmd, args, env: [:], dir: "")` → `Process` (`input out errors`, each a `net.Conn`; `wait(timeout: 0) isRunning() stop() kill() id`): a program that runs alongside; `exit(code)`. `output` and `start` are not on Windows yet |
| `std.signal` | `wait(signals: [.interrupt, .terminate]) fails -> Signal`: until Ctrl-C or `kill`, after which a second one ends the program; `listen(signals)` → `Listener` (`next() close()`); also `.hangup .user1 .user2`. Holds up only the task that waits. Not on Windows yet |
| `std.task` | `Task`, `Channel`, `Mutex`, `RwLock`, `Atomic`, `spawnDetached`, `checkCancel` |
| `std.testing` | `snapshot(value, name)`; with `assert`, `assertEq`, `assertClose` (in the prelude), `@test`, `@fixture`, and `@bench` ([06 §6.4](06-modules-tooling.md#64-tests)) |
| `std.ai` | See [07 §7.6](07-ai.md#76-the-stdai-library) |
| `std.py` | `py.Object`, conversions, interpreter configuration |
| `std.c` | C types (`c.int`, `c.char`), `CString` |
| `std.unsafe` | Raw pointers, manual allocation, `transmute`. Available in the Suraes compiler (Phase 3.6a): `ptr[T](addr)`, `size_of[T]()`, `fn_addr(f)`, `call[R](fp, …)`, `from_bits(b)`, `transmute[T](v)` (3.6b; `T` may be a type parameter, then each instance must be one word), `call_va[R](fp, n, …)` (variadic C functions, 3.6c), `type_key[T]()` (a string naming `T` with the fields and variants of every program type in it: equal in two separately built objects only for the same layout; it needs no `unsafe` block); imported with an alias (`import std.unsafe as mem`) |

## API conventions

- Functions that can fail because of the **environment** (I/O, parsing input) → `Result`.
- Functions that fail only because of a **caller bug** (an out-of-bounds index) → panic, with a `get` alternative → `T?`.
- Method names are consistent: `count` (not `size`/`length`), `isEmpty`, `asX` for the same data seen as another type (no copy, `nil` if it is not one), `toX` for a new value, `tryX` for variants that return a `Result`.
- Optional arguments use **default parameters + named arguments** (`batches(data, size: 64, shuffle: true)`), not builders or overloads.

## `std.collections`

`List`, `Map`, and `Set` are built in. The other collections are imported:

```suraes
import std.collections.{Deque, Heap, SortedMap, Counter}

fun main() {
    var q = Deque[Int]()
    q.pushBack(2)
    q.pushFront(1)
    print(q.popBack(), q)           // some(2) Deque([1])

    var h = Heap[Int]()             // a min-heap
    for x in [3, 1, 2] {
        h.push(x)
    }
    print(h.pop(), h.peek())        // some(1) some(2)

    var m = SortedMap[String, Int]()
    m.insert("b", 2)
    m.insert("a", 1)
    print(m.items())                // [("a", 1), ("b", 2)]

    var c = Counter[String]()
    c.addAll(["x", "y", "x"])
    print(c.mostCommon(1))          // [("x", 2)]
}
```

| Type | Methods | Cost |
|---|---|---|
| `Deque[T]` | `count isEmpty pushBack pushFront popFront popBack front back get toList` | O(1) at both ends (amortized) |
| `Heap[T: Comparable]` | `count isEmpty push pop peek toList`; `pop` returns the smallest element | O(log n) `push` and `pop` |
| `SortedMap[K: Comparable, V]` | `count isEmpty insert get containsKey remove first last keys values items range(lo, hi)` | O(log n) lookup, O(n) `insert`/`remove` |
| `Counter[T: Hashable]` | `add(x, n: 1) addAll get count total mostCommon(n) items` | O(1) `add`/`get` |

- They are structs written in Suraes (`std/collections.sur`, embedded in the compiler),
  so they are values like every struct: a copy is independent of the original, and the
  copy itself is cheap (copy-on-write buffers).
- `pop`, `peek`, `get`, `front`, `back`, `first`, `last`, and `remove` return an
  optional; none of them panics on an empty collection.
- Using a type argument that lacks the bound (`Heap[P]` where `P` is not `Comparable`) is a
  type error at the use.
- They print as `Deque([…])`, `Heap([…])` (smallest first), `SortedMap([(k, v), …])`,
  and `Counter({x: n, …})`.

## `std.random`

`Rng` is a small, fast generator (xorshift64*). With a seed it gives the same numbers on every
run and every platform; `Rng()` without one starts from the clock, and two made at the same
moment still differ. Its methods change it, so it is held in a `var`:

```suraes
import std.random.{Rng}

fun main() {
    var rng = Rng(seed: 7)
    print(rng.next())                 // a number in 0.0..<1.0
    print(rng.nextInt(1, 7))          // a die: 1..<7
    print(rng.uniform(-1.0, 1.0))     // a number in -1.0..<1.0
    print(rng.normal(mean: 0.0, std: 1.0))
    var xs = [1, 2, 3, 4]
    rng.shuffle(&xs)                  // every order is as likely
    print(xs, rng.choice(xs))         // choice: nil for an empty list
}
```

- `nextInt(lo, hi)` panics if `hi <= lo`.
- The numbers are not secure: do not use them for keys, tokens, or passwords.

## `std.stats`

Tells a real difference from noise. `compare(a, b)` takes paired scores (`a[i]` and `b[i]`
are the same task, test case, or file, scored twice: for example by a new and an old model)
and gives their mean difference, a 95% interval for it (paired bootstrap, with a fixed seed,
so the same scores always give the same answer), and a verdict:

```suraes
import std.stats

fun main() {
    // the share of samples that passed, task by task
    let new = [1.0, 0.6, 0.0, 0.8, 1.0]
    let old = [0.8, 0.6, 0.0, 0.4, 1.0]
    let c = stats.compare(new, old)
    print(c.verdict)                  // better, worse, or same
    print(c.mean, c.low, c.high)      // the mean difference and its interval
    print(c.wins, c.losses)           // the pairs where new is higher, and lower
    print(stats.mean(new))
}
```

- `better` means the whole interval is above zero, `worse` below; otherwise `same`: the
  difference is within the noise. On 50 tasks, a few tasks more or less is usually `same`.
- `compare(a, b, level: 0.95, resamples: 10000, seed: 1)`; it panics when `a` and `b` differ in
  length, or `level` is not between 0 and 1.

## `std.progress`

Shows the progress of long work. On a terminal it is one line, drawn again in place; when
stdout is a file or a pipe it prints a plain line every `every` seconds and one at the end.

```suraes
import std.progress

fun main() {
    var bar = progress.start(total: 200, label: "checking")
    for i in 0..<200 {
        // … one item of work …
        bar.advance(note: "task {i}")
    }
    bar.finish("200 checked")
}
```

```text
⠹ checking  ▕█████████▍              ▏ 79/200  39%  1m 02s · 1.3/s · ~1m 35s left  task 78
```

- The time left counts down between items, so a slow item does not freeze the line;
  `tick()` redraws it during a long item without counting one.
- `log(line)` prints a line above the bar. The line is cut to the terminal's width, so it
  never wraps.
- `start(total: 0)` is for work of unknown size: the count and the rate, without a bar.
- `start(total, label, width: 24, every: 10.0)`; colors follow `NO_COLOR`. Use a bar from one
  thread.

## `std.json`

```suraes
import std.json

@derive(Json)
struct Sample {
    text: String
    label: Int = 0
    note: String? = nil
}

let s = json.decode[Sample](line)?              // Result[Sample, Error]
let text = json.encode(s)                       // {"text":"…","label":1,"note":null}
let pretty = json.encode(s, indent: 2)
let any = json.decode[json.Value](text)?        // schemaless
```

- `encode[T: Json](value: T, indent: Int = 0) -> String` and `decode[T: Json](text: String) fails -> T`.
- `schema[T: Json]() -> String`: the JSON Schema of `T`, written at compile time: the shape that `encode` writes and `decode` reads. Struct fields are properties in declaration order (required unless they have a default or are optional, no others allowed; the named fields of an enum variant follow the same rule), the `///` comments of types and fields are `description`s, smaller int types have `minimum`/`maximum`, an enum without data is an `enum` of names, `T?` is `anyOf` with `null`, and a type that contains itself is written under `$defs`.
- **`Json` is not automatic.** It is satisfied by numbers, `Bool`, `Char` (a one-character string), `String`, `()` (`null`), tensors (nested arrays), and `json.Value`, and then by `[T]`, `Set[T]`, `T?`, tuples (arrays), and `[K: V]` with `String`, integer, or `Char` keys, as long as their parts are also `Json`. A `struct`/`enum` satisfies `Json` only with `@derive(Json)`, and the type checker ensures that all its fields are also `Json`.
- **Default values.** A field with a default (`id: String = ""`) that is not in the JSON starts with it, and so does one that is `null` there, unless `null` is a value of its type (`T?`, `json.Value`, `()`): write `String?` where "none" and "empty" are not the same. A `null` for a field without a default, or in a list, is an error.
- **Another key: `@json("key")`** on a field, for a key that is not a good name (or a keyword): `@json("created_at") createdAt: Int`, `@json("type") kind: String`. Encoding, decoding, the schema, and error messages all use the key; two fields with one key are an error. It works on the named fields of an enum variant too: `.paid(@json("paid_at") paidAt: Int)` is `{"paid": {"paid_at": 1700000000}}`.
- JSON shape: `struct` → object (fields in declaration order). An `enum` variant without data → `"Name"`, with one datum → `{"Name": x}`, with several → `{"Name": [..]}`, with named fields → `{"Name": {..}}`. `nil` → `null`. `NaN`/infinity → `null`.
- Decoding: unknown keys are ignored; missing fields take their default value (`T?` without a default → `nil`), otherwise it is an error. Integers are range-checked (`300` into `UInt8` → error), `1.5` into `Int` → error, and whole numbers into `Double` are allowed.
- Error messages point to the location: `$.items[2].label: expected Int, found string "x"`. Malformed JSON: `invalid JSON at line 3 column 14: …`.
- `json.Value`: `enum { null, bool(Bool), num(Double), str(String), arr([Value]), obj([String: Value]) }` with the methods `get(key) -> Value?`, `at(i) -> Value?`, `asStr/asDouble/asInt/asBool/asList/asMap -> T?`, `isNull`, `count`, `toString`. Printing it produces JSON text.

`json.Value` holds every number as a `Double`, so one beyond 2^53 changes when it is read and written again. **`std.json.text`** (`import std.json.text as jsontext`) works on the text instead, and changes no number, name or order:

- `pretty(text, indent: 2)` and `compact(text)` set it out over lines or in one piece; text that is not JSON is an error with its line and column.
- `find(text, path) fails -> [String]`: the values a path leads to, as they are written. A path is a part of JSONPath: `$.items[0].id`, `['a name']`, `[-1]`, `[*]`, `.*`, and `$..id` at every depth.

## `std.crypto`

```suraes
import std.crypto

let digest = crypto.hex(crypto.sha256("abc".bytes()))   // "ba7816bf…"
let stored = crypto.hashPassword(password)              // keep this, not the password
if crypto.checkPassword(attempt, stored) { … }
let token = crypto.hex(crypto.randomBytes(32))          // a session token
let signature = crypto.hmacSha256(key, message.bytes())
```

- `sha256(data) -> [UInt8]` (32 bytes), `hmacSha256(key, data)` (RFC 2104), `pbkdf2(password, salt, iterations, length: 32)` (RFC 8018, with HMAC-SHA-256).
- `hashPassword(password, rounds: PASSWORD_ROUNDS) -> String` makes `pbkdf2-sha256$<rounds>$<salt>$<hash>` with a new random salt; `checkPassword(password, stored) -> Bool`. `PASSWORD_ROUNDS` is 600000 (OWASP's recommendation for PBKDF2-HMAC-SHA-256); one check takes about 1.3 s on an M-series Mac.
- `randomBytes(n)` reads the system's secure source (`getentropy`, `rand_s` on Windows, `random_get` in WebAssembly): use it for keys, salts, and tokens, not `std.random`.
- `equal(a, b)` compares in a time that does not depend on where the bytes differ (for signatures and tokens); `hex(bytes)` and `fromHex(text) -> [UInt8]?`.

- `sha1(data)` (20 bytes) for the protocols that name it (Redis script digests, the WebSocket handshake, Git object ids); SHA-1 is broken for signatures and passwords.
- `sha512(data)`, `sha384(data)` (FIPS 180-4); `hmac(h, key, data)` with `h` a `Digest` (`.sha256`, `.sha384`, `.sha512`); `hkdfExtract(h, salt, ikm)` and `hkdfExpand(h, prk, info, length)` (RFC 5869); `hashOf(h, data)`, `hashLen(h)`.
- **Piece by piece:** `var h = crypto.Hasher(.sha256)`, then `h.update(part)` for each part and `h.finish()`, for a file or a download that is too large to have in memory whole. `finish` changes nothing, so more may follow, and a copy goes on by itself.
- `std.crypto.aes`: `aesGcm(key)` (16 or 32 bytes) → `AesGcm`; `seal(k, nonce, aad, plaintext)` → ciphertext and 16-byte tag; `open(k, nonce, aad, sealed) -> [UInt8]?` (`nil`: the tag does not match). On arm64 and x86-64 it runs on the AES and carry-less multiply instructions (about 2.5 GB/s on an M-series Mac); `hardware()` says whether they are there (elsewhere a slow portable version runs).
- `std.crypto.chacha`: `seal(key, nonce, aad, plaintext)` and `open(…)` for ChaCha20-Poly1305 (RFC 8439), `chacha20`, `poly1305`.
- `std.crypto.ed25519` (RFC 8032, section 5.1): `publicKey(seed)` (32 bytes from a 32-byte seed), `privateKey(seed)` (the 64 bytes `seed ++ publicKey`), `generateKey()` (a new 64-byte private key from the system's random source), `sign(key, message) -> [UInt8]` (64 bytes: `key` is the 32-byte seed or the 64-byte form, which skips deriving the public key; the signature is deterministic) and `verify(publicKey, message, signature) -> Bool`. `verify` is strict RFC 8032 and cofactorless, as Go's `crypto/ed25519`: `S` must be below the group order (`S + L` is refused), the key must be the canonical encoding of a point, the encoding of `S·B − k·A` must equal the signature's `R` bytes, and a wrong length gives `false`; keys of small order are not refused. A key that checks many signatures: `verifier(publicKey) -> Verifier` (`valid` says whether the key is a point) and `verifyWith(v, message, signature)`, the same verdicts in 10 to 11 µs instead of 16. Secrets take the same steps whatever their value (a table read by scanning every entry under masks, no branches or indexes on secret data). On arm64 it runs as one machine-code kernel (5×51-bit limbs, a comb of 256 base-point multiples, `tools/kernels/ed25519.c`); elsewhere a portable path of 16-bit limbs gives the same bytes about a thousand times slower (`publicKeyPortable`, `signPortable`, `verifyPortable`). On an Apple M5: public key 5.0 µs, sign 5.6 µs, verify 16 to 19 µs, as the layout of the program falls (Go 1.27 `crypto/ed25519`: 9.2, 11.3, 24.4; Rust `ed25519-dalek` 2.2: 7.2, 7.6, 16.7): ahead at keys and signing, level with dalek at a single verify.
- `std.crypto.x25519`: `x25519(scalar, point)`, `x25519Base(scalar)` (RFC 7748). `std.crypto.ec`: `p256()`, `p384()`, `newPrivate(c)`, `publicKey(c, k)`, `ecdh(c, k, peer) -> [UInt8]?`, `verify(c, key, digest, r, s)` and `sign(c, k, digest, h) -> [UInt8]` (ECDSA, r then s, with the deterministic nonces of RFC 6979 over hash `h`; `nonce(c, k, digest, h)` shows the nonce); `verifier(c, key)` prepares a key that checks many signatures, for `verifyWith(v, digest, r, s)`. P-256 runs as one machine-code kernel on arm64 and x86-64 (Linux, macOS): on an Apple M-series Mac a verification takes about 27 µs (13 µs with a prepared key) and a signature about 9 µs plus the RFC 6979 nonce. `std.crypto.rsa`: `RsaKey(n:, e:)`, `verifyPkcs1(k, h, digest, sig)`, `verifyPss(k, h, digest, sig)`; `verifier(k)` keeps the Montgomery context of a key that checks many signatures, for `verifyPkcs1With(v, …)` and `verifyPssWith(v, …)` (2048 bits: 16 µs instead of 26); and for signing `RsaPrivateKey(n:, e:, p:, q:, dp:, dq:, qinv:)` with `signPkcs1(k, h, digest) -> [UInt8]?`, `signPss(k, h, digest)` (random salt) and `signPssWithSalt`; the Chinese remainder theorem, blinded exponents and a check of the result before it is returned. `std.crypto.bn`: Montgomery arithmetic on 64-bit limbs; `mulAt`, `sqrAt`, `addAt`, `subAt` work in one list without allocating, `powMont` (public exponent) and `powSecret` (constant-time) exponentiate. `crypto.hmacKey(h, key)` prepares an HMAC key once (SHA-256, SHA-384, SHA-512) and `crypto.hmacWith(k, data)` signs with it: two compressions for a short message. The arithmetic runs as machine code on arm64 and x86-64 (not Windows).

## `std.tls`

```suraes
import std.tls

let conn = tls.connect("example.com:443", tls.Config(serverName: "example.com"))?
conn.write("GET / HTTP/1.1\r\nHost: example.com\r\nConnection: close\r\n\r\n".bytes())?
var page: [UInt8] = []
while conn.readInto(&page)? > 0 {}
conn.close()
```

- A TLS 1.3 client (RFC 8446) written in Suraes, with no C library: key exchange X25519, P-256 or P-384 (with HelloRetryRequest); `TLS_AES_128_GCM_SHA256`, `TLS_AES_256_GCM_SHA384` and `TLS_CHACHA20_POLY1305_SHA256` (AES first when the processor has AES instructions); server certificates signed with ECDSA (P-256, P-384) or RSA (PKCS #1 v1.5 for the chain, PSS for the handshake).
- TLS 1.2 (RFC 5246) for servers without 1.3: ECDHE (the same groups) with an AEAD only, `ECDHE_ECDSA` and `ECDHE_RSA` with AES-128-GCM, AES-256-GCM or ChaCha20-Poly1305 (RFC 5288, 7905); signatures RSA PKCS #1 v1.5 or PSS, or ECDSA, with SHA-256/384/512; the extended master secret (RFC 7627) when the server has it. A server that has TLS 1.3 but answers with 1.2 is refused (the downgrade check of RFC 8446). CBC and RC4 suites, RSA key exchange, SHA-1 signatures and TLS 1.1 or older are not offered: such servers refuse the handshake. `conn.suite` is the TLS 1.2 suite number (`0xc02f` …) when 1.2 was agreed.
- `Config`: `serverName` (sent as SNI unless it is an IP address, and the name the certificate must be for), `verifyChain: true`, `verifyName: true`, `roots` (empty: the system's, from `SSL_CERT_FILE` or the usual bundle files; on iOS, which has no such file, Mozilla's roots built into std), `alpn` (protocols offered; `conn.alpn` is the one chosen), `fingerprint` (the SHA-256 in hex, either case, that the server's certificate must have; it replaces the chain and name checks, and another certificate fails with `tls: the server's certificate is not the one expected`).
- `connect(addr, cfg)` opens the TCP connection too; `client(conn, cfg)` runs the handshake on a `net.Conn` already open (after a protocol's own "start TLS" step, like PostgreSQL's). `clientOver(conn, cfg, carrier)` is for a protocol that carries the handshake in packets of its own, as SQL Server does: a `Carrier` has `send`, called once a turn with all its records, and `receive`, which returns the records of the server's next packet; after the handshake the records travel on `conn` as they are. The `TlsConn` has `net.Conn`'s methods: `read readInto write trySend tryReadInto wait setTimeout shutdown close` (`close` sends close_notify first). `suite`, `group` and `peerCerts` (DER) tell what was agreed; `serverEndPoint()` is the `tls-server-end-point` channel binding (RFC 5929) for SCRAM.
- **A client's certificate** (TLS 1.3): a client shows `Config(identity:)` when the server asks for one. A server asks with `ServerConfig(asksClient: true)`: a client without one is refused, and `conn.peerCerts` has the certificate, whose key the client has. Whether that client may come in is for the program to decide.
- **A server:** `server(conn, ServerConfig(identity:, alpn:)) fails -> TlsConn` runs the server's side of TLS 1.3 on an accepted `net.Conn`; do it in the connection's own task, after `conn.setTimeout`. An `Identity` is the certificates and a P-256 or RSA private key: `identity(pem)` reads one (`EC PRIVATE KEY`, `RSA PRIVATE KEY` or `PRIVATE KEY`), `selfSigned(name, hosts: [], days: 3650)` makes one (P-256), `who.pem()` writes it down, and `who.fingerprint()` is the SHA-256 of the certificate in hex, which devices on a local network compare instead of asking an authority (a client sets `verifyChain: false` and compares `crypto.sha256(conn.peerCerts[0])`). TLS 1.2 clients and resumption are not there.
- Session tickets are ignored (no resumption, no 0-RTT), and TLS 1.2 renegotiation is refused; a TLS 1.2 server that asks for a client certificate gets an empty one.
- `std.x509`: `parsePem(text) -> [Cert]`, `parseCert(der) -> Cert?` (`subject issuer notBefore notAfter dnsNames ips commonName isCa keyType sigAlg`), `verifyChain(chain, roots, now) -> String` (empty: trusted; otherwise why not), `matchesHost(cert, host)` (one `*` in the leftmost label; IP addresses), `systemRoots()`, `bundledRoots()` (the roots Mozilla trusts for TLS servers, built in from CCADB's list by `tools/genroots.sur`, with Mozilla's limits: `distrustAfter`, a day after which a root's new certificates are refused, and the names a root may vouch for; `std.x509roots.TAKEN` is the day the list was taken; about 180 KB in a binary that uses them, which on iOS is every binary that makes HTTPS requests).

## `std.record`

`@derive(Record)` on a struct gives it `fromRecord(r)`, which reads field `k` with its name from a `RecordReader`: `r.fieldInt(k, "id")`, `fieldDouble`, `fieldBool`, `fieldText`, and `fieldIsNull` for an optional field. A library that reads records implements `RecordReader` for its rows and calls `T.fromRecord(row)` for a `T: Record` (a static function called through a type parameter, [03 §3.9](03-types.md#39-protocols-and-generics)); the `postgres` package reads query results this way with `db.queryAs(sql)`:

```suraes
@derive(Record)
struct Todo {
    id: Int
    title: String
    note: String?
}

let todos: [Todo] = db.queryAs("select id, title, note from todo")?
```

A field may be an integer of any width, `Double`, `Bool`, or `String`, another struct with `@derive(Record)`, a list of any of these, or an optional of one of them; other fields are a compile error. An enum with raw values and `@derive(Record)` is read by its raw value (a value that is no case is an error), and a type of the program or of a library implements `RecordField` to say how it is read from a field: `static fun fromField[R: RecordReader](r: R, at: Int, name: String) -> Result[Self, Error]`. `std.decimal`'s `Decimal` does, from text or a whole number. A struct or a list inside a record is read from a reader of the same kind that the reader gives for the field: `r.fieldRecord(k, "address")` for a record in a record, and `r.fieldList(k, "tags")` for a list, whose `itemCount()` items are read by position with the name `""`. The readers of document databases have them (the `mongodb` package's `findAllRecords`); a reader of the rows of a table keeps the defaults, which are errors.

```suraes
@derive(Record)
struct Address {
    city: String
    zip: String?
}

@derive(Record)
struct User {
    name: String
    tags: [String]
    address: Address
    past: [Address]
}
```

A field with a default is read only when the record has it (`r.hasField(k, name)`), and keeps its default otherwise, so a query may leave its column out: with `done: Bool = false`, `select id, title from todo` fills a `Todo`. A field without a default must be there. `hasField` is a method of `RecordReader` with a default (yes, the field is there) that a reader of columns by name overrides.

## `std.csv`

```suraes
import std.csv
import std.fs

@derive(Csv)
struct Sale {
    item: String
    amount: Double
    qty: Int = 1         // used when the column is missing
    note: String?        // an empty cell or a missing column is `nil`
}

fun main() fails {
    let sales = Sale.from_csv(fs.readText("sales.csv")?)?
    fs.writeText("out.csv", Sale.to_csv(sales))?
    let rows = csv.parse("a,b\n1,\"x, y\"\n")?      // [["a", "b"], ["1", "x, y"]]
    print(csv.format(rows))
    ok(())
}
```

- The format is RFC 4180: fields separated by `,` (or `sep`), records by `\n` or `\r\n`; a field in double quotes may contain separators, line breaks, and `""`.
- `from_csv` reads a header row and matches columns to fields by name; the column order does not matter and extra columns are ignored. Every record must have as many fields as the header; empty lines are skipped.
- Errors name the line and the column: ``line 3, column `amount`: `abc` is not a number``. A `Bool` cell is `true`/`false` (any case) or `1`/`0`.
- `to_csv` writes a header row and quotes fields only where needed.
- `std.csv`, `std.args`, and `std.testing` are written in Suraes (`std/`); the derives are expanded by the compiler into methods that call them.

A record at a time, from a file of any size:

```suraes
let r = csv.Reader.open("orders.csv", comment: '#', trim: true)?   // 64 KiB at a time
let rec = csv.Record()
var total = 0.0
while r.read(rec)? {                    // no allocation per record
    total += rec.double(4) ?? 0.0       // the number is read from the bytes; no String
}
let w = csv.Writer.create("out.csv")?
w.write(["name", "note"])?
w.field("ana"); w.int(12); w.end()      // a record a field at a time
w.close()?
```

- `Reader.of(text)` and `Reader.open(path)` take `sep` (default `,`), `comment` (a record that starts with this character is skipped) and `trim` (spaces and tabs around fields, also around quoted ones). A byte order mark is skipped. `r.line` is the line a record starts on, and errors name a line. A file takes the memory of one record, not of the file.
- `r.next()` makes a `[String]` per record. `r.read(rec)` fills a reusable `Record`; its `text(i)`, `int(i)`, `double(i)`, and `isEmpty(i)` read from the offsets it keeps, and are valid until the next `read`.
- A one-character ASCII `sep` takes the fast path (eight bytes at a time); any other character, and wasm32, use a slower path with the same results.
- `Writer.text()` and `Writer.create(path)` quote a field only if it has the separator, a quote, a line break, or a space or tab at either end. A file is written in 64 KiB pieces.
- Speed, one thread, 100 MB, Apple M5: `Reader.read` reads 1.3 GB/s of mixed quoted text and 0.7 GB/s of narrow numeric text; in the same runs Rust's `csv` (`ByteRecord`) read 1.2 and 0.65 GB/s, and Go's `encoding/csv` 0.7 and 0.26 GB/s. `next()`, a `String` per field, reads 0.39 GB/s of mixed text, slower than Rust's `StringRecord` (0.95 GB/s). Writing is on par with Go and Rust when numbers are formatted, and 19% slower than Rust when it only copies fields.

## `std.compress`

```suraes
import std.compress
import std.fs

fun main() fails {
    let data = fs.readBytes("log.txt")?
    fs.writeBytes("log.txt.gz", compress.gzip(data))?         // `gunzip log.txt.gz` reads it
    let back = compress.gunzip(fs.readBytes("log.txt.gz")?, maxSize: 100_000_000)?
    assert(back == data)
    ok(())
}
```

- `deflate(data, level: 6, filtered: false, last: true)` and `inflate(data)` are raw DEFLATE (`last: false` makes a piece of a stream that more pieces follow, as zlib's `Z_SYNC_FLUSH`: it ends on a byte boundary, and the pieces put one after the other inflate as one stream); `gzip`/`gunzip` and `zlibCompress`/`zlibDecompress` add the header and checksum of each format. `level` is 0 (stored, no compression) to 9 (smallest); 1 is fastest.
- Each block is written stored, with the fixed codes, or with its own codes, whichever is smallest; at level 6 the output is about as small as `gzip -6`. `filtered: true` is for data of differences, such as the rows of a PNG after their filters: matches of 5 bytes or fewer are written as literals (zlib's `Z_FILTERED`), which is faster and smaller for such data. `zlibCompress` takes it too.
- The readers and the writer read and write the lists' memory directly in their inner loops, as `std.crypto` does: `inflate` makes 300 to 1,000 MB/s (it made 125 to 420), and `crc32` 1.7 GB/s, or 29 GB/s on arm64 with the instructions of the processor.
- `gunzip` reads files of several members (as `cat a.gz b.gz` makes) and every header field; the CRC-32 and the length are checked. `zlibDecompress` checks the Adler-32 and refuses a preset dictionary.
- `maxSize` (in bytes, `-1`: no limit) stops reading data that would grow past it, so a small file cannot fill the memory. Damaged data is an error, never a crash.
- `crc32(data, crc: 0)` and `adler32(data, adler: 1)` take the value of the bytes before, to sum data that arrives in pieces.

## `std.regex`

```suraes
import std.regex

fun main() fails {
    let re = regex.compile("(?P<y>[0-9]{{4}})-(?P<m>[0-9]{{2}})-(?P<d>[0-9]{{2}})")?
    for c in re.capturesAll("from 2024-12-19 to 2025-01-02") {
        let d = c.named("d")?.text() ?? ""
        let m = c.named("m")?.text() ?? ""
        print("{d}.{m}")                                         // 19.12, then 02.01
    }
    print(re.replaceAll("due 2024-12-19", "$d/$m/$y"))           // due 19/12/2024
    print((regex.compile("\\s*,\\s*")?).split("a , b,c"))     // ["a", "b", "c"]
    ok(())
}
```

- The syntax is RE2's, as Go's `regexp` and Rust's `regex`: classes (`[a-z]`, `\d \w \s`, `[[:alpha:]]`, `\pL \p{Lu} \p{Ll} \pN \p{Z}`), repetition and its lazy forms, alternation, groups (`(…)`, `(?:…)`, `(?P<name>…)`), the flags `i m s U x`, the anchors `^ $ \A \z`, `\b \B`, and `\Q…\E`. There are no back-references and no look-around, so every search takes time linear in the text. Matches are leftmost-first, as in Go and Rust: `a|ab` finds `a` in `ab`.
- In a string literal, the braces of a repetition are doubled: `[0-9]{{4}}` (a single brace starts an interpolation).
- `(?i)` folds case with Unicode's simple folding, so `(?i)k` also finds `K` (the Kelvin sign) and `(?i)s` finds `ſ`.
- A `Match` has `start()`, `end()` (in characters, as `s.find` and `s[a:b]` count), `text()`, `count()` and `isEmpty()`; they are worked out when asked, so `count` and `findAll` do not count characters or copy text that is not used. An empty match never splits a character.
- `replaceAll(s, with)` takes `$1`, `${1}`, `$name`, `${name}` and `$$`; `replaceAllWith(s, f)` calls `f` with the groups of each match.
- Errors say what and where: ``regex: missing `)` at 2 in `(a` ``.
- A `Regex` keeps the lazy DFA states it builds (up to a limit, then it starts again), so it is faster the second time. It is not shared between tasks: give each task its own.
- How it searches: a lazy DFA over the UTF-8 bytes, forwards to the end of the leftmost-first match and backwards to its start; a literal prefilter first when every match starts with one of a few short sequences (memchr on the rarest byte, or a Teddy search of up to 8 sequences at once); groups at fixed places read off the match, others found by a bounded backtracker. The hot loops are arm64 kernels (NEON), with portable code on other targets.
- Against Rust's `regex` 1.13 on an Apple M5 (16 MB of English text, best of 5 runs taken in turn), Suraes is faster on 11 of 12 workloads and level on the twelfth: literals 1.6×, four names 1.4×, `(?i)sherlock` 1.4×, `[0-9A-Za-z_]+` count 1.3× and `findAll` 1.3×, `[a-zA-Z]+ing` 1.07×, dates 1.5×, captures of dates 0.49 ms against 0.48 ms (even, within the runs' spread), non-ASCII runs 4.5×, `isMatch` on 136,000 lines 1.03×, and compiling 5.7×. It is checked against Go's `regexp` by a differential fuzzer (200,000 patterns and texts, positions and groups).

## `std.base64`

```suraes
import std.base64

fun main() {
    let text = base64.encode("hello".bytes())            // "aGVsbG8="
    let back = base64.decode(text)                       // some([104, 101, 108, 108, 111])
    let jwt = base64.encode(back ?? [], url: true, pad: false)   // "aGVsbG8"
    print(text, back, jwt, base64.decode("aGVsbG8*"))    // ... nil
}
```

- `encode(data, url: false, pad: true) -> String`; `url: true` writes `-` and `_` (RFC 4648 §5), `pad: false` leaves out the `=`.
- `decode(text, url: false) -> [UInt8]?` is strict: the padding may be missing, but if it is there it must be right; a character outside the alphabet (a line break or a space too) or unused bits at the end that are not zero (`"aGVsbG9="`) give `nil`. One text has one meaning, as in Go's `Strict` mode and Rust's `base64` by default.
- `encodeInto(&out, data, from: 0, to: -1, url: false, pad: true, lineLen: 0)` adds to a buffer; `lineLen` > 0 breaks lines with CRLF after each `lineLen` characters (rounded down to a multiple of 4) and at the end: 76 for MIME, 64 for PEM.
- `decodeBytes(text, from: 0, to: -1, url: false, skipSpace: false) -> [UInt8]?` reads text that is in a byte list, or a part of one; `skipSpace: true` skips CR, LF, space and tab (PEM, MIME).
- On arm64 the loops are NEON machine code (`tools/kernels/b64.c`): 48 bytes become 64 characters per step with four table lookups, and 64 characters become 48 bytes with one test for a bad character in the block; elsewhere, and for the last bytes, Suraes code does 6 bytes per step with a table of the 4,096 pairs of characters. `encode` writes the result in place in a new string: no list, no copy. On an M-series Mac, for 1 KB of data a million times, encoding takes 78 ms and decoding 142 ms (Rust's `base64` crate: 250 and 247 ms, Go's `encoding/base64`: 441 and 355 ms); for 1 MB a thousand times, 40 and 113 ms (Rust: 243 and 242, Go: 411 and 329).

## `std.url`

```suraes
import std.url

fun main() fails String {
    let u = url.parse("postgres://ana:p%40ss@db.example.com:5432/shop?sslmode=require")?
    print(u.user(), u.password(), u.host(), u.port())   // some("ana") some("p@ss") db.example.com some(5432)
    print(u.queryValue("sslmode"))                      // some("require")
    print((url.parse("mongodb://h1:27017,h2/db")?).hosts())   // [("h1", some(27017)), ("h2", nil)]
    var p = u.parts()
    p.path = "/new shop"
    print((url.build(p)?).toString())   // postgres://ana:p%40ss@db.example.com:5432/new%20shop?sslmode=require
    print(url.encodeQuery([("q", "a b"), ("n", "1&2")]))      // q=a+b&n=1%262
    ok(())
}
```

- `parse(s) fails String -> Url`. A `Url` keeps the text it was given and where each part is in it (as ada-url and Rust's `url` do), so `parse` makes no string; each method that gives a part makes one: `scheme()` (lower case), `user() -> String?`, `password() -> String?`, `host()` (an IPv6 address without the brackets), `port() -> Int?`, `path()`, `rawPath()` (the path as written, only when it has `%` escapes), `query()` (as written, without the `?`), `fragment()`, `more()` (the hosts after the first), and `original()`. The user, password, host, path and fragment come decoded; the query does not, because `&`, `=` and `+` in it have a meaning that decoding would lose.
- More methods: `hosts() -> [(String, Int?)]` (all hosts of a list such as `mongodb://h1:27017,h2/db`), `queryValue(name) -> String?`, `queryPairs() -> [(String, String)]`, `segments() -> [String]` (the decoded segments of the path: `/%2f` is `["/"]`), `escapedPath()`, and `toString()`, which writes the URL again, escaped where it needs it.
- A `Url` does not change. `parts() -> Parts` gives its parts decoded, in a struct with public fields (`scheme user password host port more path query fragment`); change them and `build(parts) fails String -> Url` writes and checks the new URL (a path after a host must start with `/`, and the URL must give the parts back).
- `page.resolve(ref) fails String -> Url` is the URL that a link, a picture or a redirect in `page` names (RFC 3986, section 5): from `https://h/blog/one`, `two` is `https://h/blog/two`, `../feed` is `https://h/feed`, and `?p=2` is `https://h/blog/one?p=2`. A `ref` with a scheme stands for itself.
- The scheme is required, `://` is not (`mailto:a@b`, `unix:///run/x.sock`). A missing scheme, a control character, a broken escape (`%zz`, a lone `%`), a port that is not 0 to 65535, a bad character in the host and an unclosed `[` are errors with a message.
- `percentEncode(s, keep: "-._~") -> String` writes every byte but letters, digits and `keep` as `%XX` (of the UTF-8 bytes). `percentDecode(s, plus: false, lenient: false) -> String?` is `nil` for a broken escape (kept as it is with `lenient: true`) or bytes that are not UTF-8, and gives `s` itself when there is nothing to decode.
- `parseQuery(s, lenient: false) -> [(String, String)]?` reads `a=1&b=x+y` (`+` is a space, a name without `=` has the value `""`); with `lenient: true` it never fails and leaves out the pairs that are not UTF-8. `encodeQuery(pairs)` is the reverse (a space is `+`).
- The scans read the string's memory with a table of byte classes, and each part is cut out of it once. On an M-series Mac a million `parse` calls (reading the host) take 46 to 103 ms for an `https`, `postgres` or `amqp` URL and 90 ms for a `mongodb` list of hosts (Go's `net/url`: 92 to 162 ms, and 120; Rust's `url` crate: 117 to 181 ms, and it does not take a list of hosts). `percentEncode` takes 31 ms for a million short strings (Go 33, Rust 112), `percentDecode` 58 ms (Go 55, Rust 101), and `parseQuery` 180 ms for four pairs (Go 169, Rust 256): about 6% slower than Go there, where both make a string for each name and value.
- `std.http` has its own internal `Url` type; it does not clash: a program may import `std.url.{Url}` and `std.http` together, or define its own `struct Url` (as long as it does not import std.url's by name).

## `std.bytes`

```suraes
import std.bytes

fun main() fails {
    var w = bytes.Writer()
    w.uint32(3)
    w.float32s([1.5, 2.0, -0.25])

    var r = bytes.Reader(data: w.data)
    let n = r.uint32()?
    print(r.float32s(n)?, r.left)                  // [1.5, 2.0, -0.25] 0
    ok(())
}
```

- The lowest byte comes first; `isBig: true` is for data with the highest first (most network protocols).
- `Reader(data:, at: 0)`: `uint8 int8 uint16 int16 uint32 int32 int64 float32 float64` give the next number, `bytes(n)` and `text(n)` the next `n` bytes, `skip(n)` passes them. All of them fail, and stay where they were, when the data ends before; `left`, `isAtEnd` and `at` say where it is.
- `varint() zigzag()` read a number that takes as many bytes as it needs (Protocol Buffers, LEB128); `Writer` has both.
- `int32s(n) int64s(n) float32s(n) float64s(n)` read a column with one check, so a count from damaged data costs nothing.
- `Writer()` has the same names; what it wrote is `w.data`, and `reserve(n)` makes room when the size is known.

## `std.decimal`

```suraes
import std.decimal

let price = decimal.exact("19.99")
let total = price * decimal.of(3)               // 59.97
(total * decimal.exact("0.11")).fixed(2)        // "6.60"
decimal.of(100).shared(3, places: 2)            // 33.34, 33.33, 33.33
```

- Exact decimal numbers for money: `Decimal` holds up to 18 digits, at most 18 after the point, in two words. `2.50` and `2.5` are equal, also as map keys.
- `decimal.exact(text)` for a number in the program (a panic if it is none), `decimal.parse(text) fails String` for one from outside, `decimal.of(n)`, `decimal.scaled(1999, 2)` for amounts kept in cents, `decimal.near(x, places:)` from a `Double`.
- `+ - * /`, unary `-`, `< <= > >=`, `sorted`, `min`, `max`, and `[Decimal].total()`. A result of more than 18 digits is rounded to the nearest, a tie to the even one; more than 18 digits before the point is a panic.
- `rounded(places, by:)` and `fixed(places, by:)` (text with exactly that many places) take a `Rounding`: `.halfEven` (without `by`), `.halfUp`, `.down`, `.up`. `shared(count, places:)` gives parts that add up to the whole again.
- `toDouble()` for charts, `toInt()` for the whole part, `abs()`, `isZero`, `isNegative`.

## `std.uuid`

```suraes
import std.uuid

fun main() {
    let id = uuid.v7()                    // time-ordered: a good database key
    print(id)                             // 0194f6c1-8a2e-7c3d-9b1e-4f6a2d8c0e17
    print(uuid.parse("{id}") == some(id), id.version(), id.time())   // true 7 some(1.7…e9)
    print(uuid.v4())                      // 122 random bits
    print(uuid.parse("not a uuid"))       // nil
}
```

- `v4() -> Uuid` (random) and `v7() -> Uuid` (RFC 9562 §5.7: 48 bits of Unix time in milliseconds, 12 bits of the fraction of the millisecond, 62 random bits). Each `v7` id is greater than every one made before it in the process, from any thread: ids made one after the other sort in the order they were made, as text and with `compare`.
- A `Uuid` is two words and allocates nothing; `==`, sets and map keys work on it, and `Uuid()` is the nil UUID. `toString()` (`8-4-4-4-12`, lower case), `simple()` (32 digits), `urn()`, `bytes()`, `words() -> (Int, Int)`, `version()`, `isNil()`, `time() -> Double?` (of a v7 id, in seconds), and `compare(other) -> Int` (the order of the bytes).
- `parse(s) -> Uuid?` reads `8-4-4-4-12` in either case, the 32 digits alone, `{…}` and `urn:uuid:…`; `fromBytes(b) -> Uuid?` (16 bytes) and `fromWords(hi, lo)`.
- The random bits are the system's (`arc4random_buf` on macOS, `getentropy` on Linux and WebAssembly, `rand_s` on Windows), taken a kilobyte at a time into a pool of each worker thread: asking for 16 bytes at a time costs 150 to 700 ns, a kilobyte about 7 ns per id. Bytes are cleared from the pool once handed out.
- `parse` is a NEON kernel on arm64, an SSE2 kernel on x86-64 (System V and Windows) and reads eight digits at once in a word on WebAssembly (SWAR: no table, no branch per digit); `toString` writes two digits at a time into a new string. On an M-series Mac: `v4` 8 ns, `v7` 22 ns, `toString` 16 ns, `parse` 2.3 ns (36 characters; 1.7 ns for the 32 digits alone, 2.5 ns with `urn:uuid:`, 2.1 ns to reject a bad one). Rust's `uuid` crate 1.29 (with `fast-rng`): 18.5, 44.5, 22.6 and 4.3 ns (2.9 for 32 digits, 9.5–14.6 ns to reject); Go's `google/uuid` 1.6: 242 (18 with its random pool turned on), 214, 16.8 and 13.1 ns. On x86-64, the same Mac under Rosetta (so only indicative) takes 5.3 ns for the 36 characters, 3.3 ns for the 32 digits and 5.1 ns with `urn:uuid:`, loop included, where Rust's crate built for `x86_64-apple-darwin` takes 17.7, 6.3 and 17.4 ns and the SWAR path 12.3, 11.3 and 12.9 ns. On wasm32 `parse` takes the SWAR path (about 8.5 ns on the same Mac), slower than Rust's.
- `parse` accepts exactly 32 hex digits in either case, with hyphens only at 8, 13, 18, and 23, alone, in braces, or after `urn:uuid:`, and nothing else.

## `std.unicode`

```suraes
import std.unicode.*

fun main() {
    let family = "👨‍👩‍👧"
    print(family.count, family.graphemeCount())     // 5 1
    print("né!".graphemes())                        // ["n", "é", "!"], also when é is e and an accent
    print("👍🏽👍🏽👍🏽".firstGraphemes(2))               // 👍🏽👍🏽
    print("e\u{301}".nfc() == "é")                  // true
    print("ﬁ２".nfkc())                              // fi2
}
```

- A `String` counts, slices and iterates in code points (`Char`). A person sees *grapheme clusters*: a letter with its accents, a flag, a family joined into one picture. Use these methods where a person sees the result: a cursor, the delete key, a limit on a name.
- `graphemes() -> [String]`, `graphemeCount() -> Int`, `firstGraphemes(n) -> String` follow the extended grapheme clusters of UAX #29, with the rules for Indic conjuncts and joined pictures. `graphemeBreaks(cs: [Char]) -> [Int]` gives the positions in code points where they start, and the length at the end (`[]` for no text).
- `nfc()`, `nfd()`, `nfkc()` and `nfkd()` are the normalization forms of UAX #15. The same text can be written with other code points: compare, search and store it after `nfc()`. The K forms also drop differences of looks (`ﬁ`, `２`, `㎏`): for search keys and account names, not for text to show. Text that is in form C already is returned as it is.
- `combiningClass(c: Char) -> Int` is the canonical combining class (0 for a character that starts one).
- The data is Unicode 17.0 (`tools/genstdunicode.sur`), and all lines of Unicode's `GraphemeBreakTest.txt` and `NormalizationTest.txt` pass, with every other code point its own normal form (`tools/unicodecheck.sur`; a part of them is in the test suite). A program that does not import the module does not carry the tables.
- On an M-series Mac, `graphemeCount` reads 235 MB/s of Hindi and 263 MB/s of mixed text with pictures, flags and accents (Swift's `String.count`: 144 and 346), and ASCII at 1.2 GB/s (Swift 1.1); `graphemes` makes 133 and 108 MB/s (Swift 63 and 99; 64 against 106 for ASCII). `nfc` of the mixed text takes 98 MB/s and `nfd` 142 (Foundation: 33 and 9); `nfd` of Hindi is slower than Foundation's (140 against 231).

## `std.log`

```
import std.log

fun main() {
    log.info().str("user", "ana").int("items", 3).msg("order placed")
    // {"level":"info","time":"2026-12-19T09:30:00.123Z","user":"ana","items":3,"msg":"order placed"}
    let db = log.logger().str("component", "db")        // fields on every event
    db.warn().float("seconds", 1.5).msg("slow query")
    log.debug().str("sql", "select 1").msg("query")     // off: the level is info
}
```

- An event starts at a level (`trace debug info warn error`, or `at(level)`), takes typed fields (`str int float bool`) and is written by `msg(text)` (the message as the last field, `msg`) or `send()` (none). Every event has to end with one of the two: the line is written into a buffer as the fields come, and goes out at the end in one `write`, so lines from different threads do not mix. An event below the level does nothing, but its field values are still worked out (guard costly ones with `log.enabled(level)`).
- The level and format come from `SURAES_LOG`: `trace`, `debug`, `info` (the default), `warn`, `error` or `off`, then `,text` for logfmt (`time=… level=info user=ana msg="order placed"`) or `,json` (the default), e.g. `SURAES_LOG=debug,text`. `setLevel(Level)`, `setText(Bool)`, `setTime(Bool)` (leave the time out) and `useStdout(Bool)` set them in the program. Lines go to standard error; to standard output they come in order with `print`.
- Time is UTC with milliseconds (RFC 3339). Strings are JSON-escaped; in logfmt a value is quoted when it is empty or has a space, `=`, `"` or a control character. NaN and the infinities are `null` in JSON and `NaN`, `+Inf`, `-Inf` in logfmt.
- `logger()` makes a `Logger`; its `str int float bool` give a new logger with one field more, written once (as JSON and logfmt) when it is added, so each event pays only for its own fields.
- Each thread keeps the buffer of its last line, and the text of the time up to the second: an event allocates nothing. On an M-series Mac, an event with a message and three fields (text, integer, float) written to `/dev/null` takes 447 ns, most of it the `write` itself (about 360 ns); Go's zerolog 1.35 takes 502 ns, zap 1.28 680 ns, `log/slog` 848 ns and Rust's `tracing` (JSON) 813 ns. An event whose level is off takes 1.6 ns (zerolog 3.8, zap 37, slog 8.8); Rust's `tracing` is faster here (0.2 ns), as its macros keep the answer at each call site.

## `std.http`

```suraes
import std.http

let r = http.get("https://example.com", headers: ["Accept": "text/html"])?
print(r.status, r.text()?)

fun handle(req: http.Request) -> http.Response {
    if req.path == "/ping" { return http.reply("pong") }
    http.reply("not found", status: 404)
}
http.serve("127.0.0.1:8080", handle)?
```

- Client: `get(url, headers: [:], timeout: 30.0)`, `post(url, body, headers: [:], timeout: 30.0)`, `request(method, url, body: "", headers: [:], timeout: 30.0)`, all `-> Result[Response, Error]`. Any status (including 404/500) is `ok(resp)`; `err` is only for network/protocol failures. Redirects are followed (at most 10).
- `Response { status: Int, headers: [String: String], body: [UInt8] }` with `text() fails -> String` and `isSuccess()`. Header names are always lowercase.
- Server: `serve(addr, handler, max_requests: 0)` calls `handler(Request) -> Response` for each request (`0` = unlimited). Port `0` picks a free port; the actual address is printed to stderr. `Request { method, path, query: [String: String], headers, body: [UInt8] }`; `query` is already decoded (`%21` → `!`).
- Streamed responses: in a handler, `req.startStream(status: 200, headers: [:]) -> Bool` sends the head of a response whose body comes in pieces (`Transfer-Encoding: chunked`, `Cache-Control: no-cache`), and `req.send(text) -> Bool` sends one piece at once; both return `false` when the client has gone away. The handler then returns any response (its body is ignored) and the stream ends. Server-sent events are `headers=["content-type": "text/event-stream"]` and pieces `"data: …\n\n"`; `suraes serve` streams model answers this way.
- `reply(body, status: 200, content_type: "text/plain; charset=utf-8") -> Response`.

## `std.httpclient`

```suraes
import std.httpclient as hc

let client = hc.Client()                    // one for the whole program: it keeps connections
let feed = client.get("https://api.example.com/feed")?
let photo = hc.multipartBody([hc.field("caption", "hi"), hc.filePart("photo", path, contentType: "image/jpeg")])
let up = client.send("POST", "https://api.example.com/upload", body: photo, onUpload: some({ sent, total -> show(sent, total) }))?
let call = hc.Call()                        // call.cancel() from another task stops it at once
let r = client.download("https://cdn.example.com/a.m4a", file, call: some(call), onProgress: some({ got, total -> show(got, total) }))?
```

- A `Client` keeps each connection after a request whose answer had a length (or chunks) and no `Connection: close`, and uses it again for the next request to the same scheme, host and port: at most `maxIdlePerHost` (4) a server, for `idleSeconds` (90). A kept connection the server closed meanwhile is noticed before use, or, when a request on it gets no answer at all, the request is made again once on a new one. `connectionsOpened()`, `idleCount()`, `closeIdle()`. The client is `Sync`: share one by every task.
- `send(method, target, body:, headers:, call:, toFile:, onUpload:, onDownload:, onData:) fails -> Response`, and `get`, `post`, `download(target, path, onProgress:)`. `Response { status, headers, body, url, reused, isCut }` with `text()` and `isSuccess()`; header names are lowercase.
- Bodies: bytes, text, JSON, a form (`formBody`), a file read piece by piece as it is sent (`fileBody`), or `multipart/form-data` (`multipartBody` of `field`, `filePart` and `dataPart`). The given `headers` replace the client's own `User-Agent`, `Accept`, `Accept-Encoding` and `Content-Type`.
- Answers: by length, in chunks (`Transfer-Encoding: chunked`, trailers skipped), or to the end of the connection; 1xx answers skipped; gzip bodies unpacked (`Accept-Encoding: gzip` is sent unless the body goes to a file). Redirects are followed as `std.http` follows them (`maxRedirects`, 10). With `toFile`, a 2xx body is written to the file as it comes (the program holds one piece at a time: a 50 MB download kept the whole process under 2.2 MB); another status comes back in `body`. With `onData`, a 2xx body is given to that function piece by piece as it comes (an event stream) and not kept.
- In a WebAssembly program both this and `std.http` ask the host to make the request (a page does it with `fetch`; the host functions are in `docs/web-host.md`): the browser follows redirects, a server must allow the page to read its answers (CORS), and cookies go to another site only with `credentials: true` on the `Client`.
- For a server that opens addresses people send: `Client(allows: some({ server, address -> server.startsWith("https://") && hc.isPublicAddress(address) }), maxBody: 524288)`. `allows` is asked before a new connection is used, redirects included, with the server as the URL has it (`https://example.com:443`) and the address the connection was made to; when it says no, nothing is sent. `isPublicAddress(address)` is false for this machine, private, link-local, shared, multicast and reserved networks, also when IPv6 wraps one of them. With `maxBody`, no more than that is kept and read (`Response.isCut` says there was more), and the body is neither asked for gzipped nor unpacked. The two do nothing in a browser.
- `Call`: `cancel()` from any task wakes the request out of the read or write it waits in; it returns `err` with the message `cancelled`.
- `Response.headers` has lowercase names and joins repeated headers with `, `. `headerLines` has each as it came, in order, and `values("set-cookie")` those of one name. `timing` says in seconds how long `connecting`, `securing` (TLS), `sending`, `waiting` and `receiving` took, and `total`.
- Errors start with the method and the URL, as `std.http`'s do. `https://` goes over `std.tls` with the system's roots, or `roots`; `verify: false` turns the checks off (tests only); `fingerprint` pins the server's certificate by its SHA-256 instead of the chain and name checks. `identity` is the client's own certificate, for servers that ask for one.

## `std.net`

```suraes
import std.net

fun serve(conn: net.Conn) {
    loop {
        let bytes = conn.read().unwrapOr([])
        if bytes.isEmpty { break }                // the client closed the connection
        if let err(_) = conn.write(bytes) { break }  // echo
    }
}

fun main() fails {
    let server = net.listen("127.0.0.1:7000")?
    scope {
        loop {
            let conn = server.accept() else { continue }
            spawn serve(conn)
        }
    }
    ok(())
}
```

- `listen(addr) fails -> Listener`: `addr` is `host:port`; port `0` picks a free port, and `listener.address` shows which. `listener.accept() fails -> Conn` waits for the next connection.
- `connect(addr, timeout: 30.0) fails -> Conn` opens a connection (any address the host name resolves to).
- Unix-domain sockets (on Windows 10 version 1803 and later too): an address that is a path, `/tmp/app.sock` (on Windows also `C:\tmp\app.sock` or `C:/tmp/app.sock`), or `unix:` and a path (relative ones too). `listen` makes the socket file (it must not exist yet), `listener.address` is `unix:` and its path, and `close` removes the file; `connect("/var/run/postgresql/.s.PGSQL.5432")` connects to one. The connections are the same `Conn`s.
- `conn.read(max: 65536) fails -> [UInt8]` waits for bytes: the bytes that arrived, or an empty list when the other side has closed. `conn.readInto(&buf, max: 65536) fails -> Int` adds the bytes to the end of `buf` instead (no list per read: the fastest way to fill a buffer) and returns how many arrived, 0 when the other side has closed. Without waiting: `conn.trySend(bytes, from: 0, to: -1) fails -> Int` sends what the connection takes now (0: none), `conn.tryReadInto(&buf) fails -> Int?` adds what has arrived (`nil`: nothing yet, 0: closed), and `conn.wait(read: true, write: false, seconds: -1.0) fails -> (Bool, Bool)` sleeps until one of them can go on; with them one thread can send and receive at once (a pipelined client, an event loop). `conn.write(bytes, from: 0, to: -1)` and `conn.writeText(text)` send everything before they return. Small writes leave at once (Nagle's algorithm is off).
- `conn.setTimeout(seconds)` limits how long each later `read` and `write` waits; past it they return `err(…)` with a message ending in `timed out`. `0` (the start) waits without limit. A client sets it so that a server that stops answering cannot block it forever.
- `conn.peerAddress() -> String`: the other side's address, `host:port` (`[host]:port` for IPv6, `unix:` and a path for a unix socket bound to one), or `""`: a unix socket's client (they rarely bind a path), or a connection already closed. It is asked of the system when called, so a server that does not want it pays nothing. A web server behind a proxy sees the proxy here; the client's own address then comes from a header the proxy adds.
- `conn.shutdown()` ends both directions: a task waiting in `read` on the connection wakes up with no bytes (a server stops its clients' tasks this way). `close()` closes the socket; a `Listener` or `Conn` is also closed when its last reference goes away.
- `text(bytes, from: 0, to: -1, cut: false) -> String?`: the bytes as text, or `nil` when they are not valid UTF-8. With `cut: true` they may end within a letter, as the first part of a file does: that letter is left out.
- `anyText(bytes, from: 0, to: -1) -> String`: the bytes as text whatever is in them, with `�` for what is not UTF-8: for the output of a program, or a file to look at.
- `textOr(bytes, from, to, &bad) -> String`: the same without an optional: `""`, with `bad` set to true, when the bytes are not UTF-8. A loop that reads many values (a protocol's replies) puts the string straight into its list or map this way, with no reference counting on the way: `out.append(net.textOr(buf, a, b, &bad))`.
- Reads and writes block only the task that makes them, so a server gives each connection its own task. `Listener` and `Conn` are `Sync`, so tasks may share them.
- **Datagrams:** `net.udp(addr, shared: false) fails -> Udp` receives on `addr` (`"0.0.0.0:53317"`; port `0` picks one, `sock.address` shows it). `sock.send(bytes, to: "host:port") fails` sends one, `sock.receive() fails -> Datagram` waits for the next (`bytes`, and `sender`, where an answer goes); `setTimeout` and `close` as for a `Conn`. `shared` lets several programs use one port. A datagram arrives whole or not at all.
- **Finding others on the network:** `sock.join("224.0.0.167") fails` receives what is sent to that multicast group, on every network the computer is on, and `sock.sendToAll(bytes, group: "224.0.0.167:53317") fails` sends to it on each of them. `net.addresses() -> [String]` lists the computer's own IPv4 addresses, without the loopback.
