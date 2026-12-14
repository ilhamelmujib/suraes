# brainfuck

- **Original:** `brainfuck/bf.c` from https://github.com/kostya/benchmarks (master at
  83852b24, file last changed in e1e4d6f3), C. `original.c` is that file, unchanged; the
  program it runs is `bench.b` from the same folder, copied unchanged.
- **License:** MIT, Copyright (c) 2014 'Konstantin Makarchev'
  (https://github.com/kostya/benchmarks/blob/master/LICENSE).
- **Input:** `bench.b`; the output is `ZYXWVUTSRQPONMLKJIHGFEDCBA` and a newline, and with
  `QUIET=1` it is `Output checksum: 23280`.
- **Build:** the C file includes `<libnotify.h>` from `common/libnotify` of the same
  repository; `run.sh` compiles `libnotify.c` with it.

## Where the port differs

- `notify_with_pid()` and `notify("stop")` send a message to the benchmark runner over TCP
  (127.0.0.1:9001); the port leaves them out. Without a runner the C calls fail at once.
- `struct op` with `enum op_type` and `union op_value`: an enum with data,
  `Op.inc(offset)`, `move(offset)`, `loop(list)`, `print`. `op_list` (a growable array)
  is `[Op]`; `op_new`, `op_list_push`, `op_list_get` and the `*_free` functions are the
  list's own `append`, indexing, and automatic freeing.
- `readfile()` (`open`, `fstat`, `read`) is `fs.readBytes`; the closing 0 is appended,
  so `parse` stops at it as in C.
- Pointer and by-value-with-pointer parameters (`struct tape tape` in `tape_inc`) are
  `inout`. `print()` is named `printerPrint` (`print` is suraes's output function).
- `tape_grow` (`realloc` and `memset`) appends `cap` zeros. `char tape_get()` truncates
  the `int` cell to a signed `char`: `Int8.wrap`.
- `putc` on an unbuffered stdout (`setbuf(stdout, NULL)`) is `io.write` of the character
  and `io.flush()`. A cell above 127 would be written as UTF-8 (2 bytes) instead of one
  byte; `bench.b` prints only ASCII.
- Errors (`fprintf(stderr, …)` and `exit(EXIT_FAILURE)`) are `panic`: suraes has no
  stderr output besides a panic, which also exits with a failure code.
- `int` cells and sums are `Int` (64-bit).
