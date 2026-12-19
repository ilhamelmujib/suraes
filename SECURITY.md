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

suraes is pre-beta: only the latest release gets security fixes. Upgrade to it before
reporting, if you can.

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

From 0.6.1 on, every release also has `suraes-<version>.intoto.jsonl`: its
[SLSA provenance](https://slsa.dev/provenance/v1), signed with the same key, which
records the source commit and the builder each file comes from. To check an archive
against it:

```sh
cosign verify-blob-attestation --key cosign.pub --type slsaprovenance1 \
    --bundle suraes-<version>.intoto.jsonl suraes-<version>-<target>.tar.gz
```

The provenance is signed by the release key, not by an isolated build service, so it
meets SLSA Build Level 1.
