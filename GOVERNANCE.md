# Governance

suraes is maintained by one person today. This file says who can change what, and how
that will change as the project grows.

## Members and access

| Member | Role | Access to sensitive resources |
|---|---|---|
| [@ilhamelmujib](https://github.com/ilhamelmujib) | Maintainer | Admin of this repository, of [setup-suraes](https://github.com/ilhamelmujib/setup-suraes), [suraes-template](https://github.com/ilhamelmujib/suraes-template), [suraes-packages](https://github.com/ilhamelmujib/suraes-packages) and the [Homebrew tap](https://github.com/ilhamelmujib/homebrew-tap); the private source repository of the compiler; the release signing key (the private half of [cosign.pub](cosign.pub)); the `ghcr.io/ilhamelmujib/suraes` image; private vulnerability reports |

Automated accounts: Dependabot opens pull requests for dependency updates, and GitHub
Actions runs the workflows in `.github/workflows/` with the least permissions each
needs. Neither can merge to `main`.

## Roles

- **Maintainer**: decides what goes into the language, the standard library and the
  tools; reviews and applies contributions; makes and signs releases; answers
  security reports ([SECURITY.md](SECURITY.md)); keeps the release key and the
  account credentials safe.
- **Contributor**: anyone who reports a bug, proposes a change or sends a pull
  request ([CONTRIBUTING.md](CONTRIBUTING.md)). Contributors need no access: pull
  requests are applied by the maintainer.

## Decisions

Changes to the language are discussed in an issue before code is written; the
maintainer decides, and records the decision in the issue and in the
[language reference](docs/reference/). Everything that reaches `main` goes through a
pull request whose checks must pass.

## Changes to access

A new maintainer is someone who has contributed regularly; they are added by the
existing maintainer, with the lowest permissions that do their job, and listed in
this file in the same change. Access that is no longer needed is removed, and this
file updated. If the release key is lost or exposed, a new key is made, `cosign.pub`
is replaced, and the change is announced in the release notes.
