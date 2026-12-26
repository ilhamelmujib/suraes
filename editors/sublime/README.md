# suraes for Sublime Text

Language support for [suraes](https://github.com/ilhamelmujib/suraes) in Sublime Text 4.

- Syntax highlighting for `.sur` files, with the grammar of the VS Code extension.
- Comment toggling, indentation by brackets, four spaces.
- A build system: **Tools | Build** runs the file with `suraes run`; the variants
  **Test**, **Check** and **Format** are in **Tools | Build With…**. An error line takes
  you to its place in the file.
- The language server `suraes lsp`, through the package
  [LSP](https://packagecontrol.io/packages/LSP).

The `suraes` command must be installed and on the `PATH`: see the
[installation guide](https://ilhamelmujib.github.io/suraes/install.html).

## Installing

Copy this folder into the packages folder of Sublime Text (**Preferences | Browse
Packages…**) under the name `suraes`. `build.py` and this README are not needed there.

## The language server

Install the package **LSP** with Package Control, open **Preferences | Package Settings |
LSP | Settings**, and add the client:

```json
{
	"clients": {
		"suraes": {
			"enabled": true,
			"command": ["suraes", "lsp"],
			"selector": "source.suraes"
		}
	}
}
```

To format on save, add `"lsp_format_on_save": true` to the same file.

## Development

`suraes.tmLanguage` is generated: it is the grammar of the VS Code extension
([`../vscode/syntaxes/suraes.tmLanguage.json`](../vscode/syntaxes/suraes.tmLanguage.json))
as a property list, which is what Sublime Text reads. After a change of that grammar:

```sh
python3 build.py           # writes suraes.tmLanguage
python3 build.py --check   # fails when it is not current
```

A new version is the first heading of `CHANGELOG.md`; `tools/publish-editor-copies.sh`
publishes it.
