/**
 * Tree-sitter grammar for Suraes (files ending in `.sur`).
 *
 * The syntax is specified in docs/reference/01-lexical.md and 02-grammar.md; the
 * reference parser is compiler/parser.sur. Newlines end statements, so the grammar
 * uses an external scanner (src/scanner.c) for newlines, for the `{` that opens a
 * lambda or a block, for nested block comments and for the text of strings.
 */

/// <reference types="tree-sitter-cli/dsl" />
// @ts-check

const PREC = {
  coalesce: 1,
  or: 2,
  and: 3,
  cmp: 4,
  range: 5,
  bitor: 6,
  bitxor: 7,
  bitand: 8,
  shift: 9,
  add: 10,
  mul: 11,
  unary: 12,
  pow: 13,
  postfix: 14,
  call: 15,
};

const KEYWORDS = [
  'arena', 'as', 'break', 'class', 'const', 'continue', 'defer', 'do', 'else',
  'enum', 'extension', 'for', 'fun', 'if', 'import', 'in', 'inout', 'let',
  'loop', 'mutating', 'par', 'protocol', 'public', 'internal', 'return', 'scope',
  'select', 'spawn', 'static', 'struct', 'take', 'typealias', 'unsafe', 'var',
  'when', 'where', 'while',
];

function sepBy1(sep, rule) {
  return seq(rule, repeat(seq(sep, rule)));
}

function commaSep(rule) {
  return optional(seq(sepBy1(',', rule), optional(',')));
}

module.exports = grammar({
  name: 'suraes',

  word: ($) => $.identifier,

  externals: ($) => [
    $._newline,
    $._arm_newline,
    $._lambda_open,
    $._head_open,
    $._body_open,
    $._list_open,
    $._string_content,
    $._tstring_content,
    $.block_comment,
    $._error_sentinel,
  ],

  extras: ($) => [/[ \t\r\f\n]/, $.line_comment, $.doc_comment, $.block_comment],

  supertypes: ($) => [$._expression, $._type, $._pattern, $._declaration],

  inline: ($) => [$._term, $._keyword_name],

  conflicts: ($) => [
    [$.where_clause],
    [$.attribute],
    [$.tuple_type, $.function_type],
    [$.parenthesized_type, $.function_type],
    [$.unit_type, $.function_type],
    [$.lambda_tuple, $._expression],
  ],

  rules: {
    source_file: ($) => seq(optional($._terms), optional(seq($._item_or_stmt, repeat(seq($._terms, $._item_or_stmt)), optional($._terms)))),

    _terms: ($) => repeat1($._term),
    _term: ($) => choice($._newline, ';'),

    _item_or_stmt: ($) => choice($._declaration, $._statement),

    // ---------------------------------------------------------------- comments

    line_comment: (_) => token(prec(0, seq('//', /[^\n]*/))),
    doc_comment: (_) => token(prec(1, seq(choice('///', '//!'), /[^\n]*/))),

    // ------------------------------------------------------------ declarations

    _declaration: ($) =>
      choice(
        $.import_declaration,
        $.function_declaration,
        $.struct_declaration,
        $.class_declaration,
        $.enum_declaration,
        $.protocol_declaration,
        $.extension_declaration,
        $.const_declaration,
        $.type_alias_declaration,
        $.static_declaration,
      ),

    attribute: ($) => seq('@', field('name', $.identifier), optional(field('arguments', $.arguments))),

    _attributes: ($) => repeat1(seq($.attribute, optional($._newline))),

    visibility_modifier: (_) => choice('public', 'internal'),

    // attributes and visibility before a declaration
    _decl_prefix: ($) => seq(optional($._attributes), optional($.visibility_modifier)),

    import_declaration: ($) =>
      seq(
        optional($._attributes),
        optional($.visibility_modifier),
        'import',
        choice(
          seq(field('language', choice('py', 'c')), field('path', $._string)),
          seq(
            field('module', $.module_path),
            optional(choice('.*', seq('.{', commaSep($.import_item), '}'))),
          ),
        ),
        optional(seq('as', field('alias', $.identifier))),
      ),

    import_item: ($) => seq(field('name', $.identifier), optional(seq('as', field('alias', $.identifier)))),

    module_path: ($) => seq($.identifier, repeat(seq('.', choice($.identifier, alias($._keyword_name, $.identifier))))),

    const_declaration: ($) =>
      seq(
        optional($._attributes),
        optional($.visibility_modifier),
        'const',
        field('name', $.identifier),
        optional(seq(':', field('type', $._type))),
        '=',
        field('value', $._expression),
      ),

    type_alias_declaration: ($) =>
      seq(
        optional($._attributes),
        optional($.visibility_modifier),
        'typealias',
        field('name', $._type_identifier),
        optional($.type_parameters),
        '=',
        field('type', $._type),
      ),

    static_declaration: ($) =>
      seq(
        optional($._attributes),
        optional($.visibility_modifier),
        'static',
        choice('var', 'let'),
        field('name', $.identifier),
        ':',
        field('type', $._type),
        '=',
        field('value', $._expression),
      ),

    function_declaration: ($) =>
      seq(
        optional($._attributes),
        optional($.visibility_modifier),
        repeat($.function_modifier),
        'fun',
        field('name', choice($.identifier, alias('take', $.identifier))),
        optional($.type_parameters),
        field('parameters', $.parameters),
        optional($._result),
        optional($.where_clause),
        optional(choice(field('body', $.block), seq('=', field('value', $._expression)))),
      ),

    // `-> T`, `fails -> T`, `fails E -> T`, `fails`
    _result: ($) =>
      choice(
        seq('->', field('return_type', $._type)),
        prec.right(seq('fails', optional(field('error_type', $._path_type)), optional(seq('->', field('return_type', $._type))))),
      ),
    _path_type: ($) => choice($._type_identifier, $.scoped_type_identifier, $.generic_type),

    function_modifier: (_) => choice('static', 'mutating', 'unsafe'),

    parameters: ($) => seq('(', commaSep($.parameter), ')'),

    parameter: ($) =>
      seq(
        optional(choice('inout', 'take')),
        field('name', $.identifier),
        ':',
        field('type', $._type),
        optional(seq('=', field('default', $._expression))),
      ),

    type_parameters: ($) => seq('[', commaSep($.type_parameter), ']'),

    type_parameter: ($) =>
      seq(
        field('name', $._type_identifier),
        optional(seq(':', field('bound', $._bound))),
        optional(seq('=', field('default', $._type))),
      ),

    _bound: ($) => choice('dim', $.bound_list),
    bound_list: ($) => sepBy1('+', $._type),

    where_clause: ($) => seq('where', sepBy1(',', $.where_bound)),
    where_bound: ($) => seq(field('name', $._type_identifier), ':', field('bound', $._bound)),

    _supertypes: ($) => seq(':', field('supertypes', $.bound_list)),

    struct_declaration: ($) =>
      seq(
        optional($._attributes),
        optional($.visibility_modifier),
        'struct',
        field('name', $._type_identifier),
        optional($.type_parameters),
        optional($._supertypes),
        optional($.where_clause),
        field('body', $.member_list),
      ),

    class_declaration: ($) =>
      seq(
        optional($._attributes),
        optional($.visibility_modifier),
        'class',
        field('name', $._type_identifier),
        optional($.type_parameters),
        optional($._supertypes),
        optional($.where_clause),
        field('body', $.member_list),
      ),

    _member_sep: ($) => choice($._newline, ',', ';'),
    _member_seps: ($) => repeat1($._member_sep),

    member_list: ($) =>
      seq(
        '{',
        optional($._member_seps),
        optional(seq($._member, repeat(seq($._member_seps, $._member)), optional($._member_seps))),
        '}',
      ),

    _member: ($) =>
      choice($.field_declaration, $.function_declaration, $.property_declaration, $.const_declaration, $.static_declaration),

    field_declaration: ($) =>
      seq(
        optional($._attributes),
        optional($.visibility_modifier),
        optional('let'),
        field('name', choice($.identifier, alias('internal', $.identifier))),
        ':',
        field('type', $._type),
        optional(seq('=', field('default', $._expression))),
      ),

    property_declaration: ($) =>
      seq(
        optional($._attributes),
        optional($.visibility_modifier),
        optional('static'),
        'var',
        field('name', $.identifier),
        ':',
        field('type', $._type),
        optional(field('body', $.block)),
      ),

    enum_declaration: ($) =>
      seq(
        optional($._attributes),
        optional($.visibility_modifier),
        'enum',
        field('name', $._type_identifier),
        optional($.type_parameters),
        optional($._supertypes),
        optional($.where_clause),
        field('body', $.enum_body),
      ),

    enum_body: ($) =>
      seq(
        '{',
        optional($._member_seps),
        optional(seq($._enum_member, repeat(seq($._member_seps, $._enum_member)), optional($._member_seps))),
        '}',
      ),

    _enum_member: ($) => choice($.enum_variant, $.function_declaration, $.property_declaration),

    enum_variant: ($) =>
      seq(
        optional($._attributes),
        field('name', choice($.identifier, alias($._variant_keyword, $.identifier))),
        optional(field('fields', $.variant_fields)),
        optional(seq('fails', optional(field('error_type', $._path_type)))),
        optional(seq('=', field('value', choice($._string, $.integer_literal, seq('-', $.integer_literal))))),
      ),

    _variant_keyword: (_) =>
      choice(...KEYWORDS.filter((k) => !['fun', 'static', 'mutating', 'let', 'const'].includes(k))),

    variant_fields: ($) => seq('(', commaSep($.variant_field), ')'),
    variant_field: ($) =>
      seq(optional($._attributes), optional(seq(field('name', $.identifier), ':')), field('type', $._type)),

    protocol_declaration: ($) =>
      seq(
        optional($._attributes),
        optional($.visibility_modifier),
        'protocol',
        field('name', $._type_identifier),
        optional($.type_parameters),
        optional($._supertypes),
        field('body', $.protocol_body),
      ),

    protocol_body: ($) =>
      seq(
        '{',
        optional($._member_seps),
        optional(seq($._protocol_item, repeat(seq($._member_seps, $._protocol_item)), optional($._member_seps))),
        '}',
      ),

    _protocol_item: ($) => choice($.function_declaration, $.property_declaration, $.const_declaration),

    extension_declaration: ($) =>
      seq(
        optional($._attributes),
        optional($.visibility_modifier),
        'extension',
        field('type', $._type),
        optional($._supertypes),
        optional($.where_clause),
        field('body', $.extension_body),
      ),

    extension_body: ($) =>
      seq(
        '{',
        optional($._member_seps),
        optional(seq($._protocol_item, repeat(seq($._member_seps, $._protocol_item)), optional($._member_seps))),
        '}',
      ),

    // ------------------------------------------------------------------- types

    _type: ($) =>
      choice(
        $._type_identifier,
        $.scoped_type_identifier,
        $.generic_type,
        $.optional_type,
        $.list_type,
        $.array_type,
        $.map_type,
        $.tuple_type,
        $.unit_type,
        $.function_type,
        $.existential_type,
        $.pointer_type,
        $.weak_type,
        $.self_type,
        $.parenthesized_type,
      ),

    _path: ($) => choice($._type_identifier, $.scoped_type_identifier),

    _type_identifier: ($) => alias($.identifier, $.type_identifier),

    scoped_type_identifier: ($) =>
      prec.left(seq(field('path', choice($._type_identifier, $.scoped_type_identifier)), '.', field('name', $._type_identifier))),

    generic_type: ($) => prec(1, seq(field('type', $._path), field('arguments', $.type_arguments))),

    type_arguments: ($) => seq('[', commaSep($._type_argument), ']'),

    _type_argument: ($) => choice($._type, $.dim_expression, $.integer_literal, $.wildcard_dim),

    wildcard_dim: (_) => '?',

    dim_expression: ($) => prec.left(seq($.dim_term, repeat1(seq(choice('*', '+', '-'), $.dim_term)))),

    dim_term: ($) => choice($.integer_literal, alias($.identifier, $.dim_identifier), '?', seq('(', $.dim_expression, ')')),

    optional_type: ($) => prec(2, seq($._type, '?')),

    list_type: ($) => seq('[', $._type, ']'),
    array_type: ($) => seq('[', $._type, ';', $._expression, ']'),
    map_type: ($) => seq('[', $._type, ':', $._type, ']'),

    tuple_type: ($) =>
      choice(
        seq('(', $._type, choice(seq(',', ')'), seq(repeat1(seq(',', $._type)), optional(','), ')'))),
        seq('(', $.named_part_type, repeat1(seq(',', $.named_part_type)), optional(','), ')'),
      ),
    named_part_type: ($) => seq(field('name', $.identifier), ':', field('type', $._type)),
    unit_type: (_) => seq('(', ')'),
    parenthesized_type: ($) => seq('(', $._type, ')'),

    function_type: ($) =>
      prec.right(seq('(', commaSep($._type), ')', $._result)),

    existential_type: ($) => seq('any', $._path, optional($.type_arguments)),
    pointer_type: ($) => prec(3, seq('*', $._type)),
    weak_type: ($) => prec(3, seq('weak', $._type)),
    self_type: (_) => 'Self',

    // ------------------------------------------------------------- statements

    _statement: ($) =>
      choice(
        $.let_statement,
        $.var_statement,
        $.defer_statement,
        $.do_statement,
        $.assignment,
        $._expression,
        $.labeled_loop,
        $.spread_element,
      ),

    _block_item: ($) => choice($._declaration, $._statement),

    block: ($) =>
      seq(
        choice('{', alias($._body_open, '{')),
        blockBody($),
        '}',
      ),

    head_block: ($) => seq(alias($._head_open, '{'), blockBody($), '}'),

    let_statement: ($) =>
      seq(
        'let',
        field('pattern', $._pattern),
        optional(seq(':', field('type', $._type))),
        '=',
        field('value', $._expression),
        optional(seq('else', field('alternative', choice($.block, $.error_block)))),
      ),

    // `else { e -> … }`, with a name for the error
    error_block: ($) => seq(choice('{', alias($._body_open, '{')), field('error', $.identifier), '->', blockBody($), '}'),

    var_statement: ($) =>
      seq(
        'var',
        field('pattern', $._pattern),
        optional(seq(':', field('type', $._type))),
        optional(seq('=', field('value', $._expression), optional(seq('else', field('alternative', choice($.block, $.error_block)))))),
      ),

    defer_statement: ($) => seq('defer', choice($.block, $._expression)),
    do_statement: ($) => seq('do', $.block),

    assignment: ($) =>
      prec.right(
        seq(
          field('left', $._expression),
          field('operator', choice('=', '+=', '-=', '*=', '/=', '%=', '**=', '@=', '&=', '|=', '^=', '<<=', '>>=')),
          field('right', $._expression),
        ),
      ),

    // ------------------------------------------------------------ expressions

    _expression: ($) =>
      choice(
        $.binary_expression,
        $.unary_expression,
        $.range_expression,
        $.coalesce_expression,
        $.call_expression,
        $.member_expression,
        $.subscript_expression,
        $.propagate_expression,
        $.implicit_member_expression,
        $.parenthesized_expression,
        $.tuple_expression,
        $.unit_expression,
        $.list_expression,
        $.array_expression,
        $.map_expression,
        $.list_comprehension,
        $.map_comprehension,
        $.lambda_expression,
        $.if_expression,
        $.when_expression,
        $.select_expression,
        $.for_expression,
        $.while_expression,
        $.loop_expression,
        $.scope_expression,
        $.arena_expression,
        $.unsafe_expression,
        $.spawn_expression,
        $.return_expression,
        $.break_expression,
        $.continue_expression,
        $.identifier,
        $.self,
        $.self_type,
        $.integer_literal,
        $.float_literal,
        $.boolean_literal,
        $.character_literal,
        $._string,
      ),

    self: (_) => 'self',
    boolean_literal: (_) => choice('true', 'false'),

    binary_expression: ($) => {
      const table = [
        [PREC.or, '||'],
        [PREC.and, '&&'],
        [PREC.cmp, choice('==', '!=', '<', '<=', '>', '>=')],
        [PREC.bitor, '|'],
        [PREC.bitxor, '^'],
        [PREC.bitand, '&'],
        [PREC.shift, choice('<<', '>>')],
        [PREC.add, choice('+', '-')],
        [PREC.mul, choice('*', '/', '%', '@')],
      ];
      const rules = table.map(([p, op]) =>
        prec.left(p, seq(field('left', $._expression), field('operator', op), field('right', $._expression))),
      );
      rules.push(
        prec.right(PREC.pow, seq(field('left', $._expression), field('operator', '**'), field('right', $._expression))),
      );
      return choice(...rules);
    },

    unary_expression: ($) => prec(PREC.unary, seq(field('operator', choice('-', '~', '!')), field('operand', $._expression))),

    range_expression: ($) =>
      choice(
        prec.left(PREC.range, seq(field('start', $._expression), field('operator', choice('..<', '..=')), field('end', $._expression))),
        prec.left(PREC.range, seq(field('start', $._expression), field('operator', '..'))),
        prec.left(PREC.range, seq(field('operator', choice('..<', '..=')), field('end', $._expression))),
      ),

    coalesce_expression: ($) =>
      prec.right(
        PREC.coalesce,
        seq(field('left', $._expression), '??', field('right', $._expression)),
      ),

    _member_name: ($) => choice($.identifier, alias($._keyword_name, $.identifier), $.integer_literal),

    _keyword_name: ($) => choice(...KEYWORDS, 'self', 'Self', 'true', 'false'),

    member_expression: ($) =>
      prec(PREC.postfix, seq(field('value', $._expression), field('operator', choice('.', '?.')), field('property', $._member_name))),

    implicit_member_expression: ($) => prec(PREC.postfix, seq('.', field('name', choice($.identifier, alias($._keyword_name, $.identifier))))),

    propagate_expression: ($) => prec(PREC.postfix, seq($._expression, '?')),

    subscript_expression: ($) =>
      prec(PREC.postfix, seq(field('value', $._expression), '[', commaSep($._index_item), ']')),

    _index_item: ($) => choice($._expression, $.slice, $.wildcard_dim, $.missing_value),

    // `counts[key, or: 0]`: what a key has that is not in the map
    missing_value: ($) => prec(1, seq('or', ':', field('value', $._expression))),

    slice: ($) =>
      seq(optional($._expression), ':', optional($._expression), optional(seq(':', optional($._expression)))),

    arguments: ($) => seq('(', commaSep($.argument), ')'),

    argument: ($) =>
      seq(optional(seq(field('name', $.identifier), choice(':', '='))), optional('&'), field('value', $._expression)),

    call_expression: ($) =>
      prec.left(
        PREC.call,
        choice(
          seq(
            field('function', $._expression),
            field('arguments', $.arguments),
            optional(field('items', $.list_block)),
            optional(field('trailing', $.trailing_lambda)),
          ),
          seq(field('function', choice($.identifier, $.member_expression, $.call_expression)), field('trailing', $.trailing_lambda)),
          seq(
            field('function', choice($.identifier, $.member_expression)),
            field('items', $.list_block),
            optional(field('trailing', $.trailing_lambda)),
          ),
        ),
      ),

    trailing_lambda: ($) => $.lambda_expression,

    // `Column(gap=8) [` or `Row [`, a line or a `,` after each element, `]`
    list_block: ($) =>
      seq(
        alias($._list_open, '['),
        optional($._terms),
        optional(seq($._block_item, repeat(seq($._list_sep, $._block_item)), optional($._list_sep))),
        ']',
      ),

    _list_sep: ($) => choice(seq(',', optional($._terms)), $._terms),

    parenthesized_expression: ($) => seq('(', $._expression, ')'),
    unit_expression: (_) => seq('(', ')'),
    tuple_expression: ($) =>
      choice(
        seq('(', $._expression, choice(seq(',', ')'), seq(repeat1(seq(',', $._expression)), optional(','), ')'))),
        seq('(', $.named_part, repeat1(seq(',', $.named_part)), optional(','), ')'),
      ),
    named_part: ($) => seq(field('name', $.identifier), ':', field('value', $._expression)),

    list_expression: ($) => seq('[', commaSep(choice($._expression, $.spread_element)), ']'),

    // `..xs` in a list, or in an `if`, `when` or `for` there: all elements of `xs`
    spread_element: ($) => prec.right(seq('..', $._expression)),

    array_expression: ($) => seq('[', $._expression, ';', $._expression, ']'),
    map_expression: ($) => choice(seq('[', ':', ']'), seq('[', commaSep1pair($), ']')),

    pair: ($) => seq(field('key', $._expression), ':', field('value', $._expression)),

    comprehension_clause: ($) =>
      seq('for', field('pattern', $._pattern), 'in', field('iterable', $._expression), optional(seq('if', field('condition', $._expression)))),

    list_comprehension: ($) => seq('[', field('element', $._expression), $.comprehension_clause, ']'),
    map_comprehension: ($) =>
      seq('[', field('key', $._expression), ':', field('value', $._expression), $.comprehension_clause, ']'),

    lambda_expression: ($) =>
      seq(
        alias($._lambda_open, '{'),
        optional(seq(sepBy1(',', $.lambda_parameter), '->')),
        blockBody($),
        '}',
      ),

    lambda_parameter: ($) =>
      seq(optional('inout'), field('pattern', choice($.identifier, $.lambda_tuple)), optional(seq(':', field('type', $._type)))),

    lambda_tuple: ($) => seq('(', sepBy1(',', choice($.identifier, $.lambda_tuple)), optional(','), ')'),

    // control flow

    condition: ($) =>
      choice(
        $._expression,
        seq('let', field('pattern', $._pattern), '=', field('value', $._expression)),
        seq('let', field('name', $.identifier)),
      ),

    if_expression: ($) =>
      prec.right(
        seq(
          'if',
          field('condition', $.condition),
          field('consequence', $.head_block),
          optional(seq('else', field('alternative', choice($.if_expression, $.block)))),
        ),
      ),

    while_expression: ($) => seq('while', field('condition', $.condition), field('body', $.head_block)),

    for_expression: ($) =>
      seq(
        optional('par'),
        'for',
        field('pattern', $._pattern),
        'in',
        field('iterable', $._expression),
        field('body', $.head_block),
      ),

    loop_expression: ($) => seq('loop', field('body', $.block)),

    labeled_loop: ($) =>
      seq(field('label', $.identifier), ':', choice($.for_expression, $.while_expression, $.loop_expression)),

    scope_expression: ($) => seq('scope', $.block),
    arena_expression: ($) => seq('arena', $.block),
    unsafe_expression: ($) => seq('unsafe', $.block),
    spawn_expression: ($) => seq('spawn', choice($.block, $._expression)),

    return_expression: ($) => prec.right(seq('return', optional($._expression))),
    break_expression: ($) => prec.right(seq('break', optional($._expression))),
    continue_expression: ($) => prec.right(seq('continue', optional($.identifier))),

    // when / select

    _arm_sep: ($) => choice($._arm_newline, ',', ';'),
    _arm_seps: ($) => repeat1($._arm_sep),

    when_expression: ($) =>
      choice(
        seq(
          'when',
          field('subject', $._expression),
          alias($._head_open, '{'),
          optional($._arm_seps),
          optional(seq($.when_arm, repeat(seq($._arm_seps, $.when_arm)), optional($._arm_seps))),
          '}',
        ),
        seq(
          'when',
          alias($._head_open, '{'),
          optional($._arm_seps),
          optional(seq($.condition_arm, repeat(seq($._arm_seps, $.condition_arm)), optional($._arm_seps))),
          '}',
        ),
      ),

    when_arm: ($) =>
      seq(
        choice(field('pattern', $._pattern), 'else'),
        optional(seq('if', field('guard', $._expression))),
        '->',
        field('body', $._arm_body),
      ),

    condition_arm: ($) => seq(choice(field('condition', $._expression), 'else'), '->', field('body', $._arm_body)),

    _arm_body: ($) => choice($.assignment, $._expression, $.spread_element, alias($._arm_block, $.block)),

    _arm_block: ($) => seq(alias($._body_open, '{'), blockBody($), '}'),

    select_expression: ($) =>
      seq(
        'select',
        alias($._head_open, '{'),
        optional($._arm_seps),
        optional(seq($.select_arm, repeat(seq($._arm_seps, $.select_arm)), optional($._arm_seps))),
        '}',
      ),

    select_arm: ($) =>
      seq(
        choice(seq(field('name', $.identifier), '=', field('channel', $._expression)), 'else'),
        '->',
        field('body', $._arm_body),
      ),

    // --------------------------------------------------------------- patterns

    _pattern: ($) => choice($._pattern_atom, $.or_pattern),

    or_pattern: ($) => prec.left(seq($._pattern_atom, repeat1(seq('|', $._pattern_atom)))),

    _pattern_atom: ($) =>
      choice(
        $.identifier,
        $.var_pattern,
        $.variant_pattern,
        $.path_pattern,
        $.tuple_pattern,
        $.list_pattern,
        $.literal_pattern,
        $.range_pattern,
        $.negative_pattern,
      ),

    var_pattern: ($) => seq('var', $.identifier),

    pattern_fields: ($) =>
      seq('(', optional($._terms), optional(choice('..', seq(sepBy1(',', $.field_pattern), optional(seq(',', '..')), optional(',')))), ')'),

    field_pattern: ($) => seq(optional(seq(field('name', $.identifier), ':')), field('pattern', $._pattern)),

    // `.circle(r)`
    variant_pattern: ($) =>
      seq('.', field('name', choice($.identifier, alias($._keyword_name, $.identifier))), optional($.pattern_fields)),

    // `some(x)`, `Shape.circle(r)`, `Shape.empty`
    path_pattern: ($) =>
      choice(
        seq($.identifier, $.pattern_fields),
        seq($.identifier, repeat1(seq('.', choice($.identifier, alias($._keyword_name, $.identifier)))), optional($.pattern_fields)),
      ),

    tuple_pattern: ($) => seq('(', $._pattern, choice(seq(',', ')'), seq(repeat1(seq(',', $._pattern)), optional(','), ')'))),

    list_pattern: ($) => seq('[', optional(seq(sepBy1(',', $.pattern_list), optional(','))), ']'),

    pattern_list: ($) => choice($._pattern, $.rest_pattern),
    rest_pattern: ($) => seq('..', optional($.identifier)),

    _pattern_literal: ($) => choice($.integer_literal, $.float_literal, $.boolean_literal, $.character_literal, $._string),
    literal_pattern: ($) => $._pattern_literal,
    negative_pattern: ($) => seq('-', choice($.integer_literal, $.float_literal)),
    _range_bound: ($) => choice($._pattern_literal, $.negative_pattern),
    range_pattern: ($) => seq($._range_bound, choice('..<', '..='), $._range_bound),

    // --------------------------------------------------------------- literals

    identifier: (_) => /[\p{L}_][\p{L}\p{N}_]*/u,

    integer_literal: (_) =>
      token(choice(/0[xX][0-9a-fA-F_]+/, /0[oO][0-7_]+/, /0[bB][01_]+/, /[0-9][0-9_]*/)),

    float_literal: (_) =>
      token(choice(/[0-9][0-9_]*\.[0-9][0-9_]*([eE][+-]?[0-9]+)?/, /[0-9][0-9_]*[eE][+-]?[0-9]+/)),

    character_literal: (_) => token(seq("'", choice(/[^'\\\n]/, /\\u\{[0-9a-fA-F]+\}/, /\\[^\n]/), "'")),

    _string: ($) => choice($.string_literal, $.triple_string_literal, $.raw_string_literal),

    raw_string_literal: (_) => token(prec(2, /r"[^"]*"/)),

    string_literal: ($) =>
      seq(
        '"',
        repeat(choice($.string_content, $.escape_sequence, $.brace_escape, $.interpolation)),
        token.immediate('"'),
      ),

    triple_string_literal: ($) =>
      seq(
        '"""',
        repeat(choice(alias($._tstring_content, $.string_content), $.escape_sequence, $.brace_escape, $.interpolation)),
        token.immediate('"""'),
      ),

    string_content: ($) => $._string_content,

    escape_sequence: (_) => token.immediate(choice(/\\u\{[0-9a-fA-F]+\}/, /\\[^\n]/)),
    brace_escape: (_) => token.immediate(choice('{{', '}}')),

    interpolation: ($) =>
      seq(token.immediate('{'), field('value', $._expression), optional($.format_spec), '}'),

    format_spec: (_) => token(/:[^{}"\n]*/),
  },
});

function commaSep1pair($) {
  return seq(sepBy1(',', $.pair), optional(','));
}

function blockBody($) {
  return seq(optional($._terms), optional(seq($._block_item, repeat(seq($._terms, $._block_item)), optional($._terms))));
}
