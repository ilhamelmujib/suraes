# Benchmark results

Machine: Apple M5, 16 GB RAM, macOS-26.6.2-arm64-arm-64bit-Mach-O. Median of 21 runs (105 for noop), wall-clock time including process startup. The runs are interleaved (each round runs every language once), so a slow moment of the machine affects all languages alike.

*suraes* is an executable from `suraes build` (compiler, backend, and runtime written in suraes, built without Rust). Overflow and index bounds checks stay enabled.

## noop

| Language | Time (s) | × fastest | Peak memory (MB) |
|---|---:|---:|---:|
| C | 0.0027 | 1.0× | 1.3 |
| Rust | 0.0028 | 1.0× | 1.5 |
| C++ | 0.0029 | 1.1× | 1.3 |
| suraes | 0.0029 | 1.1× | 1.3 |
| Swift | 0.0030 | 1.1× | 1.6 |
| Go | 0.0032 | 1.2× | 4.0 |
| Python | 0.0138 | 5.1× | 13.9 |
| JavaScript | 0.0211 | 7.8× | 45.6 |
| PHP | 0.0259 | 9.6× | 25.8 |
| Java | 0.0276 | 10.2× | 56.6 |
| Kotlin | 0.0487 | 18.0× | 60.3 |

All languages give the same answer: yes

## fib

| Language | Time (s) | × fastest | Peak memory (MB) |
|---|---:|---:|---:|
| suraes | 0.0574 | 1.0× | 1.3 |
| Rust | 0.0586 | 1.0× | 1.5 |
| C | 0.0613 | 1.1× | 1.3 |
| C++ | 0.0619 | 1.1× | 1.3 |
| Java | 0.0791 | 1.4× | 56.9 |
| Kotlin | 0.0859 | 1.5× | 60.5 |
| Swift | 0.0903 | 1.6× | 1.6 |
| Go | 0.0908 | 1.6× | 4.1 |
| JavaScript | 0.2020 | 3.5× | 49.8 |
| PHP | 1.6464 | 28.7× | 25.8 |
| Python | 2.0925 | 36.5× | 13.9 |

All languages give the same answer: yes

## mandel

| Language | Time (s) | × fastest | Peak memory (MB) |
|---|---:|---:|---:|
| suraes | 0.0595 | 1.0× | 1.3 |
| Go | 0.0665 | 1.1× | 4.1 |
| Rust | 0.0703 | 1.2× | 1.5 |
| Swift | 0.0703 | 1.2× | 1.6 |
| C++ | 0.0705 | 1.2× | 1.3 |
| C | 0.0708 | 1.2× | 1.3 |
| JavaScript | 0.0900 | 1.5× | 52.2 |
| Java | 0.0960 | 1.6× | 57.4 |
| Kotlin | 0.1022 | 1.7× | 60.6 |
| PHP | 1.0344 | 17.4× | 25.9 |
| Python | 2.1222 | 35.7× | 13.9 |

All languages give the same answer: yes

## hashmap

| Language | Time (s) | × fastest | Peak memory (MB) |
|---|---:|---:|---:|
| suraes | 0.0143 | 1.0× | 21.5 |
| C | 0.0164 | 1.1× | 25.4 |
| C++ | 0.0358 | 2.5× | 57.2 |
| Rust | 0.0411 | 2.9× | 69.9 |
| Swift | 0.0516 | 3.6× | 66.5 |
| Go | 0.0602 | 4.2× | 49.0 |
| PHP | 0.0669 | 4.7× | 66.9 |
| Java | 0.0896 | 6.3× | 159.1 |
| Kotlin | 0.0912 | 6.4× | 159.9 |
| JavaScript | 0.0956 | 6.7× | 126.7 |
| Python | 0.2015 | 14.1× | 155.1 |

All languages give the same answer: yes

## trees

| Language | Time (s) | × fastest | Peak memory (MB) |
|---|---:|---:|---:|
| suraes | 0.0263 | 1.0× | 7.3 |
| Java | 0.0763 | 2.9× | 195.3 |
| Kotlin | 0.0857 | 3.3× | 223.7 |
| JavaScript | 0.0994 | 3.8× | 208.1 |
| Go | 0.0999 | 3.8× | 24.0 |
| C | 0.1560 | 5.9× | 9.4 |
| Rust | 0.1752 | 6.7× | 9.6 |
| C++ | 0.1857 | 7.1× | 9.4 |
| Swift | 0.2665 | 10.1× | 17.7 |
| PHP | 1.0836 | 41.2× | 76.2 |
| Python | 1.4424 | 54.8× | 37.9 |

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
| Kotlin | kotlinc-jvm 2.5.0 (JRE 27.0.1.1) | 1.97 | 51 |
| JavaScript | v24.22.1 | – (interpreted/JIT) | 41 |
| PHP | PHP 8.5.12 (cli) (built: Oct 21 2026 15:02:38) (NTS clang 15.0.0) | – (interpreted/JIT) | 51 |
| Python | Python 3.15.3 | – (interpreted/JIT) | 50 |
| suraes | suraes (self-hosted) | 0.03 | 59 |
