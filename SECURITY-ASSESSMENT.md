# Security assessment

Who and what acts on suraes, the interfaces its released software exposes, and the
security problems most likely to matter, with what is done about each. Maintained by
the maintainer ([GOVERNANCE.md](GOVERNANCE.md)); last reviewed 2026-12-20, for 0.6.
Report a problem through [SECURITY.md](SECURITY.md).

## Actors and actions

| Actor | Actions |
|---|---|
| Maintainer | Changes the private source repository; syncs this repository from it through pull requests whose checks must pass; builds release archives on their own machine, signs `SHA256SUMS` and the SLSA provenance with the release key, and uploads them to GitHub Releases; updates the Homebrew formula and the website |
| GitHub Actions (this repository) | Runs CI, CodeQL, OpenSSF Scorecard and ClusterFuzzLite on pull requests, on `main` and on a schedule; on a release, builds and pushes the container image to ghcr.io with SBOM and provenance attestations. Tokens are read-only unless a job needs more |
| Dependabot | Opens pull requests that update GitHub Actions, npm and Docker dependencies |
| Contributor | Opens issues and pull requests; has no write access |
| User | Downloads `suraes` (release archive, install script, Homebrew, container image, setup-suraes), verifies it, and runs it on their own source code |
| `suraes` | Reads source files and `suraes.toml`; fetches git packages; runs the C compiler and linker; writes binaries; runs the built program (`run`, `test`); optionally loads local AI models |
| A program built by suraes | Runs with the user's permissions, plus the suraes runtime linked into it |

## External interfaces of the released software

- **Command line**: `suraes <command>` with arguments, environment variables
  (`SURAES_*`, `CC`, `TMPDIR`, SDK paths), and the current folder.
- **Files read**: suraes source, `suraes.toml`, `suraes.lock`, C headers named by
  `import c`, GGUF and Whisper model files given with `--model`, WAV files.
- **Files written**: `build/`, binaries and libraries, the package cache
  (`~/.suraes/cache` or `$SURAES_CACHE`), caches in `$TMPDIR`, files rewritten by
  `fmt` and `ai`.
- **Programs started**: `git` (packages, `new`), the C compiler and linker (`cc`,
  `clang`, MinGW, Xcode, the Android NDK), Python for `import py`, and the program it
  built.
- **Network**: `git` fetches for packages (`suraes add`, builds without a lock or
  cache); `suraes serve` listens on HTTP, on 127.0.0.1:8080 unless `--host` says
  otherwise; programs reach the network only through what they call (`std.net`,
  `std.http`, `std.tls`).
- **Standard input and output**: `suraes lsp` (Language Server Protocol) and
  `suraes chat --json` (JSON lines) for editors.
- **Runtime ABI**: libraries from `build --lib` export `suraes_init`,
  `suraes_thread_attach`, `suraes_str_release` and the program's `@export` functions.

## Most likely and most damaging problems

| Problem | What is done |
|---|---|
| A tampered download (compromised mirror, man in the middle, replaced release asset) | HTTPS only; `SHA256SUMS` signed with cosign and checked by the install script, setup-suraes, the Dockerfile and the Homebrew formula; SLSA provenance for each archive ([SECURITY.md](SECURITY.md#verifying-a-release)) |
| Theft or misuse of the release key or the maintainer's accounts | The key is kept off the repository, encrypted with a password; GitHub secret scanning with push protection; branch protection on `main` (pull requests, required checks, no force push or deletion, enforced for admins). If the key leaks it is replaced (see [GOVERNANCE.md](GOVERNANCE.md#changes-to-access)) |
| A malicious or changed package dependency | Packages come from git, pinned in `suraes.lock` to a commit and a SHA-256 sum of their files; a file that no longer matches stops the build |
| Memory-safety bugs in the standard library or the runtime (parsers of untrusted input) | Safe code is checked by the compiler; `unsafe` marks the exceptions; the JSON, CSV, URL and regex parsers are fuzzed with AddressSanitizer (ClusterFuzzLite, nightly); the conformance suite runs leak checks on every test |
| Denial of service from crafted input (regular expressions, deep nesting, huge numbers) | The regex engine guarantees a linear-time search (no backtracking blow-up); fuzzing looks for hangs and crashes in the parsers |
| Untrusted programs, such as one a model wrote | `suraes run --sandbox` (macOS) runs a program without file access outside the folders allowed, without starting programs, and without network unless `--net`. Without it a program has the user's full permissions |
| `suraes serve` exposed to a network | It listens on 127.0.0.1 by default and accepts any API key: do not give it a public `--host` without a proxy that authenticates |
| Weak cryptography in `std.crypto` / `std.tls` | TLS 1.3 and 1.2 with ECDHE only; SHA-1 only where a protocol requires it; password hashing through `hashPassword`/`checkPassword` |
| Vulnerable dependencies of the editor extension | Locked with `package-lock.json`, updated by Dependabot, scanned by CodeQL and GitHub's dependency alerts |

The compiler's own source is not public, so this assessment cannot be checked
line by line by others; the conformance suite, the fuzz targets and the signed,
provenance-carrying releases are what users can verify themselves.
