# 04 — Memory Model

**Goal:** memory safety like Rust, but **without lifetime annotations and without "fighting the borrow checker"**. It should also be fast and memory-efficient, without a garbage collector that pauses the program.

The core idea comes from programming-language research on *mutable value semantics*:

> **Every variable owns its value. References cannot be stored.** Because no reference can "outlive" its owner, lifetimes never need to be written.

## 4.1 Value semantics

```suraes
var a = [1, 2, 3]
var b = a            // LOGICALLY: a copy
b.append(4)
print(a)             // [1, 2, 3]   ← a is unaffected
print(b)             // [1, 2, 3, 4]
```

All types except `class` behave like numbers: assignment and argument passing behave **as if they copy**. As a result there is no *spooky action at a distance*, that is, no object changing unexpectedly because it was modified through another variable.

## 4.2 Why it stays fast: copy-on-write and automatic moves

"As if copying" does not mean actually copying:

| Technique | How it works |
|---|---|
| **Copy-on-write (CoW)** | `String`, `List`, `Map`, `Set`, and **tensors** store their data in a reference-counted heap buffer. A copy only increments the refcount. The buffer is actually copied only when someone **modifies** a buffer that is shared. |
| **Move on last use** | If a variable is not used again after being passed, the compiler **moves** its value (no refcount, no copy). |
| **Parameter borrowing** | Regular parameters are **borrowed read-only**: they are not copied and do not touch the refcount. |
| **Refcount elision** | Atomic refcounts are used only for buffers that are actually shared between threads. |

The `perf` lint warns when the compiler is forced to make a real, large copy, for example when modifying a large tensor that is still shared.

## 4.3 Parameter conventions

| Convention | Declaration | Call | Meaning |
|---|---|---|---|
| **borrow** (default) | `fun f(x: T)` | `f(x)` | Read-only, no copy |
| **inout** | `fun f(inout x: T)` | `f(&x)` | May be modified; changes are visible to the caller |
| **take** | `fun f(take x: T)` | `f(x)` | The function owns `x`: it may modify or store it, and the caller is unaffected. On last use this is a move; otherwise a copy (cheap, CoW) |

```suraes
fun addBias(inout xs: [Double], b: Double) {
    for i in 0..<xs.count { xs[i] += b }
}

var data = [1.0, 2.0]
addBias(&data, 0.5)      // `&` is mandatory: the reader sees at once that `data` may change
```

- `inout` accepts only `var` variables (or fields/elements of a `var`).
- A `mutating fun` method implicitly receives `self` as `inout`.
- There is no "use after move": after a `take`, the old variable can still be used (the compiler copies). Programmers never see a "value moved" error.

## 4.4 The law of exclusivity

While a variable is being accessed as `inout`, **no other access** to the same variable is allowed:

```suraes
swap(&a, &a)                   // ERROR: `a` is accessed as inout twice at the same time
addBias(&xs, xs[0])            // OK: xs[0] is evaluated BEFORE the inout access begins
xs.extend(xs)                  // OK: the borrowed argument from xs is copied (CoW) because self is inout
```

In summary:
- **inout + inout** on the same variable → **error**.
- **inout + borrow** on the same variable → the borrowed argument is **copied** first. The copy is cheap thanks to CoW, and the program stays correct.

The check is **static** for local variables and structs, and **dynamic** (panic) for `class` fields, because class aliasing cannot be proven at compile time.

A field of a class object can also be reached through the object itself while it is being changed:

```suraes
fun addTwice(inout xs: [String], b: Box) { … b.items = [] … }
addTwice(&b.items, b)          // OK: `xs` is a copy of b.items, written back when the call ends
b.items.append(reset(b))       // OK: reset(b) runs first, then the append sees the new b.items
b.items[1] = reset(b)          // reset(b) runs first; index 1 is checked against the new b.items
```

- When another argument of the call can reach a class object on the path of an `inout` place, the callee changes a copy (cheap, thanks to CoW), and the place gets the result when the call ends. The copy is left out when nothing the callee may run names a field on that path (of a class object): `self.fill(&self.buf)` with a `fill` that never names `buf` changes `self.buf` itself, so a list it grows is not copied first.
- The arguments of a method that changes a collection inside a class (`append`, `insert`, …) are evaluated before the collection is read, as for a `mutating fun`.
- In an assignment `place = value` (also `place[i] = value` and `place += value`), the value is evaluated first; then the place is looked up and its index checked. The value goes into the collection the place holds *after* the right side ran, never into one it replaced: if that collection no longer has the index, the assignment panics ("index out of bounds") and nothing is written.
- `(a, b) = value` assigns the parts of a tuple to places that are there. The whole value is worked out before anything changes, so `(a, b) = (b, a)` swaps; then the places are assigned from left to right. `_` leaves a part out.

## 4.5 Second-class references (the heart of "no lifetimes")

Borrows (`x: T` and `inout x: T`) **live only for the duration of the function call**. A borrow cannot be:
- stored in a struct/class field;
- returned from a function;
- captured by an "escaping" closure (one that is stored or returned).

```suraes
struct View {
    data: &[Double]             // ERROR: Suraes has no storable reference types.
}                               //        Store a copy (cheap: CoW), an index, or use a class.
```

This is the price Suraes pays: some patterns that are easy to write in Rust/C++ (borrowing iterators, views into a struct) are replaced with **CoW copies, indices, or classes**. In return, the entire language has not a single lifetime annotation.

A parameter of function type (`onTap: () -> ()`) is the exception: it may be stored, returned or captured like any other value, and nothing says so in the declaration. The compiler sees which functions keep such a parameter, also through other functions it is passed to, and a lambda given to one of those copies what it captures (§4.6). `take` is allowed there and changes nothing.

A function type says which of its parameters are `inout`, so a closure can change what it is given:

```suraes
fun change(s: State, f: (inout Book) -> ()) {
    f(&s.book)
    s.save()
}

change(s) { inout book -> book.add(note) }
change(s, addNote)          // fun addNote(inout b: Book)
```

The rules are those of `inout` parameters (§4.4). A closure that only reads the value may leave `inout` out. What a closure reaches is not known where it is called, so a place in a class object (`&s.book`) is given as a copy (cheap: CoW) and written back when the closure returns.

## 4.6 Closures

| Kind of closure | Example | How variables are captured |
|---|---|---|
| **Non-escaping**: written directly as an argument, for a function that only calls it | `xs.map { it * k }` | Borrows `k` (no copy) |
| **Escaping**: stored (`let`, field, list), returned, or passed to a function that keeps it, or that is called through `any P`, a type parameter or a function value | `let f = { x -> x * k }` | **Copies** `k` when the closure is created (shares it if a closure changes `k`) |
| **`spawn` inside `scope`** | `scope { spawn work(data) }` | Borrows read-only (the scope guarantees the task finishes first) |

A closure value is shared, not copied: like a class object, it is reference counted. When its last reference goes away (the end of a variable's scope, an overwritten field or element, a list that held it freed), the copies it made of its captures are released. A `fun` declared in a block holds no count on itself, so a function that calls itself is still freed.

A closure may change an outer variable declared with a value (`var total = 0`). A lambda written directly as the argument of a built-in method (`xs.forEach { total += it }`) changes it in place. In every other case (a closure that is stored, returned, or passed to a function) the compiler keeps the variable in a shared, reference-counted cell: the function and all its closures see the same variable, also after the function has returned. A variable that no closure changes is still copied by escaping closures.

```suraes
fun counter() -> () -> Int {
    var n = 0
    {
        n += 1
        n
    }
}

fun main() {
    let next = counter()
    next()
    print(next())    // 2
}
```

A variable that a closure changes cannot be used inside `spawn` or `par for`, and neither can a closure that changes it (E0601): tasks could change it at the same time. For state shared between tasks, use a `Mutex` or an `Atomic` (05 §B.3). A variable declared without a value (`var x: Int`) cannot be changed by an escaping closure (E0403).

Function-typed parameters follow the same convention: `f: (Int) -> Int` is borrowed, so it may only be called or passed on as an argument. A function that needs to store or return it writes `take f: (Int) -> Int`, and a closure passed to such a parameter is considered escaping.

## 4.7 Classes and reference counting

- `class` is the only reference type. See [03 §3.8](03-types.md#38-classes-reference-types).
- Every object has a count of strong references. Copying a reference into a variable, field, element, or argument that keeps it adds one; when such a place goes away (the end of a variable's scope, a variable, field, or element overwritten, a list or struct that held it freed), the count goes down. At zero, `drop()` runs (if the class implements `Drop`), then the object's fields are released, and its memory is freed.
- Overwriting a field or element (`node.next = other`, `xs[i] = v`, `m[k] = v`) releases the old value, also when it is a list, map, or set. If the old value may still be borrowed by code that is running (it was passed as an argument, is the receiver of a method call, or is an operand waiting for a call to finish), it is released when that borrow ends.
- A value made by a call or a literal that nothing keeps (it is only lent as an argument or receiver, printed, interpolated, compared, matched, or discarded) is released right after its use: in `total(make(i))`, the list from `make` is freed when `total` returns, and in `if let some(x) = make(i).get(0) { … }`, when the `if` ends.
- Borrowing does not count: a borrowed parameter, a method's `self`, or a pattern variable reading an object that cannot go away in the meantime uses the reference as it is.
- `weak T?` fields (only in classes, only of optional class type) break cycles. A weak reference does not keep its object alive; once the object is freed, the field reads `nil`.
- The compiler reports the class declarations that make reference cycles (E0408): classes that refer to each other through fields that are not `weak` (`Dept.staff: [Emp]` and `Emp.dept: Dept?`), and a class that holds a collection of its own objects and also one of them (`children: [Node]` and `parent: Node?`). Trees, lists, and binary trees (fields that only point one way) are not reported. `@allow(cycle)` on a class turns the check off for the cycles through it, for objects that never refer back or that live in an `arena`.
- Counts are changed without locking while the program has a single thread, and under a lock once tasks have started. Only `Sync` objects can be shared between tasks.
- Objects created inside an `arena` are not counted; they live as long as the arena.
- Releases work the same once tasks have started: each thread keeps track of its own borrows. Inside an `arena`, an overwritten value is released at once unless it may still be borrowed; then it stays alive, because it may belong to the arena.

## 4.8 Arenas

```suraes
let total = arena {
    let tree = makeTree(18)           // 524,287 nodes, all allocated in the arena
    check(tree)                       // the Int value leaves the arena
}                                     // ← all arena memory is freed AT ONCE here
```

Rationale: our benchmark (`trees`) shows that per-object `malloc` allocation is 2× slower than the Java/JS GC, while the GC uses 20× the memory. Arenas give both: **bump-pointer allocation** (as fast as a GC) and **bulk freeing** (as frugal as C).

Rules:
1. All heap allocations inside an `arena` block (including in called functions) use the arena.
2. Values that **leave** the block (the block's result, or assignments to outer variables) are **deep-copied** to the regular heap. The `perf` lint warns when the copy is large.
3. `class` objects created in an arena **must not leave** the block, because object identity cannot be copied: returning one from the block is a compile error, and storing one in a place outside every arena (a field of an object from outside, a list from outside) panics.
4. Class objects created in an arena are not counted; they are freed with the arena. When the arena ends, `drop()` runs for those whose class implements `Drop`, newest first, and the objects from outside the arena that they refer to are released. Other arena values (lists, objects without `Drop`) do not release the outside objects they refer to; those stay alive.
5. Arenas may be nested. Inner arenas are freed first.

**(planned after 0.1)** We will evaluate whether the compiler can choose an arena **automatically** for allocation patterns proven not to escape (escape analysis), so that most programmers never need to write `arena`.

## 4.9 Deterministic destruction

```suraes
class TempFile: Drop {
    path: String
    fun drop() { let _ = fs.remove(self.path) }    // Result deliberately discarded
}
```

- `drop()` is called exactly once, when the last strong reference to the object goes away (variables at the end of a scope in reverse order of declaration). It runs before the object's fields are released. It must not store `self` anywhere: a `drop()` that leaves a reference to `self` behind panics when it returns, instead of freeing memory that is still referenced.
- Only classes implement `Drop`: a struct is a value that may be copied, so it has no last owner. Implementing `Drop` on a struct is a compile error.
- `defer { … }` runs code when the scope ends, whether normally, through `return` or `?`, or by panic.
- Files, sockets, and locks are closed automatically. There is no need for `with` (Python) or `try-finally` (Java).

**A leak is an error.** Every string, list, map, set, object, enum object, and closure a program makes must have been freed when `main` returns, whether it returns normally or with `err`. A program that still holds one prints ``error: memory leak: N block(s) of program values were not freed when `main` returned`` and exits with code 1, as it would for a failed assertion. This is part of the language, not an option: it holds for `suraes run`, for tests (each test is checked on its own), for built programs, and for the compiler, and it cannot be turned off. The usual cause in a correct-looking program is a reference cycle of class objects; break it with a `weak` reference. `SURAES_LEAKS=trace` lists the blocks that leaked, and the reference cycles among the class objects with the fields that form them (`` reference cycle: `Emp.dept` → `Dept`, `Dept.staff` → `Emp` ``; see [06 §6.4](06-modules-tooling.md#64-tests)). Not checked: values in an arena (freed with it), memory of C and Python code, and a program that ends with `process.exit` or a panic.

## 4.10 Unsafe

```suraes
unsafe fun rawSum(p: *Float, n: Int) -> Float {
    var s: Float = 0
    for i in 0..<n { s += p.offset(i).read() }
    s
}
```

- Raw pointers `*T`, pointer arithmetic, and calls to C functions are allowed only inside an `unsafe fun` or an `unsafe { }` block.
- `@extern`, `@kernel`, `@export`, and `@variadic` are allowed only on an `unsafe fun`, and a call to an `@extern` or `@kernel` function (or using one as a value) goes inside `unsafe`. Searching a package for `unsafe` therefore finds every C call and every exported symbol.
- The standard library uses `unsafe` internally but wraps it in safe APIs.
- Packages that use `unsafe` are flagged in the package registry so they are easy to audit.

## 4.11 Comparison

| | C/C++ | Rust | Swift | Java/JS/Python | **Suraes** |
|---|---|---|---|---|---|
| Memory safe | ✗ | ✓ | ✓ | ✓ | ✓ |
| No GC pauses | ✓ | ✓ | ✓ | ✗ | ✓ |
| No lifetime annotations | ✓ | ✗ | ✓ | ✓ | ✓ |
| No "value moved" errors | ✓ | ✗ | ✓ | ✓ | ✓ |
| No unexpected aliasing | ✗ | ✓ | partial (classes) | ✗ | ✓ (except classes) |
| Fast bulk allocation | manual | manual | ✗ (ARC) | ✓ (GC) | ✓ (arena) |
| Easy graph structures | ✓ (unsafe) | hard | ✓ | ✓ | ✓ (class) |
| A leak fails the program | ✗ (sanitizers, opt-in) | ✗ (`Rc` cycles, `mem::forget` are safe) | ✗ (cycles) | — (GC) | ✓ (always) |
