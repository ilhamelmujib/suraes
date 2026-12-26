# suraes for Zed

A [Zed](https://zed.dev) extension for suraes: syntax highlighting, brackets, indentation, an
outline, text objects and the suraes language server (`suraes lsp`: diagnostics, hover, go to
definition and formatting).

The syntax comes from the Tree-sitter grammar in `../tree-sitter-suraes`. The queries in
`languages/suraes/` use Zed's capture names; the ones in the grammar folder use the common names.

## Install the language server

Install suraes so that `suraes` is on your `PATH`, or set the path in Zed's settings:

```json
{
  "lsp": {
    "suraes": { "binary": { "path": "/path/to/suraes" } }
  }
}
```

If the command is missing, Zed shows an error that says so.

## An AI agent with free models

Hermes works in Zed's agent panel. With Node.js 20 or later, run this in a terminal (in
PowerShell on Windows with `curl.exe`), then choose **Hermes (suraes)** there:

```sh
curl -fsSL https://github.com/ilhamelmujib/suraes/releases/download/hermes-setup/hermes-setup.cjs | node - --editor zed
```

What it installs and what Hermes may do: [../README.md](../README.md#hermes-an-ai-agent-with-free-models).
An extension cannot add it (Zed takes agents only from its settings and from the ACP registry).

## Try it locally

1. Install Rust with rustup (Zed then adds the `wasm32-wasip2` target itself).
   The `cargo` of rustup must be the first one on the `PATH` of your shell: with the
   Rust of Homebrew before it, the build fails with "can't find crate for `core`".
2. In Zed, run `zed: install dev extension` and choose this folder.

Zed needs a grammar commit to fetch. To try a grammar that is not in the public repository
yet, point `extension.toml` at a local clone instead: `repository = "file:///path/to/suraes"` and a commit that contains
`editors/tree-sitter-suraes`.

## Publish

1. After a change of the grammar, sync the public repository and note the commit of its
   `main` that contains the change.
2. In `extension.toml`, set `rev` to that commit. Zed fetches the grammar at exactly this
   commit, so an older `rev` gives the older grammar.
3. Make sure the repository has a license file (Apache-2.0, as in `LICENSE`), and that the
   `version` in `extension.toml` is the one you publish.
4. Open a pull request to [zed-industries/extensions](https://github.com/zed-industries/extensions)
   that adds `https://github.com/ilhamelmujib/suraes` as a submodule at `extensions/suraes`
   (an HTTPS URL, not SSH), and adds an entry to its `extensions.toml`:

   ```toml
   [suraes]
   submodule = "extensions/suraes"
   path = "editors/zed"
   version = "0.1.0"
   ```

5. Run `pnpm sort-extensions` in that repository, and test the extension at the submodule commit.

For an update, move the submodule to the new commit and raise `version` in both files.

## Files

- `extension.toml`: manifest, grammar and language server.
- `src/lib.rs`, `Cargo.toml`: the extension, which starts `suraes lsp`.
- `languages/suraes/config.toml`: language settings (`.sur`, comments, brackets).
- `languages/suraes/*.scm`: `highlights`, `brackets`, `indents`, `outline`, `overrides`, `textobjects`.
  There is no `injections.scm`: doc comments are Markdown, but Zed cannot skip the `///` prefix.

## Checks

`cargo check` passes for the host target. The wasm build and the extension inside Zed have not been
run on this machine.
