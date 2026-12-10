import sys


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


BENCH = {
    "noop": lambda: 0,
    "fib": lambda: fib(38),
    "mandel": mandel,
    "hashmap": hashmap,
    "trees": trees,
}
print(BENCH[sys.argv[1]]())
