/* Test header for the type checker's C header reader. */
#ifndef FFI_H
#define FFI_H \
    1
#include <stddef.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef struct point { double x; double y; } point_t;
typedef unsigned long long u64_t;
typedef int (*cmp_fn)(const void*, const void*);
typedef enum { RED, GREEN } color;

// ordinary functions
double ffi_dist(double x, double y);
int ffi_sum(const int* xs, size_t n);
const char* ffi_name(int id);
void ffi_fill(unsigned char buf[], int n);
u64_t ffi_big(u64_t a);
color ffi_color(int k);
void ffi_sort(void* base, size_t n, cmp_fn cmp);
int ffi_cb(int (*f)(int), int x);
point_t ffi_point(double x, double y);
struct point* ffi_alloc(void);
long double ffi_ld(void);
int ffi_many(int a, int b, int c, int d, int e, int f, int g, int h, int i);
float ffi_floats(float a, float b) __attribute__((const));
int ffi_log(const char* fmt, ...);
static int ffi_hidden(int x) { return x; }
int ffi_defined(int x) { return x + 1; }
extern int ffi_counter;
unsigned ffi_u(unsigned x);
_Bool ffi_ok(signed char c);
char** ffi_argv(void);

#ifdef __cplusplus
}
#endif
#endif
