# suraes for Visual Studio Code

Language support for [suraes](https://github.com/ilhamelmujib/suraes).

- Syntax highlighting for `.sur` files and for `suraes` code blocks in Markdown.
- Diagnostics, hover with types and documentation, go to definition, and formatting
  from the suraes language server (`suraes lsp`).
- **suraes: Run File** (also the ▷ button in the editor title) and **suraes: Test File**
  run the current file in the integrated terminal.
- Comment toggling, bracket matching, and `///` doc comment continuation.
- **Chat**: a panel in the activity bar for a conversation with a local model, run by
  `suraes chat` on your machine (nothing leaves it).

## Chat

Open the **suraes** view in the activity bar and choose a model: click the model's name
under the message box for a list of the GGUF files in `~/models`, in the `models`
folder of each connected disk, and in the folders of `suraes.chat.modelFolders`, with
short names ("Qwen 3 8B", 4-bit, 5.0 GB) instead of file names. No model runs until
you choose one (or set `$SURAES_AI_MODEL`).

- The open file goes with each question, or only the selected lines; click × on the
  chip above the message box to leave it out. **suraes: Ask About Selection** (in the
  editor's context menu) starts a question about the selection.
- Answers appear as they are written, in Markdown. Code blocks have **Copy**,
  **Insert** (replaces the selection in the editor), and **New file**. A suraes
  program (a block with `fun main()`) also has **Run**: `suraes run` runs it in a
  temporary folder and its output appears under the block (**Stop** ends it; it stops
  by itself after 60 s). On macOS it runs in the system sandbox: it may read and write
  only its own folder, and has no network.
- Enter sends, Shift+Enter starts a new line, Esc (or the stop button) stops the answer.
- **New chat** (＋ in the view's title) clears the conversation.

The model remembers the conversation until a new chat, up to `suraes.chat.contextLength`
tokens. With `suraes.chat.languageReference` the model gets the suraes language
reference; it is read once for each model (a few seconds) and then kept in a cache file.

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
| `suraes.chat.model` | | The model for the chat, a GGUF file |
| `suraes.chat.modelFolders` | `[]` | More folders to list models from |
| `suraes.chat.languageReference` | `true` | Give the model the suraes language reference |
| `suraes.chat.think` | `false` | Let models that think before they answer (Qwen 3) think |
| `suraes.chat.contextLength` | `8192` | The most tokens of a conversation |
| `suraes.chat.systemMessage` | | A system message for the model |

## Development

```sh
npm install
npm test                 # grammar, Markdown, model list, and chat process tests
                         # (SURAES_CHAT_TEST_MODEL=file.gguf also runs a conversation)
npx vsce package         # writes suraes-<version>.vsix
code --install-extension suraes-<version>.vsix
```

To try changes without packaging, open this folder in VS Code and press F5.
