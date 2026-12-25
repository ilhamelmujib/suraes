# How to structure a server

This is the pattern for every suraes server: new projects, examples and templates follow it. A program with
screens has a pattern of its own, [State in a ui app](https://github.com/ilhamelmujib/suraes-packages/blob/main/ui/STATE.md).
[Project layout](project-layout.md) says what is common to both.

`suraes new shop --kind server` writes a server that begins this way.

In a few words: **a folder for each feature, and in it `routes → service → repository`, with the rules in
`model`.** One use case is one method of a service and one transaction.

There is no MVI here. MVI is for a screen, which lives on and shows its state. A server receives a request, does
one thing, answers, and forgets it; what it knows is in the database.

## One request

```text
HTTP ──► routes ──► service ──► repository ──► database
                       │
                       └──► model: the types, and the rules that decide
```

| File | What it does | What it does not know |
|---|---|---|
| `model.sur` | The types, and the rules: functions from values to values | HTTP, SQL, the clock, anything that waits |
| `repository.sur` | All the SQL of the feature | who may do what, HTTP |
| `service.sur` | One method for each thing the feature does: checks who may, opens the transaction, asks the rules, stores | HTTP, SQL |
| `routes.sur` | Reads the request, calls one method, writes the answer | rules, SQL |
| `jobs.sur` | What is done later, or again and again | HTTP |

A feature has only the files it needs. Imports go one way: `model` ← `repository` ← `service` ← `routes`.

```text
src/
├── main.sur              reads the settings, opens the connections, starts
├── app.sur               builds the services and puts the routes together
├── accounts/             model · repository · service · routes
├── conversations/        model · repository · service · routes · jobs
└── platform/             config, database, errors, mail: what the features share
```

`main` chooses, `app` connects. A test calls the same functions of `app.sur` with parts of its own
([Passing dependencies](dependencies.md)).

## The transaction

**A use case that writes is one transaction. The service opens it, and in it there are three steps: read, ask the
rules, store.**

```suraes no-run
/// A message in conversation `id`.
public fun write(who: Caller, id: Int, body: String) -> Result[Message, AppError] {
    if let some(problem) = checkBody(body) {
        return err(AppError.invalid(problem))
    }
    let done = db.transaction { c ->
        let some(conv) = repository.conversation(c, id)? else { return ok(nil) }
        let m = repository.addMessage(c, id, who.id, body)?
        repository.setStatus(c, id, afterMessage(conv.status, who.isAgent()))?
        jobs.enqueue(c, "email.reply", m.id)?
        ok(some(m))
    }?
    let some(m) = done else { return err(AppError.notFound("no conversation {id}")) }
    ok(m)
}
```

- **A repository's functions take the connection** (`c`). They do not begin a transaction, so a service can use
  several of them in one.
- **The rule is a call to `model`** (`afterMessage`), so it is tested without a database.
- **Nothing slow is inside:** no HTTP call, no e-mail, no password hash. The transaction holds a connection and
  locks.
- **When two requests may change the same row,** read it with `for update`, or let a unique key decide.
- **A read has no rules to ask** and may be one query with joins. Do not load objects to throw most of them away.

## What must happen afterwards

| | How |
|---|---|
| It must happen: an e-mail, a message to another service | **A job, written in the same transaction** (an outbox). It exists exactly when the change does; a worker does it and tries again when it fails |
| It is nice to have: telling an open page | After the transaction has committed. A failure is logged, and the page catches up when it loads again |

A job may run twice (the worker stops between doing it and saying so). Make the second time harmless.

## Between features

- **A feature calls another one's service,** never its repository, and does not write to its tables. The rules of a
  table are then in one place.
- **A query that only reads may join** a table of another feature. That is what a database is good at.
- **Two features never import each other;** the compiler refuses it. Let one tell the other with a job, or move
  what they share to a third.
- **Features are not services of their own.** Start as one program. A feature with its own tables and one service in
  front of it can be moved out when there is a reason.

## Errors

A service returns `Result[T, AppError]`, and says what went wrong in the words of the application: `notFound`,
`invalid`, `forbidden`, `conflict`, `internal`. One function in `platform/errors.sur` gives each its HTTP status.
The text of an `internal` error goes to the log and never to the client. Something that belongs to somebody else is
`notFound`, so that nobody learns that it exists.

## When a repository is a protocol

Write it as functions. It becomes a protocol when there is a second implementation: SQLite on a laptop and
PostgreSQL in production, or memory in tests. Then one test, the *contract*, runs against each of them
([notes-service](https://github.com/ilhamelmujib/suraes-packages/tree/main/examples/notes-service)). With one
database, test the service against that database
([helpdesk](https://github.com/ilhamelmujib/suraes-packages/tree/main/examples/helpdesk)). What leaves the program
(mail, a payment, a language model) is a protocol from the start, since the tests need another one.

## Tests

| What | How | How many |
|---|---|---|
| the rules in `model` | plain values | many; they take no time |
| the services and their SQL | a real database, a schema for each test | one for each use case and each way it fails |
| the routes | `app.handle(web.request(…))`, no port | sign-in, statuses, the shape of the JSON |
| the program | `smoke.sh`: start it, one session with `curl` | one |

## A small server

A service with one feature is flat: `main.sur`, `app.sur`, a module with the rules, `repository.sur`
([payments-webhook](https://github.com/ilhamelmujib/suraes-packages/tree/main/examples/payments-webhook)). When
there is nothing to decide, a route may call the repository itself. Add `service.sur` with the first rule, and
folders with the second feature.

## Before you call a feature done

- [ ] There is no SQL outside `repository.sur`, and no HTTP outside `routes.sur`.
- [ ] Each use case that writes is one transaction, with nothing slow in it.
- [ ] What must happen afterwards is a job in that transaction, and may run twice.
- [ ] The service checks who may do it; a test tries as somebody who may not.
- [ ] The rules have tests with plain values, and the use case has one against the database.
- [ ] It writes to no other feature's tables.

## Prior art

- **Folders by feature, with one public face each:** [contexts](https://hexdocs.pm/phoenix/contexts.html) in Phoenix,
  the modules of [Spring Modulith](https://docs.spring.io/spring-modulith/reference/fundamentals.html), and
  [vertical slices](https://www.jimmybogard.com/vertical-slice-architecture/).
- **Read, decide, store in one transaction, with the decision apart:** Three Dots Labs compare the ways to do it in Go
  in [Database Transactions in Go with Layered Architecture](https://threedots.tech/post/database-transactions-in-go/).
  They prefer a repository method that is given a function (`UpdateFn`), which keeps the transaction out of the logic.
  Here the service opens it, because a use case often stores in more than one place, and the logic is kept out by
  living in `model`.
- **An event written with the change:** Spring Modulith's
  [event publication registry](https://docs.spring.io/spring-modulith/reference/events.html).
- **Dependencies as arguments, all routes in one place, tests through the whole program:** Mat Ryer,
  [How I write HTTP services in Go after 13 years](https://grafana.com/blog/how-i-write-http-services-in-go-after-13-years/).
- **No interface before the second implementation** is the usual complaint about layered servers, for instance in
  [Repository Nightmares](https://learn.microsoft.com/en-us/archive/blogs/cdndevs/repository-nightmares).

None of this was measured against the alternatives. It is a judgment, made from those sources and from writing the
examples.
