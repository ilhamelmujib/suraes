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

## Hermes Agent, with free models

**Hermes** is an agent that reads, writes, and runs commands in the open folder. It is set
up for you: choose **Set up Hermes** in the empty chat (or in the model
list, or run **suraes: Set Up Hermes**). It needs Node.js, and then, in a few minutes:

- installs [9router](https://www.npmjs.com/package/9router), a router on this machine,
  started at each login, with a key for Hermes and the combo `hermes-combo` of free
  models that need no account;
- installs [Hermes Agent](https://github.com/NousResearch/hermes-agent) (without its
  background service), its model set to that combo;
- on macOS and Linux, installs a sandbox (`~/.local/bin/hermes-here`): Hermes may write only in the open
  folder, and sees of your home folder only that and the tools it needs. It is
  `sandbox-exec` on macOS and [bubblewrap](https://github.com/containers/bubblewrap) on
  Linux.

On Linux, when bubblewrap, git or curl is missing, the set-up shows the command that
installs it and runs it in a terminal, where you type your password. On Ubuntu 23.10 and
later that includes Ubuntu's own AppArmor profile for bubblewrap.

Windows has no such sandbox. There Hermes gets a profile of its own for this chat,
`suraes`, with a hook that asks you before each command and before it reads a file outside
the open folder; changes of files are asked about too, and only in the open folder. A
command that you allow may do anything that you may do. Your other Hermes stays as it is.

Hermes works in one project at a time: use it in one window, not in two with different
projects.

What is there already is kept: a Hermes with a model of its own is asked about first,
and a file of the sandbox changed by hand is kept next to the new one
(`….before-suraes`). The steps and their output are in the **suraes: Hermes set-up**
output.

In its sandbox Hermes creates and edits files of the folder and runs commands without
asking (`suraes.chat.hermesEdits` makes it ask before each edit); it asks for sensitive
files, such as `.env`, and for commands that it takes for dangerous. In a folder that is
not trusted (VS Code's Workspace Trust) it asks before each change of a file, and the
folder's settings cannot change which programs run. The status line names its model, and
each answer the models 9router sent it to.

## Requirements

The `suraes` command. When there is none, the extension offers **Install suraes** (macOS
and Linux): it downloads the newest release from GitHub, checks it against the release's
SHA256SUMS, and puts it in `~/.suraes/bin`. One that is on the `PATH` or in `~/.suraes/bin`
is found by itself; for any other place, set `suraes.path`. Other ways to install:
[installation guide](https://ilhamelmujib.github.io/suraes/install.html).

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
| `suraes.chat.hermesPath` | `~/.local/bin/hermes-here` | The sandboxed launcher of Hermes |
| `suraes.chat.hermesEdits` | `auto` | `auto`: Hermes edits files in the folder without asking (on Windows it always asks); `ask`: before each change |

## Development

```sh
npm install
npm test                 # grammar, Markdown, model list, and chat process tests
                         # (SURAES_CHAT_TEST_MODEL=file.gguf also runs a conversation)
npx vsce package         # writes suraes-<version>.vsix
code --install-extension suraes-<version>.vsix
```

To try changes without packaging, open this folder in VS Code and press F5.
