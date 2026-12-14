# fannkuch-redux

- **Original:** `fannkuchredux/fannkuchredux.gcc` in the Benchmarks Game source archive
  (https://salsa.debian.org/benchmarksgame-team/benchmarksgame/-/raw/master/public/download/benchmarksgame-sourcecode.zip, commit b40635c4 of 2025-03-06), C, converted by Joseph Piché from the Java
  program by Oleg Mazurov and Isaac Gouy. `original.c` is that file, unchanged.
- **License:** Revised BSD license of the Computer Language Benchmarks Game (Copyright © 2004-2008 Brent Fulgham, 2005-2024 Isaac Gouy; https://salsa.debian.org/benchmarksgame-team/benchmarksgame/-/blob/master/LICENSE.md).
- **Input:** `11` (C: about 2 s; 12, the Benchmarks Game size, takes 24 s in C); `7`
  for the reference output.

## Where the port differs

- The variable-length arrays `perm[n]`, `perm1[n]`, `count[n]` are lists
  (`List.filled(n, 0)`).
- `while ( !((k = perm[0]) == 0) )` assigns in the condition; suraes has no assignment
  expressions, so the loop tests `perm[0] != 0` and the body starts with
  `let k = perm[0]`.
- `while (1)` is `loop`; `max()` is `Int.max`; `?:` is `if … else`.
- `int` is `Int` (64-bit).
