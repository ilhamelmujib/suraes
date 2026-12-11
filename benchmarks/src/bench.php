<?php

final class Node
{
    public function __construct(public ?Node $l, public ?Node $r) {}
}

function fib(int $n): int { return $n < 2 ? $n : fib($n - 1) + fib($n - 2); }

function mandel(int $N, int $M): int
{
    $total = 0;
    for ($y = 0; $y < $N; $y++) {
        $ci = 2.0 * $y / $N - 1.0;
        for ($x = 0; $x < $N; $x++) {
            $cr = 2.0 * $x / $N - 1.5;
            $zr = 0.0; $zi = 0.0; $i = 0;
            while ($i < $M && $zr * $zr + $zi * $zi <= 4.0) {
                $t = $zr * $zr - $zi * $zi + $cr;
                $zi = 2.0 * $zr * $zi + $ci;
                $zr = $t;
                $i++;
            }
            $total += $i;
        }
    }
    return $total;
}

function hashmap(int $N): string
{
    $m = [];
    for ($i = 0; $i < $N; $i++) $m[($i * 31) % 1000003] = $i;
    $s = 0;
    for ($i = 0; $i < $N; $i++) {
        $k = ($i * 17) % 1000003;
        if (isset($m[$k])) $s += $m[$k];
    }
    return count($m) . " " . $s;
}

function make(int $d): Node { return $d === 0 ? new Node(null, null) : new Node(make($d - 1), make($d - 1)); }
function check(Node $n): int { return $n->l === null ? 1 : 1 + check($n->l) + check($n->r); }
function trees(int $D, int $I): int
{
    $t = 0;
    for ($k = 0; $k < $I; $k++) $t += check(make($D));
    return $t;
}

const SOLAR_MASS = 4 * M_PI * M_PI;
const DAYS = 365.24;

final class Body
{
    public function __construct(
        public float $x, public float $y, public float $z,
        public float $vx, public float $vy, public float $vz,
        public float $m,
    ) {}
}

/** @param Body[] $b */
function energy(array $b): float
{
    $e = 0.0;
    $n = count($b);
    for ($i = 0; $i < $n; $i++) {
        $bi = $b[$i];
        $e += 0.5 * $bi->m * ($bi->vx * $bi->vx + $bi->vy * $bi->vy + $bi->vz * $bi->vz);
        for ($j = $i + 1; $j < $n; $j++) {
            $bj = $b[$j];
            $dx = $bi->x - $bj->x; $dy = $bi->y - $bj->y; $dz = $bi->z - $bj->z;
            $e -= $bi->m * $bj->m / sqrt($dx * $dx + $dy * $dy + $dz * $dz);
        }
    }
    return $e;
}

function nbody(int $steps): string
{
    $b = [
        new Body(0.0, 0.0, 0.0, 0.0, 0.0, 0.0, SOLAR_MASS),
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
    $px = 0.0; $py = 0.0; $pz = 0.0;
    foreach ($b as $bi) { $px += $bi->vx * $bi->m; $py += $bi->vy * $bi->m; $pz += $bi->vz * $bi->m; }
    $b[0]->vx = -$px / SOLAR_MASS; $b[0]->vy = -$py / SOLAR_MASS; $b[0]->vz = -$pz / SOLAR_MASS;
    $e0 = energy($b);
    $n = count($b);
    for ($s = 0; $s < $steps; $s++) {
        for ($i = 0; $i < $n; $i++) {
            $bi = $b[$i];
            for ($j = $i + 1; $j < $n; $j++) {
                $bj = $b[$j];
                $dx = $bi->x - $bj->x; $dy = $bi->y - $bj->y; $dz = $bi->z - $bj->z;
                $d2 = $dx * $dx + $dy * $dy + $dz * $dz;
                $mag = 0.01 / ($d2 * sqrt($d2));
                $bi->vx -= $dx * $bj->m * $mag; $bi->vy -= $dy * $bj->m * $mag; $bi->vz -= $dz * $bj->m * $mag;
                $bj->vx += $dx * $bi->m * $mag; $bj->vy += $dy * $bi->m * $mag; $bj->vz += $dz * $bi->m * $mag;
            }
        }
        foreach ($b as $bi) { $bi->x += 0.01 * $bi->vx; $bi->y += 0.01 * $bi->vy; $bi->z += 0.01 * $bi->vz; }
    }
    return sprintf("%.9f %.9f", $e0, energy($b));
}

function wordfreq(int $N): string
{
    $V = 5000;
    $vocab = [];
    for ($k = 0; $k < $V; $k++) {
        $x = $k + 1; $w = '';
        while ($x > 0) { $w .= chr(97 + $x % 26); $x = intdiv($x, 26); }
        $vocab[] = $w;
    }
    $parts = [];
    $s = 42;
    for ($i = 0; $i < $N; $i++) {
        $s = ($s * 1103515245 + 12345) % 2147483648;
        $parts[] = $vocab[($s >> 16) % $V];
    }
    $text = implode(' ', $parts);
    unset($parts);
    $counts = [];
    foreach (explode(' ', $text) as $w) {
        $counts[$w] = ($counts[$w] ?? 0) + 1;
    }
    $es = [];
    foreach ($counts as $w => $c) $es[] = [(string)$w, $c];
    usort($es, fn($a, $b) => $b[1] <=> $a[1] ?: strcmp($a[0], $b[0]));
    $out = [];
    for ($t = 0; $t < 10 && $t < count($es); $t++) $out[] = $es[$t][0] . ':' . $es[$t][1];
    return implode(' ', $out);
}

function sortbench(int $N): string
{
    $v = [];
    $s = 42;
    for ($i = 0; $i < $N; $i++) {
        $s = ($s * 1103515245 + 12345) % 2147483648;
        $v[] = $s;
    }
    sort($v);
    return $v[0] . ' ' . $v[intdiv($N, 2)] . ' ' . $v[$N - 1];
}

function matmul(int $n): string
{
    $a = []; $b = [];
    for ($i = 0; $i < $n; $i++)
        for ($j = 0; $j < $n; $j++) {
            $a[] = (float)(($i * 7 + $j * 3) % 11 - 5);
            $b[] = (float)(($i * 5 + $j * 2) % 13 - 6);
        }
    $c = array_fill(0, $n * $n, 0.0);
    for ($i = 0; $i < $n; $i++) {
        $in = $i * $n;
        for ($k = 0; $k < $n; $k++) {
            $aik = $a[$in + $k];
            $kn = $k * $n;
            for ($j = 0; $j < $n; $j++) $c[$in + $j] += $aik * $b[$kn + $j];
        }
    }
    $sum = 0.0;
    foreach ($c as $x) $sum += $x;
    return (int)$sum . ' ' . (int)$c[17 * $n + 42];
}

echo match ($argv[1]) {
    'noop' => '0',
    'fib' => fib(38),
    'mandel' => mandel(1000, 100),
    'hashmap' => hashmap(1000000),
    'trees' => trees(18, 20),
    'nbody' => nbody(1000000),
    'wordfreq' => wordfreq(3000000),
    'sort' => sortbench(1000000),
    'matmul' => matmul(500),
}, "\n";
