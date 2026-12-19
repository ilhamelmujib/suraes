// The bridge between libFuzzer and a suraes fuzz target (fuzz/<target>.sur).
//
// The suraes runtime owns `main`: it sets itself up, calls the program's main
// (`sr_main`), and checks for leaks when it returns. Here `sr_main` runs libFuzzer
// (linked without its own main) with the process's arguments, and libFuzzer calls
// the target's `suraes_fuzz_one` with each input.
#include <stddef.h>
#include <stdint.h>
#include <stdlib.h>

int64_t suraes_fuzz_one(const uint8_t *data, int64_t size);
int LLVMFuzzerRunDriver(int *argc, char ***argv,
                        int (*callback)(const uint8_t *data, size_t size));

static int saved_argc;
static char **saved_argv;

// glibc passes the arguments to the constructors in .init_array
__attribute__((constructor)) static void save_args(int argc, char **argv, char **envp) {
    (void)envp;
    saved_argc = argc;
    saved_argv = argv;
}

// The usual libFuzzer name, which the ClusterFuzzLite build check looks for.
int LLVMFuzzerTestOneInput(const uint8_t *data, size_t size) {
    suraes_fuzz_one(data, (int64_t)size);
    return 0;
}

void sr_main(void) {
    int code = LLVMFuzzerRunDriver(&saved_argc, &saved_argv, LLVMFuzzerTestOneInput);
    if (code != 0) {
        exit(code);
    }
}
