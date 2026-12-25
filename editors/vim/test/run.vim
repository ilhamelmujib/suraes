" Checks the syntax groups and the indentation of test/sample.sur:
"
"     vim -Nu NONE -n -es -S test/run.vim        (in editors/vim)
"     nvim --headless -u NONE -S test/run.vim
"
" Writes the failures to test/failures.txt and exits with 1 when there are any.

set nocompatible
let &runtimepath = getcwd() . ',' . &runtimepath
filetype plugin indent on
syntax on
edit test/sample.sur

let s:failures = []

" The syntax group of the first character of `text` on the first line with `line`.
function! s:Group(line, text) abort
  let lnum = search('\V' . escape(a:line, '\'), 'cnw')
  if lnum == 0
    return 'no line: ' . a:line
  endif
  let col = stridx(getline(lnum), a:text) + 1
  if col == 0
    return 'no text: ' . a:text
  endif
  return synIDattr(synID(lnum, col, 1), 'name')
endfunction

function! s:Expect(line, text, group) abort
  let got = s:Group(a:line, a:text)
  if got !=# a:group
    call add(s:failures, printf('%s in "%s": expected %s, got %s', a:text, a:line, a:group, got))
  endif
endfunction

if &filetype !=# 'suraes'
  call add(s:failures, 'filetype is ' . &filetype)
endif

call s:Expect('//! A module', '//!', 'suraesDocComment')
call s:Expect('/// Adds', '///', 'suraesDocComment')
call s:Expect('@inline', '@inline', 'suraesAttribute')
call s:Expect('public fun add', 'public', 'suraesModifier')
call s:Expect('public fun add', 'fun', 'suraesFunKeyword')
call s:Expect('public fun add', 'add', 'suraesFunName')
call s:Expect('public fun add', 'Int', 'suraesPrimitive')
call s:Expect('return a + b', 'return', 'suraesStatement')
call s:Expect('return a + b', '+', 'suraesOperator')
call s:Expect('struct Point', 'struct', 'suraesTypeKeyword')
call s:Expect('struct Point', 'Point', 'suraesTypeName')
call s:Expect('var x: Double', 'var', 'suraesKeyword')
call s:Expect('const MAX_SIZE', 'MAX_SIZE', 'suraesCapsConstant')
call s:Expect('const MAX_SIZE', '0xFF_FF', 'suraesNumber')
call s:Expect('let p = Point(', 'Point', 'suraesType')
call s:Expect('let p = Point(', '1.5e3', 'suraesFloat')
call s:Expect('let p = Point(', '"sur"', 'suraesString')
call s:Expect('a /* nested', 'nested', 'suraesBlockComment')
call s:Expect('a /* nested', 'comment */', 'suraesBlockComment')
call s:Expect('let s = "sum', 'sum', 'suraesString')
call s:Expect('let s = "sum', 'add(1', 'suraesCall')
call s:Expect('let s = "sum', ':>4', 'suraesFormat')
call s:Expect('let s = "sum', '{{literal', 'suraesBraceEscape')
call s:Expect('let s = "sum', '\n', 'suraesEscape')
call s:Expect('let json =', '\{', 'suraesEscape')
call s:Expect('let json =', 'key', 'suraesString')
call s:Expect('let json =', '\}', 'suraesEscape')
call s:Expect('let raw', '{x}', 'suraesRawString')
call s:Expect('let c =', "'\\n'", 'suraesChar')
call s:Expect('if p.x > 2', 'if', 'suraesConditional')
call s:Expect('if p.x > 2', 'and', 'suraesOperatorWord')
call s:Expect('if p.x > 2', 'false', 'suraesBoolean')
call s:Expect('print(s)', 'print', 'suraesCall')
call s:Expect('for i in', 'for', 'suraesRepeat')
call s:Expect('for i in', '..=', 'suraesOperator')
call s:Expect('let m = a @ b', '@', 'suraesOperator')

" Indentation: the file is formatted as `suraes fmt` writes it, so indenting every
" line again must change nothing.
let s:before = getline(1, '$')
normal! gg=G
let s:after = getline(1, '$')
for s:i in range(len(s:before))
  if s:before[s:i] !=# s:after[s:i]
    call add(s:failures, printf('indent of line %d: "%s" became "%s"', s:i + 1, s:before[s:i], s:after[s:i]))
  endif
endfor

if &commentstring !=# '// %s'
  call add(s:failures, 'commentstring is ' . &commentstring)
endif

call writefile(s:failures, 'test/failures.txt')
if empty(s:failures)
  call delete('test/failures.txt')
  qall!
else
  cquit!
endif
