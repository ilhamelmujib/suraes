" Vim syntax file
" Language:   Suraes
" Maintainer: the Suraes project <https://github.com/ilhamelmujib/suraes>
" License:    Apache-2.0
"
" Follows the TextMate grammar of the VS Code extension
" (editors/vscode/syntaxes/suraes.tmLanguage.json): the same token classes.

if exists('b:current_syntax')
  finish
endif

let s:cpo = &cpo
set cpo&vim

syn case match

" Keywords
syn keyword suraesConditional if else when match select
syn keyword suraesRepeat      for while loop in do
syn keyword suraesStatement   break continue return defer
syn keyword suraesKeyword     let var const import extend extension
syn keyword suraesKeyword     arena scope spawn par unsafe where
syn keyword suraesModifier    public pub static mutating mut take inout dyn
syn match   suraesModifier    /)\s*\zsfails\>/
syn keyword suraesOperatorWord and or not as
syn keyword suraesBoolean     true false
syn keyword suraesConstant    nil none
syn keyword suraesSelf        self Self

" Declarations: the keyword, then the name it declares
syn keyword suraesFunKeyword  fun fn nextgroup=suraesFunName skipwhite
syn keyword suraesTypeKeyword struct enum protocol trait class typealias type nextgroup=suraesTypeName skipwhite
syn match   suraesFunName     '\h\w*' contained
syn match   suraesTypeName    '\h\w*' contained

" Names: calls, types (capitalized), constants (all capitals)
syn match   suraesCall        '\<[a-z_]\w*\ze\s*('
syn match   suraesType        '\<[A-Z]\w*\>'
syn match   suraesCapsConstant '\<[A-Z][A-Z0-9_]\+\>'
syn keyword suraesPrimitive   Int Int8 Int16 Int32 Int64 UInt8 UInt16 UInt32 UInt64
syn keyword suraesPrimitive   Double Float Float16 BFloat16 String Bool Char dim

" Numbers
syn match   suraesNumber      '\<\d[0-9_]*\>'
syn match   suraesFloat       '\<\d[0-9_]*\%(\.\d[0-9_]*\%([eE][+-]\=\d\+\)\=\|[eE][+-]\=\d\+\)\>'
syn match   suraesNumber      '\<0x[0-9A-Fa-f_]\+\>'
syn match   suraesNumber      '\<0o[0-7_]\+\>'
syn match   suraesNumber      '\<0b[01_]\+\>'

" Operators
syn match   suraesOperator    '[-+*/%@&|^~<>=!?]'
syn match   suraesOperator    '\.\.=\='
syn match   suraesOperator    '->\|=>'

" Attributes: @name, but not the matrix product a @ b
syn match   suraesAttribute   '\%([[:alnum:]_)\]}]\)\@1<!@\h\w*'

" Strings: escapes, {{ and }}, and {interpolation} with an optional format
syn match   suraesEscape      '\\\%([ntr0\\"'{}]\|u{\x\{1,6}}\)' contained
syn region  suraesInterpolation matchgroup=suraesInterpolationDelimiter start='{' end='}' contained contains=TOP
syn region  suraesInterpolationBraces start='{' end='}' contained containedin=suraesInterpolation,suraesInterpolationBraces transparent contains=TOP
syn match   suraesFormat      ':\%(.\=[<^>]\)\=\d*\%(\.\d\+\)\=[exb%]\=\ze}' contained containedin=suraesInterpolation
" after the interpolation, so that {{ is not its start
syn match   suraesBraceEscape '{{\|}}' contained
syn region  suraesString      start='"' skip='\\.' end='"' contains=suraesEscape,suraesBraceEscape,suraesInterpolation,@Spell
syn region  suraesString      start='"""' end='"""' contains=suraesEscape,suraesBraceEscape,suraesInterpolation,@Spell
syn region  suraesRawString   start='\<r"' end='"' contains=@Spell
syn match   suraesChar        "'\%(\\\%([ntr0\\\"']\|u{\x\{1,6}}\)\|[^'\\]\)'"

" Comments: block comments nest
syn keyword suraesTodo        TODO FIXME XXX NOTE contained
syn match   suraesComment     '//.*$' contains=suraesTodo,@Spell
syn match   suraesDocComment  '//[/!].*$' contains=suraesTodo,@Spell
syn region  suraesBlockComment start='/\*' end='\*/' contains=suraesBlockComment,suraesTodo,@Spell

" Folding by braces
syn region  suraesBlock       start='{' end='}' transparent fold

syn sync minlines=200

hi def link suraesConditional Conditional
hi def link suraesRepeat      Repeat
hi def link suraesStatement   Statement
hi def link suraesKeyword     Keyword
hi def link suraesModifier    StorageClass
hi def link suraesOperatorWord Operator
hi def link suraesBoolean     Boolean
hi def link suraesConstant    Constant
hi def link suraesSelf        Identifier
hi def link suraesFunKeyword  Keyword
hi def link suraesTypeKeyword Structure
hi def link suraesFunName     Function
hi def link suraesTypeName    Type
hi def link suraesCall        Function
hi def link suraesType        Type
hi def link suraesCapsConstant Constant
hi def link suraesPrimitive   Type
hi def link suraesAttribute   PreProc
hi def link suraesNumber      Number
hi def link suraesFloat       Float
hi def link suraesOperator    Operator
hi def link suraesEscape      SpecialChar
hi def link suraesBraceEscape SpecialChar
hi def link suraesInterpolationDelimiter Special
hi def link suraesFormat      Special
hi def link suraesString      String
hi def link suraesRawString   String
hi def link suraesChar        Character
hi def link suraesTodo        Todo
hi def link suraesComment     Comment
hi def link suraesDocComment  SpecialComment
hi def link suraesBlockComment Comment

let b:current_syntax = 'suraes'

let &cpo = s:cpo
unlet s:cpo
