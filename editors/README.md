# Editor support

Every editor gets the same two things: highlighting for `.sur` files, and the language
server that is part of the compiler, `suraes lsp` (diagnostics, completion, hover with
types and documentation, go to definition, find references, rename, formatting).

| Editor | Folder | Installs from |
|---|---|---|
| VS Code, and its forks (VSCodium, Cursor, Windsurf, Kiro) | [`vscode/`](vscode/) | Visual Studio Marketplace, Open VSX |
| IntelliJ IDEA, Android Studio and the other JetBrains IDEs | [`jetbrains/`](jetbrains/) | JetBrains Marketplace |
| Vim and Neovim | [`vim/`](vim/) | a plugin manager, from this repository |
| Emacs | [`emacs/`](emacs/) | `use-package` with `:vc`, from this repository |
| Sublime Text | [`sublime/`](sublime/) | a copy of the folder |
| Zed | [`zed/`](zed/) | not yet: a dev extension, until it is in Zed's registry |

Where each one is published, and what is still to do before it installs from inside the
editor: [docs/editor-marketplaces.md](../docs/editor-marketplaces.md).

The TextMate grammar of the VS Code extension
([`vscode/syntaxes/suraes.tmLanguage.json`](vscode/syntaxes/suraes.tmLanguage.json)) is
the source of the highlighting: the JetBrains plugin and the Sublime Text package use
the file itself, and the Vim and Emacs modes follow its token classes by hand. A change
of the language's syntax is made there first, then in `vim/syntax/suraes.vim` and
`emacs/suraes-mode.el`.

[`tree-sitter-suraes/`](tree-sitter-suraes/) is a Tree-sitter grammar of the language,
written from the reference and checked against the compiler's own sources. The Zed
extension uses it, and Neovim, Helix and Emacs can. It does not parse the older
spellings yet (`match`, `type X =`, `trait`, `fn`), which two modules of `std/` still use.

The other folders are parts of the VS Code extension's chat (`chat-core/`, `chat-ui/`,
`web/`), and [`linguist/`](linguist/README.md) is the pull request that will make GitHub
know the language.

## Hermes, an AI agent with free models

The chat of the VS Code extension sets up [Hermes](vscode/README.md#hermes-agent-with-free-models).
The agent panels of other editors can use it too, through the Agent Client Protocol. It needs
Node.js, but no account.

- **JetBrains IDEs and Android Studio**: **Tools | Set Up Hermes (Free AI Agent)** of the
  suraes plugin, then **Hermes (suraes)** in the AI Chat of the plugin JetBrains AI Assistant.
- **Zed**: run this in a terminal, then choose **Hermes (suraes)** in the agent panel. It needs
  Node.js 20 or later.

  ```sh
  curl -fsSL https://github.com/ilhamelmujib/suraes/releases/download/hermes-setup/hermes-setup.cjs | node - --editor zed
  ```

  In PowerShell on Windows write `curl.exe` instead of `curl`. The file is built from
  [`vscode/src/cli/hermes-setup.ts`](vscode/src/cli/hermes-setup.ts) (`npm run build:hermes`).

The set-up adds one entry to the editor's settings (`agent_servers` in Zed's `settings.json`
or in `~/.jetbrains/acp.json`) and leaves the rest as it is. The entry starts a small program,
`~/.suraes/hermes/hermes-acp.cjs`, that runs Hermes in the folder of the open project: in its
sandbox on macOS and Linux; on Windows, where there is none, Hermes asks before each command.

- Hermes works in one project at a time. Opening a conversation in another project ends the
  ones before it, and is refused while Hermes is still working there.
- The home folder, or a folder around it, is refused.
- The editor's own terminals and MCP servers are not given to Hermes: they are outside its
  sandbox.

## Tests

```sh
(cd vscode && npm ci && npm test)
(cd jetbrains && ./gradlew test verifyPlugin)
(cd vim && vim -Nu NONE -n -es -S test/run.vim)
(cd vim && nvim --headless -u NONE -S test/run.vim && nvim --headless -u NONE -l test/lsp.lua)
(cd emacs && emacs -Q --batch -L . -l test/suraes-mode-test.el -f ert-run-tests-batch-and-exit)
(cd emacs && emacs -Q --batch -L . -l test/eglot-test.el)
(cd sublime && python3 build.py --check)
(cd tree-sitter-suraes && npm ci && npx tree-sitter test)
(cd zed && cargo check)
```

The Neovim and Eglot tests start `suraes lsp`, so `suraes` must be on the `PATH`.
