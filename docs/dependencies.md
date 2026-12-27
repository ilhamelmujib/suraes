# Passing dependencies

How the parts of a Suraes program get the things they use: a database, a mail server, a
clock. In other languages this is called dependency injection, and often comes with a
framework. In Suraes it is a protocol and a parameter, and there is nothing to install.
[Project layout](project-layout.md) says where the files go; this page is about how the
parts in them are connected.

The rule is one sentence: **code that needs something from outside receives it, and
`main` decides what it receives.**

## An example

A program reminds customers of invoices they have not paid. It needs two things from
outside: a way to send e-mail, and today's date.

`src/mail.sur` says what the program needs from e-mail, as a protocol, with one
implementation:

```suraes
//! Sending e-mail.

/// What the program needs from e-mail, and nothing more.
public protocol Mailer {
    fun send(to: String, text: String) -> Result[(), Error]
}

/// Prints each message, for a laptop without a mail server.
public class LogMailer: Mailer {
    fun send(to: String, text: String) -> Result[(), Error] {
        print("mail to {to}: {text}")
        ok(())
    }
}
```

`src/reminders.sur` holds the work. Its fields are its dependencies, so the declaration
of the struct lists them all:

```suraes
//! Reminding customers of unpaid invoices.

import mail.{Mailer}

public struct Invoice {
    public email: String
    public dueDay: Int
}

public struct Reminders {
    public mailer: any Mailer
    /// Today, as a number of days.
    public today: () -> Int

    /// Writes to everyone whose invoice is late; how many messages were sent.
    public fun sendLate(invoices: [Invoice]) -> Result[Int, Error] {
        let day = today()
        var sent = 0
        for i in invoices {
            if i.dueDay < day {
                mailer.send(i.email, "Your invoice is {day - i.dueDay} days late.")?
                sent += 1
            }
        }
        ok(sent)
    }
}
```

`Reminders` does not know how a message is sent. It also does not read the clock: one
that did could be tested only by waiting for the right day.

`src/main.sur` chooses the implementations and connects the parts:

```suraes no-run
import std.time
import mail.{LogMailer}
import reminders.{Invoice, Reminders}

fun main() -> Result[(), Error] {
    let r = Reminders(mailer: LogMailer(), today: { Int(time.now()) / 86400 })
    let sent = r.sendLate([Invoice(email: "ana@example.com", dueDay: 20000)])?
    print("{sent} sent")
    ok(())
}
```

To send real e-mail, write a `SmtpMailer: Mailer` in a module of its own and change one
line of `main`. `reminders.sur` stays as it is.

A dependency that is left out does not compile, so a program that builds has all of its
parts:

```text
error: missing argument `mailer` for `Reminders`
 --> src/main.sur:6:22
  |
6 |     let r = Reminders(today={ Int(time.now()) / 86400 })
  |                      ^
```

## In tests

A test passes its own implementations, here a mailer that keeps what it was given and a
day that never changes. In `tests/reminders_test.sur`:

```suraes
import mail.{Mailer}
import reminders.{Invoice, Reminders}

/// Keeps the addresses it was given.
class MemoryMailer: Mailer {
    sent: [String] = []

    fun send(to: String, text: String) -> Result[(), Error] {
        sent.append(to)
        ok(())
    }
}

@fixture
fun mailer() -> MemoryMailer = MemoryMailer()

@test
fun remindsOnlyTheLate(mailer: MemoryMailer) -> Result[(), Error] {
    let r = Reminders(mailer: mailer, today: { 100 })
    let n = r.sendLate([Invoice(email: "late@example.com", dueDay: 97), Invoice(email: "early@example.com", dueDay: 103)])?
    assertEq(n, 1)
    assertEq(mailer.sent, ["late@example.com"])
    ok(())
}
```

The test needs no mail server and gives the same result every day. The `mailer`
parameter is filled by the [fixture](reference/06-modules-tooling.md#64-tests) of the
same name. This is the only place where Suraes fills in a parameter by itself, and it
works only in tests.

`MemoryMailer` is a class because the test and `Reminders` must share one object: the
test reads what `Reminders` wrote. When several tasks use the object at once, put its
state in a `Mutex`.

## Which form to use

| What is needed | Pass |
|---|---|
| A value: an address, a limit, a secret | the value itself, not the whole configuration |
| One operation: the time, a random number | a function, such as `() -> Int` |
| Several operations, with more than one implementation | a protocol, as `any Mailer` |
| Something with one implementation, such as another service of the program | its own type, without a protocol |

`any Mailer` chooses the implementation while the program runs, which is what a setting
in the environment needs, and costs a call through a table. That is nothing next to
sending a message. In a loop where the call itself is the work, use a type parameter,
`fun run[M: Mailer](mailer: M)`: it is compiled for each type
([Protocols and generics](reference/03-types.md#39-protocols-and-generics)).

**Do not write a protocol for every type.** It earns its place with the second
implementation, and one made for tests counts. Before that it is one more file to open
between a call and the code that it runs. Adding the protocol later changes the type of
a field, not the code that calls it.

**Do not pass what only decides.** A function from values to values needs no
replacement in a test, so call it directly. The more of the program is written that way
([Decisions apart from input and output](project-layout.md#decisions-apart-from-input-and-output)),
the less there is to pass.

## When the program grows

- **Connect the parts in one place.** `main` reads the configuration and opens the
  connections. When the list gets long, move the part that builds the services into a
  function in `app.sur` that takes the outside things and returns a struct of services.
  The tests call the same function with their own.
- **Do not pass that struct on.** A feature that receives all the services hides which
  ones it uses. Give each one only what it needs.
- **Many dependencies are a sign.** A service with eight of them probably does two
  things. Split it before you look for a way to pass them more easily.
- **Two services that need each other** cannot both be built first. Move what they share
  into a third, or let one of them receive a function.

The [helpdesk example](https://github.com/ilhamelmujib/suraes-packages/tree/main/examples/helpdesk)
does this at full size. Its `main.sur` chooses between SMTP and a mailer that prints, S3
and a folder, Redis and memory, and OpenAI and a fake model. `services` in `app.sur`
connects the features, and the tests call it with implementations that live in memory.

## Why there is no container

Frameworks such as Spring, Hilt, and Koin build the parts for you, from annotations or a
registry. Suraes has none, and does not need one: the lines that a container saves are
the ones in `main` that say what the program is made of. Written out, they are checked by
the compiler, "go to definition" follows them, and the order in which things start is the
order in which they are written.
