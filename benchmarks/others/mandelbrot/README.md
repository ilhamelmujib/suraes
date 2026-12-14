# mandelbrot

- **Original:** `mandelbrot/mandelbrot.gcc-8.gcc` in the Benchmarks Game source archive
  (https://salsa.debian.org/benchmarksgame-team/benchmarksgame/-/raw/master/public/download/benchmarksgame-sourcecode.zip, commit b40635c4 of 2025-03-06), C, contributed by Greg Buchholz.
  `original.c` is that file, unchanged. It is the only single-threaded C mandelbrot.
- **License:** Revised BSD license of the Computer Language Benchmarks Game (Copyright © 2004-2008 Brent Fulgham, 2005-2024 Isaac Gouy; https://salsa.debian.org/benchmarksgame-team/benchmarksgame/-/blob/master/LICENSE.md).
- **Input:** `12000`. The Benchmarks Game size, 16000, takes 6.5 s in C on this machine,
  more than the 0.5–5 s this set aims for. `200` for the reference output
  (`mandelbrot-output.pbm`).

## Where the port differs

- **Output.** suraes's stdout takes text (`print`, `io.write`), and a `String` is UTF-8,
  so a byte above 127 cannot be written through it. The header is written with
  `io.write`; the bitmap bytes, which C writes one by one with `putc`, are appended to a
  `[UInt8]` list and written once at the end with `fs.writeBytes("/dev/stdout", out)`.
  The whole bitmap (18 MB at 12000) is therefore held in memory, as 8 bytes per element
  (see the top-level README).
- `char byte_acc` is an `Int`; each shift is masked with `& 255`, which is what the
  conversion back to `char` does.
- The `for` loops over `double x, y` are `while` loops over `Double` values, as in C.
