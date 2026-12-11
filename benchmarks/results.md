# Benchmark results

Machine: Apple M5, 16 GB RAM, macOS-26.6.2-arm64-arm-64bit-Mach-O. Median of 21 runs (105 for noop), wall-clock time including process startup. The runs are interleaved (each round runs every language once, in a shuffled order), so a slow moment of the machine affects all languages alike. Peak memory is the median of the runs' peak resident memory.

*suraes* is an executable from `suraes build` (compiler, backend, and runtime written in suraes, built without Rust). Overflow and index bounds checks stay enabled.

## noop

| Language | Time (ms) | × fastest | Peak memory (MB) |
|---|---:|---:|---:|
| suraes | 2.88 | 1.00× | 1.34 |
| C | 2.96 | 1.03× | 1.31 |
| Rust | 3.06 | 1.06× | 1.55 |
| C++ | 3.19 | 1.11× | 1.33 |
| Go | 3.43 | 1.19× | 3.92 |
| Swift | 3.83 | 1.33× | 5.53 |
| Python | 14.52 | 5.03× | 14.89 |
| JavaScript | 20.64 | 7.16× | 45.47 |
| PHP | 23.42 | 8.12× | 25.81 |
| Java | 28.09 | 9.75× | 56.59 |
| Kotlin | 47.39 | 16.44× | 60.28 |

All languages give the same answer: yes

## fib

| Language | Time (ms) | × fastest | Peak memory (MB) |
|---|---:|---:|---:|
| suraes | 58.25 | 1.00× | 1.36 |
| Rust | 59.37 | 1.02× | 1.55 |
| C | 60.25 | 1.03× | 1.31 |
| C++ | 60.28 | 1.03× | 1.34 |
| Java | 80.42 | 1.38× | 56.98 |
| Kotlin | 87.94 | 1.51× | 60.52 |
| Go | 92.44 | 1.59× | 3.94 |
| Swift | 95.56 | 1.64× | 5.55 |
| JavaScript | 201.27 | 3.46× | 49.72 |
| PHP | 1660.30 | 28.50× | 25.86 |
| Python | 2100.88 | 36.07× | 14.91 |

All languages give the same answer: yes

## mandel

| Language | Time (ms) | × fastest | Peak memory (MB) |
|---|---:|---:|---:|
| suraes | 58.41 | 1.00× | 1.36 |
| Go | 67.79 | 1.16× | 3.95 |
| C | 71.19 | 1.22× | 1.31 |
| C++ | 71.45 | 1.22× | 1.34 |
| Rust | 71.50 | 1.22× | 1.55 |
| Swift | 72.68 | 1.24× | 5.55 |
| JavaScript | 91.62 | 1.57× | 52.14 |
| Java | 98.36 | 1.68× | 57.42 |
| Kotlin | 104.78 | 1.79× | 60.67 |
| PHP | 1043.89 | 17.87× | 25.89 |
| Python | 2129.80 | 36.46× | 14.91 |

All languages give the same answer: yes

## hashmap

| Language | Time (ms) | × fastest | Peak memory (MB) |
|---|---:|---:|---:|
| suraes | 15.29 | 1.00× | 20.58 |
| C | 17.93 | 1.17× | 25.36 |
| C++ | 36.97 | 2.42× | 57.27 |
| Swift | 53.87 | 3.52× | 70.38 |
| Rust | 61.87 | 4.05× | 69.89 |
| Go | 62.47 | 4.09× | 46.83 |
| PHP | 65.40 | 4.28× | 66.83 |
| Java | 90.74 | 5.93× | 157.73 |
| Kotlin | 92.13 | 6.03× | 158.38 |
| JavaScript | 93.70 | 6.13× | 126.38 |
| Python | 207.39 | 13.56× | 155.98 |

All languages give the same answer: yes

## trees

| Language | Time (ms) | × fastest | Peak memory (MB) |
|---|---:|---:|---:|
| suraes | 26.06 | 1.00× | 7.41 |
| Java | 78.37 | 3.01× | 195.33 |
| Kotlin | 87.91 | 3.37× | 223.66 |
| JavaScript | 100.37 | 3.85× | 207.88 |
| Go | 100.81 | 3.87× | 22.64 |
| C | 154.86 | 5.94× | 9.36 |
| Rust | 170.85 | 6.56× | 9.64 |
| C++ | 182.58 | 7.01× | 9.41 |
| Swift | 257.10 | 9.87× | 21.66 |
| PHP | 1087.51 | 41.74× | 76.20 |
| Python | 1464.58 | 56.21× | 38.88 |

All languages give the same answer: yes

## nbody

| Language | Time (ms) | × fastest | Peak memory (MB) |
|---|---:|---:|---:|
| suraes | 19.68 | 1.00× | 1.36 |
| Rust | 21.03 | 1.07× | 1.56 |
| C | 31.36 | 1.59× | 1.31 |
| C++ | 31.48 | 1.60× | 1.33 |
| Go | 33.11 | 1.68× | 3.95 |
| Swift | 40.60 | 2.06× | 5.59 |
| JavaScript | 62.72 | 3.19× | 53.20 |
| Java | 87.07 | 4.42× | 60.75 |
| Kotlin | 100.44 | 5.10× | 63.06 |
| PHP | 1423.79 | 72.36× | 26.00 |
| Python | 1977.66 | 100.51× | 14.91 |

All languages give the same answer: yes

## wordfreq

| Language | Time (ms) | × fastest | Peak memory (MB) |
|---|---:|---:|---:|
| suraes | 27.75 | 1.00× | 14.72 |
| C | 38.46 | 1.39× | 14.45 |
| Rust | 50.44 | 1.82× | 15.00 |
| C++ | 69.84 | 2.52× | 24.91 |
| Go | 71.38 | 2.57× | 67.59 |
| PHP | 178.87 | 6.45× | 197.94 |
| Java | 189.85 | 6.84× | 363.56 |
| Kotlin | 218.61 | 7.88× | 357.36 |
| Swift | 293.27 | 10.57× | 204.58 |
| JavaScript | 481.69 | 17.36× | 398.89 |
| Python | 498.17 | 17.95× | 211.00 |

All languages give the same answer: yes

## sort

| Language | Time (ms) | × fastest | Peak memory (MB) |
|---|---:|---:|---:|
| suraes | 11.56 | 1.00× | 16.88 |
| Rust | 13.89 | 1.20× | 9.23 |
| C++ | 19.82 | 1.71× | 9.00 |
| Go | 57.51 | 4.97× | 12.19 |
| C | 69.32 | 5.99× | 8.98 |
| Swift | 80.75 | 6.98× | 17.00 |
| Java | 108.82 | 9.41× | 69.89 |
| Kotlin | 113.54 | 9.82× | 75.20 |
| PHP | 125.56 | 10.86× | 82.80 |
| JavaScript | 143.20 | 12.38× | 58.23 |
| Python | 261.41 | 22.61× | 58.97 |

All languages give the same answer: yes

## matmul

| Language | Time (ms) | × fastest | Peak memory (MB) |
|---|---:|---:|---:|
| suraes | 8.67 | 1.00× | 7.30 |
| C | 17.91 | 2.07× | 7.12 |
| Rust | 18.08 | 2.09× | 7.36 |
| C++ | 18.29 | 2.11× | 7.14 |
| Go | 36.19 | 4.18× | 10.28 |
| Swift | 53.27 | 6.15× | 11.36 |
| Kotlin | 65.22 | 7.52× | 66.95 |
| Java | 74.93 | 8.64× | 65.33 |
| JavaScript | 102.62 | 11.84× | 58.19 |
| PHP | 1236.78 | 142.68× | 40.06 |
| Python | 3114.69 | 359.33× | 44.53 |

All languages give the same answer: yes

## Compilation & code size

Build time is the median of 5 builds after a warm-up build, so caches are warm for every language.

| Language | Version | Build time (s) | Lines of code |
|---|---|---:|---:|
| C | Apple clang version 21.0.0 (clang-2100.4.1.1) | 0.07 | 236 |
| C++ | Apple clang version 21.0.0 (clang-2100.4.1.1) | 0.50 | 181 |
| Rust | rustc 1.98.1 (48a229cea 2026-09-01) (Homebrew) | 0.26 | 223 |
| Go | go version go1.27.5 darwin/arm64 | 0.04 | 250 |
| Swift | Apple Swift version 6.4.2 (swiftlang-6.4.2.1.9 clang-2100.4.1.1) | 0.71 | 158 |
| Java | openjdk version "21.0.11" 2026-04-21 | 0.27 | 169 |
| Kotlin | kotlinc-jvm 2.5.0 (JRE 27.0.1.1) | 2.31 | 164 |
| JavaScript | v24.22.1 | – (interpreted/JIT) | 150 |
| PHP | PHP 8.5.12 (cli) (built: Oct 21 2026 15:02:38) (NTS clang 15.0.0) | – (interpreted/JIT) | 179 |
| Python | Python 3.15.3 | – (interpreted/JIT) | 156 |
| suraes | suraes (self-hosted) | 0.07 | 215 |
