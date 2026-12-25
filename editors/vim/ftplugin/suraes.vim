" Vim filetype plugin
" Language: suraes

if exists('b:did_ftplugin')
  finish
endif
let b:did_ftplugin = 1

let s:cpo = &cpo
set cpo&vim

" what `suraes fmt` writes: four spaces
setlocal expandtab shiftwidth=4 softtabstop=4
setlocal commentstring=//\ %s
" /// and //! continue on the next line, before the plain //
setlocal comments=s1:/*,mb:*,ex:*/,:///,://!,://
setlocal formatoptions-=t formatoptions+=croql
setlocal suffixesadd=.sur
setlocal matchpairs+=<:>

" :make checks the file and fills the quickfix list. The compiler writes
"     error: message
"      --> file.sur:3:5
if executable('suraes')
  setlocal makeprg=suraes\ check\ %:S
endif
setlocal errorformat=%Eerror:\ %m,%Wwarning:\ %m,%Z\ %#-->\ %f:%l:%c,%-G%.%#

command! -buffer SuraesRun  execute '!suraes run '  . shellescape(expand('%'))
command! -buffer SuraesTest execute '!suraes test ' . shellescape(expand('%'))

let b:undo_ftplugin = 'setlocal expandtab< shiftwidth< softtabstop< commentstring< comments< formatoptions< suffixesadd< matchpairs< makeprg< errorformat<'
      \ . ' | delcommand -buffer SuraesRun | delcommand -buffer SuraesTest'

let &cpo = s:cpo
unlet s:cpo
