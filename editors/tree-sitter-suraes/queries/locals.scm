; Scopes, definitions and references, for local highlighting and renaming.

[
  (source_file)
  (function_declaration)
  (block)
  (head_block)
  (lambda_expression)
  (when_arm)
  (condition_arm)
  (select_arm)
  (comprehension_clause)
  (list_comprehension)
  (map_comprehension)
] @local.scope

(parameter
  name: (identifier) @local.definition.parameter)

(lambda_parameter
  pattern: (identifier) @local.definition.parameter)

(lambda_tuple
  (identifier) @local.definition.parameter)

(function_declaration
  name: (identifier) @local.definition.function)

(let_statement
  pattern: (identifier) @local.definition.var)

(var_statement
  pattern: (identifier) @local.definition.var)

(for_expression
  pattern: (identifier) @local.definition.var)

(comprehension_clause
  pattern: (identifier) @local.definition.var)

(tuple_pattern
  (identifier) @local.definition.var)

(field_pattern
  pattern: (identifier) @local.definition.var)

(list_pattern
  (pattern_list
    (identifier) @local.definition.var))

(rest_pattern
  (identifier) @local.definition.var)

(var_pattern
  (identifier) @local.definition.var)

(select_arm
  name: (identifier) @local.definition.var)

(condition
  name: (identifier) @local.definition.var)

(identifier) @local.reference
