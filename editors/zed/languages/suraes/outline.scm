(function_declaration
  "fun" @context
  name: (identifier) @name) @item

(struct_declaration
  "struct" @context
  name: (type_identifier) @name) @item

(class_declaration
  "class" @context
  name: (type_identifier) @name) @item

(enum_declaration
  "enum" @context
  name: (type_identifier) @name) @item

(enum_variant
  name: (identifier) @name) @item

(protocol_declaration
  "protocol" @context
  name: (type_identifier) @name) @item

(extension_declaration
  "extension" @context
  type: (_) @name) @item

(type_alias_declaration
  "typealias" @context
  name: (type_identifier) @name) @item

(const_declaration
  "const" @context
  name: (identifier) @name) @item

(static_declaration
  "static" @context
  name: (identifier) @name) @item

(field_declaration
  name: (identifier) @name) @item

(property_declaration
  "var" @context
  name: (identifier) @name) @item
