# n-body

- **Original:** `nbody/nbody.gcc` in the Benchmarks Game source archive
  (https://salsa.debian.org/benchmarksgame-team/benchmarksgame/-/raw/master/public/download/benchmarksgame-sourcecode.zip, commit b40635c4 of 2025-03-06), C, contributed by Christoph Bauer.
  `original.c` is that file, unchanged.
- **License:** Revised BSD license of the Computer Language Benchmarks Game (Copyright © 2004-2008 Brent Fulgham, 2005-2024 Isaac Gouy; https://salsa.debian.org/benchmarksgame-team/benchmarksgame/-/blob/master/LICENSE.md).
- **Input:** `50000000` (the Benchmarks Game size); `1000` for the reference output.

## Where the port differs

- `struct planet *b = &bodies[i]` pointers: the port indexes the list,
  `bodies[i].vx -= …`; in `energy`, `let b = bodies[i]` is a copy, which is only read.
- The global array `bodies[NBODIES]` is a list local to `main`, passed with `inout`.
- `int` is `Int` (64-bit).
