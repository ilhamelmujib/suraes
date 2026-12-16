// The chat's microphone button: a recording with `suraes transcribe`, its text into the
// input; a notice when there is no Whisper model.

import fs from 'node:fs';
import type {HostMessage} from '../../../chat-core/src/index.ts';
import {modelFolders, speechModel} from '../services/model-catalog.ts';
import {Recording} from '../services/speech.ts';
import type {ChatSettings, HostUi, Workspace} from './ports.ts';

const WHISPER_URL =
  'https://huggingface.co/ggerganov/whisper.cpp/blob/main/ggml-base.en.bin';

export class Microphone {
  private readonly settings: () => ChatSettings;
  private readonly post: (m: HostMessage) => void;
  private readonly ui: HostUi;
  private readonly workspace: Workspace;
  private recording: Recording | undefined;

  constructor(
    settings: () => ChatSettings,
    post: (m: HostMessage) => void,
    ui: HostUi,
    workspace: Workspace,
  ) {
    this.settings = settings;
    this.post = post;
    this.ui = ui;
    this.workspace = workspace;
  }

  /** Starts recording, or stops it: the text of what was said goes into the input. */
  toggle(): void {
    if (this.recording) {
      // the text comes when the model has read what was recorded
      this.recording.finish();
      this.post({type: 'mic', state: 'transcribing'});
      return;
    }
    const s = this.settings();
    const model = speechModel(
      s.speech.model,
      s.speech.language,
      modelFolders(s.modelFolders, s.model),
    );
    if (!model || !fs.existsSync(model)) {
      this.post({type: 'mic', state: 'idle'});
      void this.ui
        .warn(
          'The microphone needs a Whisper model: put a whisper.cpp model such as ggml-base.en.bin in ~/models, or set "suraes.speech.model".',
          'Get ggml-base.en.bin',
        )
        .then(pick => {
          if (pick) this.workspace.openLink(WHISPER_URL);
        });
      return;
    }
    const rec = new Recording({
      suraes: s.suraesPath,
      model,
      language: s.speech.language,
      prompt: s.speech.prompt,
      onLive: text => {
        if (this.recording === rec) this.post({type: 'micLive', text});
      },
      onEnd: (text, error) => {
        if (this.recording === rec) this.recording = undefined;
        if (error) this.ui.error(`suraes transcribe: ${error}`);
        this.post({
          type: 'mic',
          state: 'idle',
          text,
          autoSend: this.settings().speech.autoSend,
        });
      },
    });
    this.recording = rec;
    this.post({type: 'mic', state: 'recording'});
  }

  /** Stops at once (the chat stops). */
  kill(): void {
    this.recording?.kill();
    this.recording = undefined;
  }
}
