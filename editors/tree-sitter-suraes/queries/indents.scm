; Indentation (Neovim nvim-treesitter style captures).

[
  (block)
  (head_block)
  (lambda_expression)
  (member_list)
  (enum_body)
  (protocol_body)
  (extension_body)
  (arguments)
  (parameters)
  (list_expression)
  (map_expression)
  (variant_fields)
  (type_arguments)
  (when_expression)
  (select_expression)
] @indent.begin

[
  "}"
  ")"
  "]"
] @indent.branch @indent.end

(line_comment) @indent.ignore
