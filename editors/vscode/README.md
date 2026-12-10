# suraes for Visual Studio Code

Language support for [suraes](https://github.com/ilhamelmujib/suraes).

- Syntax highlighting for `.sur` files and for `suraes` code blocks in Markdown.
- Diagnostics, hover with types and documentation, go to definition, and formatting
  from the suraes language server (`suraes lsp`).
- **suraes: Run File** (also the ▷ button in the editor title) and **suraes: Test File**
  run the current file in the integrated terminal.
- Comment toggling, bracket matching, and `///` doc comment continuation.

## Requirements

The `suraes` command must be installed: download a release or build it from source
(see the [installation guide](https://github.com/ilhamelmujib/suraes/blob/main/website/install.md)).
If it is not on `PATH`, set `suraes.path`.

## Settings

| Setting | Default | Description |
|---|---|---|
| `suraes.path` | `suraes` | Path of the `suraes` command |
| `suraes.server.enable` | `true` | Start the language server |
| `suraes.trace.server` | `off` | Log language server messages in the Output panel |

## Development

```sh
npm install
npm test                 # grammar tests
npx vsce package         # writes suraes-<version>.vsix
code --install-extension suraes-<version>.vsix
```

To try changes without packaging, open this folder in VS Code and press F5.
