# 03 — Type System

Suraes is a **statically typed language with type inference**. Every expression has a type known at compile time, but type annotations are **required** only for:
- function parameters;
- the return type of `public` functions, and of block-bodied functions that return a value other than `()`;
- struct/class fields;
- places where inference cannot determine the type (for example, an empty list: `var xs: [Int] = []`).

## 3.1 Primitive types

| Type | Meaning | Notes |
|---|---|---|
| `Bool` | `true` / `false` | |
| `Int8 Int16 Int32 Int64` | Signed integers | |
| `UInt8 UInt16 UInt32 UInt64` | Unsigned integers | |
| `Int` | **= `Int64`** | Default for integer literals |
| `Float16 BFloat16 Float Float64` | IEEE-754 floating-point numbers | `BFloat16` for AI |
| `Double` | **= `Float64`** | Default for floating-point literals |
| `Char` | Unicode scalar value (32-bit) | |
| `String` | UTF-8 text, immutable, copy-on-write | |
| `()` | Unit (no value) | Default function return type |
| `Never` | Never completes | Type of `panic(…)`, `return`, `break`, and `loop` without `break` |

Older code spells these types in lowercase. The older names are now an error that names
the new one, and `suraes fmt --migrate` rewrites them:

| Name | Older name | Name | Older name |
|---|---|---|---|
| `Int` | `int` (`i64`) | `Int8` `Int16` `Int32` `Int64` | `i8` `i16` `i32` `i64` |
| `Double` | `float` (`f64`) | `UInt8` `UInt16` `UInt32` `UInt64` | `u8` `u16` `u32` `u64` |
| `Float` | `f32` | `Float16` `BFloat16` | `f16` `bf16` |
| `String` | `str` | `Bool` `Char` | `bool` `char` |

`Float` is 32-bit: every operation on `Float`s rounds to 32 bits, and one prints with its
own shortest digits (`print(Float(0.1))` is `0.1`; `Double(Float(0.1))` is
`0.10000000149011612`). `Double` is the default for floating-point literals. A
tensor type uses them too: `Float[B, 784]`, `Int64[?]`.

**There is no `null`.** A value that may be absent has type `T?` (§3.6).

### Integer arithmetic
- **Overflow → panic**, in both debug and release mode. This differs from Rust, which silently wraps in release mode. Overflow bugs cost more than the check, which is estimated at < 2%. To wrap deliberately: `a.wrappingAdd(b)`, `a.saturatingAdd(b)`.
- `Int / Int` → **`Int`**, rounded toward zero: `7 / 2 == 3`. This differs from Python. Because the type is always visible (editor hover, error messages), the result is not surprising. Floating-point division: `Double(7) / 2 == 3.5`.
- Division by zero → panic.
- `%` takes the sign of the dividend (truncated): `-7 % 3 == -1`. For mathematical modulo: `(-7).mod(3) == 2`.
- `UInt64` holds 0 to 18446744073709551615 (2^64 − 1): it compares, divides, shifts and checks overflow as unsigned. A literal above `Int.MAX` is a `UInt64`: `let mask = 0xFFFF_FFFF_FFFF_FFFF`.
- `a << n` and `a >> n` (arithmetic for signed types, logical for unsigned ones; `n` of any integer type) need `0 <= n < ` the type's width in bits (64 for `Int`, 8 for `Int8` and `UInt8`, …); another count panics. The bits shifted out are dropped, as in Rust, so a shift builds bit masks and hashes without overflow checks: `1 << 63 == Int.MIN`, `Int8(1) << 7 == -128`.

### Floating-point arithmetic
- Operations follow IEEE-754 with rounding to nearest. Division by zero gives `inf` or `nan`, not a panic.
- **`a * b + c` may be fused**, as in Go and in C compilers by default: on arm64 the compiler computes `a * b + c`, `c - a * b`, and `a * b - c` with one fused multiply-add, rounded once instead of twice. That is faster and at least as accurate, but the last bit of a result can differ from a target that does not fuse (x86-64 and WebAssembly). The tensor functions of `std.ai` never fuse, so a program with a `seed` computes the same tensors on every target. Operations on `Float`s are never fused.
- `sum()` of `Float`s adds them up as `Double`s and rounds once, at the end.

### Conversions
**There are no implicit numeric conversions between variables.** Conversions are always explicit and are written like a call to the type name:

```suraes
let n: Int32 = 42
let x = Float64(n) / 3      // OK
let y = n / 2.5             // ERROR: `Int32` and `Double` cannot be combined: Double(n) / 2.5
let b = UInt8(300)          // runtime panic: 300 does not fit in UInt8
let c = UInt8.wrap(300)     // 44
let d = Int32.tryFrom(big)  // Result[Int32, Error]
```

Each integer type has its limits as constants: `Int.MAX`, `Int.MIN`, `UInt8.MAX` (255), `Int32.MIN`.

## 3.2 Untyped literals and constants

Numeric literals **have no type yet** until they are used (as in Go):

```suraes
let a: Float = 1        // 1 becomes a Float
let x = randn(10)       // Float[10]
let y = 2 * x + 1       // 2 and 1 become Float → y: Float[10]
let n = 5               // no context: defaults to Int
let r = 0.1             // no context: defaults to Double
```

A `const` without an annotation is also untyped, so `const LR = 0.001` can be used as either `Float` or `Float64`.

If a literal does not fit in the target type, it is a compile error: `let b: UInt8 = 300` is rejected.

## 3.3 Built-in compound types

| Type | Short syntax | Example value | Notes |
|---|---|---|---|
| Tuple | `(Int, String)`, `(row: Int, loss: Double)` | `(1, "a")`, `(row: 3, loss: 0.2)` | Accessed as `t.0`, `t.1`, by the name of the part (`t.row`), or by destructuring; see below |
| List | `[T]` = `List[T]` | `[1, 2, 3]` | Dynamic, CoW, negative indices allowed (`xs[-1]`) |
| Map | `[K: V]` = `Map[K, V]` | `["a": 1]`, `[:]` (empty) | Preserves insertion order; the older `{K: V}` and `{"a": 1}` are the same |
| Set | `Set[T]` | `Set([1, 2])`; empty: `Set()`, or `[]` where a set is asked for | `insert contains remove addAll(list)`; new sets: `a.union(b)`, `a.intersection(b)`, `a.difference(b)`; `a.isSubset(b)`. Keeps insertion order |
| Range | `Range[Int]` | `0..<10`, `0..=9`, `5..`, `..3` | A value: `let r = 0..10`, printed as `0..10` |
| Lazy sequence | `Seq[T]` | `xs.lazy().map { it * 2 }` | Used where it is made; see below |
| Function | `(Int) -> Int` | `{ x -> x + 1 }` | |
| Tensor | `Float[B, 784]` | `zeros(32, 784)` | See [07](07-ai.md) |

A list of one value many times is `List.filled(64, 0)`. Arrays of a fixed size (`[T; N]`) are read by the parser, but there are none yet.

- **A list keeps its numbers in the size of their type:** an element of `[UInt8]`, `[Int8]` and `[Bool]` takes 1 byte, of `[Int16]` and `[UInt16]` 2, of `[Int32]`, `[UInt32]` and `[Float]` 4, and of `[Int]`, `[UInt64]` and `[Double]` 8. For millions of numbers the narrow type is the smaller and often the faster one; a single variable takes a register whatever its type.
- **An out-of-bounds index → panic.** The safe version is `xs.get(i)` → `T?`.
- **Slicing** `xs[a:b]`, `xs[:k]`, `xs[::2]` → a new list (sharing the buffer through CoW, so it is cheap).
- **The parts of a tuple can have names:** `fun best() -> (row: Int, loss: Double)`, read as `best().row`. All parts have one, or none. The names are labels: a tuple without names fits a type with them and the other way round, also inside a list or map (`let rows: [(row: Int, loss: Double)] = ids.zip(losses)`), and `==`, order, map keys and JSON (an array) do not look at them. Two tuples whose names differ, or stand in another order, do not fit. `let (r, l) = t` goes by position. `print` shows the names where the type of the value has them; a generic function (`fun show[T](x: T)`) does not know them. For a value with methods, defaults or a JSON object of its own, declare a struct.
- **Keys of maps and elements of sets** are integers, `String`, `Char`, `Bool`, and structs, tuples and enums made of these: `[Kind: Int]`, `Set[(Int, Int)]`, `rows.groupBy { it.kind }`. Two keys are the same when they are equal in all their parts; for an enum, the case and its values.
- **Iterating** a `Map` yields `(K, V)` tuples.
- **A value for a key that is not there:** `m[k, or: d]`. Changed in place, `d` goes into the map first:
  `by[day, or: []].append(note)`, `count[word, or: 0] += 1`, `f(&m[k, or: []])`. Read, it is `m.get(k) ?? d` and
  leaves the map as it is. `k` is worked out once, `d` only when it is needed. The values cannot be class
  objects, and `m[k, or: d] = x` is an error, since it reads nothing.
- **A range** holds `Int`s. `0..<10` excludes the end and `0..=10` includes it. `5..` goes up to the largest `Int`, and `..<3` starts at 0. Besides `count` and `contains(x)`, a range has the methods of a list of its values (`(1..=4).sum()`, `(0..<5).map { it * it }`). A line that ends with `..` continues on the next line (01 §1.2), so an open range at the end of a line is written `(5..)`.
- **A lazy sequence** `Seq[T]` comes from `.lazy()` on a list, set, map (of `(K, V)`) or range. Its steps (`map`, `filter`, `take`, `skip`, `takeWhile`, `skipWhile`, `enumerate`, `zip`) run one element at a time, without lists in between. It is fused into one loop when compiled. The chain ends in the same expression with a terminal (`toList()`, `forEach`, `sum()`, `count()`, `first()`, `find`, `any`, `all`, `reduce`, `fold`, `min()`, `max()`) or is the iterable of a `for`. A `Seq` cannot be stored, returned or passed on (E0318). `find`, `first`, `any`, `all`, `take` and `takeWhile` stop early, so `(1..).lazy()` is a valid source.

## 3.4 Structs (value types)

```suraes
struct Vec2 {
    x: Double
    y: Double = 0.0                      // default value

    static fun zero() -> Vec2 = Vec2(0.0, 0.0)
    fun length() -> Double = (self.x ** 2 + self.y ** 2).sqrt()
    mutating fun scale(k: Double) {      // may modify self
        self.x *= k
        self.y *= k
    }
}

let a = Vec2(1.0, 2.0)                   // positional
let b = Vec2(x: 1.0)                      // named; y uses its default
var c = a                                // a COPY: modifying c does not modify a
c.scale(2.0)                             // a mutating fun requires a var variable
```

- The automatic constructor `Type(field1, field2, …)` follows field order. Named arguments may be used. Fields with defaults may be omitted.
- **A copy with some fields changed**: `p.with(x: 3, y: 4)` gives a new value with the named fields set and the others copied from `p` (Kotlin's `copy`, Rust's `P { x: 3, ..p }`); `p` is not changed. In a method of the struct it is `with(x: 3)`, like the other methods. It works for `let` fields too, and wherever the automatic constructor may be called. A struct that declares its own `with` method keeps it.
- Inside a method, the type's fields and methods can be used by name: `x` means `self.x` and `scaled(2.0)` means `self.scaled(2.0)`. A local variable or parameter with the same name hides the member; write `self.x` to reach it (`fun withX(x: Double) -> Vec2 = Vec2(x, self.y)`). Members added by `extension` blocks count too.
- `self` is read-only in a regular `fun` and mutable in a `mutating fun`.
- Fields can be modified through a `var` variable. Through a `let`, all fields are read-only.
- A field declared with `let` (`let id: Int`) is set when the value is made and never changes afterwards, in a struct or a class. A class whose fields are all `let` (or locks and atomics) can be shared by tasks (`Sync`, [05 §B.3](05-errors-concurrency.md)).
- **A computed property** is a value derived from the fields, read like a field (without `()`). Structs, classes, enums, protocols, and `extension` blocks may declare them; a protocol lists them without a body (`var area: Double`). It is compiled as a method call, so it costs the same.

```suraes
struct Rect {
    w: Double
    h: Double

    var area: Double {
        self.w * self.h
    }
}

print(Rect(w: 2.0, h: 3.0).area)           // 6.0
```

  A computed property cannot be assigned, and calling it with `()` is an error. Use one
  for a cheap value that cannot fail and changes nothing; anything that does real work,
  can fail, or takes arguments stays a method.

  `static var` declares a property of the type itself, read as `Theme.light`
  (`static var light: Theme { Theme(dark: false) }`); its body runs on each read.
  `static let light = Theme(dark: false)` in a type or an `extension` is short for that, for a value:
  it is made where it is read, so it cannot be a class (one shared object is a
  [`static let` outside of a type](05-errors-concurrency.md#b6-shared-state-at-the-top-level-static-let)).
  Its type is written unless the value says it (`Theme(…)`, a text, a number).
- **`@default`** before a case of an enum, one without fields, makes it the one that a field of that type starts with
  when it is given no value:
  ```suraes
  enum Load[T, E] {
      @default
      idle
      ready(T)
      failed(E)
  }
  struct AdListState { public ads: Load[[Ad], AppError] }   // AdListState().ads is .idle
  ```
- Where a type is asked for, `.name` is its static member, as it is the case of an enum:
  `Text("$9", .price)` for `TextStyle.price`, `.sized(3)` for `TextStyle.sized(3)`. A case goes first.
  ```suraes
  extension TextStyle {
      static let price = TextStyle(size: 20, bold: true)
  }
  ```
  Methods and properties may follow: `color: .accent.opacity(0.5)` is `Color.accent.opacity(0.5)`.
- **A stored field meets a protocol's property.** For `protocol Named { var name: String }`,
  `struct User: Named { name: String }` is enough: the field serves generic code and
  `any Named`, as a computed property would. A field or method whose type differs from
  the protocol's is an error (`` `User.name` has type `Int`, but protocol `Named` declares `String` ``).

## 3.5 Enums (sum types / ADTs)

```suraes
enum Shape {
    circle(radius: Double)
    rect(w: Double, h: Double)
    empty

    fun area() -> Double = when self {
        .circle(r) -> 3.14159 * r * r
        .rect(w, h) -> w * h
        .empty -> 0.0
    }
}
```

- Construction: `Shape.circle(1.0)`, or `.circle(1.0)` when the expected type is already known.
- A case may be named by a keyword (`enum Token { if, for, ident(String) }`); it is used after a dot like any other case: `.if`, `Token.for`.
- `when` must be **exhaustive**. If a variant is missing, compilation fails with a list of the unhandled variants.
- `when` without a value picks the first arm whose condition is true, like an `if`/`else if` chain. Used as a value, it needs an `else` arm:

```suraes
fun classify(n: Int) -> String = when {
    n < 0 -> "negative"
    n == 0 -> "zero"
    else -> "positive"
}
```

- **A pattern for a struct or an object** names its type: `Point(0, y)` by place, `Point(x: 0, ..)` by name, where `..` stands
  for the fields that are not written. `let Point(x, y) = p` takes one apart.
- **List patterns** ask for the length and the elements at once. `..rest` is the part in between, a list of its own, and
  `..` leaves it out; there is one of them at most. The lengths count for exhaustiveness: `[]`, `[a]` and `[a, ..]` cover
  every list. They also work in `if let` and `let … else`:

```suraes
fun pageOf(path: [String]) -> Page? = when path {
    [] -> .home
    ["chat", id] if isName(id) -> .chat(id)
    ["files", ..names] -> .folder(names)
    else -> nil
}

let [word, ..args] = line.split(" ") else { return }
```

- An arm's body is an expression or a block. An assignment fits on the arm's line too,
  and is the block `{ … }` around it (so the arm's value is `()`):

```suraes
when op {
    .add -> total += 1
    .reset -> total = 0
    else -> log.append("skipped {op}")
}
```

- **Raw values.** An enum with the raw type `Int` or `String` gives each case a value,
  written with `=` or left to the default (the previous number plus one, starting at 0;
  the case's name for `String`). `e.rawValue` reads it and `E.fromRaw(v)` finds the case,
  or `nil`. Cases with fields and generic enums cannot have raw values, and two cases
  with the same value are an error. `CaseIterable` (an enum without fields) adds
  `E.allCases`, every case in the order written. Both are for pickers, JSON, and
  database columns:

```suraes
enum Status: Int {
    ok = 200
    created              // 201
    notFound = 404
}

enum Size: String + CaseIterable {
    small                // "small"
    large = "L"
}

print(Status.notFound.rawValue)          // 404
print(Status.fromRaw(201))               // some(created)
print(Size.allCases)                     // [small, large]
```

- **Recursive enums can be written directly.** The compiler automatically stores them on the heap:

```suraes
enum Tree {
    leaf
    node(left: Tree, right: Tree)
}
```

## 3.6 Optionals `T?`

`T?` is shorthand for `Option[T]`:

```suraes
enum Option[T] { some(T), nil }       // defined in the prelude
```

| Operation | Meaning |
|---|---|
| `let x: Int? = 5` | A `T` value is automatically wrapped as `some(5)` |
| `x ?? 0` | Take the value, or the default if `nil` |
| `user?.email` | Chaining: `nil` if `user` is `nil`, without working out the rest. What follows goes on with the value, so one `?.` is enough: `kind?.trim().lowercased()`. Optional results are flattened (`String??` → `String?`). `isSome`, `isNone`, `unwrap`, `expect`, `unwrapOr`, `okOr` and `orErr` after it ask the optional result itself: `user?.email.isSome()` |
| `x.andThen(f)` | `f` of the value, where `f` may be `nil` too: `env.var("PORT").andThen { it.parseInt().ok() }` is an `Int?`. With `map`, which is for an `f` that always has an answer, it would be an `Int??` |
| `if let u = x { … }` | Run the block if there is a value |
| `if let x { … }` | Short for `if let x = x { … }`: inside the block, `x` is the value |
| `if let u = x && u.isActive { … }` | Several conditions; each sees what those before it bound. Also `while`, and `ready && let u = x` |
| `if var u = x { … }` | The same with a variable of its own: changing `u` does not change `x`. Also `if var x { … }`, and `while` |
| `let u = x else { return … }` | Bind the value for the rest of the block, or leave |
| `x == nil`, `x != nil` | Whether there is a value, for a `T?` of any type (also functions and `any P`, which have no `==`) |
| `x?` | In a function returning `U?`: return `nil` early |
| `x.unwrap()` | Take the value or **panic** (the linter suggests alternatives) |
| `x.orErr(e)` | `T?` → `Result[T, E]` |

Asking `nil` of a value that never is `nil` is an error in a project's own files: `if let u = x`,
`let u = x else { … }`, `x == nil` and `x != nil` for an `x: String`. For an empty text or list, ask
`isEmpty`.

The arms of a `when` on a `T?` may ask for the `T` itself, next to `nil`; a name alone and `_` stand for the
optional as a whole, so the value is taken out with `some(x)`:

```suraes
fun label(way: Way?) -> String = when way {
    .left -> "left"                       // some(.left)
    .right(n) -> "right {n}"
    nil -> "nowhere"
}
```

Where a `T?` is asked for (an argument, a result, a field, an annotated variable), a `T` may be
given as it is, and an `if` without an `else` gives `nil` when its condition does not hold:
`Button("Send", onTap: if canSend { send })`. Its block must give a value.

Using a `T?` as a `T` without checking it is a **compile error**:

```suraes
let u = findUser(1)        // User?
print(u.name)              // ERROR: `u` has type User? and may be nil.
                           //        Use `if let`, `??`, `?.`, or `when`.
```

`let PAT = e else { … }` binds the names of `PAT` for the rest of the block when `e`
matches, and otherwise runs the `else` block, which must leave the scope: its type is
`Never`, so it ends in `return`, `break`, `continue`, or a call such as `panic`. Like
`if let`, a pattern that is not `some(…)`/`nil` matches the value inside an optional:

```suraes
fun nameOf(users: [User], id: Int) -> String {
    let user = find(users, id) else { return "unknown user" }
    user.name
}

let .rect(w, h) = shape else { return 0.0 }
```

An `else` block that can finish is a compile error. `let … else` takes no type
annotation; annotate the value instead.

Of a `Result` it takes the value of the `ok`, and `else { e -> … }` names the error:

```suraes
fun portOf(path: String) -> Int {
    let text = fs.readText(path) else { e ->
        print("{path}: {e.message()}")
        return 80
    }
    let port = text.trim().parseInt() else { return 80 }
    port
}
```

With a name for the error the pattern has to match every value (`x`, `(a, b)`). To pass the error
on as it is, `?` is shorter: `let text = fs.readText(path)?`.

## 3.7 Result

```suraes
enum Result[T, E = Error] { ok(T), err(E) }
```

See [05](05-errors-concurrency.md) for `?`, the `Error` protocol, and panics.

## 3.8 Classes (reference types)

```suraes
class Counter {
    n: Int = 0
    fun inc() { self.n += 1 }            // class: methods may modify fields without `mutating`
}

let a = Counter()
let b = a                                // b and a point to THE SAME object
b.inc()
print(a.n)                               // 1
```

- Managed by **reference counting** ([04 §4.7](04-memory.md#47-classes-and-reference-counting)): an object is freed when its last reference goes away, after its `drop()` if it implements `Drop` ([04 §4.9](04-memory.md#49-deterministic-destruction)). Reference cycles are broken with `weak` fields (for example, `parent: weak Node?`). **(planned after 0.1)** A cycle detector in debug mode will warn about reference cycles.
- Use `class` only when shared identity is genuinely needed: graphs, caches, UI objects, connections. **The default is `struct`.**
- `==` on a class calls the `Equatable` protocol if it is implemented. Object identity is checked with `a.isSame(b)`.
- To be shared between threads, a class must satisfy `Sync` (see [05](05-errors-concurrency.md)).

## 3.9 Protocols and generics

```suraes
protocol Describe {
    fun describe() -> String
    fun shout() -> String = describe().uppercased()      // default implementation
}

struct Dog: Describe {                              // implemented at the declaration
    name: String
    fun describe() -> String = "{name} the dog"
}

extension Int: Describe {                           // implemented for an existing type
    fun describe() -> String = "number {self}"
}

fun loudest[T: Describe](items: [T]) -> String = items.map { it.shout() }.join(", ")
fun show(items: [any Describe]) { for x in items { print(x.describe()) } }
```

- **Generics are monomorphized**: each combination of types is compiled separately, so generic code is as fast as non-generic code.
- **`any Protocol`** = dynamic dispatch through a vtable, for heterogeneous collections.
- Generic bounds are written `[T: Comparable + Hashable]` or `where T: Comparable`.
- **Type arguments at a call**: a type parameter that the arguments do not fix is written at the call, `parse[Config](text)`, `model.askAs[Plan](question)`, for functions and methods alike; default values and named arguments work as at any other call.
- **A protocol's static function** (`static fun make(n: Int) -> Self`) is called through a type parameter bounded by the protocol: `T.make(i)` inside `fun many[T: Make](k: Int) -> [T]`. Each instance calls the function of its own type, a built-in type's from its `extension Int: Make`. A library uses this to make values of the program's types, as `T.fromRecord(row)` does for `@derive(Record)`.
- **Generic protocols** take type parameters, as types do: `protocol Source[T] { fun pull() -> T? }`. A type implements one with its type arguments (`class Counter: Source[Int]`, `extension Words: Source[String]`, `struct Repeat[T]: Source[T]`). A bound or `any` names them too: `[S: Source[Int]]`, `any Source[String]`. A generic that the bound fixes is inferred from the argument, `E` in `fun collect[S: Source[E], E](s: S) -> [E]`, and may be left out of written type arguments: `build[Box](3)` for `fun build[M: Make[V], V](n: Int) -> [V]`. Default methods, super-protocols (`protocol Sized[T]: Source[T]`) and static functions work as for other protocols. A type implements a generic protocol with one set of type arguments.

```suraes
protocol Source[T] {
    fun pull() -> T?
    fun drainAll() -> [T] {                          // default method: `T` is the type argument
        var out: [T] = []
        while let some(x) = pull() { out.append(x) }
        out
    }
}

class Counter: Source[Int] {
    n: Int = 0
    fun pull() -> Int? = if n >= 3 { nil } else { n += 1; n }
}

fun collect[S: Source[E], E](s: S) -> [E] = s.drainAll()

print(collect(Counter()))                            // [1, 2, 3]
let s: any Source[Int] = Counter()
print(s.pull())                                      // some(1)
let w: any Source[String] = Counter()                // ERROR: `Counter` implements `Source[Int]`
```

- **`for` over any type**: a type that implements the built-in `protocol Iterator[T] { mutating fun next() -> T? }` can be the iterable of a `for`, which calls `next()` until it gives `nil`, as Kotlin's `Iterator`, Swift's `IteratorProtocol` and Rust's `Iterator` do. A type with a method `iterator()` whose result implements `Iterator` can be too (Kotlin's `operator fun iterator()`); the loop calls it once. The loop works on its own copy of a struct iterator. `par for` takes only lists and ranges.

```suraes
struct Countdown: Iterator[Int] {
    n: Int
    mutating fun next() -> Int? {
        if n == 0 { return nil }
        n -= 1
        n + 1
    }
}

for x in Countdown(n: 3) { print(x) }                // 3, 2, 1

struct Stack {
    items: [Int]
    fun iterator() -> Countdown = Countdown(n: items.count)
}
for i in Stack(items: [7, 8]) { print(i) }           // 2, 1
```

  `import std.iter` gives every such type the operators of a sequence: the lazy `map`,
  `filter`, `take`, `skip`, `takeWhile`, `enumerate`, `zip` and `chain`, and `toList`,
  `fold`, `forEach`, `count`, `first`, `last`, `find`, `any` and `all`, which run it. A
  program can add its own with `extension Iterator { … }`. `iter.generate` makes an
  iterator from a function that yields its values
  ([05 §B.7](05-errors-concurrency.md#b7-generators)).

- **`extension`** works on the program's own types, on `Int` and `Double` (all their widths), `Bool`, `Char`, and `String`, and on `List[T]`, `Map[K, V]`, and `Set[T]`.
- **A constrained extension** applies only to some instances of a generic type: `extension [Int] { … }` to lists of `Int`, `extension Stack[Int]` to stacks of `Int`, and `extension List[T] where T: Comparable { … }` to lists whose elements implement `Comparable` (inside, `T` has those bounds). Calling its methods on another instance is a compile error. Two constrained extensions of one type cannot share a method name, and a constrained extension cannot add a protocol.

```suraes
extension [Int] {
    var total: Int {
        var s = 0
        for x in self {
            s += x
        }
        s
    }
}

print([1, 2, 3].total)                             // 6
print(["a"].total)                                 // ERROR: `total` is only available on `[Int]`
```
- **Coherence rule**: `extension X: T` is allowed only in the module that defines `X` or `T` (preventing conflicts between packages).
- **`extension`** is another spelling of `extend`.
- **`self` and `Self` in a default method** (or in an extension of the protocol) are the
  type that implements it: the body is compiled for each such type, so it can call a
  `mutating` requirement in a `mutating` method, pass `self` to a generic function, and
  return `Self` or a type made of it (`Mapped[Self, T, U]`). A method with `Self` in its
  signature, or type parameters of its own, cannot be called through `any`.
- **An extension of a protocol** gives its methods and computed properties to every type that implements the protocol, including through `any`. Unlike a default method declared inside the protocol, a conforming type may not redefine them (that is a compile error), so `x.describe()` means the same for every `x`:

```suraes
extension Describe {
    fun twice() -> String = "{describe()} {describe()}"
}

print(Dog(name: "Rex").twice())                     // Rex the dog Rex the dog
```

### Automatically derived built-in protocols
For a struct/enum whose fields all satisfy the protocol, the following protocols are available **automatically**, without being written:
- `Equatable`, `Hashable`, `Debug`, `Display`
- `Copy`: bitwise copy; only for types without a heap buffer
- `Sendable`: may be moved to another thread
- `Params`: a structure containing tensors, for autodiff (see [07](07-ai.md))

Protocols that **must be requested explicitly** with `@derive(…)` (non-exhaustive; libraries may add more): `Comparable`, `Default`, `Json`, `Csv`, `Args`, `Record`. A type that satisfies `Error` gets its `Display` from `message()`, and one with a method `toString() -> String` from that; its `Debug` text, which lists use for their elements, stays the one with the fields.
- `Comparable` compares field by field, in declaration order; every field must be ordered. A type with an order of its own implements it instead: `struct Version: Comparable` with `fun compare(other: Version) -> Int`, below 0 when `self` comes first, 0 when they are equal, above 0 otherwise. `<`, `sorted`, `sortedBy`, `min` and `max` call it, also inside lists, tuples and generic code, and enums and classes can have one too. `==` still compares the fields. Tuples, options, and lists are ordered the same way.
- `Default` gives `T.default()`: each field's default value, or the default of its type (`0`, `""`, `false`, empty collections, `nil`).
- `Csv` gives `T.from_csv(text)` and `T.to_csv(rows)` ([08](08-stdlib.md#stdcsv)); `Args` gives `T.parse_args()`, `T.from_args(argv)`, and `T.usage()` ([06 §6.2](06-modules-tooling.md#62-entry-point)). Both work on structs without type parameters whose fields are numbers, `Bool`, `Char`, `String`, or optionals of them (and, for `Args`, one `[String]` field).
- `Record` gives `T.fromRecord(r)` ([08](08-stdlib.md#stdrecord)), which reads each field from a `record.RecordReader` (a database row, for one) by position and name; fields are numbers, `Bool`, `String`, or optionals of them.
Protocols that **must be implemented by hand**: `Error`, `Into` (how `?` converts an error, [05 §A.1](05-errors-concurrency.md#a1-result-and-the--operator)), `Drop`, and the operator protocols (`Add`, `Mul`, `MatMul`, `Index`, `Call`, …).

### Operators are protocols
`a + b` → `Add.add`, `a - b` → `Sub.sub`, `a * b` → `Mul.mul`, `a / b` → `Div.div`, `a % b` → `Rem.rem`, `-a` → `Neg.neg`, `a @ b` → `MatMul.matmul`, `a[i]` → `Index.index` (reading), `f(x)` on a non-function value → `Call.call`. This is how `nn.Linear` can be called like a function. `a += b` is `a = a + b`.

The other side and the result may be of another type (`fun mul(k: Double) -> Vec`). Generic code with a bound, `fun total[T: Add](items: [T], zero: T) -> T`, uses the operator between two values of `T` and gets a `T`, so a type fits there when its method does the same.

A struct without `add`, `sub`, `mul` or `div` that holds floating-point numbers or tensors is still a set of `Params`: `model - lr * gradient` works field by field ([07](07-ai.md)).

## 3.10 Functions and closures

- Functions are values: `let f: (Int) -> Int = square`.
- Closures: `{ x -> x * 2 }`, `{ a, b -> a + b }`, or `{ it * 2 }` (one parameter named `it`). Parameter types are inferred from context; if the context is insufficient, annotate them: `{ x: Int -> … }`. A closure has no return type annotation; use a named `fun` for that.
- **A `.case` finds its parameter.** An argument `.center` without a name goes to the next parameter by position when
  that takes it, and otherwise to the one parameter that does: `Text("Hi", .title, .center)` is
  `Text("Hi", style: .title, align: .center)`, and `Row(.center, gap: 8) [`. The type may be an enum with that case or have
  a static member of that name. When two could take it, the name is written (`align=.start`), as it is for numbers and texts.
- **A name in its place counts as a position.** In `f(folder: "a", paths)` with `fun f(folder: String, paths: [String])` the
  first argument is where it would be without its name, so the next one needs none. The same holds for a constructor and a case.
- **Lists after a call.** `f(gap: 8) [`, a line for each element, and `]` is the call with that list as the argument after those given by position: `f([…], gap: 8)`. When the next parameter by position takes no list, or is given by name, the list goes to the first one after it that takes one: `card("Today", gap: 8) [` with `fun card(title: String, gap: Int = 0, children: [Node])`. With no other arguments the brackets can go: `f [`. The `[` follows the `)` or the name and a space, and ends its line or has a space after it too: `f(gap: 8) [ a, b ]` on one line (`f(gap: 8)[0]`, without the spaces, is an index). In it, as in a block, each line that is an expression is an element, `let` and `var` name things for the lines after them, and a comma may end an element. A trailing lambda may follow the `]`. See [Elements that depend on something](#elements-that-depend-on-something).
- **A function, a method or a case by its name.** Where a function is asked for, its name is enough: `xs.map(chatOf)`,
  `ui.pickPhoto(self.takeCover)`, `store.follow(people, .personChanged)`. A method is named after a variable, a parameter, `self` or their
  fields (`w.desk.send`), and is the same as the closure that calls it, `{ x -> w.desk.send(x) }`, with the same rules for what it
  captures; its parameters with a default value keep that when the function has fewer. A case stands for the function that makes it from its values.
  Such an argument goes to the next parameter by position, as any value does.
- **Trailing lambdas.** A closure written in braces right after a call (on the same line) is its last argument; with no other arguments the parentheses can go. It goes to the next parameter by position, or to the last one when that takes a function and the next does not: `card.pressable(radius: 8) { open() }` with `radius: Int = 0, label: String = "", onTap: (() -> ())? = nil`. Parameters come before `->`; without parameters, a closure that uses `it` takes one parameter named `it` (an `it` only used in closures inside it does not count). A closure with an implicit `it` inside another one is an error (E0112): name one of the parameters. Its body is a block, so the last expression is its value.

```suraes
xs.map { it * 2 }
xs.filter { it % 2 == 0 }.map { x -> x * 10 }
xs.fold(0) { acc, x -> acc + x }
pairs.map { (n, s) -> "{s}{n}" }
```

  Use `it` only in short closures that are not nested in another closure, and inside an `if`, `while`, `for`, or `when` header put the call in parentheses: `if (xs.any { it > 3 }) { … }`.
- The rules for how closures capture variables are described in [04 §4.6](04-memory.md#46-closures).

### Elements that depend on something

In a list, an `if` without an `else` gives its elements or none, and a `for` those of every
turn. In their blocks each line that is an expression is an element, `let`, `var` and
assignments work as usual, and `continue` and `break` leave the loop. An `if` with an
`else`, or a `when`, whose branches each end in one value and hold no other is one element,
as anywhere; else each branch gives the elements on its lines (`{}` gives none).

```suraes
fun menu(isAdmin: Bool, names: [String]) -> [String] = [
    "Home",
    if isAdmin {
        "Users"
        "Settings"
    },
    for (i, n) in names.enumerate() { "{i + 1}. {n}" },
]
```

`..xs` gives all elements of the list `xs`, the way `[first, ..rest]` takes them apart in a
pattern: `[title, ..cards, footer]`. It is an element of its own, also on a line of such a block
or after the `->` of a `when`.

All elements have one type, which the place of the list gives or else its first element. A
fixed array and a map take no such elements.

## 3.11 Type inference

- **Local and bidirectional**: types flow from annotations/parameters into expressions, and from expressions into `let`.
- **No cross-function inference** for public signatures. A signature is a contract, so error messages stay local and compilation stays fast.
- A private expression-bodied function (`fun sq(x: Int) = x * x`) may omit its return type.

## 3.12 Type aliases

```suraes
typealias Image = Float[3, 224, 224]
typealias Batch[B: dim] = Float[B, 3, 224, 224]
```

An alias of a struct or enum without type arguments is that type wherever its name is written, also as a value: `Rec(x: 1)` makes one and `Kind.bad` names a case, in expressions and patterns. A package can so give a type of an internal module a public name (`public typealias Rec = wire.Rec`) that its users construct and match as `mypkg.Rec`.
