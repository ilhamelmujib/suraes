class Node {
  constructor(l, r) { this.l = l; this.r = r; }
}

function fib(n) { return n < 2 ? n : fib(n - 1) + fib(n - 2); }

function mandel(N = 1000, M = 100) {
  let total = 0;
  for (let y = 0; y < N; y++) {
    const ci = 2.0 * y / N - 1.0;
    for (let x = 0; x < N; x++) {
      const cr = 2.0 * x / N - 1.5;
      let zr = 0, zi = 0, i = 0;
      while (i < M && zr * zr + zi * zi <= 4.0) {
        const t = zr * zr - zi * zi + cr;
        zi = 2.0 * zr * zi + ci;
        zr = t;
        i++;
      }
      total += i;
    }
  }
  return total;
}

function hashmap(N = 1000000) {
  const m = new Map();
  for (let i = 0; i < N; i++) m.set((i * 31) % 1000003, i);
  let s = 0;
  for (let i = 0; i < N; i++) {
    const v = m.get((i * 17) % 1000003);
    if (v !== undefined) s += v;
  }
  return `${m.size} ${s}`;
}

function make(d) { return d === 0 ? new Node(null, null) : new Node(make(d - 1), make(d - 1)); }
function check(n) { return n.l === null ? 1 : 1 + check(n.l) + check(n.r); }
function trees(D = 18, I = 20) {
  let t = 0;
  for (let k = 0; k < I; k++) t += check(make(D));
  return t;
}

const BENCH = { noop: () => 0, fib: () => fib(38), mandel, hashmap, trees };
console.log(String(BENCH[process.argv[2]]()));
