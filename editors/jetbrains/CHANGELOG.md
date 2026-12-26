# Changelog

## 0.1.2

- **Tools | Set Up Hermes (Free AI Agent)**: installs the Hermes agent with free models and
  adds it to the AI Chat of JetBrains AI Assistant. No account and no subscription is needed.
  On macOS and Linux it runs in a sandbox that lets it write only in the open project; on
  Windows it asks before each command.
- "Install suraes" is ready for Windows, from the first release of suraes that has it.

## 0.1.1

- Without suraes on the machine, a bar over the file offers **Install suraes**: it
  downloads the newest release, checks it, and starts the language server (macOS and
  Linux). Before, there was only an error of a program that could not run.
- The command is found on the `PATH` of your shell, also when the IDE was started from the
  Dock.

## 0.1.0

The first version.

- Syntax highlighting for `.sur` files, with the grammar of the VS Code extension.
- Diagnostics, hover, go to definition and formatting from `suraes lsp`, through LSP4IJ.
- **Run suraes File** and **Test suraes File**.
- **Settings | Tools | suraes**: the path of the `suraes` command.
