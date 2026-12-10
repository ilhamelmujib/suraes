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

echo match ($argv[1]) {
    'noop' => '0',
    'fib' => fib(38),
    'mandel' => mandel(1000, 100),
    'hashmap' => hashmap(1000000),
    'trees' => trees(18, 20),
}, "\n";
