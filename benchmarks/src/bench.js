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

const PI = 3.141592653589793, SOLAR_MASS = 4 * PI * PI, DAYS = 365.24;
class Body {
  constructor(x, y, z, vx, vy, vz, m) {
    this.x = x; this.y = y; this.z = z; this.vx = vx; this.vy = vy; this.vz = vz; this.m = m;
  }
}

function energy(b) {
  let e = 0;
  for (let i = 0; i < b.length; i++) {
    const bi = b[i];
    e += 0.5 * bi.m * (bi.vx * bi.vx + bi.vy * bi.vy + bi.vz * bi.vz);
    for (let j = i + 1; j < b.length; j++) {
      const bj = b[j];
      const dx = bi.x - bj.x, dy = bi.y - bj.y, dz = bi.z - bj.z;
      e -= bi.m * bj.m / Math.sqrt(dx * dx + dy * dy + dz * dz);
    }
  }
  return e;
}

function nbody(steps = 1000000) {
  const b = [
    new Body(0, 0, 0, 0, 0, 0, SOLAR_MASS),
    new Body(4.84143144246472090e+00, -1.16032004402742839e+00, -1.03622044471123109e-01,
      1.66007664274403694e-03 * DAYS, 7.69901118419740425e-03 * DAYS, -6.90460016972063023e-05 * DAYS,
      9.54791938424326609e-04 * SOLAR_MASS),
    new Body(8.34336671824457987e+00, 4.12479856412430479e+00, -4.03523417114321381e-01,
      -2.76742510726862411e-03 * DAYS, 4.99852801234917238e-03 * DAYS, 2.30417297573763929e-05 * DAYS,
      2.85885980666130812e-04 * SOLAR_MASS),
    new Body(1.28943695621391310e+01, -1.51111514016986312e+01, -2.23307578892655734e-01,
      2.96460137564761618e-03 * DAYS, 2.37847173959480950e-03 * DAYS, -2.96589568540237556e-05 * DAYS,
      4.36624404335156298e-05 * SOLAR_MASS),
    new Body(1.53796971148509165e+01, -2.59193146099879641e+01, 1.79258772950371181e-01,
      2.68067772490389322e-03 * DAYS, 1.62824170038242295e-03 * DAYS, -9.51592254519715870e-05 * DAYS,
      5.15138902046611451e-05 * SOLAR_MASS),
  ];
  let px = 0, py = 0, pz = 0;
  for (const bi of b) { px += bi.vx * bi.m; py += bi.vy * bi.m; pz += bi.vz * bi.m; }
  b[0].vx = -px / SOLAR_MASS; b[0].vy = -py / SOLAR_MASS; b[0].vz = -pz / SOLAR_MASS;
  const e0 = energy(b);
  const n = b.length;
  for (let s = 0; s < steps; s++) {
    for (let i = 0; i < n; i++) {
      const bi = b[i];
      for (let j = i + 1; j < n; j++) {
        const bj = b[j];
        const dx = bi.x - bj.x, dy = bi.y - bj.y, dz = bi.z - bj.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        const mag = 0.01 / (d2 * Math.sqrt(d2));
        bi.vx -= dx * bj.m * mag; bi.vy -= dy * bj.m * mag; bi.vz -= dz * bj.m * mag;
        bj.vx += dx * bi.m * mag; bj.vy += dy * bi.m * mag; bj.vz += dz * bi.m * mag;
      }
    }
    for (const bi of b) { bi.x += 0.01 * bi.vx; bi.y += 0.01 * bi.vy; bi.z += 0.01 * bi.vz; }
  }
  return `${e0.toFixed(9)} ${energy(b).toFixed(9)}`;
}

// s * 1103515245 can exceed 2^53, so the multiplier is split into 16-bit halves
// to keep the result exact: (s * hi mod 2^15) * 2^16 + s * lo, all mod 2^31.
function lcg(s) {
  return (((s * 16838) % 32768) * 65536 + s * 20077 + 12345) % 2147483648;
}

function wordfreq(N = 3000000) {
  const V = 5000;
  const vocab = [];
  for (let k = 0; k < V; k++) {
    let x = k + 1, w = "";
    while (x > 0) { w += String.fromCharCode(97 + x % 26); x = Math.floor(x / 26); }
    vocab.push(w);
  }
  const parts = new Array(N);
  let s = 42;
  for (let i = 0; i < N; i++) {
    s = lcg(s);
    parts[i] = vocab[Math.floor(s / 65536) % V];
  }
  const text = parts.join(" ");
  const counts = new Map();
  for (const w of text.split(" ")) counts.set(w, (counts.get(w) || 0) + 1);
  const es = [...counts];
  es.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return es.slice(0, 10).map(([w, c]) => `${w}:${c}`).join(" ");
}

function sortbench(N = 1000000) {
  const v = new Float64Array(N);
  let s = 42;
  for (let i = 0; i < N; i++) { s = lcg(s); v[i] = s; }
  v.sort();
  return `${v[0]} ${v[N >> 1]} ${v[N - 1]}`;
}

function matmul(n = 500) {
  const a = new Float64Array(n * n), b = new Float64Array(n * n), c = new Float64Array(n * n);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      a[i * n + j] = (i * 7 + j * 3) % 11 - 5;
      b[i * n + j] = (i * 5 + j * 2) % 13 - 6;
    }
  for (let i = 0; i < n; i++)
    for (let k = 0; k < n; k++) {
      const aik = a[i * n + k];
      for (let j = 0; j < n; j++) c[i * n + j] += aik * b[k * n + j];
    }
  let sum = 0;
  for (let i = 0; i < n * n; i++) sum += c[i];
  return `${Math.trunc(sum)} ${Math.trunc(c[17 * n + 42])}`;
}

const BENCH = {
  noop: () => 0, fib: () => fib(38), mandel, hashmap, trees,
  nbody: () => nbody(1000000), wordfreq: () => wordfreq(3000000),
  sort: () => sortbench(1000000), matmul: () => matmul(500),
};
console.log(String(BENCH[process.argv[2]]()));
