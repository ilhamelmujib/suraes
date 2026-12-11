import Foundation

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

struct Body {
    var x, y, z, vx, vy, vz, m: Double
}

let solarMass = 4 * Double.pi * Double.pi
let daysPerYear = 365.24

func energy(_ b: [Body]) -> Double {
    var e = 0.0
    for i in 0..<b.count {
        e += 0.5 * b[i].m * (b[i].vx * b[i].vx + b[i].vy * b[i].vy + b[i].vz * b[i].vz)
        for j in (i + 1)..<b.count {
            let dx = b[i].x - b[j].x, dy = b[i].y - b[j].y, dz = b[i].z - b[j].z
            e -= b[i].m * b[j].m / (dx * dx + dy * dy + dz * dz).squareRoot()
        }
    }
    return e
}

func nbody(_ steps: Int) -> String {
    var b: [Body] = [
        Body(x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, m: solarMass),
        Body(x: 4.84143144246472090e+00, y: -1.16032004402742839e+00, z: -1.03622044471123109e-01,
             vx: 1.66007664274403694e-03 * daysPerYear, vy: 7.69901118419740425e-03 * daysPerYear,
             vz: -6.90460016972063023e-05 * daysPerYear, m: 9.54791938424326609e-04 * solarMass),
        Body(x: 8.34336671824457987e+00, y: 4.12479856412430479e+00, z: -4.03523417114321381e-01,
             vx: -2.76742510726862411e-03 * daysPerYear, vy: 4.99852801234917238e-03 * daysPerYear,
             vz: 2.30417297573763929e-05 * daysPerYear, m: 2.85885980666130812e-04 * solarMass),
        Body(x: 1.28943695621391310e+01, y: -1.51111514016986312e+01, z: -2.23307578892655734e-01,
             vx: 2.96460137564761618e-03 * daysPerYear, vy: 2.37847173959480950e-03 * daysPerYear,
             vz: -2.96589568540237556e-05 * daysPerYear, m: 4.36624404335156298e-05 * solarMass),
        Body(x: 1.53796971148509165e+01, y: -2.59193146099879641e+01, z: 1.79258772950371181e-01,
             vx: 2.68067772490389322e-03 * daysPerYear, vy: 1.62824170038242295e-03 * daysPerYear,
             vz: -9.51592254519715870e-05 * daysPerYear, m: 5.15138902046611451e-05 * solarMass),
    ]
    var px = 0.0, py = 0.0, pz = 0.0
    for p in b { px += p.vx * p.m; py += p.vy * p.m; pz += p.vz * p.m }
    b[0].vx = -px / solarMass; b[0].vy = -py / solarMass; b[0].vz = -pz / solarMass
    let e0 = energy(b)
    let n = b.count
    for _ in 0..<steps {
        for i in 0..<n {
            for j in (i + 1)..<n {
                let dx = b[i].x - b[j].x, dy = b[i].y - b[j].y, dz = b[i].z - b[j].z
                let d2 = dx * dx + dy * dy + dz * dz
                let mag = 0.01 / (d2 * d2.squareRoot())
                b[i].vx -= dx * b[j].m * mag; b[i].vy -= dy * b[j].m * mag; b[i].vz -= dz * b[j].m * mag
                b[j].vx += dx * b[i].m * mag; b[j].vy += dy * b[i].m * mag; b[j].vz += dz * b[i].m * mag
            }
        }
        for i in 0..<n { b[i].x += 0.01 * b[i].vx; b[i].y += 0.01 * b[i].vy; b[i].z += 0.01 * b[i].vz }
    }
    return String(format: "%.9f %.9f", e0, energy(b))
}

func wordfreq(_ n: Int) -> String {
    var vocab = [String]()
    for k in 0..<5000 {
        var x = k + 1
        var w = ""
        while x > 0 { w.append(Character(UnicodeScalar(UInt8(97 + x % 26)))); x /= 26 }
        vocab.append(w)
    }
    var text = ""
    var s = 42
    for i in 0..<n {
        s = (s * 1103515245 + 12345) % 2147483648
        text += vocab[(s >> 16) % 5000]
        if i < n - 1 { text += " " }
    }
    var counts = [Substring: Int]()
    for w in text.split(separator: " ") { counts[w, default: 0] += 1 }
    let top = counts.sorted { $0.value != $1.value ? $0.value > $1.value : $0.key < $1.key }
    return top.prefix(10).map { "\($0.key):\($0.value)" }.joined(separator: " ")
}

func sortbench(_ n: Int) -> String {
    var v = [Int]()
    v.reserveCapacity(n)
    var s = 42
    for _ in 0..<n { s = (s * 1103515245 + 12345) % 2147483648; v.append(s) }
    v.sort()
    return "\(v[0]) \(v[n / 2]) \(v[n - 1])"
}

func matmul(_ n: Int) -> String {
    var a = [Double](repeating: 0, count: n * n)
    var b = [Double](repeating: 0, count: n * n)
    var c = [Double](repeating: 0, count: n * n)
    for i in 0..<n {
        for j in 0..<n {
            a[i * n + j] = Double((i * 7 + j * 3) % 11 - 5)
            b[i * n + j] = Double((i * 5 + j * 2) % 13 - 6)
        }
    }
    for i in 0..<n {
        for k in 0..<n {
            let aik = a[i * n + k]
            for j in 0..<n { c[i * n + j] += aik * b[k * n + j] }
        }
    }
    var sum = 0.0
    for x in c { sum += x }
    return "\(Int(sum)) \(Int(c[17 * n + 42]))"
}

let r: String
switch CommandLine.arguments[1] {
case "noop": r = "0"
case "fib": r = String(fib(38))
case "mandel": r = String(mandel(1000, 100))
case "hashmap": r = hashmap(1_000_000)
case "trees": r = String(trees(18, 20))
case "nbody": r = nbody(1_000_000)
case "wordfreq": r = wordfreq(3_000_000)
case "sort": r = sortbench(1_000_000)
case "matmul": r = matmul(500)
default: fatalError("unknown bench")
}
print(r)
