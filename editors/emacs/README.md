# suraes for Emacs

`suraes-mode`, a major mode for [suraes](https://github.com/ilhamelmujib/suraes) source
files, for Emacs 27.1 and later.

- Highlighting, with interpolation and escapes inside strings, nested block comments,
  and `"""` strings over several lines.
- Indentation by brackets, as `suraes fmt` writes it; `M-;` comments; Imenu for
  functions and types.
- `C-c C-r` runs the file, `C-c C-t` tests it, `C-c C-k` checks it (the errors are links
  in the compilation buffer), and `C-c C-f` formats it with `suraes fmt`.
- The language server `suraes lsp` through Eglot: diagnostics, documentation, go to
  definition and formatting.

The `suraes` command must be installed and on the `exec-path` (or set `suraes-command`):
see the [installation guide](https://ilhamelmujib.github.io/suraes/install.html).

## Installing

Emacs 30 and later, from the repository:

```elisp
(use-package suraes-mode
  :vc (:url "https://github.com/ilhamelmujib/suraes" :lisp-dir "editors/emacs")
  :hook (suraes-mode . eglot-ensure))
```

Or copy `suraes-mode.el` into a folder of the `load-path`:

```elisp
(require 'suraes-mode)
(add-hook 'suraes-mode-hook #'eglot-ensure)   ; the language server, Emacs 29 and later
```

## Development

```sh
emacs -Q --batch -L . -l test/suraes-mode-test.el -f ert-run-tests-batch-and-exit
emacs -Q --batch -L . -f batch-byte-compile suraes-mode.el
```

The token classes follow the TextMate grammar of the VS Code extension
([`../vscode/syntaxes/suraes.tmLanguage.json`](../vscode/syntaxes/suraes.tmLanguage.json)):
a change there is made here too.
