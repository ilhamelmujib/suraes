# Doc comments

Doc comments document modules and declarations. Editors show them on hover
(`suraes lsp`), and the API reference is generated from them. Doc comments are Markdown:
sentences first, with a few tags for what is not a sentence.

## Generating documentation

`suraes doc` writes a static HTML site to `build/doc/`: an index, one page per module
with a summary table and the details of every declaration, highlighted signatures, and a
search box (press `/`).

```sh
suraes doc                     # the project's src/ modules
suraes doc src/geometry -o out # the modules in a folder, into out/
suraes doc --std               # the standard library
suraes doc --check             # report problems instead of writing files
```

Only `public` declarations are documented unless `--private` is given. `--check` reports
public declarations without documentation, unknown tags, `@param` names that are not
parameters, links that do not resolve, and examples that do not compile.

## Syntax

A doc comment is a run of lines starting with `///`, placed directly before the
declaration it documents:

```suraes
/// Returns the arithmetic mean of `xs`.
///
/// The mean of an empty list is `nil`, not zero, so that callers cannot mistake
/// "no data" for a real average.
public fun mean(xs: [Double]) -> Double? {
    if xs.isEmpty {
        return nil
    }
    some(xs.sum() / Double(xs.count))
}
```

A **module doc comment** uses `//!` lines at the very top of the file and describes the
module as a whole:

```suraes
//! Statistics helpers: mean, variance, and histograms.
//!
//! All functions take borrowed lists and never modify them.

import std.math
```

Doc comments can be attached to modules, functions, methods, `struct`, `enum`, `class`,
`protocol`, `extension` blocks, constants, struct and class fields, and enum variants.

## Content

1. **Summary.** The first paragraph is one sentence that summarizes the declaration. It is
   shown in lists and on hover, so it must stand alone.
   - Functions: third person, starting with a verb: "Returns …", "Parses …", "Creates …".
   - Predicates: "Whether …" or "Returns `true` if …".
   - Types and fields: a noun phrase: "A dynamic JSON value." "The number of training epochs."
2. **Details.** Further paragraphs explain behavior, edge cases, complexity, and anything
   a caller must know. Don't repeat the signature.
3. **Examples.** Use fenced code blocks marked `suraes`. An example that is a complete
   program (it has `fun main`) is compiled by `suraes doc --check`, with the modules of
   the project in reach, so it cannot fall behind the code. It is a program of its own:
   it imports the module it shows, as a user would (`import geometry` in a program,
   `import pkg.name` in a package). Mark a program that is wrong
   on purpose ```` ```suraes no-run ````. A fragment without `main` is not checked; keep
   it short, or make it a program.
4. **Tags** come last, one per line, in the order listed below. Most comments have
   none.

Write in English, in full sentences, using Markdown: backticks for code, `*emphasis*`
sparingly, lists and tables where they help.

## Parameters and results are described in sentences

Say what a parameter means and what comes back in the text itself, with the parameter's
name in backticks. A reader sees the signature beside the comment, so a sentence only
has to add what the names and types do not say:

```suraes
/// Returns the `count` largest values of `xs`, largest first.
///
/// If `xs` has fewer than `count` values, all of them are returned. Values that compare
/// equal keep the order they had in `xs`.
public fun largest(xs: [Double], count: Int) -> [Double] {
    xs.sorted().reversed().take(count)
}
```

A list of `@param` lines tends to repeat the signature ("`xs` the values") and to push
what matters, how the parameters relate, out of the text. Sentences can say it: "fewer
than `count`", "the order they had in `xs`".

The standard library documents every parameter that is not obvious, and every `nil` and
`err(…)` result, in this way.

## Tags

A tag is for a fact that tools use and that is not part of the description:

| Tag | Use |
|---|---|
| `@panics description` | When the function panics, e.g. "if `i` is out of bounds". |
| `@see target` | Points to a related declaration or URL. |
| `@since version` | The version that introduced the declaration. |
| `@deprecated description` | Marks the declaration as deprecated and says what to use instead. |

A tag's description starts with a lowercase letter and ends with a period. It may
continue on the following `///` lines, indented by two spaces.

`suraes doc` also reads `@param name description` and `@return description`, and many
older comments have them. In new code they have two uses:

- a function marked `@tool`, which a language model calls: its `@param` lines are what
  the model is told about each argument, so write one for every parameter;
- a function with so many parameters that each needs a line of its own.

Otherwise write sentences, and turn the tags of an older comment into sentences when you
change it.

## Links

Refer to other declarations in square brackets. Links are resolved like names in code:

- `[mean]`: a declaration in the same module or imported into it;
- `[Point.norm]`: a method or field of a type;
- `[std.fs.readText]`: a fully qualified name.

Use normal Markdown links for URLs: `[the guide](https://example.com/guide)`.

## Fields and variants

Document fields and enum variants with their own `///` comment:

```suraes
/// Training configuration.
public struct Config {
    /// The number of passes over the training set.
    epochs: Int
    /// The step size used by the optimizer.
    learningRate: Double = 0.001
}

/// The result of comparing two values.
public enum Ordering {
    /// The left value is smaller.
    less
    /// The values are equal.
    equal
    /// The left value is greater.
    greater
}
```

## Comments that are not documentation

Ordinary `//` comments explain implementation details and are not part of the API
reference. See [Coding conventions](coding-conventions.md#comments).
