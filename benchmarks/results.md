# Benchmark results

Machine: Apple M5, 16 GB RAM, macOS-26.6.2-arm64-arm-64bit-Mach-O. Median of 21 runs (105 for noop), wall-clock time including process startup. The runs are interleaved (each round runs every language once, in a shuffled order), so a slow moment of the machine affects all languages alike. Peak memory is the median of the runs' peak resident memory.

*suraes* is an executable from `suraes build` (compiler, backend, and runtime written in suraes, built without Rust). Overflow and index bounds checks stay enabled.

## noop

| Language | Time (ms) | × fastest | Peak memory (MB) |
|---|---:|---:|---:|
| C | 2.89 | 1.00× | 1.31 |
| suraes | 2.89 | 1.00× | 1.31 |
| Rust | 3.12 | 1.08× | 1.53 |
| C++ | 3.15 | 1.09× | 1.31 |
| Swift | 3.31 | 1.15× | 1.58 |
| Go | 3.47 | 1.20× | 3.92 |
| Python | 13.27 | 4.60× | 13.95 |
| JavaScript | 20.52 | 7.11× | 45.45 |
| PHP | 23.16 | 8.02× | 25.73 |
| Java | 27.61 | 9.56× | 56.53 |
| Kotlin | 46.34 | 16.05× | 60.08 |

All languages give the same answer: yes

## fib

| Language | Time (ms) | × fastest | Peak memory (MB) |
|---|---:|---:|---:|
| suraes | 56.53 | 1.00× | 1.31 |
| Rust | 59.09 | 1.05× | 1.53 |
| C | 61.49 | 1.09× | 1.31 |
| C++ | 62.57 | 1.11× | 1.33 |
| Java | 79.59 | 1.41× | 56.88 |
| Kotlin | 87.17 | 1.54× | 60.39 |
| Go | 91.69 | 1.62× | 3.92 |
| Swift | 92.37 | 1.63× | 1.59 |
| JavaScript | 200.26 | 3.54× | 49.69 |
| PHP | 1645.43 | 29.11× | 25.78 |
| Python | 2090.77 | 36.98× | 13.94 |

All languages give the same answer: yes

## mandel

| Language | Time (ms) | × fastest | Peak memory (MB) |
|---|---:|---:|---:|
| suraes | 59.13 | 1.00× | 1.31 |
| Go | 67.37 | 1.14× | 3.95 |
| Rust | 70.89 | 1.20× | 1.53 |
| C++ | 71.17 | 1.20× | 1.33 |
| Swift | 71.30 | 1.21× | 1.59 |
| C | 71.36 | 1.21× | 1.31 |
| JavaScript | 90.56 | 1.53× | 52.14 |
| Java | 96.98 | 1.64× | 57.38 |
| Kotlin | 103.21 | 1.75× | 60.55 |
| PHP | 1024.09 | 17.32× | 25.81 |
| Python | 2118.22 | 35.82× | 13.95 |

All languages give the same answer: yes

## hashmap

| Language | Time (ms) | × fastest | Peak memory (MB) |
|---|---:|---:|---:|
| suraes | 14.09 | 1.00× | 21.48 |
| C | 16.90 | 1.20× | 25.36 |
| C++ | 37.33 | 2.65× | 57.23 |
| Rust | 41.45 | 2.94× | 69.86 |
| Swift | 52.24 | 3.71× | 66.47 |
| Go | 61.45 | 4.36× | 46.56 |
| PHP | 64.14 | 4.55× | 66.75 |
| Java | 89.48 | 6.35× | 158.91 |
| Kotlin | 89.61 | 6.36× | 159.86 |
| JavaScript | 91.68 | 6.51× | 126.31 |
| Python | 202.44 | 14.37× | 155.11 |

All languages give the same answer: yes

## trees

| Language | Time (ms) | × fastest | Peak memory (MB) |
|---|---:|---:|---:|
| suraes | 25.78 | 1.00× | 7.34 |
| Java | 76.57 | 2.97× | 195.30 |
| Kotlin | 86.09 | 3.34× | 223.55 |
| JavaScript | 98.18 | 3.81× | 207.88 |
| Go | 99.43 | 3.86× | 22.95 |
| C | 158.50 | 6.15× | 9.38 |
| Rust | 177.86 | 6.90× | 9.61 |
| C++ | 189.23 | 7.34× | 9.39 |
| Swift | 268.18 | 10.40× | 17.70 |
| PHP | 1080.38 | 41.91× | 76.14 |
| Python | 1440.04 | 55.86× | 37.97 |

All languages give the same answer: yes

## Compilation & code size

Build time is the median of 5 builds after a warm-up build, so caches are warm for every language.

| Language | Version | Build time (s) | Lines of code |
|---|---|---:|---:|
| C | Apple clang version 21.0.0 (clang-2100.4.1.1) | 0.05 | 93 |
| C++ | Apple clang version 21.0.0 (clang-2100.4.1.1) | 0.32 | 60 |
| Rust | rustc 1.98.1 (48a229cea 2026-09-01) (Homebrew) | 0.18 | 73 |
| Go | go version go1.27.5 darwin/arm64 | 0.03 | 87 |
| Swift | Apple Swift version 6.4.2 (swiftlang-6.4.2.1.9 clang-2100.4.1.1) | 0.20 | 54 |
| Java | openjdk version "21.0.11" 2026-04-21 | 0.24 | 55 |
| Kotlin | kotlinc-jvm 2.5.0 (JRE 27.0.1.1) | 2.06 | 51 |
| JavaScript | v24.22.1 | – (interpreted/JIT) | 41 |
| PHP | PHP 8.5.12 (cli) (built: Oct 21 2026 15:02:38) (NTS clang 15.0.0) | – (interpreted/JIT) | 51 |
| Python | Python 3.15.3 | – (interpreted/JIT) | 50 |
| suraes | suraes (self-hosted) | 0.03 | 59 |
