#!/bin/bash
# Builds the ten original programs and their suraes ports, checks that each port prints
# the same bytes as its original, and measures both: the median of 5 runs of wall time and
# of peak RSS (/usr/bin/time -l, macOS).
#
#   benchmarks/others/run.sh            build, check, and measure everything
#   benchmarks/others/run.sh n-body     only these programs
#
# Scratch files go to build/dev/others/ (binaries, inputs, outputs); the measurements are
# written to build/dev/others/results.tsv. Run it on a quiet machine: before each program
# it waits while a test suite or a compiler build is running.
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/../.." && pwd)
HERE=$ROOT/benchmarks/others
WORK=$ROOT/build/dev/others
BIN=$WORK/bin
DATA=$WORK/data
SURAES=$ROOT/build/suraes
RUNS=5
mkdir -p "$BIN" "$DATA" "$WORK/shim"

# name | original | argument | stdin ("-" for none)
PROGRAMS=(
    "binary-trees|original.c|20|-"
    "fannkuch-redux|original.c|11|-"
    "fasta|original.c|25000000|-"
    "k-nucleotide|original.go||$DATA/fasta5m.txt"
    "mandelbrot|original.c|12000|-"
    "n-body|original.c|50000000|-"
    "reverse-complement|original.c||$DATA/fasta25m.txt"
    "spectral-norm|original.c|5500|-"
    "brainfuck|original.c|$HERE/brainfuck/bench.b|-"
    "base64|original.c||-"
)

# kostya/benchmarks programs include <libnotify.h> from its common/libnotify folder
LIBNOTIFY=$WORK/src/kostya/common/libnotify
# binarytrees.gcc includes <malloc.h>, which macOS does not have
echo '#include <stdlib.h>' > "$WORK/shim/malloc.h"

build() {
    local name=$1 orig=$2
    case $orig in
        *.go)
            mkdir -p "$WORK/gobuild/$name"
            cp "$HERE/$name/$orig" "$WORK/gobuild/$name/main.go"
            (cd "$WORK/gobuild/$name" && go build -o "$BIN/${name}_orig" main.go)
            ;;
        *)
            if [[ $name == brainfuck || $name == base64 ]]; then
                clang -O2 -I"$LIBNOTIFY" -o "$BIN/${name}_orig" "$HERE/$name/$orig" "$LIBNOTIFY/libnotify.c"
            else
                clang -O2 -I"$WORK/shim" -o "$BIN/${name}_orig" "$HERE/$name/$orig" -lm
            fi
            ;;
    esac
    "$SURAES" build "$HERE/$name/main.sur" -o "$BIN/${name}_sur"
}

# runs one binary with the program's argument and stdin; stdout to $2
run() {
    local exe=$1 out=$2 arg=$3 input=$4
    local args=()
    [[ -n $arg ]] && args=("$arg")
    if [[ $input == - ]]; then
        "$exe" "${args[@]+"${args[@]}"}" > "$out"
    else
        "$exe" "${args[@]+"${args[@]}"}" < "$input" > "$out"
    fi
}

# the CPU use (%) of a process and all its descendants
tree_cpu() {
    ps -A -o pid=,ppid=,%cpu= | awk -v root="$1" '
        { parent[$1] = $2; cpu[$1] = $3 }
        END {
            for (p in parent) {
                q = p
                while (q != "" && q != root && q != 0 && q != 1) q = parent[q]
                if (q == root) total += cpu[p]
            }
            print int(total)
        }'
}

# true while a test suite or a compiler build is running; a matching process whose tree
# uses no CPU (a shell left waiting on an idle server, say) does not count
busy() {
    local pid
    for pid in $(pgrep -f 'tests/run.sur'; pgrep -f 'suraes build compiler'); do
        [[ $(tree_cpu "$pid") -ge 5 ]] && return 0
    done
    return 1
}

wait_quiet() {
    while busy || (sleep 5; busy); do
        echo "  waiting: a test suite or a compiler build is running"
        sleep 60
    done
}

median() {
    sort -g | awk '{ v[NR] = $1 } END { print v[int((NR + 1) / 2)] }'
}

# measures one binary $RUNS times; prints "wall_seconds rss_bytes" (the medians)
measure() {
    local exe=$1 arg=$2 input=$3
    local walls=() rsss=()
    for _ in $(seq $RUNS); do
        local t=$WORK/time.txt
        local args=()
        [[ -n $arg ]] && args=("$arg")
        if [[ $input == - ]]; then
            /usr/bin/time -l "$exe" "${args[@]+"${args[@]}"}" > /dev/null 2> "$t"
        else
            /usr/bin/time -l "$exe" "${args[@]+"${args[@]}"}" < "$input" > /dev/null 2> "$t"
        fi
        walls+=("$(awk '/ real / { print $1 }' "$t")")
        rsss+=("$(awk '/maximum resident set size/ { print $1 }' "$t")")
    done
    echo "$(printf '%s\n' "${walls[@]}" | median) $(printf '%s\n' "${rsss[@]}" | median)"
}

# inputs: fasta output for k-nucleotide (5,000,000) and reverse-complement (25,000,000)
inputs() {
    if [[ ! -s $DATA/fasta5m.txt ]]; then
        "$BIN/fasta_orig" 5000000 > "$DATA/fasta5m.txt"
    fi
    if [[ ! -s $DATA/fasta25m.txt ]]; then
        "$BIN/fasta_orig" 25000000 > "$DATA/fasta25m.txt"
    fi
}

selected=("$@")
wanted() {
    [[ ${#selected[@]} -eq 0 ]] && return 0
    local s
    for s in "${selected[@]}"; do [[ $s == "$1" ]] && return 0; done
    return 1
}

echo "building"
build fasta original.c
for p in "${PROGRAMS[@]}"; do
    IFS='|' read -r name orig arg input <<< "$p"
    if wanted "$name" && [[ $name != fasta ]]; then build "$name" "$orig"; fi
done
inputs

echo "checking outputs"
for p in "${PROGRAMS[@]}"; do
    IFS='|' read -r name orig arg input <<< "$p"
    wanted "$name" || continue
    run "$BIN/${name}_orig" "$DATA/$name.orig.out" "$arg" "$input"
    run "$BIN/${name}_sur" "$DATA/$name.sur.out" "$arg" "$input"
    if [[ $name == base64 ]]; then
        # the last field of each line is a time
        cmp <(sed 's/, [0-9.]*$//' "$DATA/$name.orig.out") <(sed 's/, [0-9.]*$//' "$DATA/$name.sur.out")
    else
        cmp "$DATA/$name.orig.out" "$DATA/$name.sur.out"
    fi
    echo "  $name: same output"
done

echo "measuring ($RUNS runs each, median)"
results=$WORK/results.tsv
[[ -f $results ]] || printf 'program\targument\torig_wall_s\torig_rss_bytes\tsur_wall_s\tsur_rss_bytes\n' > "$results"
for p in "${PROGRAMS[@]}"; do
    IFS='|' read -r name orig arg input <<< "$p"
    wanted "$name" || continue
    wait_quiet
    read -r ow orss <<< "$(measure "$BIN/${name}_orig" "$arg" "$input")"
    wait_quiet
    read -r sw srss <<< "$(measure "$BIN/${name}_sur" "$arg" "$input")"
    shown=${arg##*/}
    printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$name" "${shown:-${input##*/}}" "$ow" "$orss" "$sw" "$srss" | tee -a "$results"
done
