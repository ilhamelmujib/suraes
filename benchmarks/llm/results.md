# Language-model benchmark

Machine: Apple M5, macOS-26.6.2-arm64-arm-64bit-Mach-O. Model: `qwen05-q4_k_m.gguf`, 4 threads, median of 5 interleaved runs. pp64: a 64-token prompt at once; tg64: 64 tokens one at a time from an empty cache (as llama-bench). llama.cpp: CPU build with its default backends (on macOS with Accelerate), no GPU.

| | Prompt (tok/s) | Generation (tok/s) | First token (ms) | Peak memory (MB) | Program (MB) |
|---|---:|---:|---:|---:|---:|
| suraes | 963.6 | 181.7 | 66.4 | 418 | 0.5 |
| llama.cpp | 771.9 | 170.2 | 88.8 | 735 | 21.6 |

Generation: suraes at 107% of llama.cpp; prompt: 125%.
