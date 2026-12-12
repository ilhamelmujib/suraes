#!/usr/bin/env python3
"""Language-model benchmark: suraes (std.ai.llm) against llama.cpp on the same file.

Usage: python3 benchmarks/llm/run.py model.gguf [runs] [--threads=4] [--llama=DIR] [--gpu]

DIR holds llama.cpp's `llama-bench` (default: $LLAMA_BIN), built without a GPU backend
(GGML_METAL=OFF) but otherwise with its defaults: on macOS that includes Accelerate,
which runs the prompt's matrix products on the chip's matrix unit, as suraes does on
chips with SME. llama.cpp is only a baseline: it is run as a separate program and never
linked.

Both run the same work (llama-bench -p 64 -n 64): a prompt of 64 tokens processed at
once (pp64), then 64 tokens generated one at a time from an empty cache (tg64), with the
same number of threads. The runs are interleaved (one suraes run, one llama.cpp run,
in an order shuffled each round), so a slow moment of the machine hits both alike. The
table gives medians: prompt and generated tokens per second, the time to the first
token (the prompt plus one token), peak memory (/usr/bin/time -l), and the size of the
program (suraes: the executable; llama.cpp: llama-bench and its libraries).
Writes results.json and results.md next to this file.
"""
import glob
import json
import os
import platform
import random
import re
import shutil
import statistics
import subprocess
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
BUILD = os.path.join(ROOT, "build")
BOOTSTRAP = os.path.join(ROOT, "..", "..", "bootstrap", "build.sh")
SURAES = os.environ.get("SURAES") or (
    os.path.join(ROOT, "..", "..", "build", "suraes") if os.path.exists(BOOTSTRAP)
    else shutil.which("suraes") or "suraes")


def timed(cmd, env=None):
    p = subprocess.run(["/usr/bin/time", "-l"] + cmd, capture_output=True, text=True, timeout=900, env=env)
    if p.returncode != 0:
        raise RuntimeError(f"{cmd} failed: {p.stderr[-800:]}")
    m = re.search(r"(\d+)\s+maximum resident set size", p.stderr)
    return p.stdout, (int(m.group(1)) if m else 0) / 2**20


def run_suraes(exe, model, threads, device="cpu"):
    env = dict(os.environ, SURAES_THREADS=str(threads))
    out, rss = timed([exe, model, "64", "64", device], env)
    load_ms, pp, ttft_ms, tg = (float(x) for x in out.split())
    return {"pp": pp, "tg": tg, "ttft_ms": ttft_ms, "load_ms": load_ms, "rss_mb": rss}


def run_llama(bench, model, threads):
    out, rss = timed([bench, "-m", model, "-t", str(threads), "-p", "64", "-n", "64", "-r", "1", "-o", "json"])
    rows = json.loads(out)
    pp = next(r for r in rows if r["n_prompt"] > 0 and r["n_gen"] == 0)
    tg = next(r for r in rows if r["n_gen"] > 0 and r["n_prompt"] == 0)
    return {"pp": pp["avg_ts"], "tg": tg["avg_ts"], "ttft_ms": 64 / pp["avg_ts"] * 1000 + 1000 / tg["avg_ts"],
            "load_ms": None, "rss_mb": rss}


def size_mb(paths):
    return sum(os.path.getsize(p) for p in paths) / 2**20


def main():
    pos = [a for a in sys.argv[1:] if not a.startswith("--")]
    opts = dict(a[2:].split("=", 1) for a in sys.argv[1:] if a.startswith("--") and "=" in a)
    model = os.path.abspath(pos[0])
    runs = int(pos[1]) if len(pos) > 1 else 5
    threads = int(opts.get("threads", "4"))
    llama_dir = opts.get("llama") or os.environ.get("LLAMA_BIN")
    if not llama_dir:
        sys.exit("give llama.cpp's bin folder with --llama=DIR or $LLAMA_BIN")
    bench = os.path.join(llama_dir, "llama-bench")

    os.makedirs(BUILD, exist_ok=True)
    if not os.environ.get("SURAES") and os.path.exists(BOOTSTRAP):
        subprocess.run(["sh", BOOTSTRAP], check=True, capture_output=True)
    exe = os.path.join(BUILD, "llm_bench")
    subprocess.run([SURAES, "build", os.path.join(ROOT, "bench.sur"), "-o", exe], check=True)

    sides = {"suraes": lambda: run_suraes(exe, model, threads), "llama.cpp": lambda: run_llama(bench, model, threads)}
    if "--gpu" in sys.argv[1:]:
        sides["suraes (gpu)"] = lambda: run_suraes(exe, model, threads, "gpu")
    samples = {k: [] for k in sides}
    order = list(sides)
    shuffle = random.Random(2026)
    for i in range(runs):
        shuffle.shuffle(order)
        for k in order:
            samples[k].append(sides[k]())
        print(f"round {i + 1}: " + ", ".join(f"{k} tg {samples[k][-1]['tg']:.1f}" for k in sides), flush=True)

    libs = glob.glob(os.path.join(llama_dir, "*.dylib")) + glob.glob(os.path.join(llama_dir, "*.so"))
    sizes = {"suraes": size_mb([exe]), "suraes (gpu)": size_mb([exe]), "llama.cpp": size_mb([bench] + [p for p in libs if not os.path.islink(p)])}
    results = {
        "machine": {
            "cpu": subprocess.run(["sysctl", "-n", "machdep.cpu.brand_string"], capture_output=True, text=True).stdout.strip(),
            "os": platform.platform(),
        },
        "model": os.path.basename(model),
        "threads": threads,
        "runs": runs,
        "sides": {},
    }
    for k, xs in samples.items():
        med = {f: (round(statistics.median(x[f] for x in xs), 2) if xs[0][f] is not None else None)
               for f in ("pp", "tg", "ttft_ms", "load_ms", "rss_mb")}
        med["size_mb"] = round(sizes[k], 2)
        results["sides"][k] = med
    with open(os.path.join(ROOT, "results.json"), "w") as f:
        json.dump(results, f, indent=2)
    s, l = results["sides"]["suraes"], results["sides"]["llama.cpp"]
    lines = [
        "# Language-model benchmark", "",
        f"Machine: {results['machine']['cpu']}, {results['machine']['os']}. Model: `{results['model']}`, "
        f"{threads} threads, median of {runs} interleaved runs. pp64: a 64-token prompt at once; "
        "tg64: 64 tokens one at a time from an empty cache (as llama-bench). llama.cpp: CPU build "
        "with its default backends (on macOS with Accelerate), no GPU. suraes (gpu), with --gpu: the same "
        "program with `device = gpu` (Metal).", "",
        "| | Prompt (tok/s) | Generation (tok/s) | First token (ms) | Peak memory (MB) | Program (MB) |",
        "|---|---:|---:|---:|---:|---:|",
    ]
    for k, d in results["sides"].items():
        lines.append(f"| {k} | {d['pp']:.1f} | {d['tg']:.1f} | {d['ttft_ms']:.1f} | {d['rss_mb']:.0f} | {d['size_mb']:.1f} |")
    lines += ["", f"Generation: suraes at {s['tg'] / l['tg'] * 100:.0f}% of llama.cpp; prompt: {s['pp'] / l['pp'] * 100:.0f}%."]
    if "suraes (gpu)" in results["sides"]:
        g = results["sides"]["suraes (gpu)"]
        lines.append(f"GPU against the CPU path: generation {g['tg'] / s['tg'] * 100:.0f}%, prompt {g['pp'] / s['pp'] * 100:.0f}%.")
    with open(os.path.join(ROOT, "results.md"), "w") as f:
        f.write("\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    main()
