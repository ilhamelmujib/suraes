#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <iostream>
#include <memory>
#include <string>
#include <string_view>
#include <unordered_map>
#include <utility>
#include <vector>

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

// nbody: the Benchmarks Game program (5 bodies, offset momentum)
struct Body { double x, y, z, vx, vy, vz, m; };

static double energy(const std::vector<Body> &b) {
    double e = 0;
    for (size_t i = 0; i < b.size(); i++) {
        e += 0.5 * b[i].m * (b[i].vx * b[i].vx + b[i].vy * b[i].vy + b[i].vz * b[i].vz);
        for (size_t j = i + 1; j < b.size(); j++) {
            double dx = b[i].x - b[j].x, dy = b[i].y - b[j].y, dz = b[i].z - b[j].z;
            e -= b[i].m * b[j].m / std::sqrt(dx * dx + dy * dy + dz * dz);
        }
    }
    return e;
}

static std::string nbody(int steps) {
    const double PI = 3.141592653589793, SOLAR_MASS = 4 * PI * PI, DAYS = 365.24;
    std::vector<Body> b = {
        {0, 0, 0, 0, 0, 0, SOLAR_MASS},
        {4.84143144246472090e+00, -1.16032004402742839e+00, -1.03622044471123109e-01,
         1.66007664274403694e-03 * DAYS, 7.69901118419740425e-03 * DAYS, -6.90460016972063023e-05 * DAYS,
         9.54791938424326609e-04 * SOLAR_MASS},
        {8.34336671824457987e+00, 4.12479856412430479e+00, -4.03523417114321381e-01,
         -2.76742510726862411e-03 * DAYS, 4.99852801234917238e-03 * DAYS, 2.30417297573763929e-05 * DAYS,
         2.85885980666130812e-04 * SOLAR_MASS},
        {1.28943695621391310e+01, -1.51111514016986312e+01, -2.23307578892655734e-01,
         2.96460137564761618e-03 * DAYS, 2.37847173959480950e-03 * DAYS, -2.96589568540237556e-05 * DAYS,
         4.36624404335156298e-05 * SOLAR_MASS},
        {1.53796971148509165e+01, -2.59193146099879641e+01, 1.79258772950371181e-01,
         2.68067772490389322e-03 * DAYS, 1.62824170038242295e-03 * DAYS, -9.51592254519715870e-05 * DAYS,
         5.15138902046611451e-05 * SOLAR_MASS},
    };
    double px = 0, py = 0, pz = 0;
    for (const Body &p : b) { px += p.vx * p.m; py += p.vy * p.m; pz += p.vz * p.m; }
    b[0].vx = -px / SOLAR_MASS; b[0].vy = -py / SOLAR_MASS; b[0].vz = -pz / SOLAR_MASS;
    double e0 = energy(b);
    const size_t n = b.size();
    for (int s = 0; s < steps; s++) {
        for (size_t i = 0; i < n; i++) {
            Body &bi = b[i];
            for (size_t j = i + 1; j < n; j++) {
                Body &bj = b[j];
                double dx = bi.x - bj.x, dy = bi.y - bj.y, dz = bi.z - bj.z;
                double d2 = dx * dx + dy * dy + dz * dz;
                double mag = 0.01 / (d2 * std::sqrt(d2));
                bi.vx -= dx * bj.m * mag; bi.vy -= dy * bj.m * mag; bi.vz -= dz * bj.m * mag;
                bj.vx += dx * bi.m * mag; bj.vy += dy * bi.m * mag; bj.vz += dz * bi.m * mag;
            }
        }
        for (Body &p : b) { p.x += 0.01 * p.vx; p.y += 0.01 * p.vy; p.z += 0.01 * p.vz; }
    }
    char buf[64];
    std::snprintf(buf, sizeof buf, "%.9f %.9f", e0, energy(b));
    return buf;
}

// wordfreq: build a text of N words, count them, the 10 most frequent
static std::string wordfreq(int N) {
    const int V = 5000;
    std::vector<std::string> vocab(V);
    for (int k = 0; k < V; k++)
        for (int x = k + 1; x > 0; x /= 26) vocab[k] += char('a' + x % 26);
    std::string text;
    uint64_t s = 42;
    for (int i = 0; i < N; i++) {
        s = (s * 1103515245 + 12345) % 2147483648ULL;
        text += vocab[(s >> 16) % V];
        if (i < N - 1) text += ' ';
    }
    std::unordered_map<std::string_view, int> counts;
    std::string_view rest = text;
    while (true) {
        size_t sp = rest.find(' ');
        counts[rest.substr(0, sp)]++;
        if (sp == std::string_view::npos) break;
        rest.remove_prefix(sp + 1);
    }
    std::vector<std::pair<std::string_view, int>> es(counts.begin(), counts.end());
    std::sort(es.begin(), es.end(), [](const auto &a, const auto &b) {
        return a.second != b.second ? a.second > b.second : a.first < b.first;
    });
    std::string out;
    for (size_t t = 0; t < 10 && t < es.size(); t++) {
        if (t) out += ' ';
        out += es[t].first;
        out += ':' + std::to_string(es[t].second);
    }
    return out;
}

// sort: N pseudo-random integers, the standard sort
static std::string sortbench(int N) {
    std::vector<int64_t> v(N);
    uint64_t s = 42;
    for (int i = 0; i < N; i++) { s = (s * 1103515245 + 12345) % 2147483648ULL; v[i] = (int64_t)s; }
    std::sort(v.begin(), v.end());
    return std::to_string(v[0]) + " " + std::to_string(v[N / 2]) + " " + std::to_string(v[N - 1]);
}

// matmul: C = A * B for n x n matrices of doubles (row-major, i-k-j loops)
static std::string matmul(int n) {
    std::vector<double> a(n * n), b(n * n), c(n * n, 0.0);
    for (int i = 0; i < n; i++)
        for (int j = 0; j < n; j++) {
            a[i * n + j] = double((i * 7 + j * 3) % 11 - 5);
            b[i * n + j] = double((i * 5 + j * 2) % 13 - 6);
        }
    for (int i = 0; i < n; i++)
        for (int k = 0; k < n; k++) {
            double aik = a[i * n + k];
            for (int j = 0; j < n; j++) c[i * n + j] += aik * b[k * n + j];
        }
    double sum = 0;
    for (double x : c) sum += x;
    return std::to_string((long long)sum) + " " + std::to_string((long long)c[17 * n + 42]);
}

int main(int argc, char **argv) {
    if (argc < 2) return 2;
    std::string b = argv[1];
    if (b == "noop") std::cout << "0\n";
    else if (b == "fib") std::cout << fib(38) << "\n";
    else if (b == "mandel") std::cout << mandel(1000, 100) << "\n";
    else if (b == "hashmap") std::cout << hashmap(1000000) << "\n";
    else if (b == "trees") std::cout << trees(18, 20) << "\n";
    else if (b == "nbody") std::cout << nbody(1000000) << "\n";
    else if (b == "wordfreq") std::cout << wordfreq(3000000) << "\n";
    else if (b == "sort") std::cout << sortbench(1000000) << "\n";
    else if (b == "matmul") std::cout << matmul(500) << "\n";
    else return 2;
    return 0;
}
