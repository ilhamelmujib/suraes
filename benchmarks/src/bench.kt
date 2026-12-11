// Kotlin/JVM port of the cross-language benchmark (same algorithms as Bench.java).

import java.util.Locale
import kotlin.math.sqrt

class Node(val l: Node?, val r: Node?)

fun fib(n: Int): Int = if (n < 2) n else fib(n - 1) + fib(n - 2)

fun mandel(n: Int, m: Int): Long {
    var total = 0L
    for (y in 0 until n) {
        val ci = 2.0 * y / n - 1.0
        for (x in 0 until n) {
            val cr = 2.0 * x / n - 1.5
            var zr = 0.0
            var zi = 0.0
            var i = 0
            while (i < m && zr * zr + zi * zi <= 4.0) {
                val t = zr * zr - zi * zi + cr
                zi = 2.0 * zr * zi + ci
                zr = t
                i++
            }
            total += i
        }
    }
    return total
}

fun hashmap(n: Int): String {
    val m = HashMap<Int, Int>()
    for (i in 0 until n) m[(i * 31) % 1000003] = i
    var s = 0L
    for (i in 0 until n) {
        val v = m[(i * 17) % 1000003]
        if (v != null) s += v
    }
    return "${m.size} $s"
}

fun make(d: Int): Node = if (d == 0) Node(null, null) else Node(make(d - 1), make(d - 1))

fun check(n: Node): Int = if (n.l == null) 1 else 1 + check(n.l) + check(n.r!!)

fun trees(d: Int, iters: Int): Long {
    var t = 0L
    for (k in 0 until iters) t += check(make(d))
    return t
}

class Body(
    var x: Double, var y: Double, var z: Double,
    var vx: Double, var vy: Double, var vz: Double,
    val m: Double,
)

val SOLAR_MASS = 4 * Math.PI * Math.PI
const val DAYS = 365.24

fun energy(b: Array<Body>): Double {
    var e = 0.0
    for (i in b.indices) {
        e += 0.5 * b[i].m * (b[i].vx * b[i].vx + b[i].vy * b[i].vy + b[i].vz * b[i].vz)
        for (j in i + 1 until b.size) {
            val dx = b[i].x - b[j].x
            val dy = b[i].y - b[j].y
            val dz = b[i].z - b[j].z
            e -= b[i].m * b[j].m / sqrt(dx * dx + dy * dy + dz * dz)
        }
    }
    return e
}

fun nbody(steps: Int): String {
    val b = arrayOf(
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
    )
    var px = 0.0
    var py = 0.0
    var pz = 0.0
    for (p in b) { px += p.vx * p.m; py += p.vy * p.m; pz += p.vz * p.m }
    b[0].vx = -px / SOLAR_MASS; b[0].vy = -py / SOLAR_MASS; b[0].vz = -pz / SOLAR_MASS
    val e0 = energy(b)
    val n = b.size
    repeat(steps) {
        for (i in 0 until n) {
            val bi = b[i]
            for (j in i + 1 until n) {
                val bj = b[j]
                val dx = bi.x - bj.x
                val dy = bi.y - bj.y
                val dz = bi.z - bj.z
                val d2 = dx * dx + dy * dy + dz * dz
                val mag = 0.01 / (d2 * sqrt(d2))
                bi.vx -= dx * bj.m * mag; bi.vy -= dy * bj.m * mag; bi.vz -= dz * bj.m * mag
                bj.vx += dx * bi.m * mag; bj.vy += dy * bi.m * mag; bj.vz += dz * bi.m * mag
            }
        }
        for (p in b) { p.x += 0.01 * p.vx; p.y += 0.01 * p.vy; p.z += 0.01 * p.vz }
    }
    return String.format(Locale.ROOT, "%.9f %.9f", e0, energy(b))
}

fun wordfreq(n: Int): String {
    val vocab = Array(5000) { k ->
        val w = StringBuilder()
        var x = k + 1
        while (x > 0) { w.append('a' + x % 26); x /= 26 }
        w.toString()
    }
    val text = StringBuilder()
    var s = 42L
    for (i in 0 until n) {
        s = (s * 1103515245L + 12345) % 2147483648L
        text.append(vocab[((s shr 16) % 5000).toInt()])
        if (i < n - 1) text.append(' ')
    }
    val counts = HashMap<String, Int>()
    for (w in text.split(' ')) counts[w] = (counts[w] ?: 0) + 1
    val top = counts.entries.sortedWith(compareByDescending<Map.Entry<String, Int>> { it.value }.thenBy { it.key })
    return top.take(10).joinToString(" ") { "${it.key}:${it.value}" }
}

fun sortbench(n: Int): String {
    val v = LongArray(n)
    var s = 42L
    for (i in 0 until n) { s = (s * 1103515245L + 12345) % 2147483648L; v[i] = s }
    v.sort()
    return "${v[0]} ${v[n / 2]} ${v[n - 1]}"
}

fun matmul(n: Int): String {
    val a = DoubleArray(n * n)
    val b = DoubleArray(n * n)
    val c = DoubleArray(n * n)
    for (i in 0 until n) {
        for (j in 0 until n) {
            a[i * n + j] = ((i * 7 + j * 3) % 11 - 5).toDouble()
            b[i * n + j] = ((i * 5 + j * 2) % 13 - 6).toDouble()
        }
    }
    for (i in 0 until n) {
        for (k in 0 until n) {
            val aik = a[i * n + k]
            for (j in 0 until n) c[i * n + j] += aik * b[k * n + j]
        }
    }
    var sum = 0.0
    for (x in c) sum += x
    return "${sum.toLong()} ${c[17 * n + 42].toLong()}"
}

fun main(args: Array<String>) {
    val r = when (args[0]) {
        "noop" -> "0"
        "fib" -> fib(38).toString()
        "mandel" -> mandel(1000, 100).toString()
        "hashmap" -> hashmap(1000000)
        "trees" -> trees(18, 20).toString()
        "nbody" -> nbody(1000000)
        "wordfreq" -> wordfreq(3000000)
        "sort" -> sortbench(1000000)
        "matmul" -> matmul(500)
        else -> throw IllegalArgumentException(args[0])
    }
    println(r)
}
