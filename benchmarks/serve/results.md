# Server benchmark

Machine: macOS-26.6.2-arm64-arm-64bit-Mach-O. Model: `qwen2.5-coder-1.5b-instruct-q8_0.gguf`, GPU, median of 3 rounds of 4 streamed chat completions (temperature 0, at most 128 tokens).

| | Start (ms) | First token (ms) | Generation (tok/s) | Peak resident (MB) | Peak footprint (MB) | Program (MB) |
|---|---:|---:|---:|---:|---:|---:|
| suraes serve | 122 | 28.9 | 70.6 | 64 | 325 | 1.3 |
| llama-server | 317 | 40.7 | 72.2 | 2099 | 236 | 27.9 |
