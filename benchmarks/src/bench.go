package main

import (
	"fmt"
	"os"
	"strconv"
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
	default:
		panic("unknown bench " + b)
	}
	fmt.Println(r)
}
