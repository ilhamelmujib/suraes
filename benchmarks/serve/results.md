# Server benchmark

Machine: macOS-26.6.2-arm64-arm-64bit-Mach-O. Model: `qwen2.5-coder-1.5b-instruct-q8_0.gguf`, GPU, median of 3 rounds of 4 streamed chat completions (temperature 0, at most 128 tokens).

| | Start (ms) | First token (ms) | Generation (tok/s) | Peak resident (MB) | Peak footprint (MB) | Program (MB) |
|---|---:|---:|---:|---:|---:|---:|
| suraes serve | 102 | 30.3 | 72.3 | 66 | 773 | 1.3 |
| llama-server | 319 | 40.6 | 73.5 | 2098 | 236 | 27.9 |
