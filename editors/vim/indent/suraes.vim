" Vim indent file
" Language: suraes
"
" By brackets, as `suraes fmt` does: a line is one level deeper than the line that
" opened a bracket and did not close it, and a line that starts with a closing bracket
" is one level back.

if exists('b:did_indent')
  finish
endif
let b:did_indent = 1

setlocal indentexpr=GetSuraesIndent(v:lnum)
setlocal indentkeys=0{,0},0),0],o,O,!^F
setlocal nosmartindent nocindent autoindent

let b:undo_indent = 'setlocal indentexpr< indentkeys< smartindent< cindent< autoindent<'

if exists('*GetSuraesIndent')
  finish
endif

" Whether the character is code: not in a string or a comment.
function! s:IsCode(lnum, col) abort
  let name = synIDattr(synID(a:lnum, a:col, 1), 'name')
  return name !~# 'String\|Comment\|Char\|Escape'
endfunction

" Opening brackets of the line that it does not close, minus closing ones that it
" does not open and that are not at its start.
function! s:Balance(lnum) abort
  let line = getline(a:lnum)
  let open = 0
  let lead = 1
  let i = 0
  while i < strlen(line)
    let c = line[i]
    if c =~# '\s'
      let i += 1
      continue
    endif
    if s:IsCode(a:lnum, i + 1)
      if c =~# '[{(\[]'
        let open += 1
      elseif c =~# '[})\]]' && !lead
        let open -= 1
      endif
    endif
    if c !~# '[})\]]'
      let lead = 0
    endif
    let i += 1
  endwhile
  return open
endfunction

function! GetSuraesIndent(lnum) abort
  let prev = prevnonblank(a:lnum - 1)
  if prev == 0
    return 0
  endif
  " inside a block comment or a multi-line string: leave the line alone
  if synIDattr(synID(a:lnum, 1, 1), 'name') =~# 'BlockComment\|String'
    return -1
  endif
  let ind = indent(prev)
  let balance = s:Balance(prev)
  if balance > 0
    let ind += shiftwidth()
  elseif balance < 0
    let ind += balance * shiftwidth()
  endif
  if getline(a:lnum) =~# '^\s*[})\]]'
    let ind -= shiftwidth()
  endif
  return ind < 0 ? 0 : ind
endfunction
