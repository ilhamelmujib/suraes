; Highlight queries for Suraes. The capture names follow the common
; tree-sitter conventions used by Neovim, Helix and Emacs.

; ---------------------------------------------------------------- comments

(line_comment) @comment
(block_comment) @comment
(doc_comment) @comment.documentation

; ------------------------------------------------------------------ literals

[
  (integer_literal)
  (float_literal)
] @number

(boolean_literal) @boolean
(character_literal) @character

[
  (string_literal)
  (triple_string_literal)
  (raw_string_literal)
] @string

(string_content) @string
(escape_sequence) @string.escape
(brace_escape) @string.escape

(format_spec) @string.special

; ------------------------------------------------------------------- names

(self) @variable.builtin

((identifier) @constant
  (#match? @constant "^[A-Z][A-Z0-9_]+$"))

((identifier) @constant.builtin
  (#any-of? @constant.builtin "nil" "none"))

; types

(type_identifier) @type
(scoped_type_identifier
  path: (_) @type)
(self_type) @type.builtin
(dim_identifier) @type

((type_identifier) @type.builtin
  (#any-of? @type.builtin
    "Int" "Int8" "Int16" "Int32" "Int64" "UInt" "UInt8" "UInt16" "UInt32" "UInt64"
    "Float" "Float16" "BFloat16" "Float32" "Float64" "Double" "Bool" "Char" "String" "Never"))

; a primitive type used as a conversion: `Float(x)`
(call_expression
  function: (identifier) @type.builtin
  (#any-of? @type.builtin
    "Int" "Int8" "Int16" "Int32" "Int64" "UInt" "UInt8" "UInt16" "UInt32" "UInt64"
    "Float" "Float16" "BFloat16" "Float32" "Float64" "Double" "Bool" "Char" "String"))

(call_expression
  function: (identifier) @type
  (#match? @type "^[A-Z]"))

; declarations

(function_declaration
  name: (identifier) @function)

(parameter
  name: (identifier) @variable.parameter)

(lambda_parameter
  pattern: (identifier) @variable.parameter)

(field_declaration
  name: (identifier) @property)

(property_declaration
  name: (identifier) @property)

(const_declaration
  name: (identifier) @constant)

(static_declaration
  name: (identifier) @variable)

(enum_variant
  name: (identifier) @constant)

(variant_field
  name: (identifier) @variable.parameter)

(type_parameter
  name: (type_identifier) @type.parameter)

(import_item
  name: (identifier) @module)
(module_path
  (identifier) @module)
(import_declaration
  alias: (identifier) @module)

(labeled_loop
  label: (identifier) @label)
(break_expression
  (identifier) @label)
(continue_expression
  (identifier) @label)

; members and calls

(member_expression
  property: (identifier) @property)

(member_expression
  property: (integer_literal) @property)

(call_expression
  function: (identifier) @function.call)

(call_expression
  function: (member_expression
    property: (identifier) @function.method.call))

(call_expression
  function: (subscript_expression
    value: (identifier) @function.call))

(call_expression
  function: (subscript_expression
    value: (member_expression
      property: (identifier) @function.method.call)))

(call_expression
  function: (identifier) @function.builtin
  (#any-of? @function.builtin "print" "println" "assert" "panic" "ok" "err" "some"))

(argument
  name: (identifier) @variable.parameter)

(named_part
  name: (identifier) @property)

(named_part_type
  name: (identifier) @property)

(implicit_member_expression
  name: (identifier) @constant)

(variant_pattern
  name: (identifier) @constant)

(path_pattern
  (identifier) @constant
  .
  (pattern_fields))

(field_pattern
  name: (identifier) @property)

(rest_pattern) @punctuation.special

; ---------------------------------------------------------------- keywords

[
  "if"
  "else"
  "when"
  "select"
  "for"
  "while"
  "loop"
  "in"
  "par"
  "defer"
  "do"
  "scope"
  "arena"
  "spawn"
  "unsafe"
] @keyword

(return_expression "return" @keyword.return)
[
  "break"
  "continue"
] @keyword

"fun" @keyword.function

[
  "let"
  "var"
  "const"
  "import"
  "as"
  "extension"
  "typealias"
  "where"
  "any"
  "weak"
  "fails"
  "dim"
  "py"
  "c"
] @keyword

[
  "struct"
  "class"
  "enum"
  "protocol"
] @keyword.type

[
  "public"
  "internal"
  "static"
  "mutating"
  "inout"
  "take"
] @keyword.modifier

; -------------------------------------------------------------- operators

[
  "+" "-" "*" "/" "%" "**" "@"
  "==" "!=" "<" "<=" ">" ">="
  "&&" "||" "!"
  "&" "|" "^" "~" "<<" ">>"
  "=" "+=" "-=" "*=" "/=" "%=" "**=" "@=" "&=" "|=" "^=" "<<=" ">>="
  "..<" "..=" ".."
  "?" "?." "??"
  "->"
] @operator

(wildcard_dim) @operator

; ------------------------------------------------------------- punctuation

[ "(" ")" "[" "]" "{" "}" ] @punctuation.bracket
[ "," ";" ":" "." ".*" ".{" ] @punctuation.delimiter

; the braces of a string hole (after the generic bracket rule, so this one wins)
(interpolation
  "{" @punctuation.special
  "}" @punctuation.special)

(attribute
  "@" @attribute
  name: (identifier) @attribute)

; `counts[key, or: 0]`
(missing_value
  "or" @variable.parameter)
