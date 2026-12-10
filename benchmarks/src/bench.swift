final class Node {
    let l: Node?
    let r: Node?
    init(_ l: Node?, _ r: Node?) { self.l = l; self.r = r }
}

func fib(_ n: Int) -> Int { n < 2 ? n : fib(n - 1) + fib(n - 2) }

func mandel(_ N: Int, _ M: Int) -> Int {
    var total = 0
    for y in 0..<N {
        let ci = 2.0 * Double(y) / Double(N) - 1.0
        for x in 0..<N {
            let cr = 2.0 * Double(x) / Double(N) - 1.5
            var zr = 0.0, zi = 0.0
            var i = 0
            while i < M && zr * zr + zi * zi <= 4.0 {
                let t = zr * zr - zi * zi + cr
                zi = 2.0 * zr * zi + ci
                zr = t
                i += 1
            }
            total += i
        }
    }
    return total
}

func hashmap(_ N: Int) -> String {
    var m = [Int: Int]()
    for i in 0..<N { m[(i * 31) % 1000003] = i }
    var s = 0
    for i in 0..<N {
        if let v = m[(i * 17) % 1000003] { s += v }
    }
    return "\(m.count) \(s)"
}

func make(_ d: Int) -> Node { d == 0 ? Node(nil, nil) : Node(make(d - 1), make(d - 1)) }

func check(_ n: Node) -> Int {
    if let l = n.l, let r = n.r { return 1 + check(l) + check(r) }
    return 1
}

func trees(_ D: Int, _ I: Int) -> Int {
    var t = 0
    for _ in 0..<I { t += check(make(D)) }
    return t
}

let r: String
switch CommandLine.arguments[1] {
case "noop": r = "0"
case "fib": r = String(fib(38))
case "mandel": r = String(mandel(1000, 100))
case "hashmap": r = hashmap(1_000_000)
case "trees": r = String(trees(18, 20))
default: fatalError("unknown bench")
}
print(r)
