# Changelog

## 0.2.0

- Chat panel: a conversation with a local model through `suraes chat --json`, with the
  open file or the selection as context, answers in Markdown with highlighted code
  (Copy, Insert, New file), thinking shown collapsed, a stop button, and the suraes
  language reference. The model is chosen from a list with short names (click its
  name under the message box) of the GGUF files in `~/models`, in the `models` folder
  of each connected disk, and in `suraes.chat.modelFolders`; until one is chosen, the
  recommended model is used. Commands New Chat, Ask About
  Selection, Choose Chat Model; settings `suraes.chat.*`.

## 0.1.0

- First version: syntax highlighting, language configuration, the language server
  client, and the Run File and Test File commands.
