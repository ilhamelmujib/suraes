# Fuzzing

The parsers of the standard library that read untrusted input are fuzzed with
[libFuzzer](https://llvm.org/docs/LibFuzzer.html) through
[ClusterFuzzLite](https://google.github.io/clusterfuzzlite/), on every push to `main` and
every night (`.github/workflows/cflite.yml`). Crashes are reported in the Security tab.

| Target | What it checks |
|---|---|
| `json.sur` | `std.json` decodes any bytes to a value or an error, and a value encodes to text that decodes to the same value |
| `csv.sur` | `std.csv` parses any bytes, with `,`, `;` and tab as the separator |
| `url.sur` | `std.url` parses URLs, query strings and percent escapes |
| `regex.sur` | `std.regex` compiles any pattern or gives an error, and its searches end |

Each target is a suraes file with one function, `@export("suraes_fuzz_one")`, that gets
the bytes of an input. `.clusterfuzzlite/build.sh` compiles it with the latest suraes
release (`suraes build --lib`), and links it with `harness.c`, the suraes runtime
(`suraes runtime`) and libFuzzer. `corpus/<target>/` holds the seed inputs.

To run one target locally, in Docker:

```sh
docker run --rm -it -v "$PWD":/src/suraes gcr.io/oss-fuzz-base/base-builder bash
# inside the container:
cd /src/suraes && export CC=clang CXX=clang++ OUT=/out \
  CFLAGS="-O1 -fsanitize=address -fsanitize=fuzzer-no-link" CXXFLAGS="$CFLAGS"
mkdir -p /out && bash .clusterfuzzlite/build.sh
/out/json -max_total_time=60 fuzz/corpus/json
```

Until suraes can instrument its own code for coverage, libFuzzer sees only the harness's
branches, so it mutates the seeds without guidance; crashes, hangs and sanitizer errors
are still found.
