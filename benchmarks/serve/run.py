#!/usr/bin/env python3
"""Server benchmark: `suraes serve` against other OpenAI-compatible local servers
(llama.cpp's llama-server, Ollama) on the same GGUF file.

Usage: python3 benchmarks/serve/run.py model.gguf [--rounds=3] [--tokens=128]
           [--llama-server=PATH] [--ollama=NAME]

  --llama-server PATH  llama.cpp's llama-server (default: $LLAMA_SERVER, if set); run
                       with -ngl 99 (all layers on the GPU) and the same context.
  --ollama NAME        a model already created in a running Ollama (`ollama create NAME`
                       from a Modelfile `FROM model.gguf`); measured through its OpenAI
                       API at 127.0.0.1:11434. Its start time and memory are not measured
                       (the server is not started here).

The other servers are only baselines: separate programs, never linked.

Each server is started on its own (one model in memory at a time), and is sent the same
requests: for each prompt of PROMPTS, a streamed chat completion at temperature 0 with
at most --tokens tokens. Measured: the start time (launch to the first 200 from
/health), the time to the first token of each answer, the generation speed (tokens
after the first, over the time after the first), the peak memory of the server
(its peak resident size, which counts the pages of the model file it maps, and its
peak physical footprint, which counts GPU buffers but not mapped file pages), and the size of the program. The servers take
turns, in an order shuffled each round; the table gives medians.
Writes results.json and results.md next to this file.
"""
import json
import os
import platform
import random
import shutil
import statistics
import subprocess
import sys
import time
import urllib.request

ROOT = os.path.dirname(os.path.abspath(__file__))
SURAES = os.environ.get("SURAES") or os.path.join(ROOT, "..", "..", "build", "suraes")
PORT = 18900

PROMPTS = [
    "Explain in three sentences why the sky is blue.",
    "Write a Python function that returns the n-th Fibonacci number, with a docstring.",
    "List five uses of a hash map, one line each.",
    "Translate to French: The library opens at nine and closes at six.",
]


def post_stream(base, model, prompt, tokens):
    body = json.dumps({
        "model": model, "stream": True, "temperature": 0, "max_tokens": tokens,
        "stream_options": {"include_usage": True},
        "messages": [{"role": "user", "content": prompt}],
    }).encode()
    req = urllib.request.Request(f"{base}/v1/chat/completions", data=body,
                                 headers={"Content-Type": "application/json",
                                          "Authorization": "Bearer none"})
    start = time.perf_counter()
    first = None
    pieces = 0
    usage = None
    with urllib.request.urlopen(req, timeout=600) as r:
        for raw in r:
            line = raw.decode().strip()
            if not line.startswith("data:"):
                continue
            data = line[5:].strip()
            if data == "[DONE]":
                break
            ev = json.loads(data)
            if ev.get("usage"):
                usage = ev["usage"]
            for c in ev.get("choices", []):
                d = c.get("delta", {})
                if d.get("content") or d.get("reasoning_content"):
                    if first is None:
                        first = time.perf_counter()
                    pieces += 1
    end = time.perf_counter()
    n = usage["completion_tokens"] if usage else pieces
    gen = (n - 1) / (end - first) if first and n > 1 and end > first else 0.0
    return {"ttft_ms": ((first or end) - start) * 1000, "tg": gen, "tokens": n}


def health(base):
    try:
        with urllib.request.urlopen(f"{base}/health", timeout=1) as r:
            return r.status == 200
    except Exception:
        return False


def peak_footprint_mb(pid):
    """The most memory the process has had (macOS lifetime peak physical footprint,
    which counts GPU buffers in unified memory, unlike the resident size), in MB."""
    import ctypes
    lib = ctypes.CDLL("/usr/lib/libSystem.B.dylib")
    buf = (ctypes.c_uint64 * 64)()
    if lib.proc_pid_rusage(ctypes.c_int(pid), ctypes.c_int(4), buf) != 0:  # RUSAGE_INFO_V4
        return None
    # rusage_info_v4: a 16-byte uuid, then ri_lifetime_max_phys_footprint is field 28
    return buf[2 + 28] / 2**20


def measure(name, cmd, base, model_id, tokens, env=None):
    t0 = time.perf_counter()
    log = open(os.path.join(ROOT, f"{name}.log"), "w")
    p = subprocess.Popen(cmd, stdout=log, stderr=subprocess.STDOUT, env=env) if cmd else None
    peak = None
    resident = None
    try:
        while not health(base):
            if p and p.poll() is not None:
                raise RuntimeError(f"{name} exited; see {name}.log")
            if time.perf_counter() - t0 > 300:
                raise RuntimeError(f"{name} did not start in 300 s")
            time.sleep(0.02)
        start_ms = (time.perf_counter() - t0) * 1000 if p else None
        post_stream(base, model_id, "Hi.", 8)  # warm-up
        runs = [post_stream(base, model_id, q, tokens) for q in PROMPTS]
        peak = peak_footprint_mb(p.pid) if p else None
    finally:
        if p:
            p.terminate()
            # its peak resident size (bytes on macOS), which counts the model file's
            # pages that it maps and reads, as the footprint does not
            _, _, usage = os.wait4(p.pid, 0)
            resident = usage.ru_maxrss / 2**20
        log.close()
    return {
        "start_ms": start_ms,
        "ttft_ms": statistics.median(r["ttft_ms"] for r in runs),
        "tg": statistics.median(r["tg"] for r in runs),
        "tokens": sum(r["tokens"] for r in runs),
        "footprint_mb": peak,
        "rss_mb": resident,
    }


def size_mb(path):
    """The program and the shared libraries next to it (llama.cpp's libllama, libggml…)."""
    if not path or not os.path.exists(path):
        return None
    d = os.path.dirname(os.path.realpath(path))
    libs = [os.path.join(d, f) for f in os.listdir(d) if f.endswith((".dylib", ".so")) and not os.path.islink(os.path.join(d, f))]
    return sum(os.path.getsize(f) for f in [path] + libs) / 2**20


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    opts = dict(a[2:].split("=", 1) for a in sys.argv[1:] if a.startswith("--") and "=" in a)
    if not args:
        sys.exit(__doc__)
    model = os.path.abspath(os.path.expanduser(args[0]))
    rounds = int(opts.get("rounds", 3))
    tokens = int(opts.get("tokens", 128))
    model_id = os.path.basename(model).removesuffix(".gguf")

    # `suraes serve` builds its program once; build it here so the start time is the
    # server's, then run that program directly.
    tmp = os.path.join(ROOT, "tmp")
    os.makedirs(tmp, exist_ok=True)
    env = dict(os.environ, TMPDIR=tmp)
    subprocess.run([SURAES, "serve", "--help"], env=env, capture_output=True)
    # the newest: programs built by earlier compilers stay in the folder
    built = [os.path.join(tmp, f) for f in os.listdir(tmp)
             if f.startswith("suraes-serve-") and not f.endswith((".sur", ".tmp"))]
    exe = max(built, key=os.path.getmtime, default=None)
    if not exe:
        sys.exit("could not build the program of `suraes serve`")

    servers = {
        "suraes serve": (lambda port: [exe, "--model", model, "--port", str(port), "--context", "4096"],
                         exe),
    }
    llama = opts.get("llama-server") or os.environ.get("LLAMA_SERVER")
    if llama:
        servers["llama-server"] = (lambda port: [llama, "-m", model, "--port", str(port), "-c", "4096",
                                                 "-ngl", "99", "--alias", model_id], llama)
    ollama = opts.get("ollama")

    results = {k: [] for k in servers}
    if ollama:
        results["Ollama"] = []
    for _ in range(rounds):
        order = list(results)
        random.shuffle(order)
        for name in order:
            print(f"{name}…", file=sys.stderr, flush=True)
            if name == "Ollama":
                results[name].append(measure(name, None, "http://127.0.0.1:11434", ollama, tokens))
            else:
                cmd, _ = servers[name]
                results[name].append(measure(name.replace(" ", "-"), cmd(PORT), f"http://127.0.0.1:{PORT}",
                                             model_id, tokens))

    def med(rows, k):
        xs = [r[k] for r in rows if r[k] is not None]
        return statistics.median(xs) if xs else None

    table = {}
    for name, rows in results.items():
        prog = servers[name][1] if name in servers else shutil.which("ollama")
        table[name] = {k: med(rows, k) for k in ("start_ms", "ttft_ms", "tg", "rss_mb", "footprint_mb")}
        table[name]["program_mb"] = size_mb(prog)
    out = {"machine": platform.platform(), "model": os.path.basename(model), "rounds": rounds,
           "tokens": tokens, "prompts": PROMPTS, "results": table, "runs": results}
    with open(os.path.join(ROOT, "results.json"), "w") as f:
        json.dump(out, f, indent=2)

    def cell(v, fmt):
        return "–" if v is None else fmt.format(v)

    lines = ["# Server benchmark", "",
             f"Machine: {platform.platform()}. Model: `{os.path.basename(model)}`, GPU, median of "
             f"{rounds} rounds of {len(PROMPTS)} streamed chat completions (temperature 0, at most "
             f"{tokens} tokens).", "",
             "| | Start (ms) | First token (ms) | Generation (tok/s) | Peak resident (MB) | Peak footprint (MB) | Program (MB) |",
             "|---|---:|---:|---:|---:|---:|---:|"]
    for name, r in table.items():
        lines.append(f"| {name} | {cell(r['start_ms'], '{:.0f}')} | {cell(r['ttft_ms'], '{:.1f}')} | "
                     f"{cell(r['tg'], '{:.1f}')} | {cell(r['rss_mb'], '{:.0f}')} | {cell(r['footprint_mb'], '{:.0f}')} | "
                     f"{cell(r['program_mb'], '{:.1f}')} |")
    with open(os.path.join(ROOT, "results.md"), "w") as f:
        f.write("\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    main()
