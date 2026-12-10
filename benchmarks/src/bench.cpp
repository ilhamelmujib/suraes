#include <cstdio>
#include <iostream>
#include <memory>
#include <string>
#include <unordered_map>

static int fib(int n) { return n < 2 ? n : fib(n - 1) + fib(n - 2); }

static long long mandel(int N, int M) {
    long long total = 0;
    for (int y = 0; y < N; y++) {
        double ci = 2.0 * y / N - 1.0;
        for (int x = 0; x < N; x++) {
            double cr = 2.0 * x / N - 1.5;
            double zr = 0, zi = 0;
            int i = 0;
            while (i < M && zr * zr + zi * zi <= 4.0) {
                double t = zr * zr - zi * zi + cr;
                zi = 2.0 * zr * zi + ci;
                zr = t;
                i++;
            }
            total += i;
        }
    }
    return total;
}

static std::string hashmap(int N) {
    std::unordered_map<int, long long> m;
    for (int i = 0; i < N; i++) m[(i * 31) % 1000003] = i;
    long long s = 0;
    for (int i = 0; i < N; i++) {
        auto it = m.find((i * 17) % 1000003);
        if (it != m.end()) s += it->second;
    }
    return std::to_string(m.size()) + " " + std::to_string(s);
}

struct Node {
    std::unique_ptr<Node> l, r;
};

static std::unique_ptr<Node> make(int d) {
    auto n = std::make_unique<Node>();
    if (d > 0) { n->l = make(d - 1); n->r = make(d - 1); }
    return n;
}
static int check(const Node &n) { return !n.l ? 1 : 1 + check(*n.l) + check(*n.r); }

static long long trees(int D, int I) {
    long long t = 0;
    for (int k = 0; k < I; k++) t += check(*make(D));
    return t;
}

int main(int argc, char **argv) {
    if (argc < 2) return 2;
    std::string b = argv[1];
    if (b == "noop") std::cout << "0\n";
    else if (b == "fib") std::cout << fib(38) << "\n";
    else if (b == "mandel") std::cout << mandel(1000, 100) << "\n";
    else if (b == "hashmap") std::cout << hashmap(1000000) << "\n";
    else if (b == "trees") std::cout << trees(18, 20) << "\n";
    else return 2;
    return 0;
}
