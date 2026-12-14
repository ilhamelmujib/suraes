# reverse-complement

- **Original:** `revcomp/revcomp.gcc-5.gcc` in the Benchmarks Game source archive
  (https://salsa.debian.org/benchmarksgame-team/benchmarksgame/-/raw/master/public/download/benchmarksgame-sourcecode.zip, commit b40635c4 of 2025-03-06), C, contributed by Mr Ledrug, modified by Attila
  Balazs. `original.c` is that file, unchanged. Of the two single-threaded C programs it
  is the one without pointer-resizing arithmetic (`revcomp.gcc-4.gcc` keeps three
  pointers into a buffer it reallocates).
- **License:** Revised BSD license of the Computer Language Benchmarks Game (Copyright © 2004-2008 Brent Fulgham, 2005-2024 Isaac Gouy; https://salsa.debian.org/benchmarksgame-team/benchmarksgame/-/blob/master/LICENSE.md).
- **Input:** the output of `fasta 25000000` (254 MB; the Benchmarks Game input), on
  stdin. The C program takes about 0.3 s on it, below the 0.5 s this set aims for; a
  larger input would need about 8 bytes of memory per input byte in the port (see below).
  The reference output: `revcomp-input.txt` (fasta 1000).

## Where the port differs

- `buf` is a `[UInt8]` list and the pointers `from`, `to`, `m` are indices into it.
- **Input.** The `read()` loop into a buffer that grows by doubling, then by 1 MB, is
  `fs.readBytes("/dev/stdin")`, which reads all of stdin. std.io has only text reads
  (`readLine`, `read(n)` of exactly n bytes).
- `buf[end] = '>'` writes into the 256 spare bytes of the C buffer; the port appends
  the byte.
- `memmove(m + 1, m, off)` is a loop that copies from the last byte down
  (`memmoveUp`); suraes lists have no overlapping copy.
- **Output.** `write(1, buf, end)` is `fs.writeBytes("/dev/stdout", buf[0:end])`: stdout
  takes text, and the slice is a copy.
- `tbl[toupper(s[0])]`: `Char.uppercased()` and `lowercased()`.
- **Memory.** A `[UInt8]` list stores each byte in an 8-byte word, so the 254 MB input
  becomes a 2 GB list, and `fs.readBytes` also holds the bytes once more while it builds
  the list (repro: `build/dev/others/repros/uint8-list-8-bytes.sur`).
