# Changelog

## 0.6.12

- A new icon: the S of the new Suraes logo, for the extension, the chat and `.sur` files.

## 0.6.11

- On Windows, Hermes now works in the project that is open. After a change of the project it
  kept the folder of the one before for some minutes, and refused to change files in the new
  one. Run "Set Up Hermes" once more: the chat offers it.
- The free models know the folder of the project. 9router told them its own, and they
  sometimes looked for files there.
- On Windows "Set Up Hermes" works a second time too; it stopped with an error.

## 0.6.10

- **Hermes on Windows**: "Set Up Hermes" works there too. Windows has no sandbox for it, so
  in this chat Hermes asks before each command, before each change of a file, and before it
  reads a file outside the open folder. It has a Hermes profile of its own, `suraes`, for
  that: your other Hermes stays as it is.
- On Linux the set-up installs its packages on Ubuntu 26.04 too, and its command works in
  every shell.
- "Install Suraes" is ready for Windows, from the first release of Suraes that has it.

## 0.6.9

- **Hermes on Linux**: "Set Up Hermes" works there too, with a sandbox of bubblewrap that
  lets Hermes write only in the open folder, and 9router as a service of the user.
- The set-up works with 9router 0.6.5, which lists its free models in another way and needs
  a second start before they answer; a new set-up failed with it on every system.
- On Linux 9router listens on this computer only, not on its networks.
- An agent that ends just as it is written to no longer raises an error of its own.
- Hermes cannot change the files of its own sandbox. Run "Set Up Hermes" again to get this
  on a Mac that has it already.

## 0.6.8

- Without Suraes on the machine, the extension offers **Install Suraes**: it downloads the
  newest release into `~/.suraes`, checks it, and starts the language server (macOS and
  Linux). Before, there was only an error that asked for the path of the command.
- A Suraes in `~/.suraes/bin` is found without setting `suraes.path`.

## 0.6.7

- Trailing whitespace in voice input and the workspace prompt is trimmed in linear time;
  a long run of whitespace that was not at the end took quadratic time before.
- Newer build tools (esbuild 0.28, vsce 4.1), with no known vulnerabilities in the
  extension's dependencies.

## 0.6.6

- The panel works as before. Its components now take what the host offers (an editor,
  a microphone, its own texts) from the host, so the same components draw the public
  chat on the website, which has neither.

## 0.6.5

- The panel works as before. Inside, the extension is now TypeScript in `src/`, in
  layers: the chat's flow (`chat/controller.ts`) no longer depends on VS Code and is
  tested on its own, and both agents (`suraes chat`/`agent`, Hermes) are driven through
  one interface (`AgentBackend`), the one a model in the browser will use on the public
  page.

## 0.6.4

- The panel looks and works as before. Inside, the page is now `editors/chat-ui`:
  components that run on any page, with colors and fonts from design tokens that the
  extension takes from the VS Code theme (`media/theme.css`). The same components will
  draw the public chat.

## 0.6.3

- A conversation opened from the history now looks exactly as it did while it was
  written: both are drawn from one model of the answer (`editors/chat-core`), so the
  text of an answer that was cut off no longer moves below its change card.
- "(no answer)" shows only under an answer with no text and no question (it showed
  under some answers that had text).
- A question still open when its answer ends (Hermes withdraws it) says "Not answered."
  at once, instead of keeping buttons that no longer do anything.

## 0.6.2

- The panel works as before; inside, the messages between the extension and the page
  are now one set of types (`editors/chat-core`), checked on both sides: a message
  that one side sends and the other does not handle is an error when the extension is
  built. The extension reads only the messages the page is known to send.
- For contributors: `npm run check` runs the type checks, lint (Google's TypeScript
  style and the rules of which code may import which), and all tests.

## 0.6.1

- Workspace Trust: in a folder that is not trusted, Hermes asks before each change to a
  file (in a trusted one it makes them at once, as `suraes.chat.hermesEdits` says);
  trusting the folder while Hermes runs takes effect at once. The empty chat says which.
- In a folder that is not trusted, a `build/suraes` in it is not run (it would be the
  folder's own program), and `suraes.path`, `suraes.chat.hermesPath`,
  `suraes.chat.hermesEdits`, and the model settings come from your user settings only,
  not from the folder's.

## 0.6.0

- **Set up Hermes**, on a Mac, from nothing: in the empty chat, in the model list, or
  with **Suraes: Set Up Hermes**. It installs 9router (started at each login) with a
  key for Hermes and the combo `hermes-combo` of free models that need no account,
  installs Hermes Agent (without its background service), points it at the combo (its
  key in `~/.hermes/.env`, never on a command line or in the output), installs the
  sandbox that keeps it in the open folder, and checks that the models answer. Each
  step looks first: what is set up already is kept, a Hermes with a model of its own is
  asked about, and a sandbox file changed by hand is kept aside. Its progress is in a
  notification (it can be cancelled), its output in **Suraes: Hermes set-up**. It needs
  Node.js; without it, the chat says where to get it.
- Hermes creates and edits files in the open folder without asking
  (`suraes.chat.hermesEdits`, `auto` by default; `ask` for the question before each
  change). It still asks for sensitive files, such as `.env`, and before commands.
- 9router is made to refuse requests without a key (it listens on the network too).

## 0.5.4

- The microphone writes as you speak: the text comes into the input about once a
  second (`suraes transcribe --mic --live`), after what was already written there, and
  the last reading replaces it when you stop. **Enter** while speaking stops and sends.
  The input is not typed in while it listens.
- Indonesian and English (and the other languages of Whisper) with a multilingual
  model such as `ggml-base.bin`: the language is found from what is said.
- `suraes` is found when it is not on the PATH: a build of it in an open folder
  (`build/suraes`, the Suraes repository), or `~/.suraes/bin/suraes`. Before, the
  microphone, Run, and local models failed with no such command.

## 0.5.3

- Dropping images: VS Code lets a drop reach the chat only while **Shift** is held
  (without it, VS Code opens the file in an editor). The chat now says so (in the image
  button's tooltip, and in Hermes's empty chat).
- Images dragged from VS Code's Explorer can be dropped too (with Shift): they come as
  file addresses, and the extension reads them (PNG, JPEG, GIF or WebP, at most 20 MB).

## 0.5.2

- The model Hermes answers with is in the status line: **Hermes · hermes-combo** (the
  name in Hermes's own list of models; its full id is in the tooltip). It follows a
  model chosen in Hermes, and the model of a conversation opened from the history.
- When Hermes goes through 9router (a router on this machine), the chat shows which
  models really answered: while Hermes works, the status line names the model of the
  last request (**Hermes → deepseek-v4.1-flash-free**); under the answer, all of them
  with how many requests each (**via deepseek-v4.1-flash-free ×3, big-pickle**). It is
  kept in the history. The models are read from 9router's log, read only, and only the
  requests made with Hermes's key are counted.

## 0.5.1

- File names in the chat open the right file. Hermes names files by their full path;
  a step now shows the file by its path in the project (`web/src/styles/app.css:40`,
  not only `app.css`), and clicking it opens that very file at that line. A path
  outside the project is not a link.
- The file chip of a message, and the file name of a change, open the file too; their
  tooltip names it in full. **Open diff** on a change that was already answered (or
  is from an earlier conversation) opens the file.

## 0.5.0

- Chat history: each conversation is kept (in the workspace's storage) and comes back
  after a reload. The **History** button next to **+** in the chat's title bar lists
  them, newest first: open one to go on with it, or delete it. Hermes goes on in its own
  session (it remembers the conversation); another model gets the conversation so far
  with the next message.
- Images: the image button next to the microphone, pasting an image, or dropping one
  on the panel adds it to the next message (a small preview, with × to remove it). Big
  images are made at most 1568 pixels on their longest side. For Hermes; a model that
  reads text only says so.
- ArrowUp and ArrowDown in the message box go through the messages sent before (on the
  first and last line of the box, so moving between the lines of a longer message
  still works), and back to what you were typing.

## 0.4.0

- Hermes Agent in the chat panel: choose **Hermes** at the top of the model list. The
  panel runs `hermes acp` through `hermes-here` (`suraes.chat.hermesPath`), a macOS
  sandbox that lets Hermes write only in the open folder; its models are the ones of
  `~/.hermes/config.yaml`. Its edits show as diffs, and edits and risky commands wait
  for your answer.
- A new look for the agent's work: each step is a line with a dot (running, done,
  failed) and the first line of its result under it; a question (an edit, a command)
  is a card with numbered answers, and the keys 1–9 answer it.
- A ring next to the microphone shows how full the conversation's context is.
- Suggestions to start with under the welcome text.
- The microphone: the message box glows while it listens, Esc stops it, and
  `suraes.speech.autoSend` sends the message as soon as the text is written.

## 0.3.1

- The microphone hears other languages than English: `suraes.speech.language` (default
  `auto`, found from what you say; or `id`, `de`, `ja`, …). A multilingual Whisper model
  (`ggml-base.bin`) is chosen first unless the language is `en`.
- `suraes.speech.prompt`: names and terms you may say (`Dewi, Toko Sari`), written that
  way when the microphone hears them.

## 0.3.0

- Chat panel: a microphone button next to Send. Speak, click it again, and the text of
  what you said goes into the message box. The speech is written as text on this
  machine by a Whisper model (`suraes transcribe --mic`): the setting
  `suraes.speech.model`, `$SURAES_WHISPER_MODEL`, or the first `ggml-*.bin` in the
  model folders. The GGUF copies of Whisper models are not listed as chat models.

## 0.2.0

- Chat panel: a conversation with a local model through `suraes chat --json`, with the
  open file or the selection as context, answers in Markdown with highlighted code
  (Copy, Insert, New file), thinking shown collapsed, a stop button, and the Suraes
  language reference. The model is chosen from a list with short names (click its
  name under the message box) of the GGUF files in `~/models`, in the `models` folder
  of each connected disk, and in `suraes.chat.modelFolders`; no model runs until one
  is chosen. Commands New Chat, Ask About Selection, Choose Chat Model; settings
  `suraes.chat.*`.

## 0.1.0

- First version: syntax highlighting, language configuration, the language server
  client, and the Run File and Test File commands.
