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

fn main() {
    let b = env::args().nth(1).expect("bench name");
    let r = match b.as_str() {
        "noop" => "0".to_string(),
        "fib" => fib(38).to_string(),
        "mandel" => mandel(1000, 100).to_string(),
        "hashmap" => hashmap(1_000_000),
        "trees" => trees(18, 20).to_string(),
        _ => panic!("unknown bench {b}"),
    };
    println!("{r}");
}
