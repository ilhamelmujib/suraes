#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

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

int main(int argc, char **argv) {
    if (argc < 2) return 2;
    const char *b = argv[1];
    char buf[64];
    if (!strcmp(b, "noop")) puts("0");
    else if (!strcmp(b, "fib")) printf("%d\n", fib(38));
    else if (!strcmp(b, "mandel")) printf("%lld\n", mandel(1000, 100));
    else if (!strcmp(b, "hashmap")) { hashmap(1000000, buf); puts(buf); }
    else if (!strcmp(b, "trees")) printf("%lld\n", trees(18, 20));
    else return 2;
    return 0;
}
