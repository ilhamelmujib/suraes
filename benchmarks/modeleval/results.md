# Model eval: small models writing suraes

Written by `tools/modeleval.sur`: 50 small tasks; the model gets website/llms-full.txt as its system
message and up to three rounds, with the errors of `suraes check --json` (or the wrong output)
after each failed one. The score is the share of tasks with the right output. Greedy decoding, run
by `std.ai.llm`.

| Model | Score | Passed | In round 1 | Date | Time |
|---|---|---|---|---|---|
| qwen2.5-0.5b-instruct-q8_0.gguf | 14% | 7 of 50 | 7 | 2026-12-12 | 361 s |
| smollm2-360m-instruct-q8_0.gguf | 22% | 11 of 50 | 11 | 2026-12-12 | 919 s |
| qwen15-q8_0.gguf | 42% | 21 of 50 | 20 | 2026-12-12 | 547 s |
| coder7b-q4_k_m.gguf | 58% | 29 of 50 | 26 | 2026-12-12 | 1740 s |
| qwen3-8b-q4_k_m.gguf | 72% | 36 of 50 | 31 | 2026-12-12 | 3238 s |

The most common problems in the models' programs (error codes, `output` for a wrong output,
`run` for a crash):

| Problem | Count |
|---|---|
| E0302 | 79 |
| E0201 | 78 |
| E0101 | 76 |
| E0301 | 61 |
| E0401 | 55 |
| E0300 | 53 |
| E0311 | 34 |
| E0303 | 30 |
| output | 21 |
| E0111 | 20 |
