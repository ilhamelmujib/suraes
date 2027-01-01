# 02 — Grammar (EBNF)

Notation:
- `{ x }` = zero or more
- `[ x ]` = optional
- `x | y` = alternative
- `"word"` = literal token
- `NL` = a newline that ends a statement (see [01 §1.2](01-lexical.md#12-whitespace-and-newlines)). `;` is equivalent to `NL`, except inside `[ … ]`, where `;` separates an array size (`[T; N]`, `[v; N]`).

`SEP` = `NL` or `,`. It separates struct members, enum variants, and `when`/`select` arms (arms are written one per line).

The same grammar in GBNF, the grammar format of llama.cpp and other local runtimes, is
[suraes.gbnf](suraes.gbnf): it is generated from this chapter by `tools/gengrammar.sur`
and can constrain a language model to write programs that parse.

## 2.1 Programs and items

```ebnf
program        = { NL } { item { NL } } ;

item           = { attribute } [ "public" | "internal" ] item_body ;
item_body      = import_decl | fn_decl | struct_decl | class_decl | enum_decl
               | protocol_decl | extend_decl | const_decl | type_alias | static_var | static_let ;

attribute      = "@" IDENT [ "(" [ arg_list ] ")" ] { NL } ;

import_decl    = "import" module_path [ "." ( "*" | "{" import_list "}" ) ] [ "as" IDENT ]
               | "import" ( "py" | "c" ) STRING [ "as" IDENT ] ;
                 (* "public" before an import passes the names on; it needs "*" or a list of names *)
module_path    = IDENT { "." name_after_dot } ;
name_after_dot = IDENT | KEYWORD ;                       (* keywords allowed after a dot: std.unsafe *)
import_list    = IDENT [ "as" IDENT ] { "," IDENT [ "as" IDENT ] } [ "," ] ;

const_decl     = "const" IDENT [ ":" type ] "=" expr ;
type_alias     = "typealias" IDENT [ generic_params ] "=" type ;
static_var     = "static" "var" IDENT ":" type "=" expr ;   (* a global variable; changed only inside `unsafe` *)
static_let     = "static" "let" IDENT ":" type "=" expr ;   (* a shared value made on first use (05 §B.6) *)
```

## 2.2 Functions

```ebnf
fn_decl        = fn_head [ block | "=" expr ] ;
                 (* without a body only inside a protocol and with `@extern("symbol")` *)
fn_head        = [ "static" | "mutating" ] [ "unsafe" ] "fun" ( IDENT | "take" ) [ generic_params ]
                 "(" [ param_list ] ")" [ result ] [ where_clause ] ;
result         = "->" type | "fails" [ type ] [ "->" type ] ;   (* fails E -> T = Result[T, E]; `fails` is contextual *)

param_list     = param { "," param } [ "," ] ;
param          = [ "inout" | "take" ] IDENT ":" type [ "=" expr ] ;

generic_params = "[" generic_param { "," generic_param } [ "," ] "]" ;
generic_param  = IDENT [ ":" bound ] [ "=" type ] ;            (* default: Result[T, E = Error] *)
bound          = "dim" | type { "+" type } ;
where_clause   = "where" IDENT ":" bound { "," IDENT ":" bound } ;
```

- `static fun` = a function belonging to the type (called as `Type.name()`). `mutating fun` = a method that may modify `self` (structs/enums only).
- A body `= expr` is shorthand for `{ expr }`.

## 2.3 User-defined types

```ebnf
struct_decl    = "struct" IDENT [ generic_params ] [ ":" type_list ] [ where_clause ]
                 "{" { NL } { member SEP { NL } } [ member ] "}" ;
class_decl     = "class"  IDENT [ generic_params ] [ ":" type_list ] [ where_clause ]
                 "{" { NL } { member SEP { NL } } [ member ] "}" ;
member         = { attribute } [ "public" | "internal" ] ( field | fn_decl | property | const_decl ) ;
field          = [ "let" ] IDENT ":" type [ "=" expr ] ;     (* `let`: never changes after the value is made *)
property       = [ "static" ] "var" IDENT ":" type block ;  (* computed, read without `()`;
                                                             `static`: of the type, `T.name` *)

enum_decl      = "enum" IDENT [ generic_params ] [ ":" type_list ] [ where_clause ]
                 "{" { NL } { enum_member SEP { NL } } [ enum_member ] "}" ;
enum_member    = [ "@default" { NL } ] variant | { attribute } [ "public" | "internal" ] ( fn_decl | property ) ;
variant        = ( IDENT | KEYWORD ) [ "(" [ variant_field { "," variant_field } [ "," ] ] ")" ] [ "fails" [ type ] ]
                 [ "=" ( [ "-" ] INT | STRING ) ] ;
                 (* a case may be named by a keyword: `.var(Int)`, written after a dot;
                    `= 200`: its raw value, in `enum Status: Int` or `enum Color: String` *)
variant_field  = { attribute } [ IDENT ":" ] type ;

protocol_decl  = "protocol" IDENT [ generic_params ] [ ":" type_list ]
                 "{" { NL } { protocol_item NL { NL } } [ protocol_item ] "}" ;
protocol_item  = { attribute } ( fn_decl | "var" IDENT ":" type [ block ] ) ;
                 (* a function or property without a body is a requirement; with one, a default *)

extend_decl    = "extension" type [ ":" type_list ] [ where_clause ]
                 "{" { NL } { extension_item NL { NL } } [ extension_item ] "}" ;
extension_item = { attribute } [ "public" | "internal" ] ( fn_decl | property ) ;

type_list      = type { "+" type } ;
```

## 2.4 Types

```ebnf
type           = base_type [ "?" ] [ "fails" [ type ] ] | "fails" [ type ] ;   (* `T fails E` = Result[T, E]; `fails` alone: Result[(), Failure] *)
base_type      = path [ type_args ]                       (* List[Int], Map[String, Float], Model *)
               | DTYPE [ "[" dim_list "]" ]               (* Float, Float[B, 784], Int64[?] = tensor *)
               | "[" type "]"                             (* [T]  = List[T] *)
               | "[" type ";" expr "]"                    (* [T; N] = fixed-size array *)
               | "[" type ":" type "]"                    (* [K: V] = Map[K, V] *)
               | "(" [ fn_part { "," fn_part } [ "," ] ] ")" [ result ]
               | "(" part_type "," part_type { "," part_type } [ "," ] ")"
                 (* () = unit; (T) = T; (A, B), (A,) and (a: A, b: B) = tuple; with `->`, a function type:
                    (Int) -> Int; -> () = no result; (inout Int) -> () may change what it is given *)
               | "any" path [ type_args ]                 (* existential: any Shape; `any` is contextual *)
               | "*" type                                 (* raw pointer, unsafe only *)
               | "weak" type                              (* weak reference to a class; `weak` is contextual *)
               | "Self" ;
fn_part        = [ "inout" ] type ;                      (* `inout` only in a function type *)
part_type      = IDENT ":" type ;                        (* a tuple with names for its parts *)
path           = IDENT { "." IDENT } ;
type_args      = "[" type_arg { "," type_arg } [ "," ] "]" ;
type_arg       = type | dim ;

DTYPE          = "Bool" | "Int8" | "Int16" | "Int32" | "Int64" | "UInt8" | "UInt16" | "UInt32" | "UInt64"
               | "Float16" | "BFloat16" | "Float" | "Float64" ;
dim_list       = dim { "," dim } [ "," ] ;
dim            = dim_term { ( "*" | "+" | "-" ) dim_term } ;
dim_term       = INT_LIT | IDENT | "?" | "(" dim ")" ;
```

## 2.5 Blocks and statements

```ebnf
block          = "{" { NL } { stmt NL { NL } } [ stmt ] "}" ;

stmt           = let_stmt | var_stmt | defer_stmt | do_stmt | item | expr_stmt ;

let_stmt       = "let" pattern [ ":" type ] "=" expr [ "else" else_block ] ;
var_stmt       = "var" pattern [ ":" type ] [ "=" expr [ "else" else_block ] ] ;
else_block     = block | "{" ( IDENT | "_" ) "->" { NL } { stmt NL { NL } } [ stmt ] "}" ;       (* the name is that of the error of a `Result` *)
                 (* `let … else`: the block has type Never, and there is no type annotation *)
expr_stmt      = expr [ ASSIGN_OP expr ] ;                 (* with ASSIGN_OP, an assignment: the left side must be
                                                              a place (variable, field, or index), or for `=` a
                                                              tuple of them, checked after parsing *)
defer_stmt     = "defer" ( block | expr ) ;
do_stmt        = "do" block ;                              (* standalone block that limits scope *)
```

A variable that is never read is a compile error ("declared but never used"). This
covers the names bound by `let`, `var`, `for`, comprehensions, and the patterns of `if
let`, `while let`, `when`, and `select`; assigning to a variable (`x = …`, `x += …`) does
not read it. Names starting with `_` (and `_` itself) are exempt, and so are function and
closure parameters. The error is reported only when the program has no other error;
`suraes repl` does not report it.

**Labelled loops.** A `for`, `while` or `loop` may have a label, `outer: for …`; `break outer`
and `continue outer` then leave or go on with that loop from any loop inside it, as in Kotlin,
Swift, Rust and Go. A label is unique among the loops around it, and a `par for` has none.

```suraes
rows: for row in grid {
    for cell in row {
        if cell == target {
            print("found")
            break rows
        }
    }
}
```

A `fun` declared inside a block is visible from its declaration to the end of that block. Like a closure, it may use the variables visible where it is declared (it gets a copy of each), and it may call itself. It cannot be generic. Other declarations (`struct`, `enum`, `import`, …) are allowed only at the top level of a file.

## 2.6 Expressions

```ebnf
expr           = jump | coalesce_expr ;
jump           = "return" [ expr ] | "break" [ IDENT | expr ] | "continue" [ IDENT ] ;   (* `break outer`: a label *)
                 (* of type Never, so also a `when` arm, or the right side of `??`: `x ?? return 0` *)

if_expr        = "if" cond block [ "else" ( if_expr | block ) ] ;
cond           = cond_part { "&&" cond_part } ;             (* a part sees what those before it bound *)
cond_part      = expr_nomap | ( "let" | "var" ) pattern "=" expr_nomap  (* beside a `let`, `||` needs parentheses *)
               | ( "let" | "var" ) IDENT ;                  (* `if let x { … }` is `if let x = x { … }` *)
when_expr      = "when" expr_nomap "{" { NL } { when_arm SEP { NL } } [ when_arm ] "}"
               | "when" "{" { NL } { cond_arm SEP { NL } } [ cond_arm ] "}" ;
when_arm       = ( pattern | "else" ) [ "if" expr ] "->" arm_body ;
                 (* `else` matches the remaining values and comes last *)
cond_arm       = ( expr_nomap | "else" ) "->" arm_body ;
                 (* the first arm whose condition is true; `else`, if present, comes last *)
select_expr    = "select" "{" { NL } { select_arm SEP { NL } } [ select_arm ] "}" ;
select_arm     = ( ( IDENT | "_" ) "=" expr_nomap "." "receive" "(" ")" | "else" ) "->" arm_body ;
                 (* at least one receiving arm; `else`, if present, comes last *)
arm_body       = expr [ ASSIGN_OP expr ] | block ;          (* `.add -> total += 1`: an assignment on
                                                               one line is the block `{ total += 1 }` *)
label          = IDENT ":" ;                              (* `outer: for …`; not on `par for` *)
for_expr       = [ label ] [ "par" ] "for" pattern "in" expr_nomap block ;
while_expr     = [ label ] "while" cond block ;
loop_expr      = [ label ] "loop" block ;
scope_expr     = "scope" block ;
arena_expr     = "arena" block ;
unsafe_expr    = "unsafe" block ;
spawn_expr     = "spawn" ( block | expr ) ;
lambda         = "{" [ lambda_param { "," lambda_param } "->" ] { NL } { stmt NL { NL } } [ stmt ] "}" ;
                 (* `{ x -> x + 1 }`, `{ a, b -> a + b }`, `{ x: Int -> x * 2 }`, `{ 5 }`; without
                    parameters, a lambda that uses `it` takes one parameter named `it`: `{ it * 2 }`.
                    Only an `it` outside the lambdas inside it counts, and an `it` that would
                    hide the `it` of a lambda around it is an error (E0112).
                    The body is a list of statements, so `{ x -> total += x }` needs no extra braces.
                    A lambda has no return type annotation; use a named `fun` for that. *)
lambda_param   = [ "inout" ] pattern_atom [ ":" type ] ;

(* binary operators, from LOWEST to HIGHEST precedence *)
coalesce_expr  = or_expr [ "??" ( jump | coalesce_expr ) ] ;           (* right-associative *)
or_expr        = and_expr { "||" and_expr } ;
and_expr       = cmp_expr { "&&" cmp_expr } ;
cmp_expr       = range_expr [ CMP_OP range_expr ] ;                    (* NOT chainable *)
range_expr     = bitor_expr [ RANGE_OP bitor_expr ] | bitor_expr ".."      (* `5..`: up to the largest Int *)
               | RANGE_OP bitor_expr ;
RANGE_OP       = "..<" | "..=" ;                            (* "..<" excludes the end, "..=" includes it *)
bitor_expr     = bitxor_expr { "|" bitxor_expr } ;
bitxor_expr    = bitand_expr { "^" bitand_expr } ;
bitand_expr    = shift_expr { "&" shift_expr } ;
shift_expr     = add_expr { ( "<<" | ">>" ) add_expr } ;
add_expr       = mul_expr { ( "+" | "-" ) mul_expr } ;
mul_expr       = unary_expr { ( "*" | "/" | "%" | "@" ) unary_expr } ;
unary_expr     = ( "-" | "~" | "!" ) unary_expr | pow_expr ;
pow_expr       = postfix_expr [ "**" unary_expr ] ;                    (* right-associative; -x**2 = -(x**2) *)

postfix_expr   = primary { call_suffix | index_suffix | "." member_name | "?." member_name | "?"
                         | list_block | lambda } ;
                 (* a trailing lambda: after a name, a field, or a call, on the same line, a lambda
                    is the call's last argument: `xs.map { it * 2 }`, `xs.fold(0) { a, x -> a + x }` *)
member_name    = IDENT | KEYWORD | INT_LIT ;                           (* t.0 = tuple element; it.take(3) *)
call_suffix    = [ type_args ] "(" [ arg_list ] ")" ;
list_block     = "[" { NL } { list_line ( "," | NL ) { NL } } [ list_line ] "]" ;
                 (* a list with a line or a "," after each element. The "[" follows a call or a
                    name and a space, and a space or NL follows it: `Column(gap=8) [`, `Row [ a, b ]` *)
list_line      = stmt | spread ;
spread         = ".." expr ;                                           (* in a list, also in an `if`, `when` or
                                                                          `for` there: all elements of that list *)
part           = IDENT ":" expr ;                                     (* a tuple with names for its parts *)
arg_list       = arg { "," arg } [ "," ] ;
arg            = [ IDENT ":" ] [ "&" ] expr ;                          (* named argument, inout *)
index_suffix   = "[" index_item { "," index_item } [ "," ] "]" ;
index_item     = expr | [ expr ] ":" [ expr ] [ ":" [ expr ] ]        (* Python-style slicing *)
               | "?" ;                                                 (* a dimension: x.expectShape[?, 784]() *)

primary        = literal | IDENT | "self" | "Self" | DTYPE
               | "." ( IDENT | KEYWORD )                               (* implicit member: .circle *)
               | control_expr                                          (* also an operand: n + if c { 1 } else { 0 } *)
               | "(" [ expr [ "," [ expr { "," expr } [ "," ] ] ] ] ")"   (* (), (x), tuples (x,) and (a, b) *)
               | "(" part "," part { "," part } [ "," ] ")"            (* (row: a, loss: b) *)
               | "[" [ brackets ] "]"
               | lambda ;
brackets       = spread { "," ( expr | spread ) } [ "," ]              (* [..xs, 3] *)
               | expr ( { "," ( expr | spread ) } [ "," ]               (* list: [1, 2], [1, ..xs] *)
                      | ";" expr                                        (* fixed array: [0.0; 16] *)
                      | comprehension                                   (* [x * x for x in xs if x > 0] *)
                      | ":" expr ( { "," expr ":" expr } [ "," ]        (* map: ["a": 1, "b": 2] *)
                                 | comprehension ) )                    (* [k: v for (k, v) in pairs] *)
               | ":" ;                                                 (* empty map: [:] *)
comprehension  = "for" pattern "in" expr [ "if" expr ] ;
control_expr   = if_expr | when_expr | select_expr | for_expr | while_expr | loop_expr
               | scope_expr | arena_expr | unsafe_expr | spawn_expr ;
literal        = INT_LIT | FLOAT_LIT | STRING | CHAR_LIT | "true" | "false" ;

CMP_OP         = "==" | "!=" | "<" | "<=" | ">" | ">=" ;
ASSIGN_OP      = "=" | "+=" | "-=" | "*=" | "/=" | "%=" | "**=" | "@="
               | "&=" | "|=" | "^=" | "<<=" | ">>=" ;
```

`expr_nomap` is the same as `expr`, except that it does not start with a lambda `{…}`, and a trailing lambda at its top level must be followed, on the same line, by more of the condition and the body's `{` (see §2.9).

## 2.7 Patterns

```ebnf
pattern        = pattern_atom { "|" pattern_atom } ;
pattern_atom   = "_"
               | literal [ RANGE_OP literal ]                          (* 3, "a", range: 1..=9 *)
               | "-" ( INT_LIT | FLOAT_LIT )
               | "var" IDENT                                           (* bind a mutable name *)
               | IDENT { "." ( IDENT | KEYWORD ) } [ "(" [ field_pats ] ")" ]
                 (* x binds a name; some(x), ok(v), err(e); Shape.circle(r) is an enum variant *)
               | "." ( IDENT | KEYWORD ) [ "(" [ field_pats ] ")" ]     (* enum variant: .circle(r) *)
               | "(" pattern { "," pattern } [ "," ] ")"               (* tuple *)
               | "[" [ list_pat_item { "," list_pat_item } ] "]" ;     (* list: [first, ..rest] *)
list_pat_item  = pattern | ".." [ IDENT ] ;
field_pats     = field_pat { "," field_pat } [ "," ".." ] | ".." ;
field_pat      = [ IDENT ":" ] pattern ;
```

`nil` in pattern position is the variant `Option.nil`, not a new variable. The prelude names `some`, `nil`, `ok`, and `err` are always treated as variants.
The name of a constant or a type of the program is an error there: as a new variable it would match every value. Write `x if x == LIMIT -> …`.

## 2.8 Operator precedence table (high → low)

| Level | Operators | Associativity |
|---|---|---|
| 1 | `()` `[]` `.` `?.` `?` (postfix) | left |
| 2 | `**` | **right** |
| 3 | `-x` `~x` `!x` (unary) | – |
| 4 | `*` `/` `%` `@` | left |
| 5 | `+` `-` | left |
| 6 | `<<` `>>` | left |
| 7 | `&` | left |
| 8 | `^` | left |
| 9 | `|` | left |
| 10 | `..<` `..=` (and `a..` with no end) | – |
| 11 | `==` `!=` `<` `<=` `>` `>=` | **non-chaining** |
| 12 | `&&` | left |
| 13 | `\|\|` | left |
| 14 | `??` | **right** |

Notable differences from other languages:
- Comparisons **do not chain**: `a < b < c` is a **compile error**. Write `a < b && b < c`. Python allows such chains, and C silently misinterprets them; Suraes rejects them to avoid surprises.
- The bitwise operators `& ^ |` bind **tighter** than comparisons, so `x & MASK == 0` means `(x & MASK) == 0`. This fixes a classic C pitfall.
- `??` has the lowest precedence, so `a ?? 0 + 1` means `a ?? (0 + 1)`. Use parentheses: `(a ?? 0) + 1`. The formatter emits a warning.

## 2.9 Disambiguation rules

1. **Braces in conditions.** In `if`, `while`, `for … in`, and `when`, a `{` after the condition is a trailing lambda when the condition goes on after its `}` to another `{` on the same line, and the start of the block otherwise: `if xs.any { it > 3 } {`, `if xs.filter { it > 0 }.isEmpty {`, `when pool.with { c -> load(c) } {` take a lambda; `if xs.isEmpty { return }` and `if ok { a } else { b }` are blocks. (Go and Rust always read the first `{` as the block; Suraes looks one line further, since its lambdas are written in braces.)
2. **`{` as a body = block.** In body position (after `->` in a `when` arm, after `spawn`, `defer`, `fun …`, `if`, `for`, `scope`, `arena`, `unsafe`, `do`), `{` always opens a **block**. In any other expression position, `{` opens a **lambda**. Maps are always written with square brackets, `[k: v]` and `[:]`, so a `{` never starts a map.
3. **Generics vs. indexing.** `name[...]` is interpreted as **type arguments** if `name` refers to a type or a generic function, and as an **index** if it refers to a value. This is decided during name resolution, not by the parser (as in Go). The parser builds a neutral `Subscript` node whose elements may be **expressions, types, or dimensions** (`?`, `Float[?, 784]`). Name resolution then determines which are valid: `x.expectShape[?, 784]()`, `io.loadNpy[Float[?, 784]](…)`.
4. **A `[` that ends its line after a call or a name = a list.** `f(x) [` or `f [` with a space before the `[` and nothing after it on the line (but a comment) opens a list with a line for each element, which becomes an argument of the call (03 §3.10). In any other place `f(x)[i]` and `f(x) [i]` take an element.
5. **Dtype + square brackets = tensor type.** `Float[B, 784]` in type position is a tensor. In expression position, `Float(x)` is a conversion.
5. **An implicit member `.name`** is valid only when the expected type is already known from context (return type, parameter type, annotation, or a preceding list element).
6. **Old syntax.** Code written before the current syntax (`|x| x + 1`, `{k: v}`, `int`, `0..n`, `extend`) is an error that names the new spelling; `suraes fmt --migrate` rewrites a file.
7. **Named arguments.** `f(lr: 0.1)`: inside an argument list, `IDENT ":"` always denotes a named argument, as in the pattern `Point(x: 0)` and in what `print` shows of a value. `IDENT "="`, the spelling before Suraes 0.7, is still read; `suraes fix` rewrites it.
8. **Postfix `?` vs. optional type.** In type position, `T?` means optional. In expression position, `expr?` means error/`nil` propagation.
9. **`?.` is always a single token** (optional chaining). To propagate with `?` and then access a member, use parentheses, `(f()?).x`, or split it across two lines.
