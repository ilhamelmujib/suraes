# suraes for JetBrains IDEs and Android Studio

Language support for [suraes](https://github.com/ilhamelmujib/suraes) in IntelliJ IDEA,
Android Studio, PyCharm, GoLand, CLion, WebStorm, RustRover, Rider and the other
JetBrains IDEs, from 2025.3 (Android Studio Panda 1).

- Syntax highlighting for `.sur` files, with the grammar of the VS Code extension.
- Diagnostics, hover with types and documentation, go to definition, and formatting
  from the suraes language server (`suraes lsp`).
- **Run suraes File** and **Test suraes File**, in the context menu of the editor and
  of the Project view: the file runs in the Run window.
- Comment toggling and bracket matching.

The chat of the VS Code extension is not in this plugin.

## Requirements

- The `suraes` command. When there is none, a bar over the `.sur` file offers **Install
  suraes** (macOS and Linux): it downloads the newest release from GitHub, checks it against
  the release's SHA256SUMS, and puts it in `~/.suraes/bin`. One that is there already is
  found on the `PATH`, in `~/.suraes/bin`, `~/.local/bin`, Homebrew and Nix; for any other
  place, set **Settings | Tools | suraes**. Other ways to install:
  [installation guide](https://ilhamelmujib.github.io/suraes/install.html).
- The plugin [LSP4IJ](https://plugins.jetbrains.com/plugin/23257-lsp4ij), which connects
  the IDE to the language server. The IDE installs it together with this plugin. It is
  used, and not the IDE's own LSP support, because that one is missing from Android
  Studio.

## Installing

From the marketplace: **Settings | Plugins | Marketplace**, search for **suraes**.

From a release: download `suraes-jetbrains-<version>.zip` from the
[releases](https://github.com/ilhamelmujib/suraes/releases), then **Settings | Plugins |
⚙ | Install Plugin from Disk…**. Install LSP4IJ from the marketplace first.

## Development

```sh
./gradlew test verifyPlugin buildPlugin   # writes build/distributions/suraes-jetbrains-<version>.zip
./gradlew runIde                          # an IDE with the plugin, to try it
```

Java 21 is needed. The build downloads IntelliJ IDEA (`platformVersion` in
gradle.properties); `-PlocalIde="/Applications/Android Studio.app"` uses an installed IDE
instead.

- The grammar and the language configuration are not copied here: the build takes them
  from [`../vscode`](../vscode), into the folder `textmate` of the plugin.
- `test` runs the lookup of the `suraes` command, and, in a headless IDE, that the
  grammar is found and gives `.sur` files their scopes.
- `verifyPlugin` is JetBrains' Plugin Verifier, which the marketplace runs too.

The version is `pluginVersion` in gradle.properties, with its changes in
[CHANGELOG.md](CHANGELOG.md). Publishing: [docs/editor-marketplaces.md](../../docs/editor-marketplaces.md).
