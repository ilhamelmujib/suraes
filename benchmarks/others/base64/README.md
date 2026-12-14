# base64

- **Original:** `base64/test-nolib.c` from https://github.com/kostya/benchmarks (master
  at 83852b24, file last changed in 5bc68b37), C. `original.c` is that file, unchanged.
  It is the C program that uses no library (`test-aklomp.c` uses aklomp/base64).
- **License:** MIT, Copyright (c) 2014 'Konstantin Makarchev'
  (https://github.com/kostya/benchmarks/blob/master/LICENSE).
- **Input:** none; the sizes are fixed in the program (a 131,072-byte string, 8,192
  encodes and 8,192 decodes).
- **Build:** the C file includes `<libnotify.h>` from `common/libnotify` of the same
  repository; `run.sh` compiles `libnotify.c` with it.

## Where the port differs

- The output ends each line with the time of that phase, so only the rest of the output
  is compared.
- `clock()` (CPU time) is `time.now()` (wall time): std.time has no CPU clock. For this
  single-threaded program the two are close.
- `notify_with_pid()` and `notify("stop")` (a TCP message to the benchmark runner) are
  left out.
- `char` buffers (stack arrays) are `[UInt8]` lists; the pointers `str`, `out`, `ends`
  are indices. The buffers that C declares inside the timed loops (variable-length
  arrays on the stack, free to make) are made in the loops too, with `List.filled`, which
  allocates and zeroes 175 KB (encode) and 131 KB (decode) on every iteration.
- `decode_table` (`static char[256]`, -1 for invalid) is an `[Int]` list made by
  `initDecodeTable()` and passed to the functions that use it, as is the `chars` table.
  The `do … while (ch++ < 0xFF)` loop over a `uint8_t` is a `loop` with a `break`.
- The `next_char` macro is written out at each use.
- `(char)(a << 2 | b >> 4)` is `UInt8.wrap(…)`; `uint32_t` and `uint64_t` values are
  `Int`.
- `strncmp` is a comparison of list slices. `printf("%.4s")` is a small helper
  (`prefix`). Errors (`fprintf(stderr, …)` and `exit`) are `panic`, and the `format()`
  helper that builds the error message is not needed.
