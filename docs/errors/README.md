# Error codes

Every error from the compiler has a code. `suraes check --json` prints it with each
error, `suraes explain` lists the codes, and `suraes explain E0301` names one. A code
keeps its meaning; new codes are added for new errors.

Each code ending in `00` is the general code of its group: an error of that group
that has no code of its own yet. The other codes have a page with a wrong and a
right example (the tests check that the wrong one reports the code and the right one
compiles).

## Syntax

| Code | Error |
|---|---|
| E0100 | syntax error (general) |
| [E0101](E0101.md) | unexpected token |
| [E0102](E0102.md) | old syntax |
| [E0103](E0103.md) | chained comparison |
| [E0104](E0104.md) | unclosed block |
| [E0105](E0105.md) | keyword used as a name |
| [E0106](E0106.md) | `let` without a value |
| [E0107](E0107.md) | `else` arm not last |
| [E0108](E0108.md) | declaration not allowed here |
| [E0109](E0109.md) | unterminated literal or comment |
| [E0110](E0110.md) | invalid literal |
| [E0111](E0111.md) | syntax of another language |
| [E0112](E0112.md) | nested `it` |

## Names and modules

| Code | Error |
|---|---|
| E0200 | name error (general) |
| [E0201](E0201.md) | unknown name |
| [E0202](E0202.md) | name defined twice |
| [E0203](E0203.md) | private name |
| [E0204](E0204.md) | name not imported |
| [E0205](E0205.md) | unknown module member |
| [E0206](E0206.md) | ambiguous name |
| [E0207](E0207.md) | module cannot be loaded |
| [E0208](E0208.md) | `self` outside a method |
| [E0209](E0209.md) | constant in a pattern |

## Types

| Code | Error |
|---|---|
| E0300 | type error (general) |
| [E0301](E0301.md) | mismatched types |
| [E0302](E0302.md) | unknown method |
| [E0303](E0303.md) | unknown field |
| [E0304](E0304.md) | protocol not implemented |
| [E0305](E0305.md) | wrong number of arguments |
| [E0306](E0306.md) | `when` does not cover every case |
| [E0307](E0307.md) | optional used directly |
| [E0308](E0308.md) | `?` outside a function that returns `Result` |
| [E0309](E0309.md) | unused `Result` |
| [E0310](E0310.md) | literal out of range |
| [E0311](E0311.md) | operator on incompatible types |
| [E0312](E0312.md) | `let … else` falls through |
| [E0313](E0313.md) | invalid format spec |
| [E0314](E0314.md) | invalid `extension` |
| [E0315](E0315.md) | invalid `static var` |
| [E0316](E0316.md) | `inout` argument without `&` |
| [E0317](E0317.md) | `let` pattern that does not match every value |
| [E0318](E0318.md) | lazy sequence not ended |

## Mutation and ownership

| Code | Error |
|---|---|
| E0400 | ownership error (general) |
| [E0401](E0401.md) | mutating an immutable value |
| [E0402](E0402.md) | overlapping `inout` access |
| [E0403](E0403.md) | closure cannot mutate or keep a borrowed value |
| [E0404](E0404.md) | class object escapes an `arena` |
| [E0405](E0405.md) | invalid `weak` field |
| [E0406](E0406.md) | stored reference |
| [E0407](E0407.md) | `Drop` on a value type |
| [E0408](E0408.md) | reference cycle |

## Tensors

| Code | Error |
|---|---|
| E0500 | tensor error (general) |
| [E0501](E0501.md) | mismatched shapes |
| [E0502](E0502.md) | mismatched dtypes |
| [E0503](E0503.md) | wrong rank or axis |
| [E0504](E0504.md) | unknown dimension |
| [E0505](E0505.md) | cannot differentiate |

## Concurrency

| Code | Error |
|---|---|
| E0600 | concurrency error (general) |
| [E0601](E0601.md) | data race |
| [E0602](E0602.md) | `spawn` outside `scope` |
| [E0603](E0603.md) | value is not `Sendable` |
| [E0604](E0604.md) | invalid `Atomic` |

## Derive

| Code | Error |
|---|---|
| E0700 | derive error (general) |
| [E0701](E0701.md) | cannot derive |

## Interop

| Code | Error |
|---|---|
| E0800 | interop error (general) |
| [E0801](E0801.md) | C header not found |
| [E0802](E0802.md) | C call outside `unsafe` |
| [E0803](E0803.md) | unsupported C function |
| [E0804](E0804.md) | Python conversion |
| [E0805](E0805.md) | unknown C function |

## Slow code

| Code | Error |
|---|---|
| E0900 | slow code (general) |
| [E0901](E0901.md) | linear search in a loop |
| [E0902](E0902.md) | moving every element in a loop |
| [E0903](E0903.md) | building a list in a loop condition |

## Unused code

| Code | Error |
|---|---|
| [E1001](E1001.md) | unused variable |
