#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>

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

/* C has no standard hash map: hand-written open addressing, fixed capacity. */
typedef struct {
    int32_t *keys;
    int64_t *vals;
    size_t cap, len;
} Map;

static uint32_t hash32(uint32_t k) {
    k ^= k >> 16; k *= 0x7feb352dU;
    k ^= k >> 15; k *= 0x846ca68bU;
    k ^= k >> 16;
    return k;
}

static void map_init(Map *m, size_t cap) {
    m->cap = cap; m->len = 0;
    m->keys = malloc(cap * sizeof *m->keys);
    m->vals = malloc(cap * sizeof *m->vals);
    memset(m->keys, 0xff, cap * sizeof *m->keys); /* -1 = empty */
}

static void map_put(Map *m, int32_t k, int64_t v) {
    size_t mask = m->cap - 1, i = hash32((uint32_t)k) & mask;
    while (m->keys[i] != -1 && m->keys[i] != k) i = (i + 1) & mask;
    if (m->keys[i] == -1) { m->keys[i] = k; m->len++; }
    m->vals[i] = v;
}

static int map_get(const Map *m, int32_t k, int64_t *out) {
    size_t mask = m->cap - 1, i = hash32((uint32_t)k) & mask;
    while (m->keys[i] != -1) {
        if (m->keys[i] == k) { *out = m->vals[i]; return 1; }
        i = (i + 1) & mask;
    }
    return 0;
}

static void hashmap(int N, char *buf) {
    Map m;
    map_init(&m, 1u << 21);
    for (int i = 0; i < N; i++) map_put(&m, (i * 31) % 1000003, i);
    long long s = 0;
    int64_t v;
    for (int i = 0; i < N; i++)
        if (map_get(&m, (i * 17) % 1000003, &v)) s += v;
    sprintf(buf, "%zu %lld", m.len, s);
    free(m.keys); free(m.vals);
}

typedef struct Node { struct Node *l, *r; } Node;

static Node *make(int d) {
    Node *n = malloc(sizeof *n);
    if (d == 0) { n->l = n->r = NULL; }
    else { n->l = make(d - 1); n->r = make(d - 1); }
    return n;
}
static int check(const Node *n) { return n->l == NULL ? 1 : 1 + check(n->l) + check(n->r); }
static void free_tree(Node *n) { if (n->l) { free_tree(n->l); free_tree(n->r); } free(n); }

static long long trees(int D, int I) {
    long long t = 0;
    for (int k = 0; k < I; k++) { Node *n = make(D); t += check(n); free_tree(n); }
    return t;
}


/* ---- nbody: the Benchmarks Game program (5 bodies, offset momentum) ---- */
typedef struct { double x, y, z, vx, vy, vz, m; } Body;
#define PI 3.141592653589793
#define SOLAR_MASS (4 * PI * PI)
#define DAYS 365.24

static double energy(Body *b, int n) {
    double e = 0;
    for (int i = 0; i < n; i++) {
        e += 0.5 * b[i].m * (b[i].vx * b[i].vx + b[i].vy * b[i].vy + b[i].vz * b[i].vz);
        for (int j = i + 1; j < n; j++) {
            double dx = b[i].x - b[j].x, dy = b[i].y - b[j].y, dz = b[i].z - b[j].z;
            e -= b[i].m * b[j].m / sqrt(dx * dx + dy * dy + dz * dz);
        }
    }
    return e;
}

static void nbody(int steps, char *buf) {
    Body b[5] = {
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
    for (int i = 0; i < 5; i++) { px += b[i].vx * b[i].m; py += b[i].vy * b[i].m; pz += b[i].vz * b[i].m; }
    b[0].vx = -px / SOLAR_MASS; b[0].vy = -py / SOLAR_MASS; b[0].vz = -pz / SOLAR_MASS;
    double e0 = energy(b, 5);
    for (int s = 0; s < steps; s++) {
        for (int i = 0; i < 5; i++) {
            for (int j = i + 1; j < 5; j++) {
                double dx = b[i].x - b[j].x, dy = b[i].y - b[j].y, dz = b[i].z - b[j].z;
                double d2 = dx * dx + dy * dy + dz * dz;
                double mag = 0.01 / (d2 * sqrt(d2));
                b[i].vx -= dx * b[j].m * mag; b[i].vy -= dy * b[j].m * mag; b[i].vz -= dz * b[j].m * mag;
                b[j].vx += dx * b[i].m * mag; b[j].vy += dy * b[i].m * mag; b[j].vz += dz * b[i].m * mag;
            }
        }
        for (int i = 0; i < 5; i++) { b[i].x += 0.01 * b[i].vx; b[i].y += 0.01 * b[i].vy; b[i].z += 0.01 * b[i].vz; }
    }
    sprintf(buf, "%.9f %.9f", e0, energy(b, 5));
}

/* ---- wordfreq: build a text of N words, count them, the 10 most frequent ---- */
typedef struct { char *w; int len; int count; } Entry;

static uint64_t fnv(const char *p, int n) {
    uint64_t h = 1469598103934665603ULL;
    for (int i = 0; i < n; i++) { h ^= (unsigned char)p[i]; h *= 1099511628211ULL; }
    return h;
}

static int entry_cmp(const void *a, const void *b) {
    const Entry *x = a, *y = b;
    if (x->count != y->count) return y->count - x->count;
    int n = x->len < y->len ? x->len : y->len;
    int c = memcmp(x->w, y->w, n);
    return c ? c : x->len - y->len;
}

static void wordfreq(int N, char *out) {
    enum { V = 5000 };
    static char vocab[V][8];
    int vlen[V];
    for (int k = 0; k < V; k++) {
        int x = k + 1, n = 0;
        while (x > 0) { vocab[k][n++] = 'a' + x % 26; x /= 26; }
        vlen[k] = n;
    }
    /* the text */
    size_t cap = 1 << 16, len = 0;
    char *text = malloc(cap);
    uint64_t s = 42;
    for (int i = 0; i < N; i++) {
        s = (s * 1103515245 + 12345) % 2147483648ULL;
        int k = (int)((s >> 16) % V);
        if (len + 9 > cap) { cap *= 2; text = realloc(text, cap); }
        memcpy(text + len, vocab[k], vlen[k]); len += vlen[k];
        if (i < N - 1) text[len++] = ' ';
    }
    /* count: open addressing on (word) */
    size_t tcap = 1 << 14, used = 0;
    Entry *tab = calloc(tcap, sizeof *tab);
    size_t i = 0;
    while (i < len) {
        size_t j = i;
        while (j < len && text[j] != ' ') j++;
        int n = (int)(j - i);
        size_t h = fnv(text + i, n) & (tcap - 1);
        while (tab[h].w && !(tab[h].len == n && memcmp(tab[h].w, text + i, n) == 0)) h = (h + 1) & (tcap - 1);
        if (!tab[h].w) { tab[h].w = text + i; tab[h].len = n; used++; }
        tab[h].count++;
        i = j + 1;
    }
    Entry *es = malloc(used * sizeof *es);
    size_t m = 0;
    for (size_t h = 0; h < tcap; h++) if (tab[h].w) es[m++] = tab[h];
    qsort(es, m, sizeof *es, entry_cmp);
    char *o = out;
    for (int t = 0; t < 10 && t < (int)m; t++)
        o += sprintf(o, t ? " %.*s:%d" : "%.*s:%d", es[t].len, es[t].w, es[t].count);
    free(es); free(tab); free(text);
}

/* ---- sort: N pseudo-random integers, the standard sort ---- */
static int i64_cmp(const void *a, const void *b) {
    int64_t x = *(const int64_t *)a, y = *(const int64_t *)b;
    return (x > y) - (x < y);
}

static void sortbench(int N, char *out) {
    int64_t *v = malloc(N * sizeof *v);
    uint64_t s = 42;
    for (int i = 0; i < N; i++) { s = (s * 1103515245 + 12345) % 2147483648ULL; v[i] = (int64_t)s; }
    qsort(v, N, sizeof *v, i64_cmp);
    sprintf(out, "%lld %lld %lld", (long long)v[0], (long long)v[N / 2], (long long)v[N - 1]);
    free(v);
}

/* ---- matmul: C = A * B for n x n matrices of doubles (row-major, i-k-j loops) ---- */
static void matmul(int n, char *out) {
    double *a = malloc(n * n * sizeof *a), *b = malloc(n * n * sizeof *b), *c = calloc(n * n, sizeof *c);
    for (int i = 0; i < n; i++)
        for (int j = 0; j < n; j++) {
            a[i * n + j] = (double)((i * 7 + j * 3) % 11 - 5);
            b[i * n + j] = (double)((i * 5 + j * 2) % 13 - 6);
        }
    for (int i = 0; i < n; i++)
        for (int k = 0; k < n; k++) {
            double aik = a[i * n + k];
            for (int j = 0; j < n; j++) c[i * n + j] += aik * b[k * n + j];
        }
    double sum = 0;
    for (int i = 0; i < n * n; i++) sum += c[i];
    sprintf(out, "%lld %lld", (long long)sum, (long long)c[17 * n + 42]);
    free(a); free(b); free(c);
}

int main(int argc, char **argv) {
    if (argc < 2) return 2;
    const char *b = argv[1];
    static char buf[512];
    if (!strcmp(b, "noop")) puts("0");
    else if (!strcmp(b, "fib")) printf("%d\n", fib(38));
    else if (!strcmp(b, "mandel")) printf("%lld\n", mandel(1000, 100));
    else if (!strcmp(b, "hashmap")) { hashmap(1000000, buf); puts(buf); }
    else if (!strcmp(b, "trees")) printf("%lld\n", trees(18, 20));
    else if (!strcmp(b, "nbody")) { nbody(1000000, buf); puts(buf); }
    else if (!strcmp(b, "wordfreq")) { wordfreq(3000000, buf); puts(buf); }
    else if (!strcmp(b, "sort")) { sortbench(1000000, buf); puts(buf); }
    else if (!strcmp(b, "matmul")) { matmul(500, buf); puts(buf); }
    else return 2;
    return 0;
}
