#!/usr/bin/env python3
"""Cross-language micro-benchmark runner for the suraes research.

Usage: python3 benchmarks/run.py [runs] [--only=Lang,Lang]   (default 21 runs per cell)

With --only, just those languages are (re)measured and merged into the
existing results.json, e.g. `--only=suraes` after changing the compiler.

Builds each language, runs every benchmark `runs` times, takes the median
wall-clock time and the median of the runs' peak RSS (from /usr/bin/time -l
on macOS; the highest one is kept in results.json as max_rss_mb),
and the median of 5 builds after a warm-up build (warm caches). The runs
are interleaved: each round runs every language once per benchmark, so a
slow moment of the machine (heat, background work) hits all languages alike,
in an order shuffled each round (seeded): a program that always ran right
after the same heavy one (Python, the JVM) would pay for it every time.
It checks that all languages print the same answer, and writes
results.json and results.md next to this file.
"""
import json
import os
import platform
import random
import re
import shutil
import statistics
import subprocess
import sys
import time

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, "src")
BUILD = os.path.join(ROOT, "build")
BENCHES = ["noop", "fib", "mandel", "hashmap", "trees", "nbody", "wordfreq", "sort", "matmul"]
# noop measures process start-up (about a millisecond), where the noise of a single
# run is as large as the differences between languages: more runs per round
REPEAT = {"noop": 5}
# the suraes compiler: $SURAES, the one bootstrap/build.sh builds in the development
# repository, or `suraes` on the PATH (a release)
BOOTSTRAP = os.path.join(ROOT, "..", "bootstrap", "build.sh")
SURAES = os.environ.get("SURAES") or (
    os.path.join(ROOT, "..", "build", "suraes") if os.path.exists(BOOTSTRAP)
    else shutil.which("suraes") or "suraes")


def s(name):
    return os.path.join(SRC, name)


def b(name):
    return os.path.join(BUILD, name)


# name -> (source file, build command or None, run command prefix, version command)
LANGS = {
    "C": ("bench.c", ["clang", "-O2", "-ffp-contract=off", "-o", b("c_bench"), s("bench.c")],
          [b("c_bench")], ["clang", "--version"]),
    "C++": ("bench.cpp", ["clang++", "-O2", "-std=c++20", "-ffp-contract=off", "-o", b("cpp_bench"), s("bench.cpp")],
            [b("cpp_bench")], ["clang++", "--version"]),
    "Rust": ("bench.rs", ["rustc", "-C", "opt-level=3", "-o", b("rust_bench"), s("bench.rs")],
             [b("rust_bench")], ["rustc", "--version"]),
    "Go": ("bench.go", ["go", "build", "-o", b("go_bench"), s("bench.go")],
           [b("go_bench")], ["go", "version"]),
    "Swift": ("bench.swift", ["swiftc", "-O", "-o", b("swift_bench"), s("bench.swift")],
              [b("swift_bench")], ["swiftc", "--version"]),
    "Java": ("Bench.java", ["javac", "-d", b("java"), s("Bench.java")],
             ["java", "-cp", b("java"), "Bench"], ["java", "-version"]),
    "Kotlin": ("bench.kt", ["kotlinc", "-include-runtime", "-d", b("kotlin_bench.jar"), s("bench.kt")],
               ["java", "-jar", b("kotlin_bench.jar")], ["kotlinc", "-version"]),
    "JavaScript": ("bench.js", None, ["node", s("bench.js")], ["node", "--version"]),
    "PHP": ("bench.php", None, ["php", "-d", "memory_limit=-1", s("bench.php")], ["php", "--version"]),
    "Python": ("bench.py", None, ["python3", s("bench.py")], ["python3", "--version"]),
    # `suraes build`: compiler, backend, and runtime written in suraes.
    "suraes": ("bench.sur", [SURAES, "build", s("bench.sur"), "-o", b("suraes_bench")],
               [b("suraes_bench")], ["echo", "suraes (self-hosted)"]),
}


def version(cmd):
    try:
        out = subprocess.run(cmd, capture_output=True, text=True, timeout=30)
        line = (out.stdout or out.stderr).strip().splitlines()[0]
        return line.removeprefix("info: ")  # kotlinc
    except Exception as e:  # noqa: BLE001
        return f"? ({e})"


def loc(path):
    with open(path) as f:
        return sum(1 for line in f if line.strip())


def run_once(cmd):
    t0 = time.perf_counter()
    p = subprocess.run(["/usr/bin/time", "-l"] + cmd, capture_output=True, text=True, timeout=600)
    dt = time.perf_counter() - t0
    if p.returncode != 0:
        raise RuntimeError(f"{cmd} failed: {p.stderr[-500:]}")
    m = re.search(r"(\d+)\s+maximum resident set size", p.stderr)
    rss = int(m.group(1)) if m else 0  # bytes on macOS
    return dt, rss, p.stdout.strip()


def main():
    pos = [a for a in sys.argv[1:] if not a.startswith("--")]
    only = [a.split("=", 1)[1].split(",") for a in sys.argv[1:] if a.startswith("--only=")]
    only = only[0] if only else None
    runs = int(pos[0]) if pos else 21
    if only is None:
        shutil.rmtree(BUILD, ignore_errors=True)
    os.makedirs(BUILD, exist_ok=True)
    langs = {k: v for k, v in LANGS.items() if only is None or k in only}
    if "suraes" in langs and not os.environ.get("SURAES") and os.path.exists(BOOTSTRAP):
        subprocess.run(["sh", BOOTSTRAP], check=True, capture_output=True)

    results = {
        "machine": {
            "cpu": subprocess.run(["sysctl", "-n", "machdep.cpu.brand_string"], capture_output=True, text=True).stdout.strip(),
            "os": platform.platform(),
            "ram_gb": int(subprocess.run(["sysctl", "-n", "hw.memsize"], capture_output=True, text=True).stdout) // 2**30,
        },
        "runs": runs,
        "langs": {},
    }
    if only is not None:
        with open(os.path.join(ROOT, "results.json")) as f:
            old = json.load(f)
        results["langs"] = old["langs"]
        results["runs"] = old["runs"]

    for lang, (src, build, run, vcmd) in langs.items():
        info = {"version": version(vcmd), "loc": loc(s(src)), "build_s": None, "bench": {},
                "command": " ".join(os.path.basename(x) if os.sep in x else x for x in (build or run))}
        if build:
            # a warm-up build first, so caches (Go's build cache, the suraes
            # runtime object) are filled the same way for every language
            subprocess.run(build, check=True, capture_output=True)
            times = []
            for _ in range(5):
                t0 = time.perf_counter()
                subprocess.run(build, check=True, capture_output=True)
                times.append(time.perf_counter() - t0)
            info["build_s"] = round(statistics.median(times), 3)
            print(f"{lang:11s} build    {info['build_s']:8.3f}s", flush=True)
        results["langs"][lang] = info

    # interleaved rounds: every language runs once per benchmark in each round
    samples = {(lang, bench): [] for lang in langs for bench in BENCHES}
    order = list(langs)
    shuffle = random.Random(2026)
    for _ in range(runs):
        for bench in BENCHES:
            for _ in range(REPEAT.get(bench, 1)):
                shuffle.shuffle(order)
                for lang in order:
                    samples[(lang, bench)].append(run_once(langs[lang][2] + [bench]))
    for lang in langs:
        info = results["langs"][lang]
        for bench in BENCHES:
            xs = samples[(lang, bench)]
            outputs = {o for _, _, o in xs}
            info["bench"][bench] = {
                "median_s": round(statistics.median(t for t, _, _ in xs), 6),
                "min_s": round(min(t for t, _, _ in xs), 6),
                "rss_mb": round(statistics.median(r for _, r, _ in xs) / 2**20, 2),
                "max_rss_mb": round(max(r for _, r, _ in xs) / 2**20, 2),
                "output": outputs.pop() if len(outputs) == 1 else f"UNSTABLE {outputs}",
            }
            print(f"{lang:11s} {bench:8s} {info['bench'][bench]['median_s']:8.4f}s "
                  f"{info['bench'][bench]['rss_mb']:7.2f}MB  {info['bench'][bench]['output']}", flush=True)

    # correctness: every language must agree on each benchmark's answer
    results["agree"] = {}
    for bench in BENCHES:
        outs = {lang: d["bench"][bench]["output"] for lang, d in results["langs"].items()}
        results["agree"][bench] = len(set(outs.values())) == 1 or outs

    with open(os.path.join(ROOT, "results.json"), "w") as f:
        json.dump(results, f, indent=2)
    write_md(results)


def write_md(r):
    langs = r["langs"]
    lines = [
        "# Benchmark results",
        "",
        f"Machine: {r['machine']['cpu']}, {r['machine']['ram_gb']} GB RAM, {r['machine']['os']}. "
        f"Median of {r['runs']} runs ({r['runs'] * REPEAT['noop']} for noop), wall-clock time including process startup. The runs are "
        "interleaved (each round runs every language once, in a shuffled order), so a slow "
        "moment of the machine affects all languages alike. Peak memory is the median of the "
        "runs' peak resident memory.",
        "",
    ]
    if "suraes" in langs:
        lines += [
            "*suraes* is an executable from `suraes build` (compiler, backend, and runtime "
            "written in suraes, built without Rust). Overflow and index bounds checks stay enabled.",
            "",
        ]
    for bench in BENCHES:
        fastest = min(d["bench"][bench]["median_s"] for d in langs.values())
        lines += [f"## {bench}", "", "| Language | Time (ms) | × fastest | Peak memory (MB) |", "|---|---:|---:|---:|"]
        for lang, d in sorted(langs.items(), key=lambda kv: kv[1]["bench"][bench]["median_s"]):
            c = d["bench"][bench]
            lines.append(f"| {lang} | {c['median_s'] * 1000:.2f} | {c['median_s'] / fastest:.2f}× | {c['rss_mb']:.2f} |")
        agree = r["agree"][bench]
        lines += ["", f"All languages give the same answer: {'yes' if agree is True else agree}", ""]
    lines += ["## Compilation & code size", "",
              "Build time is the median of 5 builds after a warm-up build, so caches are warm for every language.", "",
              "| Language | Version | Build time (s) | Lines of code |", "|---|---|---:|---:|"]
    for lang, d in langs.items():
        bs = f"{d['build_s']:.2f}" if d["build_s"] is not None else "– (interpreted/JIT)"
        lines.append(f"| {lang} | {d['version']} | {bs} | {d['loc']} |")
    with open(os.path.join(ROOT, "results.md"), "w") as f:
        f.write("\n".join(lines) + "\n")


if __name__ == "__main__":
    main()
