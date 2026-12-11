use std::collections::HashMap;
use std::env;

struct Node {
    l: Option<Box<Node>>,
    r: Option<Box<Node>>,
}

fn fib(n: u32) -> u64 {
    if n < 2 { n as u64 } else { fib(n - 1) + fib(n - 2) }
}

fn mandel(n: i32, m: i32) -> i64 {
    let mut total = 0i64;
    for y in 0..n {
        let ci = 2.0 * (y as f64) / (n as f64) - 1.0;
        for x in 0..n {
            let cr = 2.0 * (x as f64) / (n as f64) - 1.5;
            let (mut zr, mut zi) = (0.0f64, 0.0f64);
            let mut i = 0;
            while i < m && zr * zr + zi * zi <= 4.0 {
                let t = zr * zr - zi * zi + cr;
                zi = 2.0 * zr * zi + ci;
                zr = t;
                i += 1;
            }
            total += i as i64;
        }
    }
    total
}

fn hashmap(n: i64) -> String {
    let mut m: HashMap<i64, i64> = HashMap::new();
    for i in 0..n {
        m.insert((i * 31) % 1000003, i);
    }
    let mut s = 0i64;
    for i in 0..n {
        if let Some(v) = m.get(&((i * 17) % 1000003)) {
            s += v;
        }
    }
    format!("{} {}", m.len(), s)
}

fn make(d: u32) -> Box<Node> {
    if d == 0 {
        Box::new(Node { l: None, r: None })
    } else {
        Box::new(Node { l: Some(make(d - 1)), r: Some(make(d - 1)) })
    }
}

fn check(n: &Node) -> u64 {
    match (&n.l, &n.r) {
        (Some(l), Some(r)) => 1 + check(l) + check(r),
        _ => 1,
    }
}

fn trees(d: u32, it: u32) -> u64 {
    let mut t = 0;
    for _ in 0..it {
        t += check(&make(d));
    }
    t
}

// nbody: the Benchmarks Game program (5 bodies, offset momentum)
#[derive(Clone, Copy)]
struct Body {
    x: f64,
    y: f64,
    z: f64,
    vx: f64,
    vy: f64,
    vz: f64,
    m: f64,
}

const PI: f64 = 3.141592653589793;
const SOLAR_MASS: f64 = 4.0 * PI * PI;
const DAYS: f64 = 365.24;

fn energy(b: &[Body]) -> f64 {
    let mut e = 0.0;
    for i in 0..b.len() {
        e += 0.5 * b[i].m * (b[i].vx * b[i].vx + b[i].vy * b[i].vy + b[i].vz * b[i].vz);
        for j in i + 1..b.len() {
            let (dx, dy, dz) = (b[i].x - b[j].x, b[i].y - b[j].y, b[i].z - b[j].z);
            e -= b[i].m * b[j].m / (dx * dx + dy * dy + dz * dz).sqrt();
        }
    }
    e
}

fn body(x: f64, y: f64, z: f64, vx: f64, vy: f64, vz: f64, m: f64) -> Body {
    Body { x, y, z, vx: vx * DAYS, vy: vy * DAYS, vz: vz * DAYS, m: m * SOLAR_MASS }
}

fn nbody(steps: u32) -> String {
    let mut b = vec![
        Body { x: 0.0, y: 0.0, z: 0.0, vx: 0.0, vy: 0.0, vz: 0.0, m: SOLAR_MASS },
        body(4.84143144246472090e+00, -1.16032004402742839e+00, -1.03622044471123109e-01,
             1.66007664274403694e-03, 7.69901118419740425e-03, -6.90460016972063023e-05,
             9.54791938424326609e-04),
        body(8.34336671824457987e+00, 4.12479856412430479e+00, -4.03523417114321381e-01,
             -2.76742510726862411e-03, 4.99852801234917238e-03, 2.30417297573763929e-05,
             2.85885980666130812e-04),
        body(1.28943695621391310e+01, -1.51111514016986312e+01, -2.23307578892655734e-01,
             2.96460137564761618e-03, 2.37847173959480950e-03, -2.96589568540237556e-05,
             4.36624404335156298e-05),
        body(1.53796971148509165e+01, -2.59193146099879641e+01, 1.79258772950371181e-01,
             2.68067772490389322e-03, 1.62824170038242295e-03, -9.51592254519715870e-05,
             5.15138902046611451e-05),
    ];
    let (mut px, mut py, mut pz) = (0.0, 0.0, 0.0);
    for p in &b {
        px += p.vx * p.m;
        py += p.vy * p.m;
        pz += p.vz * p.m;
    }
    b[0].vx = -px / SOLAR_MASS;
    b[0].vy = -py / SOLAR_MASS;
    b[0].vz = -pz / SOLAR_MASS;
    let e0 = energy(&b);
    let n = b.len();
    for _ in 0..steps {
        for i in 0..n {
            let (head, tail) = b.split_at_mut(i + 1);
            let bi = &mut head[i];
            for bj in tail.iter_mut() {
                let (dx, dy, dz) = (bi.x - bj.x, bi.y - bj.y, bi.z - bj.z);
                let d2 = dx * dx + dy * dy + dz * dz;
                let mag = 0.01 / (d2 * d2.sqrt());
                bi.vx -= dx * bj.m * mag;
                bi.vy -= dy * bj.m * mag;
                bi.vz -= dz * bj.m * mag;
                bj.vx += dx * bi.m * mag;
                bj.vy += dy * bi.m * mag;
                bj.vz += dz * bi.m * mag;
            }
        }
        for p in b.iter_mut() {
            p.x += 0.01 * p.vx;
            p.y += 0.01 * p.vy;
            p.z += 0.01 * p.vz;
        }
    }
    format!("{:.9} {:.9}", e0, energy(&b))
}

// wordfreq: build a text of N words, count them, the 10 most frequent
fn wordfreq(n: usize) -> String {
    const V: u64 = 5000;
    let vocab: Vec<String> = (1..=V)
        .map(|k| {
            let mut w = String::new();
            let mut x = k;
            while x > 0 {
                w.push((b'a' + (x % 26) as u8) as char);
                x /= 26;
            }
            w
        })
        .collect();
    let mut text = String::new();
    let mut s: u64 = 42;
    for i in 0..n {
        s = (s * 1103515245 + 12345) % 2147483648;
        text.push_str(&vocab[((s >> 16) % V) as usize]);
        if i < n - 1 {
            text.push(' ');
        }
    }
    let mut counts: HashMap<&str, i64> = HashMap::new();
    for w in text.split(' ') {
        *counts.entry(w).or_insert(0) += 1;
    }
    let mut es: Vec<(&str, i64)> = counts.into_iter().collect();
    es.sort_unstable_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(b.0)));
    es.iter().take(10).map(|(w, c)| format!("{}:{}", w, c)).collect::<Vec<_>>().join(" ")
}

// sort: N pseudo-random integers, the standard sort
fn sortbench(n: usize) -> String {
    let mut s: u64 = 42;
    let mut v: Vec<i64> = (0..n)
        .map(|_| {
            s = (s * 1103515245 + 12345) % 2147483648;
            s as i64
        })
        .collect();
    v.sort_unstable();
    format!("{} {} {}", v[0], v[n / 2], v[n - 1])
}

// matmul: C = A * B for n x n matrices of doubles (row-major, i-k-j loops)
fn matmul(n: usize) -> String {
    let mut a = vec![0.0f64; n * n];
    let mut b = vec![0.0f64; n * n];
    let mut c = vec![0.0f64; n * n];
    for i in 0..n {
        for j in 0..n {
            a[i * n + j] = ((i * 7 + j * 3) % 11) as f64 - 5.0;
            b[i * n + j] = ((i * 5 + j * 2) % 13) as f64 - 6.0;
        }
    }
    for i in 0..n {
        let ci = &mut c[i * n..(i + 1) * n];
        for k in 0..n {
            let aik = a[i * n + k];
            let bk = &b[k * n..(k + 1) * n];
            for (cij, bkj) in ci.iter_mut().zip(bk) {
                *cij += aik * bkj;
            }
        }
    }
    let sum: f64 = c.iter().sum();
    format!("{} {}", sum as i64, c[17 * n + 42] as i64)
}

fn main() {
    let b = env::args().nth(1).expect("bench name");
    let r = match b.as_str() {
        "noop" => "0".to_string(),
        "fib" => fib(38).to_string(),
        "mandel" => mandel(1000, 100).to_string(),
        "hashmap" => hashmap(1_000_000),
        "trees" => trees(18, 20).to_string(),
        "nbody" => nbody(1_000_000),
        "wordfreq" => wordfreq(3_000_000),
        "sort" => sortbench(1_000_000),
        "matmul" => matmul(500),
        _ => panic!("unknown bench {b}"),
    };
    println!("{r}");
}
