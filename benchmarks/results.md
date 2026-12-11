# Benchmark results

Machine: Apple M5, 16 GB RAM, macOS-26.6.2-arm64-arm-64bit-Mach-O. Median of 21 runs (105 for noop), wall-clock time including process startup. The runs are interleaved (each round runs every language once, in a shuffled order), so a slow moment of the machine affects all languages alike.

*suraes* is an executable from `suraes build` (compiler, backend, and runtime written in suraes, built without Rust). Overflow and index bounds checks stay enabled.

## noop

| Language | Time (ms) | × fastest | Peak memory (MB) |
|---|---:|---:|---:|
| suraes | 2.94 | 1.00× | 1.31 |
| C | 2.95 | 1.00× | 1.31 |
| Rust | 3.13 | 1.07× | 1.53 |
| C++ | 3.18 | 1.08× | 1.31 |
| Swift | 3.37 | 1.15× | 1.58 |
| Go | 3.52 | 1.20× | 4.09 |
| Python | 13.53 | 4.61× | 14.00 |
| JavaScript | 20.44 | 6.96× | 45.58 |
| PHP | 25.55 | 8.70× | 25.91 |
| Java | 27.83 | 9.48× | 56.64 |
| Kotlin | 46.58 | 15.86× | 60.34 |

All languages give the same answer: yes

## fib

| Language | Time (ms) | × fastest | Peak memory (MB) |
|---|---:|---:|---:|
| suraes | 57.64 | 1.00× | 1.31 |
| Rust | 59.50 | 1.03× | 1.53 |
| C | 61.57 | 1.07× | 1.31 |
| C++ | 63.08 | 1.09× | 1.33 |
| Java | 80.17 | 1.39× | 56.95 |
| Kotlin | 87.33 | 1.51× | 60.62 |
| Swift | 91.41 | 1.59× | 1.59 |
| Go | 92.49 | 1.60× | 4.06 |
| JavaScript | 198.62 | 3.45× | 49.77 |
| PHP | 1673.00 | 29.02× | 25.81 |
| Python | 2113.04 | 36.66× | 13.98 |

All languages give the same answer: yes

## mandel

| Language | Time (ms) | × fastest | Peak memory (MB) |
|---|---:|---:|---:|
| suraes | 59.24 | 1.00× | 1.31 |
| Go | 67.47 | 1.14× | 4.12 |
| Rust | 71.15 | 1.20× | 1.53 |
| C++ | 71.55 | 1.21× | 1.33 |
| C | 71.66 | 1.21× | 1.31 |
| Swift | 71.67 | 1.21× | 1.59 |
| JavaScript | 90.53 | 1.53× | 52.20 |
| Java | 97.31 | 1.64× | 57.42 |
| Kotlin | 103.62 | 1.75× | 60.59 |
| PHP | 1035.57 | 17.48× | 25.89 |
| Python | 2125.31 | 35.88× | 14.00 |

All languages give the same answer: yes

## hashmap

| Language | Time (ms) | × fastest | Peak memory (MB) |
|---|---:|---:|---:|
| suraes | 14.27 | 1.00× | 21.48 |
| C | 16.94 | 1.19× | 25.36 |
| C++ | 37.46 | 2.62× | 57.27 |
| Rust | 41.57 | 2.91× | 69.86 |
| Swift | 52.21 | 3.66× | 66.47 |
| Go | 62.53 | 4.38× | 50.33 |
| PHP | 65.70 | 4.60× | 66.84 |
| Kotlin | 89.32 | 6.26× | 160.19 |
| Java | 89.75 | 6.29× | 159.16 |
| JavaScript | 90.76 | 6.36× | 126.62 |
| Python | 202.92 | 14.22× | 155.14 |

All languages give the same answer: yes

## trees

| Language | Time (ms) | × fastest | Peak memory (MB) |
|---|---:|---:|---:|
| suraes | 26.41 | 1.00× | 7.34 |
| Java | 76.32 | 2.89× | 195.39 |
| Kotlin | 86.25 | 3.27× | 224.02 |
| JavaScript | 97.60 | 3.70× | 208.16 |
| Go | 100.10 | 3.79× | 23.69 |
| C | 162.36 | 6.15× | 9.38 |
| Rust | 177.69 | 6.73× | 9.61 |
| C++ | 195.70 | 7.41× | 9.39 |
| Swift | 267.15 | 10.12× | 17.72 |
| PHP | 1083.31 | 41.02× | 76.23 |
| Python | 1442.51 | 54.63× | 38.02 |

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
| Kotlin | kotlinc-jvm 2.5.0 (JRE 27.0.1.1) | 2.00 | 51 |
| JavaScript | v24.22.1 | – (interpreted/JIT) | 41 |
| PHP | PHP 8.5.12 (cli) (built: Oct 21 2026 15:02:38) (NTS clang 15.0.0) | – (interpreted/JIT) | 51 |
| Python | Python 3.15.3 | – (interpreted/JIT) | 50 |
| suraes | suraes (self-hosted) | 0.03 | 59 |
