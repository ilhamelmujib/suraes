import sys
from math import sqrt


class Node:
    __slots__ = ("l", "r")

    def __init__(self, l, r):
        self.l = l
        self.r = r


def fib(n):
    return n if n < 2 else fib(n - 1) + fib(n - 2)


def mandel(N=1000, M=100):
    total = 0
    for y in range(N):
        ci = 2.0 * y / N - 1.0
        for x in range(N):
            cr = 2.0 * x / N - 1.5
            zr = zi = 0.0
            i = 0
            while i < M and zr * zr + zi * zi <= 4.0:
                t = zr * zr - zi * zi + cr
                zi = 2.0 * zr * zi + ci
                zr = t
                i += 1
            total += i
    return total


def hashmap(N=1_000_000):
    m = {}
    for i in range(N):
        m[(i * 31) % 1000003] = i
    s = 0
    for i in range(N):
        v = m.get((i * 17) % 1000003)
        if v is not None:
            s += v
    return f"{len(m)} {s}"


def make(d):
    return Node(None, None) if d == 0 else Node(make(d - 1), make(d - 1))


def check(n):
    return 1 if n.l is None else 1 + check(n.l) + check(n.r)


def trees(D=18, I=20):
    t = 0
    for _ in range(I):
        t += check(make(D))
    return t


PI = 3.141592653589793
SOLAR_MASS = 4 * PI * PI
DAYS = 365.24


class Body:
    __slots__ = ("x", "y", "z", "vx", "vy", "vz", "m")

    def __init__(self, x, y, z, vx, vy, vz, m):
        self.x, self.y, self.z = x, y, z
        self.vx, self.vy, self.vz = vx, vy, vz
        self.m = m


def energy(b):
    e = 0.0
    for i, bi in enumerate(b):
        e += 0.5 * bi.m * (bi.vx * bi.vx + bi.vy * bi.vy + bi.vz * bi.vz)
        for bj in b[i + 1:]:
            dx, dy, dz = bi.x - bj.x, bi.y - bj.y, bi.z - bj.z
            e -= bi.m * bj.m / sqrt(dx * dx + dy * dy + dz * dz)
    return e


def nbody(steps=1_000_000):
    b = [
        Body(0.0, 0.0, 0.0, 0.0, 0.0, 0.0, SOLAR_MASS),
        Body(4.84143144246472090e+00, -1.16032004402742839e+00, -1.03622044471123109e-01,
             1.66007664274403694e-03 * DAYS, 7.69901118419740425e-03 * DAYS, -6.90460016972063023e-05 * DAYS,
             9.54791938424326609e-04 * SOLAR_MASS),
        Body(8.34336671824457987e+00, 4.12479856412430479e+00, -4.03523417114321381e-01,
             -2.76742510726862411e-03 * DAYS, 4.99852801234917238e-03 * DAYS, 2.30417297573763929e-05 * DAYS,
             2.85885980666130812e-04 * SOLAR_MASS),
        Body(1.28943695621391310e+01, -1.51111514016986312e+01, -2.23307578892655734e-01,
             2.96460137564761618e-03 * DAYS, 2.37847173959480950e-03 * DAYS, -2.96589568540237556e-05 * DAYS,
             4.36624404335156298e-05 * SOLAR_MASS),
        Body(1.53796971148509165e+01, -2.59193146099879641e+01, 1.79258772950371181e-01,
             2.68067772490389322e-03 * DAYS, 1.62824170038242295e-03 * DAYS, -9.51592254519715870e-05 * DAYS,
             5.15138902046611451e-05 * SOLAR_MASS),
    ]
    px = py = pz = 0.0
    for bi in b:
        px += bi.vx * bi.m
        py += bi.vy * bi.m
        pz += bi.vz * bi.m
    b[0].vx, b[0].vy, b[0].vz = -px / SOLAR_MASS, -py / SOLAR_MASS, -pz / SOLAR_MASS
    e0 = energy(b)
    pairs = [(b[i], b[j]) for i in range(len(b)) for j in range(i + 1, len(b))]
    for _ in range(steps):
        for bi, bj in pairs:
            dx, dy, dz = bi.x - bj.x, bi.y - bj.y, bi.z - bj.z
            d2 = dx * dx + dy * dy + dz * dz
            mag = 0.01 / (d2 * sqrt(d2))
            bi.vx -= dx * bj.m * mag
            bi.vy -= dy * bj.m * mag
            bi.vz -= dz * bj.m * mag
            bj.vx += dx * bi.m * mag
            bj.vy += dy * bi.m * mag
            bj.vz += dz * bi.m * mag
        for bi in b:
            bi.x += 0.01 * bi.vx
            bi.y += 0.01 * bi.vy
            bi.z += 0.01 * bi.vz
    return f"{e0:.9f} {energy(b):.9f}"


def wordfreq(N=3_000_000):
    V = 5000
    vocab = []
    for k in range(V):
        x, w = k + 1, []
        while x > 0:
            w.append(chr(97 + x % 26))
            x //= 26
        vocab.append("".join(w))
    parts = []
    s = 42
    for _ in range(N):
        s = (s * 1103515245 + 12345) % 2147483648
        parts.append(vocab[(s >> 16) % V])
    text = " ".join(parts)
    del parts
    counts = {}
    for w in text.split(" "):
        counts[w] = counts.get(w, 0) + 1
    es = sorted(counts.items(), key=lambda e: (-e[1], e[0]))
    return " ".join(f"{w}:{c}" for w, c in es[:10])


def sortbench(N=1_000_000):
    v = []
    s = 42
    for _ in range(N):
        s = (s * 1103515245 + 12345) % 2147483648
        v.append(s)
    v.sort()
    return f"{v[0]} {v[N // 2]} {v[N - 1]}"


def matmul(n=500):
    a = [float((i * 7 + j * 3) % 11 - 5) for i in range(n) for j in range(n)]
    b = [float((i * 5 + j * 2) % 13 - 6) for i in range(n) for j in range(n)]
    c = [0.0] * (n * n)
    for i in range(n):
        row = i * n
        for k in range(n):
            aik = a[row + k]
            kn = k * n
            for j in range(n):
                c[row + j] += aik * b[kn + j]
    total = 0.0
    for x in c:
        total += x
    return f"{int(total)} {int(c[17 * n + 42])}"


BENCH = {
    "noop": lambda: 0,
    "fib": lambda: fib(38),
    "mandel": mandel,
    "hashmap": hashmap,
    "trees": trees,
    "nbody": nbody,
    "wordfreq": wordfreq,
    "sort": sortbench,
    "matmul": matmul,
}
print(BENCH[sys.argv[1]]())
