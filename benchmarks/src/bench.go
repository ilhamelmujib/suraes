package main

import (
	"fmt"
	"math"
	"os"
	"slices"
	"sort"
	"strconv"
	"strings"
)

type Node struct {
	l, r *Node
}

func fib(n uint32) uint64 {
	if n < 2 {
		return uint64(n)
	}
	return fib(n-1) + fib(n-2)
}

func mandel(n, m int) int64 {
	var total int64
	for y := 0; y < n; y++ {
		ci := 2.0*float64(y)/float64(n) - 1.0
		for x := 0; x < n; x++ {
			cr := 2.0*float64(x)/float64(n) - 1.5
			zr, zi := 0.0, 0.0
			i := 0
			for i < m && zr*zr+zi*zi <= 4.0 {
				t := zr*zr - zi*zi + cr
				zi = 2.0*zr*zi + ci
				zr = t
				i++
			}
			total += int64(i)
		}
	}
	return total
}

func hashmap(n int64) string {
	m := make(map[int64]int64)
	for i := int64(0); i < n; i++ {
		m[(i*31)%1000003] = i
	}
	var s int64
	for i := int64(0); i < n; i++ {
		if v, ok := m[(i*17)%1000003]; ok {
			s += v
		}
	}
	return fmt.Sprintf("%d %d", len(m), s)
}

func build(d int) *Node {
	if d == 0 {
		return &Node{}
	}
	return &Node{build(d - 1), build(d - 1)}
}

func check(n *Node) uint64 {
	if n.l != nil && n.r != nil {
		return 1 + check(n.l) + check(n.r)
	}
	return 1
}

func trees(d, it int) uint64 {
	var t uint64
	for k := 0; k < it; k++ {
		t += check(build(d))
	}
	return t
}

// nbody: the Benchmarks Game program (5 bodies, offset momentum)
type Body struct {
	x, y, z, vx, vy, vz, m float64
}

const (
	solarMass = 4 * math.Pi * math.Pi
	days      = 365.24
)

func energy(b []Body) float64 {
	e := 0.0
	for i := range b {
		e += 0.5 * b[i].m * (b[i].vx*b[i].vx + b[i].vy*b[i].vy + b[i].vz*b[i].vz)
		for j := i + 1; j < len(b); j++ {
			dx, dy, dz := b[i].x-b[j].x, b[i].y-b[j].y, b[i].z-b[j].z
			e -= b[i].m * b[j].m / math.Sqrt(dx*dx+dy*dy+dz*dz)
		}
	}
	return e
}

func nbody(steps int) string {
	b := []Body{
		{0, 0, 0, 0, 0, 0, solarMass},
		{4.84143144246472090e+00, -1.16032004402742839e+00, -1.03622044471123109e-01,
			1.66007664274403694e-03 * days, 7.69901118419740425e-03 * days, -6.90460016972063023e-05 * days,
			9.54791938424326609e-04 * solarMass},
		{8.34336671824457987e+00, 4.12479856412430479e+00, -4.03523417114321381e-01,
			-2.76742510726862411e-03 * days, 4.99852801234917238e-03 * days, 2.30417297573763929e-05 * days,
			2.85885980666130812e-04 * solarMass},
		{1.28943695621391310e+01, -1.51111514016986312e+01, -2.23307578892655734e-01,
			2.96460137564761618e-03 * days, 2.37847173959480950e-03 * days, -2.96589568540237556e-05 * days,
			4.36624404335156298e-05 * solarMass},
		{1.53796971148509165e+01, -2.59193146099879641e+01, 1.79258772950371181e-01,
			2.68067772490389322e-03 * days, 1.62824170038242295e-03 * days, -9.51592254519715870e-05 * days,
			5.15138902046611451e-05 * solarMass},
	}
	var px, py, pz float64
	for _, p := range b {
		px += p.vx * p.m
		py += p.vy * p.m
		pz += p.vz * p.m
	}
	b[0].vx, b[0].vy, b[0].vz = -px/solarMass, -py/solarMass, -pz/solarMass
	e0 := energy(b)
	for s := 0; s < steps; s++ {
		for i := range b {
			bi := &b[i]
			for j := i + 1; j < len(b); j++ {
				bj := &b[j]
				dx, dy, dz := bi.x-bj.x, bi.y-bj.y, bi.z-bj.z
				d2 := dx*dx + dy*dy + dz*dz
				mag := 0.01 / (d2 * math.Sqrt(d2))
				bi.vx -= dx * bj.m * mag
				bi.vy -= dy * bj.m * mag
				bi.vz -= dz * bj.m * mag
				bj.vx += dx * bi.m * mag
				bj.vy += dy * bi.m * mag
				bj.vz += dz * bi.m * mag
			}
		}
		for i := range b {
			p := &b[i]
			p.x += 0.01 * p.vx
			p.y += 0.01 * p.vy
			p.z += 0.01 * p.vz
		}
	}
	return fmt.Sprintf("%.9f %.9f", e0, energy(b))
}

// wordfreq: build a text of N words, count them, the 10 most frequent
func wordfreq(n int) string {
	const V = 5000
	vocab := make([]string, V)
	for k := range vocab {
		var w []byte
		for x := k + 1; x > 0; x /= 26 {
			w = append(w, byte('a'+x%26))
		}
		vocab[k] = string(w)
	}
	var sb strings.Builder
	var s uint64 = 42
	for i := 0; i < n; i++ {
		s = (s*1103515245 + 12345) % 2147483648
		sb.WriteString(vocab[(s>>16)%V])
		if i < n-1 {
			sb.WriteByte(' ')
		}
	}
	text := sb.String()
	counts := make(map[string]int)
	for _, w := range strings.Split(text, " ") {
		counts[w]++
	}
	type entry struct {
		w string
		c int
	}
	es := make([]entry, 0, len(counts))
	for w, c := range counts {
		es = append(es, entry{w, c})
	}
	sort.Slice(es, func(i, j int) bool {
		if es[i].c != es[j].c {
			return es[i].c > es[j].c
		}
		return es[i].w < es[j].w
	})
	parts := make([]string, 0, 10)
	for t := 0; t < 10 && t < len(es); t++ {
		parts = append(parts, es[t].w+":"+strconv.Itoa(es[t].c))
	}
	return strings.Join(parts, " ")
}

// sort: N pseudo-random integers, the standard sort
func sortbench(n int) string {
	v := make([]int64, n)
	var s uint64 = 42
	for i := range v {
		s = (s*1103515245 + 12345) % 2147483648
		v[i] = int64(s)
	}
	slices.Sort(v)
	return fmt.Sprintf("%d %d %d", v[0], v[n/2], v[n-1])
}

// matmul: C = A * B for n x n matrices of doubles (row-major, i-k-j loops)
func matmul(n int) string {
	a := make([]float64, n*n)
	b := make([]float64, n*n)
	c := make([]float64, n*n)
	for i := 0; i < n; i++ {
		for j := 0; j < n; j++ {
			a[i*n+j] = float64((i*7+j*3)%11 - 5)
			b[i*n+j] = float64((i*5+j*2)%13 - 6)
		}
	}
	for i := 0; i < n; i++ {
		ci := c[i*n : (i+1)*n]
		for k := 0; k < n; k++ {
			aik := a[i*n+k]
			bk := b[k*n : (k+1)*n]
			for j := range ci {
				ci[j] += aik * bk[j]
			}
		}
	}
	sum := 0.0
	for _, x := range c {
		sum += x
	}
	return fmt.Sprintf("%d %d", int64(sum), int64(c[17*n+42]))
}

func main() {
	if len(os.Args) < 2 {
		panic("bench name")
	}
	var r string
	switch b := os.Args[1]; b {
	case "noop":
		r = "0"
	case "fib":
		r = strconv.FormatUint(fib(38), 10)
	case "mandel":
		r = strconv.FormatInt(mandel(1000, 100), 10)
	case "hashmap":
		r = hashmap(1000000)
	case "trees":
		r = strconv.FormatUint(trees(18, 20), 10)
	case "nbody":
		r = nbody(1000000)
	case "wordfreq":
		r = wordfreq(3000000)
	case "sort":
		r = sortbench(1000000)
	case "matmul":
		r = matmul(500)
	default:
		panic("unknown bench " + b)
	}
	fmt.Println(r)
}
