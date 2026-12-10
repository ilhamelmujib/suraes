# Benchmark results

Machine: Apple M5, 16 GB RAM, macOS-26.6.2-arm64-arm-64bit-Mach-O. Median of 21 runs, wall-clock time including process startup. The runs are interleaved (each round runs every language once), so a slow moment of the machine affects all languages alike.

*suraes* is an executable from `suraes build` (compiler, backend, and runtime written in suraes, built without Rust). Overflow and index bounds checks stay enabled.

## noop

| Language | Time (s) | × fastest | Peak memory (MB) |
|---|---:|---:|---:|
| suraes | 0.0025 | 1.0× | 1.4 |
| C | 0.0027 | 1.1× | 1.3 |
| Rust | 0.0027 | 1.1× | 1.5 |
| C++ | 0.0030 | 1.2× | 1.3 |
| Swift | 0.0031 | 1.2× | 1.6 |
| Go | 0.0032 | 1.3× | 4.1 |
| Python | 0.0139 | 5.6× | 13.9 |
| JavaScript | 0.0211 | 8.4× | 45.6 |
| PHP | 0.0259 | 10.4× | 25.8 |
| Java | 0.0279 | 11.2× | 56.6 |
| Kotlin | 0.0488 | 19.5× | 60.2 |

All languages give the same answer: yes

## fib

| Language | Time (s) | × fastest | Peak memory (MB) |
|---|---:|---:|---:|
| suraes | 0.0548 | 1.0× | 1.4 |
| Rust | 0.0574 | 1.0× | 1.5 |
| C | 0.0601 | 1.1× | 1.3 |
| C++ | 0.0621 | 1.1× | 1.3 |
| Java | 0.0797 | 1.5× | 56.9 |
| Kotlin | 0.0863 | 1.6× | 60.5 |
| Swift | 0.0896 | 1.6× | 1.6 |
| Go | 0.0923 | 1.7× | 4.0 |
| JavaScript | 0.1993 | 3.6× | 49.8 |
| PHP | 1.6568 | 30.2× | 25.9 |
| Python | 2.1108 | 38.5× | 13.9 |

All languages give the same answer: yes

## mandel

| Language | Time (s) | × fastest | Peak memory (MB) |
|---|---:|---:|---:|
| suraes | 0.0568 | 1.0× | 1.4 |
| Go | 0.0659 | 1.2× | 4.1 |
| Rust | 0.0685 | 1.2× | 1.5 |
| C | 0.0688 | 1.2× | 1.3 |
| Swift | 0.0699 | 1.2× | 1.6 |
| C++ | 0.0700 | 1.2× | 1.3 |
| JavaScript | 0.0899 | 1.6× | 52.2 |
| Java | 0.0955 | 1.7× | 57.5 |
| Kotlin | 0.1015 | 1.8× | 60.6 |
| PHP | 1.0307 | 18.1× | 25.9 |
| Python | 2.1241 | 37.4× | 13.9 |

All languages give the same answer: yes

## hashmap

| Language | Time (s) | × fastest | Peak memory (MB) |
|---|---:|---:|---:|
| suraes | 0.0139 | 1.0× | 33.9 |
| C | 0.0160 | 1.2× | 25.4 |
| C++ | 0.0360 | 2.6× | 57.2 |
| Rust | 0.0405 | 2.9× | 69.9 |
| Swift | 0.0517 | 3.7× | 66.5 |
| Go | 0.0600 | 4.3× | 47.9 |
| PHP | 0.0663 | 4.8× | 66.9 |
| Java | 0.0888 | 6.4× | 159.1 |
| Kotlin | 0.0907 | 6.5× | 159.9 |
| JavaScript | 0.0950 | 6.8× | 126.7 |
| Python | 0.2010 | 14.5× | 155.1 |

All languages give the same answer: yes

## trees

| Language | Time (s) | × fastest | Peak memory (MB) |
|---|---:|---:|---:|
| suraes | 0.0432 | 1.0× | 12.5 |
| Java | 0.0752 | 1.7× | 195.3 |
| Kotlin | 0.0847 | 2.0× | 223.7 |
| JavaScript | 0.0987 | 2.3× | 208.1 |
| Go | 0.1003 | 2.3× | 23.5 |
| C | 0.1544 | 3.6× | 9.4 |
| Rust | 0.1736 | 4.0× | 9.6 |
| C++ | 0.1812 | 4.2× | 9.4 |
| Swift | 0.2597 | 6.0× | 17.7 |
| PHP | 1.0832 | 25.1× | 76.3 |
| Python | 1.4436 | 33.4× | 37.9 |

All languages give the same answer: yes

## Compilation & code size

Build time is the median of 5 builds after a warm-up build, so caches are warm for every language.

| Language | Version | Build time (s) | Lines of code |
|---|---|---:|---:|
| C | Apple clang version 21.0.0 (clang-2100.4.1.1) | 0.05 | 93 |
| C++ | Apple clang version 21.0.0 (clang-2100.4.1.1) | 0.33 | 60 |
| Rust | rustc 1.98.1 (48a229cea 2026-09-01) (Homebrew) | 0.18 | 73 |
| Go | go version go1.27.5 darwin/arm64 | 0.03 | 87 |
| Swift | Apple Swift version 6.4.2 (swiftlang-6.4.2.1.9 clang-2100.4.1.1) | 0.20 | 54 |
| Java | openjdk version "21.0.11" 2026-04-21 | 0.25 | 55 |
| Kotlin | kotlinc-jvm 2.5.0 (JRE 27.0.1.1) | 1.95 | 51 |
| JavaScript | v24.22.1 | – (interpreted/JIT) | 41 |
| PHP | PHP 8.5.12 (cli) (built: Oct 21 2026 15:02:38) (NTS clang 15.0.0) | – (interpreted/JIT) | 51 |
| Python | Python 3.15.3 | – (interpreted/JIT) | 50 |
| suraes | suraes (self-hosted) | 0.03 | 59 |
