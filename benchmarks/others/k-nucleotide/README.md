# k-nucleotide

- **Original:** `knucleotide/knucleotide.go-8.go` in the Benchmarks Game source archive
  (https://salsa.debian.org/benchmarksgame-team/benchmarksgame/-/raw/master/public/download/benchmarksgame-sourcecode.zip, commit b40635c4 of 2025-03-06), Go, a naive transliteration of bearophile's
  program, contributed by Isaac Gouy. `original.go` is that file, unchanged. The only C
  program, `knucleotide.gcc`, needs khash and OpenMP; this is the simplest single-threaded
  Go program.
- **License:** Revised BSD license of the Computer Language Benchmarks Game (Copyright © 2004-2008 Brent Fulgham, 2005-2024 Isaac Gouy; https://salsa.debian.org/benchmarksgame-team/benchmarksgame/-/blob/master/LICENSE.md).
- **Input:** the output of `fasta 5000000`, on stdin. The Benchmarks Game input,
  `fasta 25000000`, takes 11.3 s in Go on this machine. The reference output:
  `knucleotide-input.txt` (fasta 1000).
- **Build:** `go build` (Go 1.27.5).

## Where the port differs

- **Substrings (workaround).** Go's `seq[i : i + bases]` is an O(1) view. In suraes,
  `seq[i:i + bases]` on a `String` decodes the whole string into a table of character
  offsets (8 bytes per character) on every call, so the loop is quadratic: on the
  `fasta 2500000` output the line-by-line port ran for over 2 minutes without finishing
  one of its seven passes (the 1000 input works). Repro:
  `build/dev/others/repros/str-slice-quadratic.sur`. The port lists the characters of
  `seq` once per `baseCounts` call (`seq.chars()`) and builds each key from them, one
  character at a time (`substring`). This allocates a string per character and per key.
- `bufio.Scanner` lines: `io.readLine()`.
- `v, ok := counts[nucleo]` is `if let v = counts.get(nucleo)`; `counts[code]` of a
  missing key (0 in Go) is `get(code) ?? 0`.
- `sort.Slice` (not stable) is `sortBy { -it.count }` (stable). Go's map order is random,
  so either order of equal counts is valid; the inputs used have no equal counts.
- `fmt.Printf("%.3f")` is `{x:.3}`.
