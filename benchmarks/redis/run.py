#!/usr/bin/env python3
"""Redis-protocol benchmark: the suraes server of samples/programs/redis-with-llm
against Redis itself, both measured by Redis's own `redis-benchmark`.

Usage: python3 benchmarks/redis/run.py --redis=DIR [--rounds=3] [--requests=200000]
           [--clients=50]

  --redis DIR   a Redis source tree built with `make` (its src/ holds redis-server and
                redis-benchmark), or $REDIS_DIR. Redis is only a baseline: a separate
                program, never linked.

Each server runs on its own, in memory only (Redis with `--save "" --appendonly no`),
and `redis-benchmark -q --csv` sends it PING, SET, GET, and INCR: first one command per
request (`-P 1`), then 16 commands per write (`-P 16`). The servers take turns, in an
order shuffled each round; the table gives the median requests per second, the peak
resident memory of the server, and the size of its program.
Writes results.json and results.md next to this file.
"""
import csv
import io
import json
import os
import platform
import random
import socket
import statistics
import subprocess
import sys
import time

ROOT = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.join(ROOT, "..", "..")
SURAES = os.environ.get("SURAES") or os.path.join(REPO, "build", "suraes")
SAMPLE = os.path.join(REPO, "samples", "programs", "redis-with-llm")
TESTS = "ping,set,get,incr"
PORT = 18260


def wait_port(port, proc):
    t0 = time.time()
    while time.time() - t0 < 30:
        if proc.poll() is not None:
            raise RuntimeError(f"the server exited (code {proc.returncode})")
        try:
            socket.create_connection(("127.0.0.1", port), timeout=0.2).close()
            return
        except OSError:
            time.sleep(0.05)
    raise RuntimeError("the server did not start")


def bench(tool, port, requests, clients, pipeline):
    out = subprocess.run([tool, "-h", "127.0.0.1", "-p", str(port), "-t", TESTS, "-n", str(requests),
                          "-c", str(clients), "-P", str(pipeline), "-q", "--csv"],
                         capture_output=True, text=True, timeout=600).stdout
    rows = {}
    for r in csv.reader(io.StringIO(out)):
        if len(r) >= 2 and r[0] != "test":
            rows[r[0]] = float(r[1])
    return rows


def measure(cmd, tool, requests, clients):
    p = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        wait_port(PORT, p)
        res = {f"P{pp}": bench(tool, PORT, requests, clients, pp) for pp in (1, 16)}
    finally:
        p.terminate()
        _, _, usage = os.wait4(p.pid, 0)
    res["rss_mb"] = usage.ru_maxrss / 2**20  # bytes on macOS
    return res


def main():
    opts = dict(a[2:].split("=", 1) for a in sys.argv[1:] if a.startswith("--") and "=" in a)
    redis = opts.get("redis") or os.environ.get("REDIS_DIR")
    if not redis:
        sys.exit(__doc__)
    server = os.path.join(redis, "src", "redis-server")
    tool = os.path.join(redis, "src", "redis-benchmark")
    rounds = int(opts.get("rounds", 3))
    requests = int(opts.get("requests", 200000))
    clients = int(opts.get("clients", 50))

    exe = os.path.join(SAMPLE, "build", "redis-with-llm")
    subprocess.run([SURAES, "build", "-o", "build/redis-with-llm"], cwd=SAMPLE, check=True)
    servers = {
        "suraes": [exe, "serve", "--port", str(PORT)],
        "Redis": [server, "--port", str(PORT), "--save", "", "--appendonly", "no"],
    }
    programs = {"suraes": exe, "Redis": server}
    version = subprocess.run([server, "--version"], capture_output=True, text=True).stdout.strip()

    runs = {k: [] for k in servers}
    for _ in range(rounds):
        order = list(servers)
        random.shuffle(order)
        for name in order:
            print(f"{name}…", file=sys.stderr, flush=True)
            runs[name].append(measure(servers[name], tool, requests, clients))

    table = {}
    for name, rs in runs.items():
        row = {"rss_mb": statistics.median(r["rss_mb"] for r in rs),
               "program_mb": os.path.getsize(programs[name]) / 2**20}
        for pp in ("P1", "P16"):
            for test in rs[0][pp]:
                row[f"{pp} {test}"] = statistics.median(r[pp].get(test, 0.0) for r in rs)
        table[name] = row
    with open(os.path.join(ROOT, "results.json"), "w") as f:
        json.dump({"machine": platform.platform(), "redis": version, "rounds": rounds, "requests": requests,
                   "clients": clients, "results": table, "runs": runs}, f, indent=2)

    tests = [k for k in table["Redis"] if k.startswith("P")]
    lines = ["# Redis-protocol benchmark", "",
             f"Machine: {platform.platform()}. `redis-benchmark` from {version.split(' sha')[0]}: "
             f"{clients} clients, {requests} requests per test, median of {rounds} rounds. "
             "Requests per second (higher is better); `P16`: 16 commands per write.", "",
             "| | " + " | ".join(tests) + " | Peak memory (MB) | Program (MB) |",
             "|---|" + "---:|" * (len(tests) + 2)]
    for name, r in table.items():
        lines.append(f"| {name} | " + " | ".join(f"{r.get(t, 0):,.0f}" for t in tests) +
                     f" | {r['rss_mb']:.1f} | {r['program_mb']:.1f} |")
    with open(os.path.join(ROOT, "results.md"), "w") as f:
        f.write("\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    main()
