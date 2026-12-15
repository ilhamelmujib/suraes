# Changelog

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
  (Copy, Insert, New file), thinking shown collapsed, a stop button, and the suraes
  language reference. The model is chosen from a list with short names (click its
  name under the message box) of the GGUF files in `~/models`, in the `models` folder
  of each connected disk, and in `suraes.chat.modelFolders`; no model runs until one
  is chosen. Commands New Chat, Ask About Selection, Choose Chat Model; settings
  `suraes.chat.*`.

## 0.1.0

- First version: syntax highlighting, language configuration, the language server
  client, and the Run File and Test File commands.
