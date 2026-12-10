// Kotlin/JVM port of the cross-language benchmark (same algorithms as Bench.java).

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

fun main(args: Array<String>) {
    val r = when (args[0]) {
        "noop" -> "0"
        "fib" -> fib(38).toString()
        "mandel" -> mandel(1000, 100).toString()
        "hashmap" -> hashmap(1000000)
        "trees" -> trees(18, 20).toString()
        else -> throw IllegalArgumentException(args[0])
    }
    println(r)
}
