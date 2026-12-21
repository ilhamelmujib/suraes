# Security policy

## Reporting a vulnerability

Please report security problems privately, not in a public issue:

**[Report a vulnerability](https://github.com/ilhamelmujib/suraes/security/advisories/new)**
(GitHub's private vulnerability reporting; only the maintainers see the report).

Include what you can of:

- the suraes version (`suraes version`) and the platform;
- the smallest program or input that shows the problem;
- what happens, what you expected, and what an attacker could do with it.

You will get an answer within 7 days. We aim to release a fix within 60 days of the
report, sooner for severe problems, and will agree the date of disclosure with you.
Once fixed, the problem is published as a GitHub security advisory and named in the
release notes, with credit to you unless you prefer otherwise.

## Scope

- the `suraes` compiler and the runtime it puts into compiled programs;
- the standard library (`std/`, `prelude/`);
- the VS Code extension (`editors/vscode/`);
- the release archives and the website.

Bugs in programs written in suraes belong to those programs, unless the cause is
suraes itself (for example a memory-safety bug in safe code, or a standard library
function that does not do what it documents).

## Supported versions

suraes is pre-beta. Each release is supported until the next one is published: fixes,
security fixes included, ship only in a new release, and a release stops getting
security updates on the day the next release appears. Upgrade to the latest release
before reporting, if you can. From 1.0 on, this section will give each release a
support period.

## How vulnerabilities are looked for

- **Dependencies** (software composition analysis): Dependabot alerts on this
  repository, and the "Dependency review" check on every pull request, which blocks a
  change that adds a dependency with a known vulnerability of high or critical
  severity. An alert of high or critical severity that affects released software is
  fixed (update, removal or mitigation) within 30 days and always before the next
  release; moderate and low ones in the next routine update. No release is made while
  such a high or critical alert is open. Dependencies must have an OSI-approved
  license compatible with the Apache License 2.0.
- **Code** (static analysis): CodeQL on every pull request, on `main` and weekly. A
  rule on `main` blocks a pull request with a CodeQL alert of high or critical
  security severity, or of severity "error". Medium and low alerts are triaged before
  the next release: fixed, or dismissed with the reason written in the alert.
- **Fuzzing**: the parsers of the standard library run under libFuzzer and
  AddressSanitizer nightly (`fuzz/`).
- **Vulnerabilities that do not affect suraes**: when a known vulnerability in a
  dependency does not affect suraes (the vulnerable code is not used, for example),
  it is recorded in an [OpenVEX](https://openvex.dev/) document, `vex.json` at the root
  of this repository, and named in the release notes. There have been none so far.

## Verifying a release

Every release has a `SHA256SUMS` file, signed with the release key
[`cosign.pub`](cosign.pub) (at the root of this repository) in
`SHA256SUMS.sigstore.json`. With [cosign](https://docs.sigstore.dev/cosign/system_config/installation/):

```sh
curl -fsSLO https://raw.githubusercontent.com/ilhamelmujib/suraes/main/cosign.pub
cosign verify-blob --key cosign.pub --bundle SHA256SUMS.sigstore.json SHA256SUMS
shasum -a 256 -c SHA256SUMS --ignore-missing
```

The first command says `Verified OK` only for the sums the maintainers signed; the
second checks the archives you downloaded against them.

### Who signed it

Releases are signed only by the maintainer named in [GOVERNANCE.md](GOVERNANCE.md),
with the key whose public half is `cosign.pub`. Check that the `cosign.pub` you
downloaded is that key: its SHA-256 fingerprint is

```
fc322d8390d7d0c04c1bd3cb97a942638f37e818c06e14bc382e476e4f7c9d6f
```

(`shasum -a 256 cosign.pub`; the fingerprint is also on the
[install page](https://ilhamelmujib.github.io/suraes/install.html)). A signature that
does not verify with this key was not made by the maintainer: do not use the files,
and report it. If the key ever has to change, the new key and its fingerprint are
announced in the release notes and in this file.

From 0.6.2 on, every release also has `suraes-<version>.intoto.jsonl`: its
[SLSA provenance](https://slsa.dev/provenance/v1), signed with the same key, which
records the source commit and the builder each file comes from. To check an archive
against it:

```sh
cosign verify-blob-attestation --key cosign.pub --type slsaprovenance1 \
    --bundle suraes-<version>.intoto.jsonl suraes-<version>-<target>.tar.gz
```

The provenance is signed by the release key, not by an isolated build service, so it
meets SLSA Build Level 1.

From the release after 0.6.0 on, every release also has its software bill of
materials, `suraes-<version>.spdx.json` (SPDX 2.3): each archive and the extension
with their sums, the source commit, and what comes from others (the Unicode Character
Database tables in std.ai, the npm packages bundled into the extension). It is listed
in `SHA256SUMS`, so the signature above covers it.
