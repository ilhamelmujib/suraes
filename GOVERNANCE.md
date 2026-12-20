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
  account credentials safe, with two-factor authentication (passkeys or an
  authenticator app) on every account that has access.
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
this file in the same change. Before anyone is given access to a sensitive resource
(write access to a repository, the release key, package registries, security
reports), the maintainer reviews their history in the project: at least three months
of contributions that were reviewed and applied, no conduct problems, and an account
with two-factor authentication. Access is raised one step at a time (for example
triage, then write, then release), each step recorded here. Access that is no longer needed is removed, and this
file updated. If the release key is lost or exposed, a new key is made, `cosign.pub`
is replaced, and the change is announced in the release notes.

## Secrets and credentials

- **Where they live**: the release key is a cosign key pair; its private half is
  encrypted with a password and kept on the maintainer's machine, never in a
  repository. GitHub Actions secrets hold only what automation needs (the key's
  password for the release workflow, and a token to publish to this repository).
  Workflows otherwise use the short-lived `GITHUB_TOKEN`, read-only by default.
- **Who can use them**: only the maintainers listed above. Secrets are never printed
  in logs, committed, or given to workflows that run on pull requests from forks.
- **Tokens** are fine-grained, limited to the one repository and the permissions they
  need, and have an expiry date of at most one year; they are replaced before they
  expire.
- **Rotation**: every secret that someone could have seen is replaced at once when it
  may have been exposed, and when a person with access to it leaves the project. A
  new release key is announced as described in [SECURITY.md](SECURITY.md#who-signed-it).
- GitHub secret scanning with push protection stops secrets from being pushed by
  mistake.
