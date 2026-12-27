; Highlights for Suraes, with Zed's capture names. Patterns do not overlap on the
; same node where it can be avoided, because Zed and other editors disagree on
; which of two overlapping captures wins.

; comments

(line_comment) @comment
(block_comment) @comment
(doc_comment) @comment.doc

; literals

[
  (integer_literal)
  (float_literal)
] @number

(boolean_literal) @boolean
(character_literal) @string

[
  (string_literal)
  (triple_string_literal)
  (raw_string_literal)
] @string

(string_content) @string
(escape_sequence) @string.escape
(brace_escape) @string.escape
(format_spec) @string.special

(interpolation
  "{" @punctuation.special
  "}" @punctuation.special)

; names

(self) @variable.special
(self_type) @type.builtin

((identifier) @constant
  (#match? @constant "^[A-Z][A-Z0-9_]+$"))

((identifier) @constant.builtin
  (#any-of? @constant.builtin "nil" "none"))

(type_identifier) @type
(dim_identifier) @type
(type_parameter
  name: (type_identifier) @type)

; declarations

(function_declaration
  name: (identifier) @function)

(parameter
  name: (identifier) @variable.parameter)

(lambda_parameter
  pattern: (identifier) @variable.parameter)

(variant_field
  name: (identifier) @variable.parameter)

(field_declaration
  name: (identifier) @property)

(property_declaration
  name: (identifier) @property)

(const_declaration
  name: (identifier) @constant)

(enum_variant
  name: (identifier) @variant)

(attribute
  "@" @attribute
  name: (identifier) @attribute)

(labeled_loop
  label: (identifier) @label)
(break_expression
  (identifier) @label)
(continue_expression
  (identifier) @label)

; members, calls and patterns

(member_expression
  property: (identifier) @property)

(call_expression
  function: (identifier) @function)

(call_expression
  function: (member_expression
    property: (identifier) @function))

(call_expression
  function: (subscript_expression
    value: (identifier) @function))

(call_expression
  function: (subscript_expression
    value: (member_expression
      property: (identifier) @function)))

(argument
  name: (identifier) @variable.parameter)

(implicit_member_expression
  name: (identifier) @variant)

(variant_pattern
  name: (identifier) @variant)

(field_pattern
  name: (identifier) @property)

(rest_pattern) @punctuation.special

; keywords

[
  "if" "else" "when" "select" "for" "while" "loop" "in" "par"
  "defer" "do" "scope" "arena" "spawn" "unsafe"
  "return" "break" "continue"
  "fun" "let" "var" "const" "import" "as" "extension" "typealias" "where"
  "struct" "class" "enum" "protocol"
  "public" "internal" "static" "mutating" "inout" "take"
  "any" "weak" "fails" "dim" "py" "c"
] @keyword

; operators

[
  "+" "-" "*" "/" "%" "**"
  "==" "!=" "<" "<=" ">" ">="
  "&&" "||" "!"
  "&" "|" "^" "~" "<<" ">>"
  "=" "+=" "-=" "*=" "/=" "%=" "**=" "@=" "&=" "|=" "^=" "<<=" ">>="
  "..<" "..=" ".."
  "?" "?." "??"
  "->"
] @operator

(binary_expression
  operator: "@" @operator)

(wildcard_dim) @operator

; punctuation

[ "(" ")" "[" "]" ] @punctuation.bracket

(block "{" @punctuation.bracket "}" @punctuation.bracket)
(head_block "{" @punctuation.bracket "}" @punctuation.bracket)
(lambda_expression "{" @punctuation.bracket "}" @punctuation.bracket)
(member_list "{" @punctuation.bracket "}" @punctuation.bracket)
(enum_body "{" @punctuation.bracket "}" @punctuation.bracket)
(protocol_body "{" @punctuation.bracket "}" @punctuation.bracket)
(extension_body "{" @punctuation.bracket "}" @punctuation.bracket)
(when_expression "{" @punctuation.bracket "}" @punctuation.bracket)
(select_expression "{" @punctuation.bracket "}" @punctuation.bracket)

[ "," ";" ":" "." ".*" ".{" ] @punctuation.delimiter
