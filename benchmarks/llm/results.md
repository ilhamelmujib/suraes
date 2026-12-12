# Language-model benchmark

Machine: Apple M5, macOS-26.6.2-arm64-arm-64bit-Mach-O. Model: `qwen05-q4_k_m.gguf`, 4 threads, median of 5 interleaved runs. pp64: a 64-token prompt at once; tg64: 64 tokens one at a time from an empty cache (as llama-bench). llama.cpp: CPU build with its default backends (on macOS with Accelerate), no GPU.

| | Prompt (tok/s) | Generation (tok/s) | First token (ms) | Peak memory (MB) | Program (MB) |
|---|---:|---:|---:|---:|---:|
| suraes | 931.6 | 156.7 | 68.7 | 420 | 0.5 |
| llama.cpp | 736.3 | 164.2 | 93.0 | 735 | 21.6 |

Generation: suraes at 95% of llama.cpp; prompt: 127%.
