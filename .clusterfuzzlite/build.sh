#!/bin/bash -eu
# Builds the fuzz targets in fuzz/ with the latest suraes release: suraes compiles each
# target to an object file with its @export function, and clang links it with the
# harness (fuzz/harness.c), the suraes runtime and libFuzzer. $LIB_FUZZING_ENGINE is
# not used: it brings libFuzzer's main, and the suraes runtime has its own.
url=$(curl -fsSL --retry 3 -o /dev/null -w '%{url_effective}' https://github.com/ilhamelmujib/suraes/releases/latest)
version=${url##*/tag/v}
name=suraes-$version-x86_64-linux
curl -fsSL --retry 3 -o /tmp/suraes.tar.gz \
  "https://github.com/ilhamelmujib/suraes/releases/download/v$version/$name.tar.gz"
curl -fsSL --retry 3 -o /tmp/SHA256SUMS \
  "https://github.com/ilhamelmujib/suraes/releases/download/v$version/SHA256SUMS"
(cd /tmp && grep " $name.tar.gz\$" SHA256SUMS | sed "s| $name.tar.gz| suraes.tar.gz|" | sha256sum -c -)
tar -xzf /tmp/suraes.tar.gz -C /tmp
SURAES=/tmp/$name/bin/suraes
export TMPDIR=/tmp

"$SURAES" runtime -o /tmp/suraes-rt.o
# libFuzzer without its main: the suraes runtime has the process's main
fuzzer=$(find "$(clang -print-resource-dir)" -name 'libclang_rt.fuzzer_no_main*.a' | grep x86_64 | head -n 1)
for target in fuzz/*.sur; do
  t=$(basename "$target" .sur)
  "$SURAES" build --lib "$target" -o "/tmp/fuzz-$t.o"
  $CC $CFLAGS -c fuzz/harness.c -o /tmp/harness.o
  $CXX $CXXFLAGS /tmp/harness.o "/tmp/fuzz-$t.o" /tmp/suraes-rt.o "$fuzzer" \
    -lpthread -lm -ldl -o "$OUT/$t"
  if [ -d "fuzz/corpus/$t" ]; then
    (cd "fuzz/corpus/$t" && zip -q "$OUT/${t}_seed_corpus.zip" ./*)
  fi
  # LeakSanitizer would report the runtime's own allocations from before the first
  # input; suraes checks for leaks itself when the process ends
  printf '[libfuzzer]\ndetect_leaks = 0\n\n[asan]\ndetect_leaks = 0\n' > "$OUT/$t.options"
  if [ -f "fuzz/$t.dict" ]; then cp "fuzz/$t.dict" "$OUT/"; fi
done
