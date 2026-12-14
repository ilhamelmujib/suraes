# fasta

- **Original:** `fasta/fasta.gcc` in the Benchmarks Game source archive
  (https://salsa.debian.org/benchmarksgame-team/benchmarksgame/-/raw/master/public/download/benchmarksgame-sourcecode.zip, commit b40635c4 of 2025-03-06), C, by Paul Hsieh. `original.c` is that file,
  unchanged. Of the single-threaded C programs it is the base one; `fasta.gcc-8.gcc` is
  shorter but computes the random numbers in `float` and makes stdout line-buffered.
- **License:** Revised BSD license of the Computer Language Benchmarks Game (Copyright © 2004-2008 Brent Fulgham, 2005-2024 Isaac Gouy; https://salsa.debian.org/benchmarksgame-team/benchmarksgame/-/blob/master/LICENSE.md).
- **Input:** `25000000` (the Benchmarks Game size; 254 MB of output); `1000` for the
  reference output. The 25,000,000 and 5,000,000 outputs of the C program are the inputs
  of reverse-complement and k-nucleotide.

## Where the port differs

- `static long last` inside `gen_random`: a top-level `static var LAST`, which suraes
  lets only `unsafe` code change, so the update is in an `unsafe` block.
- The global arrays `iub[]` and `homosapiens[]` are lists local to `main`;
  `makeCumulative` takes them `inout`. `IUB_LEN` is `iub.count`.
- `char pick[LINE_LENGTH+1]` and `puts(pick)`: suraes has no mutable byte string, so
  `pick` is a `String` that grows by one character (`pick += c.toString()`) and is
  printed with `print`.
- `makeRepeatFasta` copies `s` into `ss` and writes a `'\0'` at `k + m` to print a
  piece of it; the port prints the substring `s[k:k + m]`, and `printf("%s", s+k)` is
  `io.write(s[k:])`.
- `for (; todo > 0; todo -= LINE_LENGTH)` is a `while` loop with the decrement at the end.
