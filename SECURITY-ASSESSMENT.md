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

## Critical code paths

The paths where untrusted input meets the compiler or the runtime, what an attacker
could try, and the checks in the code. Reviewed against the source on 2026-12-20;
problems found in such a review are fixed through the private process of
[SECURITY.md](SECURITY.md) and published as advisories after the fix.

| Code path | Untrusted input | What an attacker could try | Checks in the code |
|---|---|---|---|
| Package fetching (`suraes add`, builds without a lock) | Package URLs and revisions from `suraes.toml`, the fetched repository | Option injection into `git` (`--upload-pack=…`), `ext::` transports, paths that leave the cache, a changed package | `git` gets `--` before the URL and options that turn off hooks and unsafe transports; sources that start with `-` or contain `..`, `::` or a newline are refused; the files are summed with SHA-256 and checked against `suraes.lock` |
| Starting programs (C compiler, linker, `git`, Xcode, Gradle) | File names, package names, task names | Shell injection through a crafted name | Programs start through `posix_spawnp` with an argument list; where a shell is needed, values are passed as positional arguments (`"$1"`), never pasted into the script; Gradle task names are limited to letters, digits and `:-_.` |
| `suraes run --sandbox` (macOS) | A program the user did not write, such as one a model generated | Reading or writing outside the allowed folders, starting programs, the network, typing into the terminal | A deny-by-default sandbox profile; allowed paths that contain quotes, backslashes or newlines are refused so they cannot change the profile; injecting input into the terminal (`TIOCSTI`) was tested and is blocked |
| HTTP server in the runtime (`std.http`, `suraes serve`) | Requests from the network | Memory exhaustion, request smuggling, slow clients | Bodies up to 64 MiB, lines up to 64 KiB, at most 128 headers; chunked bodies and repeated `Content-Length` refused; a 30-second deadline per request |
| TLS client (`std.tls`, `std.http`) | Certificates and handshake messages from a server | A forged or misissued certificate, downgrade | The chain is checked against the system roots by default (dates, signatures, CA flag, at most 8 levels) and the leaf against the host name, with one-label wildcards only; turning either off has to be asked for in `Config`; ECDHE only; no roots found means no connection |
| Parsers of untrusted data (JSON, CSV, URL, regex, x509) | Bytes from files and the network | Out-of-bounds reads, unbounded recursion, catastrophic regex backtracking | Bounds-checked safe code, `unsafe` blocks kept few and reviewed; a linear-time regex engine; JSON, CSV, URL and regex fuzzed with AddressSanitizer |
| Editor and tool protocols (`suraes lsp`, `suraes chat --json`) | Messages from the editor over standard input | Malformed messages | They run as the user, speak only over standard input and output, and open no network port |

The compiler's own source is not public, so this assessment cannot be checked
line by line by others; the conformance suite, the fuzz targets and the signed,
provenance-carrying releases are what users can verify themselves.
