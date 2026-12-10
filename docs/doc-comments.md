# Doc comments

Doc comments document modules and declarations. Editors show them on hover
(`suraes lsp`), and the API reference is generated from them. The format follows
[KDoc](https://kotlinlang.org/docs/kotlin-doc.html): Markdown text plus block tags.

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

Only `pub` declarations are documented unless `--private` is given. `--check` reports
public declarations without documentation, unknown tags, `@param` names that are not
parameters, and links that do not resolve.

## Syntax

A doc comment is a run of lines starting with `///`, placed directly before the
declaration it documents:

```suraes
/// Returns the arithmetic mean of `xs`.
///
/// The mean of an empty list is `none`, not zero, so that callers cannot mistake
/// "no data" for a real average.
///
/// @param xs the values to average.
/// @return the mean, or `none` if `xs` is empty.
pub fn mean(xs: [Double]) -> Double? {
    if xs.isEmpty {
        return none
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
`trait`, `extension` blocks, constants, struct and class fields, and enum variants.

## Content

1. **Summary.** The first paragraph is one sentence that summarizes the declaration. It is
   shown in lists and on hover, so it must stand alone.
   - Functions: third person, starting with a verb: "Returns …", "Parses …", "Creates …".
   - Predicates: "Whether …" or "Returns `true` if …".
   - Types and fields: a noun phrase: "A dynamic JSON value." "The number of training epochs."
2. **Details.** Further paragraphs explain behavior, edge cases, complexity, and anything
   a caller must know. Don't repeat the signature.
3. **Examples.** Use fenced code blocks marked `suraes`. Examples must compile.
4. **Block tags** come last, one per line, in the order listed below.

Write in English, in full sentences, using Markdown: backticks for code, `*emphasis*`
sparingly, lists and tables where they help.

## Block tags

| Tag | Use |
|---|---|
| `@param name description` | Documents a parameter. Use it when the name and type don't say everything. |
| `@return description` | Documents the result of a function, including `none` and `err(…)` cases. |
| `@panics description` | When the function panics, e.g. "if `i` is out of bounds". |
| `@see target` | Points to a related declaration or URL. |
| `@since version` | The version that introduced the declaration. |
| `@deprecated description` | Marks the declaration as deprecated and says what to use instead. |

Tag descriptions start with a lowercase letter (they continue the sentence "`name` is …")
and end with a period. A description may continue on the following `///` lines, indented
by two spaces.

Tags are optional for simple declarations. A function whose summary already explains its
parameters and result needs no `@param` or `@return`. Public API in the standard library
documents every non-obvious parameter, every `none`/`err` result, and every panic.

## Links

Refer to other declarations in square brackets. Links are resolved like names in code:

- `[mean]`: a declaration in the same module or imported into it;
- `[Point.norm]`: a method or field of a type;
- `[std.fs.readText]`: a fully qualified name.

Use normal Markdown links for URLs: `[KDoc](https://kotlinlang.org/docs/kotlin-doc.html)`.

## Fields and variants

Document fields and enum variants with their own `///` comment:

```suraes
/// Training configuration.
pub struct Config {
    /// The number of passes over the training set.
    epochs: Int
    /// The step size used by the optimizer.
    learningRate: Double = 0.001
}

/// The result of comparing two values.
pub enum Ordering {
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
