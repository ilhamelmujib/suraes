# Benchmark results

Machine: Apple M5, 16 GB RAM, macOS-26.6.2-arm64-arm-64bit-Mach-O. Median of 21 runs (105 for noop), wall-clock time including process startup. The runs are interleaved (each round runs every language once), so a slow moment of the machine affects all languages alike.

*suraes* is an executable from `suraes build` (compiler, backend, and runtime written in suraes, built without Rust). Overflow and index bounds checks stay enabled.

## noop

| Language | Time (s) | × fastest | Peak memory (MB) |
|---|---:|---:|---:|
| C | 0.0027 | 1.0× | 1.3 |
| Rust | 0.0028 | 1.0× | 1.5 |
| C++ | 0.0029 | 1.1× | 1.3 |
| suraes | 0.0029 | 1.1× | 1.4 |
| Swift | 0.0030 | 1.1× | 1.6 |
| Go | 0.0032 | 1.2× | 4.1 |
| Python | 0.0137 | 5.1× | 13.9 |
| JavaScript | 0.0211 | 7.8× | 45.6 |
| PHP | 0.0259 | 9.6× | 25.8 |
| Java | 0.0275 | 10.2× | 56.6 |
| Kotlin | 0.0486 | 18.0× | 60.3 |

All languages give the same answer: yes

## fib

| Language | Time (s) | × fastest | Peak memory (MB) |
|---|---:|---:|---:|
| suraes | 0.0578 | 1.0× | 1.4 |
| Rust | 0.0586 | 1.0× | 1.5 |
| C | 0.0608 | 1.1× | 1.3 |
| C++ | 0.0620 | 1.1× | 1.3 |
| Java | 0.0794 | 1.4× | 57.0 |
| Kotlin | 0.0862 | 1.5× | 60.5 |
| Swift | 0.0908 | 1.6× | 1.6 |
| Go | 0.0920 | 1.6× | 4.0 |
| JavaScript | 0.1987 | 3.4× | 49.8 |
| PHP | 1.6558 | 28.6× | 25.9 |
| Python | 2.1050 | 36.4× | 13.9 |

All languages give the same answer: yes

## mandel

| Language | Time (s) | × fastest | Peak memory (MB) |
|---|---:|---:|---:|
| suraes | 0.0593 | 1.0× | 1.4 |
| Go | 0.0663 | 1.1× | 4.2 |
| Rust | 0.0700 | 1.2× | 1.5 |
| C++ | 0.0702 | 1.2× | 1.3 |
| Swift | 0.0702 | 1.2× | 1.6 |
| C | 0.0707 | 1.2× | 1.3 |
| JavaScript | 0.0899 | 1.5× | 52.3 |
| Java | 0.0956 | 1.6× | 57.4 |
| Kotlin | 0.1018 | 1.7× | 60.6 |
| PHP | 1.0351 | 17.5× | 25.9 |
| Python | 2.1238 | 35.8× | 13.9 |

All languages give the same answer: yes

## hashmap

| Language | Time (s) | × fastest | Peak memory (MB) |
|---|---:|---:|---:|
| suraes | 0.0141 | 1.0× | 21.5 |
| C | 0.0165 | 1.2× | 25.4 |
| C++ | 0.0358 | 2.5× | 57.2 |
| Rust | 0.0412 | 2.9× | 69.9 |
| Swift | 0.0518 | 3.7× | 66.5 |
| Go | 0.0601 | 4.3× | 48.1 |
| PHP | 0.0669 | 4.7× | 66.8 |
| Java | 0.0895 | 6.3× | 159.1 |
| Kotlin | 0.0911 | 6.5× | 160.0 |
| JavaScript | 0.0941 | 6.7× | 126.7 |
| Python | 0.2022 | 14.3× | 155.1 |

All languages give the same answer: yes

## trees

| Language | Time (s) | × fastest | Peak memory (MB) |
|---|---:|---:|---:|
| suraes | 0.0266 | 1.0× | 7.5 |
| Java | 0.0762 | 2.9× | 195.4 |
| Kotlin | 0.0857 | 3.2× | 223.7 |
| Go | 0.0992 | 3.7× | 23.6 |
| JavaScript | 0.0995 | 3.7× | 208.2 |
| C | 0.1528 | 5.7× | 9.4 |
| Rust | 0.1753 | 6.6× | 9.6 |
| C++ | 0.1850 | 7.0× | 9.4 |
| Swift | 0.2645 | 9.9× | 17.7 |
| PHP | 1.0807 | 40.6× | 76.2 |
| Python | 1.4473 | 54.4× | 37.9 |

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
| Kotlin | kotlinc-jvm 2.5.0 (JRE 27.0.1.1) | 1.98 | 51 |
| JavaScript | v24.22.1 | – (interpreted/JIT) | 41 |
| PHP | PHP 8.5.12 (cli) (built: Oct 21 2026 15:02:38) (NTS clang 15.0.0) | – (interpreted/JIT) | 51 |
| Python | Python 3.15.3 | – (interpreted/JIT) | 50 |
| suraes | suraes (self-hosted) | 0.03 | 59 |
