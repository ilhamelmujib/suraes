# spectral-norm

- **Original:** `spectralnorm/spectralnorm.gcc-8.gcc` in the Benchmarks Game source
  archive (https://salsa.debian.org/benchmarksgame-team/benchmarksgame/-/raw/master/public/download/benchmarksgame-sourcecode.zip, commit b40635c4 of 2025-03-06), C, contributed by Sebastien Loisel.
  `original.c` is that file, unchanged. Of the C programs without SIMD intrinsics it is the one
  without OpenMP pragmas (`spectralnorm.gcc-3.gcc` has them).
- **License:** Revised BSD license of the Computer Language Benchmarks Game (Copyright © 2004-2008 Brent Fulgham, 2005-2024 Isaac Gouy; https://salsa.debian.org/benchmarksgame-team/benchmarksgame/-/blob/master/LICENSE.md).
- **Input:** `5500` (the Benchmarks Game size); `100` for the reference output.

## Where the port differs

- The variable-length arrays `double u[N], v[N]` (and `v[N]` in `eval_AtA_times_u`)
  are lists made with `List.filled(n, 0.0)`: allocated on the heap and zeroed.
- The output arrays are `inout` parameters.
- `int` is `Int` (64-bit); `(i+j)*(i+j+1)/2+i+1` is computed in `Int` and converted to
  `Double`, as C converts the `int` for the division.
