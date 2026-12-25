# suraes for Vim and Neovim

Language support for [suraes](https://github.com/ilhamelmujib/suraes) in Vim 8.2 and
later and in Neovim.

- The file type `suraes` for `.sur` files, with syntax highlighting.
- Indentation by brackets, as `suraes fmt` writes it; comment strings for `gc` and for
  continuing `///` and `//!` doc comments.
- `:make` checks the file with `suraes check` and fills the quickfix list;
  `:SuraesRun` and `:SuraesTest` run it.
- In Neovim 0.11 and later, the language server `suraes lsp`: diagnostics, hover, go to
  definition and formatting.

The `suraes` command must be installed and on the `PATH`: see the
[installation guide](https://ilhamelmujib.github.io/suraes/install.html).

## Installing

The plugin is this folder of the suraes repository.

Neovim, with [lazy.nvim](https://lazy.folke.io):

```lua
{
  'ilhamelmujib/suraes',
  config = function(plugin)
    vim.opt.runtimepath:append(plugin.dir .. '/editors/vim')
    vim.lsp.enable('suraes')
  end,
}
```

Vim, with [vim-plug](https://github.com/junegunn/vim-plug):

```vim
Plug 'ilhamelmujib/suraes', { 'rtp': 'editors/vim' }
```

Without a plugin manager, copy the folders `ftdetect`, `ftplugin`, `indent`, `syntax` and
(for Neovim) `lsp` into `~/.vim` or `~/.config/nvim`.

## The language server

In Neovim 0.11 and later, [`lsp/suraes.lua`](lsp/suraes.lua) describes the server, and
this line of `init.lua` starts it for `.sur` files:

```lua
vim.lsp.enable('suraes')
```

In Vim, any LSP client works with the command `suraes lsp`, for example
[vim-lsp](https://github.com/prabirshrestha/vim-lsp):

```vim
autocmd User lsp_setup call lsp#register_server({
    \ 'name': 'suraes',
    \ 'cmd': ['suraes', 'lsp'],
    \ 'allowlist': ['suraes'],
    \ })
```

## Development

```sh
vim -Nu NONE -n -es -S test/run.vim       # syntax groups and indentation of test/sample.sur
nvim --headless -u NONE -S test/run.vim   # the same in Neovim
nvim --headless -u NONE -l test/lsp.lua   # the language server answers (suraes on the PATH)
```

A failing run writes `test/failures.txt` and exits with 1. The token classes follow the
TextMate grammar of the VS Code extension
([`../vscode/syntaxes/suraes.tmLanguage.json`](../vscode/syntaxes/suraes.tmLanguage.json)):
a change there is made here too.
