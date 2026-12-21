# Contributing to suraes

Thank you for helping. This repository is published from the maintainers' source
repository: it holds the standard library, the documentation, the examples, the
conformance suite and the VS Code extension, and the compiler is released as binaries
only ([LICENSE](LICENSE)). So contributions work a little differently from most
projects, as described below.

Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md).

## Reporting a bug

Open an [issue](https://github.com/ilhamelmujib/suraes/issues). Please give:

- the output of `suraes version`, and your operating system and processor;
- the smallest program that shows the problem, and the command you ran;
- what you expected and what happened instead (the whole error message).

A compiler crash, a wrong result, a leak reported in a correct program, or a program
that the [reference](docs/reference/) says is valid but `suraes check` rejects are all
bugs, even when there is a workaround.

**Security problems are not reported in issues**: follow [SECURITY.md](SECURITY.md)
(private vulnerability reporting).

## Asking for a feature

Open an issue that says what you want to write and why the language or the standard
library makes it hard today, with an example. A proposal that changes the language
is discussed in the issue before any code is written.

## Pull requests

Pull requests are welcome for:

- the standard library (`std/`, and the declarations in `prelude/`);
- the documentation (`docs/`) and the examples (`examples/`);
- the conformance suite (`conformance/`): a test that pins down what the reference
  says, or a bug it does not catch yet;
- the VS Code extension and the editor packages (`editors/`).

Because this repository is generated, a pull request is not merged here. A maintainer
applies it to the source repository, with you as an author (`Co-authored-by:`), and the
next sync brings it into this repository, which closes the pull request. Changes to
generated files (such as `CHANGELOG.md` entries or `releases/`) are made by the
maintainers; say in the pull request what the changelog should mention.

Before you send one:

- Format suraes code with `suraes fmt`, and follow the
  [coding conventions](docs/coding-conventions.md) and the
  [doc comment guide](docs/doc-comments.md): every public declaration has a `///`
  comment.
- Add or change a test: an `X.sur` with its `X.expect` in `conformance/tests/`, or an
  `@test` function. The compiler embeds the standard library, so the maintainers run
  the full test suite on a change to `std/` before it is applied.
- For `editors/`: `npm ci`, then `npm run check` in `editors/vscode`.
- Write in English, keep one change per pull request, and sign off each commit
  (`git commit -s`, see [Licensing](#licensing)).

## Building and testing

The compiler is not built from this repository: install a release
([install](https://ilhamelmujib.github.io/suraes/install.html)). With `suraes` on your
PATH:

- **Standard library and examples**: `suraes check`, `suraes run` and `suraes test`
  on the file or project; the compiler uses its embedded copy of `std/`, so a change
  to `std/` is tested by the maintainers' full suite before it is applied.
- **Conformance suite**: `cd conformance && suraes run run.sur`
  ([conformance/README.md](conformance/README.md)). The suite on `main` may describe
  features newer than the latest release.
- **Editor support** (`editors/`): Node.js 24 (the version CI uses); in `editors/vscode`,
  `npm ci`, then `npm run check` (type checks, lint, tests; the tests run `suraes`)
  and `npm run build`. `npm run package` makes the `.vsix`.
- **Fuzz targets** (`fuzz/`): [fuzz/README.md](fuzz/README.md); they build in the
  ClusterFuzzLite image with `.clusterfuzzlite/build.sh`.

### When tests run

- **Every commit of the development repository**: the full suite (the conformance
  tests, the tools' tests and the compiler's own tests), before the commit is made.
- **Every pull request and every change to `main` here**
  (`.github/workflows/ci.yml`): `npm run check` for the editor support, the
  dependency review, the DCO check and CodeQL; a pull request cannot be merged until
  they pass.
- **Nightly**: the fuzz targets (ClusterFuzzLite), and weekly the OpenSSF Scorecard.
- **Every release**: the full suite again, and each archive is run on its platform
  before it is published.

### Tests are part of a change

A change that fixes a bug adds a test that fails without the fix. A new feature, a
change of behaviour, or a new public function in the standard library adds or
updates tests that cover it (a conformance test, an `@test` function, or a test of
the editor support), and a pull request without them is not applied unless it says
why none is possible.

## Dependencies

- The standard library and the compiler use no third-party suraes packages; the
  compiler needs a C compiler and linker on the user's machine.
- Editor support: npm packages, declared in `editors/vscode/package.json` and locked
  in `package-lock.json`; install them with `npm ci`. Add a dependency only when the
  platform or a few lines of code cannot do the job, prefer packages that are widely
  used and maintained, and say why in the pull request.
- GitHub Actions are pinned to a full commit SHA, and container base images to a
  digest.
- Dependabot proposes updates every week. Because this repository is generated, the
  maintainer applies an update to the source repository and closes the Dependabot
  pull request; GitHub's dependency alerts and CodeQL watch for vulnerable
  dependencies.
- suraes projects themselves declare dependencies in `suraes.toml` and lock them, with
  a SHA-256 sum per package, in `suraes.lock`
  ([reference](docs/reference/06-modules-tooling.md#suraestoml)).

## Licensing

Every commit of a pull request must be signed off: add `-s` to `git commit`, which
ends the message with `Signed-off-by: Your Name <you@example.com>` (the name and email
of the commit's author). This certifies the
[Developer Certificate of Origin](https://developercertificate.org/): that you wrote
the change, or otherwise have the right to submit it under the project's license.
The "DCO sign-off" check fails on a commit without it; `git commit --amend -s` or
`git rebase --signoff main` adds it to commits already made.

By sending a contribution you agree that it is licensed under the
[Apache License 2.0](LICENSE-APACHE), as the code in this repository is, and that the
maintainers may include it in the `suraes` binaries, which are distributed under the
[suraes Binary License](LICENSE-BINARY.md).

The copyright and license of every file are recorded in [REUSE.toml](REUSE.toml)
([REUSE](https://reuse.software/) 3.3), with the license texts in [LICENSES/](LICENSES/):
files of the project need nothing more. A file that comes from someone else, such as
the benchmark programs in `benchmarks/others/`, gets its own entry there with its
authors and license, and that license's text goes in `LICENSES/`. The "REUSE
compliance" check runs `reuse lint` on every pull request.
