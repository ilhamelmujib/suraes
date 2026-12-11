# 02 — Grammar (EBNF)

Notation:
- `{ x }` = zero or more
- `[ x ]` = optional
- `x | y` = alternative
- `"word"` = literal token
- `NL` = a newline that ends a statement (see [01 §1.2](01-lexical.md#12-whitespace-and-newlines)). `;` is equivalent to `NL`, except inside `[ … ]`, where `;` separates an array size (`[T; N]`, `[v; N]`).

`SEP` = `NL` or `,`. It separates struct members, enum variants, and `when`/`select` arms (arms are written one per line).

## 2.1 Programs and items

```ebnf
program        = { NL } { item { NL } } ;

item           = { attribute } [ "public" ] item_body ;
item_body      = import_decl | fn_decl | struct_decl | class_decl | enum_decl
               | protocol_decl | extend_decl | const_decl | type_alias ;

attribute      = "@" IDENT [ "(" [ arg_list ] ")" ] { NL } ;

import_decl    = "import" module_path [ "." ( "*" | "{" import_list "}" ) ] [ "as" IDENT ]
               | "import" ( "py" | "c" ) STRING [ "as" IDENT ] ;
module_path    = IDENT { "." name_after_dot } ;
name_after_dot = IDENT | KEYWORD ;                       (* keywords allowed after a dot: std.unsafe *)
import_list    = IDENT [ "as" IDENT ] { "," IDENT [ "as" IDENT ] } [ "," ] ;

const_decl     = "const" IDENT [ ":" type ] "=" expr ;
type_alias     = "typealias" IDENT [ generic_params ] "=" type ;
```

## 2.2 Functions

```ebnf
fn_decl        = fn_head ( block | "=" expr ) ;
fn_sig         = fn_head ;                                  (* no body; only inside a protocol *)
fn_head        = [ "static" | "mutating" ] [ "unsafe" ] "fun" IDENT [ generic_params ]
                 "(" [ param_list ] ")" [ "->" type ] [ where_clause ] ;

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
member         = { attribute } [ "public" ] ( field | fn_decl | property | const_decl ) ;
field          = IDENT ":" type [ "=" expr ] ;
property       = "var" IDENT ":" type block ;               (* computed, read without `()` *)

enum_decl      = "enum" IDENT [ generic_params ] [ ":" type_list ] [ where_clause ]
                 "{" { NL } { enum_member SEP { NL } } [ enum_member ] "}" ;
enum_member    = variant | { attribute } [ "public" ] ( fn_decl | property ) ;
variant        = IDENT [ "(" variant_field { "," variant_field } [ "," ] ")" ] ;
variant_field  = [ IDENT ":" ] type ;

protocol_decl  = "protocol" IDENT [ generic_params ] [ ":" type_list ]
                 "{" { NL } { ( fn_sig | fn_decl | prop_sig | property ) NL { NL } } "}" ;
prop_sig       = "var" IDENT ":" type ;

extend_decl    = "extension" type [ ":" type_list ] [ where_clause ]
                 "{" { NL } { { attribute } [ "public" ] ( fn_decl | property ) NL { NL } } "}" ;

type_list      = type { "+" type } ;
```

## 2.4 Types

```ebnf
type           = base_type [ "?" ] ;
base_type      = path [ type_args ]                       (* List[Int], Map[String, Float], Model *)
               | DTYPE [ "[" dim_list "]" ]               (* Float, Float[B, 784], Int64[?] = tensor *)
               | "[" type "]"                             (* [T]  = List[T] *)
               | "[" type ";" expr "]"                    (* [T; N] = fixed-size array *)
               | "[" type ":" type "]"                    (* [K: V] = Map[K, V] *)
               | "(" ")"                                  (* unit *)
               | "(" type "," [ type { "," type } [ "," ] ] ")"   (* tuple *)
               | "(" type ")"
               | "(" [ type { "," type } ] ")" "->" type  (* function type: (Int) -> Int; -> () = no result *)
               | "any" path [ type_args ]                 (* existential: any Shape; `any` is contextual *)
               | "*" type                                 (* raw pointer, unsafe only *)
               | "weak" type                              (* weak reference to a class; `weak` is contextual *)
               | "Self" ;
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

stmt           = let_stmt | var_stmt | assign_stmt | return_stmt | break_stmt
               | "continue" | defer_stmt | do_stmt | item | expr ;

let_stmt       = "let" pattern [ ":" type ] "=" expr
               | "let" pattern "=" expr "else" block ;         (* the block has type Never *)
var_stmt       = "var" pattern [ ":" type ] [ "=" expr ]
               | "var" pattern "=" expr "else" block ;
assign_stmt    = place ASSIGN_OP expr ;
place          = postfix_expr ;                            (* validated semantically: variable, field, or index *)
return_stmt    = "return" [ expr ] ;
break_stmt     = "break" [ expr ] ;
defer_stmt     = "defer" ( block | expr ) ;
do_stmt        = "do" block ;                              (* standalone block that limits scope *)
```

A variable that is never read is a compile error ("declared but never used"). This
covers the names bound by `let`, `var`, `for`, comprehensions, and the patterns of `if
let`, `while let`, `when`, and `select`; assigning to a variable (`x = …`, `x += …`) does
not read it. Names starting with `_` (and `_` itself) are exempt, and so are function and
closure parameters. The error is reported only when the program has no other error;
`suraes repl` does not report it.

A `fun` declared inside a block is visible from its declaration to the end of that block. Like a closure, it may use the variables visible where it is declared (it gets a copy of each), and it may call itself. It cannot be generic. Other declarations (`struct`, `enum`, `import`, …) are allowed only at the top level of a file.

## 2.6 Expressions

```ebnf
expr           = if_expr | when_expr | select_expr | for_expr | while_expr | loop_expr
               | scope_expr | arena_expr | unsafe_expr | spawn_expr | lambda
               | coalesce_expr ;

if_expr        = "if" cond block [ "else" ( if_expr | block ) ] ;
cond           = expr_nomap | "let" pattern "=" expr_nomap
               | "let" IDENT ;                              (* `if let x { … }` is `if let x = x { … }` *)
when_expr      = "when" expr_nomap "{" { NL } { when_arm SEP { NL } } [ when_arm ] "}"
               | "when" "{" { NL } { cond_arm SEP { NL } } [ cond_arm ] "}" ;
when_arm       = ( pattern | "else" ) [ "if" expr ] "->" ( expr | block ) ;
                 (* `else` matches the remaining values and comes last *)
cond_arm       = ( expr_nomap | "else" ) "->" ( expr | block ) ;
                 (* the first arm whose condition is true; `else`, if present, comes last *)
select_expr    = "select" "{" { NL } { select_arm SEP { NL } } [ select_arm ] "}" ;
select_arm     = ( ( IDENT | "_" ) "=" expr_nomap "." "receive" "(" ")" | "else" ) "->" ( expr | block ) ;
                 (* at least one receiving arm; `else`, if present, comes last *)
for_expr       = [ "par" ] "for" pattern "in" expr_nomap block ;
while_expr     = "while" cond block ;
loop_expr      = "loop" block ;
scope_expr     = "scope" block ;
arena_expr     = "arena" block ;
unsafe_expr    = "unsafe" block ;
spawn_expr     = "spawn" ( block | expr ) ;
lambda         = "{" [ lambda_param { "," lambda_param } "->" ] { NL } { stmt NL { NL } } [ stmt ] "}" ;
                 (* `{ x -> x + 1 }`, `{ a, b -> a + b }`, `{ x: Int -> x * 2 }`, `{ 5 }`; without
                    parameters, a lambda that uses `it` takes one parameter named `it`: `{ it * 2 }`.
                    The body is a list of statements, so `{ x -> total += x }` needs no extra braces.
                    A lambda has no return type annotation; use a named `fun` for that. *)
lambda_param   = [ "inout" ] pattern_atom [ ":" type ] ;

(* binary operators, from LOWEST to HIGHEST precedence *)
coalesce_expr  = or_expr [ "??" coalesce_expr ] ;                      (* right-associative *)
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
                         | lambda } ;
                 (* a trailing lambda: after a name, a field, or a call, on the same line, a lambda
                    is the call's last argument: `xs.map { it * 2 }`, `xs.fold(0) { a, x -> a + x }` *)
member_name    = IDENT | KEYWORD | INT_LIT ;                           (* t.0 = tuple element; it.take(3) *)
call_suffix    = [ type_args ] "(" [ arg_list ] ")" ;
arg_list       = arg { "," arg } [ "," ] ;
arg            = [ IDENT "=" ] [ "&" ] expr ;                          (* named argument, inout *)
index_suffix   = "[" index_item { "," index_item } [ "," ] "]" ;
index_item     = expr | [ expr ] ":" [ expr ] [ ":" [ expr ] ] ;      (* Python-style slicing *)

primary        = literal | IDENT | "self" | "Self" | DTYPE
               | "." IDENT                                             (* implicit member: .Circle *)
               | "(" expr ")"
               | "(" ")" | "(" expr "," [ expr { "," expr } [ "," ] ] ")"   (* unit / tuple *)
               | "[" [ expr { "," expr } [ "," ] ] "]"                 (* list *)
               | "[" expr ";" expr "]"                                 (* fixed array: [0.0; 16] *)
               | "[" expr "for" pattern "in" expr [ "if" expr ] "]"    (* list comprehension *)
               | "[" ":" "]" | "[" expr ":" expr { "," expr ":" expr } [ "," ] "]"   (* map *)
               | "[" expr ":" expr "for" pattern "in" expr [ "if" expr ] "]"
               | lambda ;
literal        = INT_LIT | FLOAT_LIT | STRING | CHAR_LIT | "true" | "false" ;

CMP_OP         = "==" | "!=" | "<" | "<=" | ">" | ">=" ;
ASSIGN_OP      = "=" | "+=" | "-=" | "*=" | "/=" | "%=" | "**=" | "@="
               | "&=" | "|=" | "^=" | "<<=" | ">>=" ;
```

`expr_nomap` is the same as `expr`, except that a lambda `{…}` (also a trailing one) must not appear at its top level (see §2.9).

## 2.7 Patterns

```ebnf
pattern        = pattern_atom { "|" pattern_atom } ;
pattern_atom   = "_"
               | literal | "-" ( INT_LIT | FLOAT_LIT )
               | literal RANGE_OP literal                              (* range: 1..=9 *)
               | [ "var" ] IDENT                                       (* bind a name; var = mutable *)
               | "(" pattern { "," pattern } [ "," ] ")"               (* tuple *)
               | "[" [ list_pat_item { "," list_pat_item } ] "]"       (* list: [first, ..rest] *)
               | [ path ] "." IDENT [ "(" [ field_pats ] ")" ]         (* enum variant: .Circle(r) *)
               | IDENT "(" [ field_pats ] ")" ;                        (* some(x), ok(v), err(e) *)
list_pat_item  = pattern | ".." [ IDENT ] ;
field_pats     = field_pat { "," field_pat } [ "," ".." ] | ".." ;
field_pat      = [ IDENT ":" ] pattern ;
```

`nil` in pattern position is the variant `Option.nil`, not a new variable. The prelude names `some`, `nil`, `ok`, and `err` are always treated as variants.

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
- Comparisons **do not chain**: `a < b < c` is a **compile error**. Write `a < b && b < c`. Python allows such chains, and C silently misinterprets them; suraes rejects them to avoid surprises.
- The bitwise operators `& ^ |` bind **tighter** than comparisons, so `x & MASK == 0` means `(x & MASK) == 0`. This fixes a classic C pitfall.
- `??` has the lowest precedence, so `a ?? 0 + 1` means `a ?? (0 + 1)`. Use parentheses: `(a ?? 0) + 1`. The formatter emits a warning.

## 2.9 Disambiguation rules

1. **Braces in conditions.** In `if`, `while`, `for … in`, and `when`, the first `{` after the condition is always read as the start of the block. A trailing lambda in that position must be parenthesized, or the lambda passed inside the parentheses: `if (xs.any { it > 3 }) { … }`, `if xs.any({ it > 3 }) { … }`. (Go and Rust use the same rule.)
2. **`{` as a body = block.** In body position (after `->` in a `when` arm, after `spawn`, `defer`, `fun …`, `if`, `for`, `scope`, `arena`, `unsafe`, `do`), `{` always opens a **block**. In any other expression position, `{` opens a **lambda**. Maps are always written with square brackets, `[k: v]` and `[:]`, so a `{` never starts a map.
3. **Generics vs. indexing.** `name[...]` is interpreted as **type arguments** if `name` refers to a type or a generic function, and as an **index** if it refers to a value. This is decided during name resolution, not by the parser (as in Go). The parser builds a neutral `Subscript` node whose elements may be **expressions, types, or dimensions** (`?`, `Float[?, 784]`). Name resolution then determines which are valid: `x.expectShape[?, 784]()`, `io.loadNpy[Float[?, 784]](…)`.
4. **Dtype + square brackets = tensor type.** `Float[B, 784]` in type position is a tensor. In expression position, `Float(x)` is a conversion.
5. **An implicit member `.name`** is valid only when the expected type is already known from context (return type, parameter type, annotation, or a preceding list element).
6. **Old syntax.** Code written before the current syntax (`|x| x + 1`, `{k: v}`, `int`, `0..n`, `extend`) is an error that names the new spelling; `suraes fmt --migrate` rewrites a file.
7. **Named arguments.** `f(lr=0.1)`: inside an argument list, `IDENT "="` always denotes a named argument. Assignment is not an expression, so there is no ambiguity.
8. **Postfix `?` vs. optional type.** In type position, `T?` means optional. In expression position, `expr?` means error/`nil` propagation.
9. **`?.` is always a single token** (optional chaining). To propagate with `?` and then access a member, use parentheses, `(f()?).x`, or split it across two lines.
