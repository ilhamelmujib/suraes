# Language-model benchmark

Machine: Apple M5, macOS-26.6.2-arm64-arm-64bit-Mach-O. Model: `qwen05-q4_k_m.gguf`, 4 threads, median of 5 interleaved runs. pp64: a 64-token prompt at once; tg64: 64 tokens one at a time from an empty cache (as llama-bench).

| | Prompt (tok/s) | Generation (tok/s) | First token (ms) | Peak memory (MB) | Program (MB) |
|---|---:|---:|---:|---:|---:|
| suraes | 270.1 | 151.3 | 236.9 | 416 | 0.4 |
| llama.cpp | 766.8 | 167.4 | 89.4 | 735 | 21.6 |

Generation: suraes at 90% of llama.cpp; prompt: 35%.
