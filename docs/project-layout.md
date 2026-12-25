# Project layout

How a suraes project is laid out: the few names that the tool knows, and the conventions
for everything inside `src/`. [Coding conventions](coding-conventions.md) is about the
code in a file; this page is about where the files go.

The aim is that someone who opens a project for the first time can tell what it does
from the names of its folders, and can find the code for a feature without a search.

## What the tool knows

`suraes` gives a meaning to these names and to no others:

```text
shop/
├── suraes.toml           the package: its name, version, and dependencies
├── suraes.lock           the exact version of each dependency (written by the tool)
├── src/
│   ├── main.sur          a program starts here (fun main), or
│   └── lib.sur           a package's public face, which other projects import
├── tests/
│   └── cart_test.sur     tests; other files here are helpers for the tests only
└── build/                what the tool writes; not committed
```

A file is a module and a folder is the parent of the modules in it:
`src/cart/prices.sur` is the module `cart.prices`
([Modules](reference/06-modules-tooling.md#61-modules)). Nothing else is fixed. The rest
of this page is convention.

`suraes new` writes this skeleton, with a README, an `ARCHITECTURE.md`, and a workflow
that runs the checks:

```sh
suraes new shop               # a program: src/main.sur and one module
suraes new money --kind lib   # a package: src/lib.sur
suraes new cashier --kind app    # an app with screens: src/notes/ is a first one
suraes new till --kind server    # an HTTP API: src/notes/ is a first feature
```

## Name folders for what the project does

Inside `src/`, the first level of folders is the list of things the project does. Each
folder holds everything one of them needs.

```text
src/
├── main.sur              reads the configuration and starts the parts
├── app.sur               puts the features together: routes, jobs, shared connections
├── accounts/
│   ├── model.sur         the types and the rules about them: what a valid name is
│   ├── repository.sur    the queries
│   ├── service.sur       what the feature does: sign up, sign in, add an agent
│   └── routes.sur        the HTTP handlers
├── conversations/
│   ├── model.sur
│   ├── repository.sur
│   ├── service.sur
│   ├── routes.sur
│   └── jobs.sur          work done later: emails, thumbnails
├── knowledge/
│   └── …
└── platform/
    ├── config.sur        what the features share and none of them owns
    ├── database.sur
    └── mail.sur
```

- **To add or change a feature you work in one folder.** To remove one you delete one
  folder and the line in `app.sur` that mentions it.
- **The folder names tell a newcomer what the program is:** a helpdesk has accounts,
  conversations, and a knowledge base. Folders named `models/`, `services/`, and
  `controllers/` would say only that it is a program.
- **A feature imports another feature's `public` items,** not its files' private parts,
  and two features do not import each other. When they seem to need to, the thing they
  share belongs to one of them or to `platform/`.
- **A program with other large parts beside its features** may keep the features
  together one level down. The helpdesk example has `src/modules/accounts/` and so on,
  next to `src/platform/` and `src/assistant/`.

The files inside a feature are named for the kind of work they do, in the same plain
words in every feature, so that the second feature you open reads like the first:

| File | What is in it |
|---|---|
| `model.sur` | The types of the feature and the rules about them: functions from values to values, and nothing that waits |
| `rules.sur` | The same rules in a file of their own, once there are enough of them |
| `repository.sur` | Reading and writing the database |
| `service.sur` | What the feature does, as the rest of the program calls it: it checks who may, asks the rules, and uses the repository |
| `routes.sur` | HTTP handlers: read the request, call the service, answer |
| `jobs.sur` | Work that runs later or on a timer |

A feature has only the files it needs. Use these words in place of `dao`, `usecase`,
`controller`, and `manager`: one word for each thing, the same in every project.
[How to structure a server](server-structure.md) is the whole pattern: what each file may
know, where a transaction begins, and how features talk to each other. An app with screens
has a pattern of its own: see [Apps](#apps).

### Layers as packages

A large app can go one step further and make each layer a package of its own, with its
own `suraes.toml`:

```text
app/              puts everything together, once
feature/          the screens
domain/           the types and rules, and what the screens may ask for, as protocols
data/             answers those protocols: the server first, a local database behind it
core/contract/    what the app and the server say to each other
core/network/     the HTTP client
server/
```

A package can import only the packages its `suraes.toml` names, so the compiler refuses
a screen that reaches for the HTTP client, or a `core` package that reaches up into
`feature`. In a single package that rule is a convention; here it is checked. The price
is a manifest for each layer, so this is for an app with several people on it. The
`voice-feed` example is built this way.

### When not to

A small program needs none of this. A tool with five modules keeps them flat in `src/`,
and a service that does one thing can name its folders for its steps. Feature folders
earn their place when a project has grown a second thing that it does. The
[examples](https://github.com/ilhamelmujib/suraes-packages/tree/main/examples) show
all of these: most are flat, `helpdesk` and `notes-service` are laid out by feature, and
`voice-feed` as packages.

## No catch-all modules

A module named `util`, `common`, `misc`, or `helpers` says where some code was put, not
what it does, and it grows without limit because nothing can be said not to belong in
it. `suraes lint` reports files and folders with these names and fails:

```text
$ suraes lint
src/util.sur: `util` says where code was put, not what it does
error: 1 catch-all module name(s): name a module for what it holds (`paths`, `retry`, `money`), or move each function next to the code that uses it
```

There are two ways out, and the second is the more common:

- the functions share a subject: name the module for it (`dates.sur`, `retry.sur`);
- they do not: move each one next to the only code that calls it, and make it private.

`platform/` is held to the same standard. Each module in it is named for one thing that
the features share (`config`, `database`, `mail`). When you cannot name what a module in
`platform/` holds, it is a `util` with a better address.

## Decisions apart from input and output

Put what the program *decides* in functions that take values and return values, and let
the code that reads and writes call them:

```suraes
/// What a late return costs: nothing for the first three days, then a part of the price
/// for each day, and never more than the price.
public fun lateFee(daysLate: Int, priceCents: Int) -> Int {
    if daysLate <= 3 {
        return 0
    }
    ((daysLate - 3) * priceCents / 20).min(priceCents)
}
```

A test of `lateFee` needs no database, no clock, and no server, so there can be many of
them and they run in milliseconds. The service that calls it reads the order from the
repository, asks the rule, and writes the answer. `Result` and `?` keep that code short enough
that it needs few tests of its own. This is why the rules live in `model.sur` or
`rules.sur`, apart from `repository.sur` and `service.sur`.

How a service gets its database, its mailer, and its clock, and how a test replaces them,
is described in [Passing dependencies](dependencies.md).

## Platform differences stay in the file

A function that differs by platform is written once for each, side by side, with `@cfg`:

```suraes
@cfg("android")
fun defaultServer() -> String = "http://10.0.2.2:8080"

@cfg("!android")
fun defaultServer() -> String = "http://127.0.0.1:8080"
```

There are no parallel source folders for each platform, and no declarations that are
promised in one place and given in another. Keep such functions few and small, behind a
name that the rest of the code can use without knowing the platform.

## ARCHITECTURE.md

Every project has a short `ARCHITECTURE.md` beside its README: what the project does in
two sentences, a table of where things are, and the rules that keep it that way.
`suraes new` writes a first one. A README is for someone who wants to *use* the project;
this file is for someone who is about to *change* it. It stays true only if it is short,
and if a change that makes it untrue changes it in the same commit.

## Apps

Every app made with the `ui` package, and every example and template of one, follows one
pattern:

- **Each screen is MVI:** `Intent` → `reduce` → `State`, and work as an `Effect`. A screen with
  a few values needs only signals.
- **A screen with a store is a folder:** `contract.sur`, `reducer.sur`, `store.sur`, `view.sur`
  and `components/`.
- **The layers follow Clean Architecture:** `app → feature → domain ← data → core`, as packages
  once the app is large.
- **Data that screens share has one source,** the repository, which tells every screen when
  something changed.

The [chapter of the tutorial](../learn/14-app-structure.md) introduces it, and
[State in a ui app](https://github.com/ilhamelmujib/suraes-packages/blob/main/ui/STATE.md) is
the whole standard.

## Prior art

- The skeleton that the tool knows (a manifest, `src/` with `main` or `lib`, `tests/`)
  is [Cargo's](https://doc.rust-lang.org/cargo/guide/project-layout.html), and leaving
  the inside of `src/` to convention is what Cargo and
  [Go](https://go.dev/doc/modules/layout) both do.
- Folders named for what the program does:
  [Screaming Architecture](https://blog.cleancoder.com/uncle-bob/2011/09/30/Screaming-Architecture.html)
  (Robert C. Martin),
  [vertical slices](https://www.jimmybogard.com/vertical-slice-architecture/) (Jimmy
  Bogard), and [contexts](https://hexdocs.pm/phoenix/contexts.html) in Phoenix.
- No `util` or `common`: the Go blog's
  [Package names](https://go.dev/blog/package-names).
- `ARCHITECTURE.md`: Alex Kladov's
  [essay of that name](https://matklad.github.io/2021/02/06/ARCHITECTURE.md.html).
- Decisions apart from input and output is known as "functional core, imperative
  shell", from a talk by Gary Bernhardt.

None of these has been measured against the alternatives; they are the judgment of
people who have maintained large programs, and ours after writing the examples.
