# binary-trees

- **Original:** `binarytrees/binarytrees.gcc` in the Benchmarks Game source archive
  (https://salsa.debian.org/benchmarksgame-team/benchmarksgame/-/raw/master/public/download/benchmarksgame-sourcecode.zip, commit b40635c4 of 2025-03-06), C, contributed by Kevin Carson.
  `original.c` is that file, unchanged. It is the only single-threaded C binary-trees.
- **License:** Revised BSD license of the Computer Language Benchmarks Game (Copyright © 2004-2008 Brent Fulgham, 2005-2024 Isaac Gouy; https://salsa.debian.org/benchmarksgame-team/benchmarksgame/-/blob/master/LICENSE.md).
- **Input:** `20`. The Benchmarks Game size, 21, takes 8.5 s in C on this machine.
  `10` for the reference output.
- **Build:** the C file includes `<malloc.h>`, which macOS does not have; `run.sh` puts a
  `malloc.h` that includes `<stdlib.h>` on the include path.

## Where the port differs

- `treeNode*` with `malloc`: a `class TreeNode` with `left: TreeNode?` and
  `right: TreeNode?`. A class is a counted reference, so the port also counts references,
  which the C program does not.
- `DeleteTree()` and `free`: there is no explicit free in suraes. A tree is freed when its
  last reference goes away: `tempTree` at the end of each iteration, the stretch tree
  when `stretchTree` is set to `nil`.
- `ItemCheck` tests only `left` for NULL; the port binds `left` with `let … else` and
  takes `right` with `unwrap()`.
- `pow(2, …)` is `2.0 ** Double(…)`, converted to `Int`.
- `unsigned` and `long` are `Int`.
