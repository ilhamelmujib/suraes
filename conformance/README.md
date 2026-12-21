# suraes conformance suite

Programs that pin down what suraes does, so that anyone can check a `suraes` compiler
against the [language reference](../docs/reference/) without its source. Each test is
one of:

- **a program that must run**: `tests/**/X.sur` with `X.expect`, which gives the exit
  code, stdout and stderr of building and running it (or of `suraes check`), panics,
  leak checks and memory limits included;
- **a program that must be rejected**: `tests/typeErrors/X.sur`, which `suraes check`
  must refuse with the message on its first line (`// expect: <message>`).

They are the language tests of the suraes test suite, published as they are run before
every commit: `tests/misc/` (the language and the standard library), `tests/runtime/`,
`tests/typeck/` (type checking that succeeds), `tests/parse/` and `tests/typeErrors/`.
The tests of the tools (formatter, documentation, language server, packages) and of
the compiler's insides are not here.

## Running it

With `suraes` on your PATH ([install](https://ilhamelmujib.github.io/suraes/install.html)):

```sh
cd conformance
suraes run run.sur                         # every test
suraes run run.sur -- --suraes ~/bin/suraes # another compiler
suraes run run.sur -- closure json         # only the tests whose path contains a word
```

It prints `ok`, `FAILED` (with the first difference) or `skip` per test, then the
totals, and exits with 1 if a test failed. A test that needs something this machine
lacks (`@@@ needs python3`) is skipped. Programs run in `$TMPDIR/suraes-conformance`,
which the output writes as `<work>`.

## Versions

The suite on `main` describes the language on `main`, which may be ahead of the latest
release. To check a release, use the suite of its tag: for `v0.6.2`,
`https://github.com/ilhamelmujib/suraes/tree/v0.6.2/conformance` (from 0.6.2 on).

## The `.expect` format

```
@@@ cwd source          run in the folder of X.sur, not the working folder (optional)
@@@ needs python3       skip unless this is available (optional)
@@@ max-rss 8 MiB       the peak memory each run may take (optional)
@@@ run ARG…            or `@@@ check`, `@@@ build`; may repeat
@@@ code 101            the exit code (default 0)
@@@ stdout              then the text; `no-eol`: no final newline,
…                       `ignored`: not compared, `prefix`: stdout starts with it
@@@ stderr
…
```

Every program also runs with the runtime's leak check: what it allocated must be freed
when `main` returns, or the test fails.

## License

Apache License 2.0, like the rest of this repository.
