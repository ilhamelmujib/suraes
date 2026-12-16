// The chat panel: a webview in the suraes side bar that talks with a local model through
// `suraes chat --json` (chatProcess.js). The model is the GGUF file you choose
// ("suraes.chat.model", else $SURAES_AI_MODEL) from a list of the model folders
// (models.js); none runs until one is chosen. The current file or selection can go
// with a message.

'use strict';

const vscode = require('vscode');
const { findSuraes } = require('./suraesBin');
const { setupHermes, hermesReady } = require('./hermesSetup');
const os = require('os');
const path = require('path');
const fs = require('fs');
const { ChatProcess } = require('./chatProcess');
const { HermesProcess } = require('./hermesProcess');
const { hermesRouter, routedSince, tally } = require('./routerModels');
const { pathsOfUriList, readImageFile } = require('./images');
const { SessionStore, newSession, titleOf, compact, transcript } = require('./sessions');
const { modelsIn, speechModelsIn, describe } = require('./models');
const { spawn } = require('child_process');
const { runProgram } = require('./runner');
const { assertNever, isViewMessage } = require('../chat-core/src/index.ts');

/** @typedef {import('../chat-core/src/index.ts').AgentEvent} AgentEvent */
/** @typedef {import('../chat-core/src/index.ts').HostMessage} HostMessage */
/** @typedef {import('../chat-core/src/index.ts').ViewMessage} ViewMessage */
/** @typedef {import('../chat-core/src/index.ts').Status} Status */
/** @typedef {import('../chat-core/src/index.ts').Session} Session */
/** @typedef {import('../chat-core/src/index.ts').Turn} Turn */
/** @typedef {import('../chat-core/src/index.ts').QuestionId} QuestionId */
/** @typedef {import('../chat-core/src/index.ts').AnswerState} AnswerState */
/** The agent behind the panel: `suraes chat|agent`, or Hermes.
 *  @typedef {ChatProcess | HermesProcess} Agent */
/** A change the agent asked for: the file, its old and new text, the whole file or a part.
 *  @typedef {{path: string, old: string, new: string, whole: boolean}} ProposedEdit */
/** Reading 9router's log while Hermes answers.
 *  @typedef {{since: string, shown: string, reading: boolean, timer?: ReturnType<typeof setInterval>}} RouterWatch */

/** Files longer than this go with a message as the lines around the cursor. */
const MAX_FILE_CHARS = 16000;
const AROUND_LINES = 120;

function config() {
  return vscode.workspace.getConfiguration('suraes');
}

function suraesPath() {
  // a build in the open folder only when the folder is trusted (else it runs the folder's program)
  const folders = vscode.workspace.isTrusted ? (vscode.workspace.workspaceFolders || []).filter((f) => f.uri.scheme === 'file').map((f) => f.uri.fsPath) : [];
  return findSuraes(vscode.workspace.getConfiguration('suraes').get('path') || '', { folders });
}

/** @param {string} p */
function expand(p) {
  return p.startsWith('~/') ? path.join(os.homedir(), p.slice(2)) : p;
}

/** The "model" that is Hermes Agent rather than a GGUF file. */
const HERMES = 'hermes';
/** How often 9router's log is read while Hermes answers, and how long after the answer
 *  for the last time (9router writes a request down when it has sent all of it). */
const ROUTED_EVERY_MS = 2000;
const ROUTED_AFTER_MS = 600;

/** Hermes's approval of edits: made at once in a trusted folder, unless set to ask; asked
 *  in a folder that is not trusted (VS Code's Workspace Trust). */
function hermesEditPolicy() {
  return config().get('chat.hermesEdits') === 'ask' || !vscode.workspace.isTrusted ? 'ask' : 'workspace_session';
}

/** The sandboxed Hermes launcher (see "suraes.chat.hermesPath"). */
function hermesPath() {
  return expand(config().get('chat.hermesPath') || '~/.local/bin/hermes-here');
}

/** The model that was chosen: the setting, else $SURAES_AI_MODEL; `~` expanded. */
function chosenModel() {
  return expand(config().get('chat.model') || process.env.SURAES_AI_MODEL || '');
}

/** The folders searched for models: the setting, the folders of the chosen model and of
 *  $SURAES_AI_MODEL, ~/models, and the "models" folder of each disk. Folders that are
 *  not there (a disk that is not connected) are left out. */
function modelFolders() {
  const folders = (config().get('chat.modelFolders') || []).map(expand);
  for (const m of [config().get('chat.model'), process.env.SURAES_AI_MODEL]) {
    if (m) folders.push(path.dirname(expand(m)));
  }
  folders.push(path.join(os.homedir(), 'models'));
  if (process.platform === 'darwin') {
    try {
      for (const disk of fs.readdirSync('/Volumes')) folders.push(path.join('/Volumes', disk, 'models'));
    } catch {
      // no /Volumes
    }
  }
  return [...new Set(folders.map((/** @type {string} */ f) => path.resolve(f)))].filter((f) => {
    try {
      return fs.statSync(f).isDirectory();
    } catch {
      return false;
    }
  });
}

/** The Whisper model for the microphone button: the setting, $SURAES_WHISPER_MODEL, or
 *  the first `ggml-*.bin` in the model folders (an English one first). */
function speechModel() {
  const set = expand(config().get('speech.model') || process.env.SURAES_WHISPER_MODEL || '');
  if (set) return set;
  const all = modelFolders().flatMap((f) => speechModelsIn(f));
  // a multilingual model when the language is not English, else an English one first
  const language = config().get('speech.language') || 'auto';
  const english = all.find((m) => /\.en\.bin$/i.test(m.file));
  const multilingual = all.find((m) => !/\.en\.bin$/i.test(m.file));
  const pick = language === 'en' ? english || multilingual : multilingual || english;
  return pick?.file || '';
}

/** The short names of model files, kept while the file stays the same. */
const described = new Map();

/** @param {string} file @param {number} size */
function info(file, size) {
  const key = `${file}:${size}`;
  if (!described.has(key)) described.set(key, describe(file));
  return { file, size, ...described.get(key) };
}

/** The models of all model folders, each with its folder, short name, and bits. */
function allModels() {
  const models = [];
  for (const folder of modelFolders()) {
    for (const m of modelsIn(folder)) models.push({ folder, ...info(m.file, m.size) });
  }
  return models;
}

/** @param {string} file */
function nameOf(file) {
  if (file === HERMES) return 'Hermes';
  try {
    const d = info(file, fs.statSync(file).size);
    return d.name + (d.bits ? ` · ${d.bits}-bit` : '');
  } catch {
    return path.basename(file);
  }
}

/** Why no model was found: the folders that were searched, and disks that macOS does
 *  not let VS Code read. */
function whereModelsAre() {
  const blocked = [];
  if (process.platform === 'darwin') {
    /** @type {string[]} */
    let disks = [];
    try {
      disks = fs.readdirSync('/Volumes');
    } catch {
      // no /Volumes
    }
    for (const disk of disks) {
      try {
        fs.readdirSync(path.join('/Volumes', disk));
      } catch (e) {
        if (e.code === 'EPERM' || e.code === 'EACCES') blocked.push(disk);
      }
    }
  }
  if (blocked.length > 0) {
    return `macOS does not let VS Code read the disk ${blocked.join(', ')}: allow it in System Settings › Privacy & Security › Files and Folders › Visual Studio Code › Removable Volumes, then reload the window`;
  }
  return 'No models (GGUF files) in ~/models or in a "models" folder of a connected disk';
}

/** The folder the agent works on: the first folder of the workspace, when the agent is on. */
function agentRoot() {
  if (!config().get('chat.agent')) return undefined;
  const folder = vscode.workspace.workspaceFolders?.[0];
  return folder && folder.uri.scheme === 'file' ? folder.uri.fsPath : undefined;
}

/** How much of an earlier conversation goes with the first message to a model that
 *  starts again without it (characters). */
const TRANSCRIPT_CHARS = 12000;

/** The inputs kept for ArrowUp/ArrowDown in the message box. */
const MAX_INPUTS = 100;

/** The scheme of the documents that show a change the agent proposes. */
const PROPOSED = 'suraes-proposed';

/** @param {number} n */
function gigabytes(n) {
  return n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.round(n / 1e6)} MB`;
}

/** How long ago an ISO time was, in a few words.
 *  @param {string} iso */
function ago(iso) {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (!(s >= 0)) return '';
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  if (s < 7 * 86400) return `${Math.round(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString();
}

function nonce() {
  let s = '';
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  for (let i = 0; i < 32; i++) s += chars.charAt(Math.floor(Math.random() * chars.length));
  return s;
}

class ChatViewProvider {
  /** @param {vscode.ExtensionContext} context */
  constructor(context) {
    this.context = context;
    /** @type {vscode.WebviewView | undefined} */
    this.view = undefined;
    /** @type {Agent | undefined} */
    this.proc = undefined;
    /** The last text editor, which keeps being the target while the panel has focus. */
    /** @type {vscode.TextEditor | undefined} */
    this.editor = vscode.window.activeTextEditor;
    /** @type {Status} */
    this.status = { state: 'idle' };
    /** The model file that runs, or ran last. @type {string | undefined} */
    this.model = undefined;
    /** A message to put in the input once the view is there. @type {string | undefined} */
    this.pendingPrefill = undefined;
    /** The microphone's `suraes transcribe --mic` process while it records.
     *  @type {import('child_process').ChildProcessWithoutNullStreams | undefined} */
    this.mic = undefined;
    /** An agent on the open folder (`suraes agent` or Hermes), not a plain chat. */
    this.agent = false;
    /** The changes the agent asked for, by id. @type {Map<QuestionId, ProposedEdit>} */
    this.edits = new Map();
    /** Where Hermes's requests are logged (9router). @type {import('./routerModels').Router | undefined} */
    this.router = undefined;
    /** @type {RouterWatch | undefined} */
    this.routing = undefined;
    this.settingUp = false;
    /** @type {vscode.OutputChannel | undefined} */
    this.setupLog = undefined;
    this.includeContext = true;
    /** The label of the file the programmer took out of the next message. @type {string | undefined} */
    this.removed = undefined;
    /** Programs started with a code block's Run button, by the webview's id. */
    /** @type {Map<string, {stop: () => void}>} */
    this.runs = new Map();
    /** The conversations kept between windows: in the workspace's storage, else the
     *  extension's (a window with no folder). None when VS Code gives neither. */
    /** @type {SessionStore | undefined} */
    this.store = undefined;
    try {
      const base = context.storageUri?.fsPath || context.globalStorageUri?.fsPath;
      this.store = new SessionStore(base && path.join(base, 'chat-sessions'));
    } catch (err) {
      console.warn(`suraes chat: no chat history: ${err.message}`);
    }
    /** The conversation in the panel: the last one of this workspace, or a new one. */
    /** @type {string | undefined} */
    const last = context.workspaceState.get('suraes.chat.session');
    /** @type {Session} */
    this.session = (this.store && last && this.store.load(last)) || newSession();
    /** The model does not know the conversation (it was opened from the history, or the
     *  model started again): the first message takes the conversation so far with it. */
    this.carryOver = this.session.turns.length > 0;
    /** The answer being written: its events, kept with the session when it ends.
     *  @type {Turn | undefined} */
    this.turn = undefined;
  }

  /** Writes the conversation to the history, and remembers it as this workspace's. */
  saveSession() {
    const s = this.session;
    if (!this.store || !s || s.turns.length === 0) return;
    s.updated = new Date().toISOString();
    try {
      this.store.save(s);
      this.context.workspaceState.update('suraes.chat.session', s.id);
    } catch (err) {
      console.warn(`suraes chat: the conversation was not saved: ${err.message}`);
    }
  }

  /** Keeps an event of the answer being written with its turn; the turn is saved when
   *  the answer ends. */
  /** @param {AgentEvent} e */
  record(e) {
    const t = this.turn;
    if (!t || ['loading', 'ready', 'reset', 'model'].includes(e.type)) return;
    t.events.push(e);
    if (e.type === 'done' || e.type === 'error') {
      t.events = compact(t.events);
      this.turn = undefined;
      this.saveSession();
    }
  }

  /** The answer given to the question `id` (an edit, a command), kept with the turn
   *  that asked it so that the history shows it answered. */
  /** @param {QuestionId} id @param {AnswerState} state */
  recordAnswer(id, state) {
    for (let i = this.session.turns.length - 1; i >= 0; i--) {
      const events = this.session.turns[i].events;
      if (events.some((e) => (e.type === 'edit' || e.type === 'permission') && e.id === id)) {
        events.push({ type: 'editState', id, state });
        if (!this.turn) this.saveSession();
        return;
      }
    }
  }

  /** Draws the conversation in the view: after a reload, or one opened from the history. */
  postSession() {
    this.post({ type: 'restore', turns: this.session.turns });
  }

  /** @param {vscode.WebviewView} view */
  resolveWebviewView(view) {
    this.view = view;
    const media = vscode.Uri.joinPath(this.context.extensionUri, 'media');
    // dist/chat-core.js: chat-core bundled for the page
    const dist = vscode.Uri.joinPath(this.context.extensionUri, 'dist');
    view.webview.options = { enableScripts: true, localResourceRoots: [media, dist] };
    view.webview.html = this.html(view.webview, media);
    // the page's messages are data from a less trusted side: only known ones are read
    view.webview.onDidReceiveMessage((m) => {
      if (isViewMessage(m)) this.onMessage(m);
    });
    view.onDidDispose(() => {
      this.view = undefined;
    });
  }

  /** @param {vscode.Webview} webview @param {vscode.Uri} media */
  /** @param {vscode.Webview} webview @param {vscode.Uri} media */
  html(webview, media) {
    const n = nonce();
    const uri = (/** @type {string} */ f) => webview.asWebviewUri(vscode.Uri.joinPath(media, f));
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${webview.cspSource} data:; style-src ${webview.cspSource}; script-src 'nonce-${n}';">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<link href="${uri('chat.css')}" rel="stylesheet">
<title>suraes chat</title>
</head>
<body>
<main id="messages" aria-live="polite"></main>
<section id="empty">
  <img class="mark" src="${uri('mark.svg')}" alt="">
  <h1>suraes chat</h1>
  <p id="empty-text">A model on your own machine. Nothing you write leaves it.</p>
  <div id="empty-actions"></div>
</section>
<form id="composer">
  <div id="drop-hint" aria-hidden="true">Drop images to add them</div>
  <div id="attachments" hidden></div>
  <div id="context" hidden></div>
  <textarea id="input" rows="1" placeholder="Ask anything… (Enter to send, Shift+Enter for a new line)"></textarea>
  <div class="bar">
    <button type="button" id="status" title="Choose the model"><span class="dot"></span><span id="status-text">Starting…</span><svg viewBox="0 0 16 16" class="chevron"><path d="M4.5 6.5L8 10l3.5-3.5"/></svg></button>
    <div class="actions">
    <span id="usage" hidden></span>
    <input type="file" id="image-input" accept="image/png,image/jpeg,image/gif,image/webp" multiple hidden>
    <button type="button" id="attach" title="Add images (or paste, or drop them here)" aria-label="Add images">
      <svg viewBox="0 0 16 16" class="icon-attach"><rect x="2" y="2.5" width="12" height="11" rx="2"/><circle cx="5.75" cy="6.25" r="1.25"/><path d="M2.5 12l3.5-3.5 2.5 2.5 2-2 3 3"/></svg>
    </button>
    <button type="button" id="mic" title="Speak (the text is written on this machine)" aria-label="Speak">
      <svg viewBox="0 0 16 16" class="icon-mic"><rect x="6" y="1.5" width="4" height="8" rx="2"/><path d="M3.5 7.5a4.5 4.5 0 0 0 9 0M8 12v2.5"/></svg>
      <svg viewBox="0 0 16 16" class="icon-mic-stop"><rect x="4" y="4" width="8" height="8" rx="1.5"/></svg>
    </button>
    <button type="submit" id="send" title="Send (Enter)" aria-label="Send">
      <svg viewBox="0 0 16 16" class="icon-send"><path d="M8 13V3M3.5 7.5L8 3l4.5 4.5"/></svg>
      <svg viewBox="0 0 16 16" class="icon-stop"><rect x="4" y="4" width="8" height="8" rx="1.5"/></svg>
    </button>
    </div>
  </div>
</form>
<script nonce="${n}" src="${webview.asWebviewUri(vscode.Uri.joinPath(this.context.extensionUri, 'dist', 'chat-core.js'))}"></script>
<script nonce="${n}" src="${uri('markdown.js')}"></script>
<script nonce="${n}" src="${uri('chat.js')}"></script>
</body>
</html>`;
  }

  /** @param {HostMessage} message */
  post(message) {
    this.view?.webview.postMessage(message);
  }

  /** @param {Status} status */
  setStatus(status) {
    this.status = status;
    this.post({ type: 'status', ...status });
  }

  /** Starts the model's process, unless it runs or there is no model. */
  start() {
    if (this.proc) return;
    // only a model that was chosen: none is picked for you
    const model = chosenModel();
    this.model = model;
    if (!model) {
      this.setStatus({ state: 'nomodel', message: whereModelsAre(), setup: process.platform === 'darwin' && !hermesReady({ launcher: hermesPath() }) });
      return;
    }
    if (model === HERMES) {
      if (!hermesReady({ launcher: hermesPath() })) {
        this.setStatus({ state: 'nomodel', message: 'Hermes is not set up on this machine yet', setup: process.platform === 'darwin' });
        return;
      }
      return this.startHermes();
    }
    if (!fs.existsSync(model)) {
      this.setStatus({ state: 'nomodel', message: `The model file was not found: ${model}` });
      return;
    }
    // an agent on the open folder, or a plain chat
    const root = agentRoot();
    let proc;
    if (root) {
      const args = ['--root', root, '--model', model, '--context', String(config().get('chat.agentContextLength') || 16384)];
      if (config().get('chat.think')) args.push('--think');
      proc = new ChatProcess(suraesPath(), args, undefined, ['agent']);
    } else {
      const args = ['--model', model, '--context', String(config().get('chat.contextLength') || 8192)];
      if (config().get('chat.languageReference')) args.push('--reference');
      if (config().get('chat.think')) args.push('--think');
      const system = config().get('chat.systemMessage');
      if (system) args.push('--system', system);
      proc = new ChatProcess(suraesPath(), args);
    }
    this.agent = Boolean(root);
    /** The changes the agent asked for, by id: { path, old, new, whole }. */
    this.edits = new Map();
    this.proc = proc;
    const name = nameOf(model);
    this.setStatus({ state: 'loading', model: name });
    proc.on('event', (e) => {
      if (this.proc !== proc) return;
      if (e.type === 'loading' && e.stage === 'reference') {
        this.setStatus({ state: 'reading', model: name });
      } else if (e.type === 'ready') {
        this.setStatus({ state: 'ready', model: name, device: e.device, agent: this.agent, images: false });
      } else if (e.type === 'edit') {
        this.edits.set(e.id, { path: e.path, old: e.old, new: e.new, whole: Boolean(e.whole) });
        if (config().get('chat.agentShowDiff')) this.showDiff(e.id);
      } else if (e.type === 'error' && !proc.ready) {
        this.setStatus({ state: 'error', model: name, message: e.message });
      }
      this.record(e);
      this.post({ type: 'event', event: e });
    });
    proc.on('exit', ({ code, signal, stderr }) => {
      if (this.proc !== proc) return;
      this.proc = undefined;
      if (this.status.state === 'error') return;
      const why = stderr || (signal ? `stopped by ${signal}` : `exit code ${code}`);
      this.setStatus({ state: 'error', model: name, message: `The model stopped: ${why}` });
    });
    proc.start();
  }

  /** Starts Hermes Agent on the open folder, in its sandbox (`hermes-here acp`). */
  startHermes() {
    const folder = vscode.workspace.workspaceFolders?.[0];
    if (!folder || folder.uri.scheme !== 'file') {
      this.setStatus({ state: 'nomodel', message: 'Hermes works on a folder: open one first' });
      return;
    }
    const proc = new HermesProcess(hermesPath(), folder.uri.fsPath);
    // edits in the project are made at once (the sandbox keeps them in it), unless set to ask
    proc.editPolicy = hermesEditPolicy();
    this.router = hermesRouter();
    this.agent = true;
    this.edits = new Map();
    this.proc = proc;
    const name = 'Hermes';
    this.setStatus({ state: 'loading', model: name, hermes: true });
    const deliver = (/** @type {AgentEvent} */ e) => {
      this.record(e);
      this.post({ type: 'event', event: e });
    };
    proc.on('event', (e) => {
      if (this.proc !== proc) return;
      if ((e.type === 'done' || e.type === 'error') && this.routing) {
        // the models of the answer go with it: 9router's log is read once more first
        const watch = this.unwatchRouter();
        setTimeout(() => {
          this.readRouter(watch, true).then((routed) => {
            if (routed) deliver(routed);
            deliver(e);
          });
        }, ROUTED_AFTER_MS);
        return;
      }
      if (e.type === 'model') {
        if (this.status.state === 'ready' && this.status.hermes) this.setStatus({ ...this.status, hermesModel: e.name, hermesModelId: e.id });
        return;
      }
      if (e.type === 'ready') {
        this.setStatus({
          state: 'ready',
          model: name,
          device: e.device,
          agent: true,
          hermes: true,
          images: proc.images,
          hermesModel: e.model,
          hermesModelId: e.modelId,
          trusted: vscode.workspace.isTrusted,
          autoEdits: hermesEditPolicy() !== 'ask',
        });
        // the conversation of the history goes on in Hermes's own session, if Hermes still has it
        const id = this.session.hermesSession;
        if (id && this.carryOver) {
          proc.load(id).then((loaded) => {
            if (loaded && this.proc === proc) this.carryOver = false;
          });
        }
      } else if (e.type === 'edit') {
        this.edits.set(e.id, { path: e.path, old: e.old, new: e.new, whole: Boolean(e.whole) });
        if (config().get('chat.agentShowDiff')) this.showDiff(e.id);
      } else if (e.type === 'error' && !proc.ready) {
        this.setStatus({ state: 'error', model: name, message: e.message, hermes: true });
      }
      deliver(e);
    });
    proc.on('exit', ({ code, signal, stderr }) => {
      if (this.proc !== proc) return;
      this.proc = undefined;
      if (this.status.state === 'error') return;
      const why = stderr || (signal ? `stopped by ${signal}` : `exit code ${code}`);
      this.setStatus({ state: 'error', model: name, message: `Hermes stopped: ${why}`, hermes: true });
    });
    proc.start();
  }

  /** Sets up Hermes from nothing (hermesSetup.js), with its progress in a notification
   *  and the commands' output in "suraes: Hermes set-up"; then the chat uses Hermes. */
  async setupHermes() {
    if (this.settingUp) {
      this.setupLog?.show(true);
      return;
    }
    this.settingUp = true;
    const out = (this.setupLog ||= vscode.window.createOutputChannel('suraes: Hermes set-up'));
    out.appendLine(`— set-up of Hermes, ${new Date().toLocaleString()}`);
    const ctl = new AbortController();
    try {
      const result = await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: 'Setting up Hermes', cancellable: true },
        (progress, token) => {
          token.onCancellationRequested(() => ctl.abort());
          return setupHermes({
            bundle: path.join(this.context.extensionPath, 'hermes'),
            signal: ctl.signal,
            log: (t) => out.append(t),
            step: (title) => {
              progress.report({ message: title });
              out.appendLine(`— ${title}`);
              this.post({ type: 'setupStep', title });
            },
            confirm: async (question) =>
              (await vscode.window.showWarningMessage(question, { modal: true, detail: 'Its settings are kept in ~/.hermes/config.yaml; the free models need no account.' }, 'Use the free models')) ===
              'Use the free models',
          });
        },
      );
      for (const c of result.changed) out.appendLine(`  ${c}`);
      out.appendLine(result.routerOk ? '— done: the free models answer' : "— done, but the free models did not answer (see above)");
      // a launcher set by hand that is not there gives way to the one just made
      const launcher = config().get('chat.hermesPath');
      if (typeof launcher === 'string' && launcher && !fs.existsSync(expand(launcher))) {
        await config().update('chat.hermesPath', undefined, vscode.ConfigurationTarget.Global);
      }
      if (chosenModel() === HERMES) this.restart();
      else await config().update('chat.model', HERMES, vscode.ConfigurationTarget.Global);
      if (result.routerOk) vscode.window.showInformationMessage('Hermes is ready, with free models through 9router.');
      else {
        const pick = await vscode.window.showWarningMessage("Hermes is set up, but 9router's free models did not answer now.", 'Show the output');
        if (pick) out.show(true);
      }
    } catch (err) {
      out.appendLine(`— stopped: ${err.message}`);
      const actions = err.action === 'node' ? ['Get Node.js'] : ['Show the output'];
      this.post({ type: 'setupStep', title: undefined });
      const pick = await vscode.window.showErrorMessage(`Hermes set-up: ${err.message}`, ...actions);
      if (pick === 'Get Node.js') vscode.env.openExternal(vscode.Uri.parse('https://nodejs.org/en/download'));
      else if (pick) out.show(true);
    } finally {
      this.settingUp = false;
    }
  }

  /** Reads 9router's log while Hermes answers, to show which models it answers with. */
  watchRouter() {
    this.unwatchRouter();
    if (!this.router) return;
    // a little before now: the clocks are the same machine's, but the request may start first
    /** @type {RouterWatch} */
    const watch = { since: new Date(Date.now() - 500).toISOString(), shown: '', reading: false };
    watch.timer = setInterval(() => {
      if (watch.reading) return;
      watch.reading = true;
      this.readRouter(watch).then((routed) => {
        watch.reading = false;
        if (routed && this.routing === watch) this.post({ type: 'event', event: routed });
      });
    }, ROUTED_EVERY_MS);
    this.routing = watch;
  }

  /** Stops reading 9router's log; the watch it was. */
  unwatchRouter() {
    const watch = this.routing;
    if (watch) clearInterval(watch.timer);
    this.routing = undefined;
    return watch;
  }

  /** The `routed` event of the requests since the watch began, if they are new to it (or
   *  `always`, for the one kept with the answer). */
  /** @param {RouterWatch | undefined} watch @param {boolean} [always]
   *  @returns {Promise<import('../chat-core/src/index.ts').RoutedEvent | undefined>} */
  async readRouter(watch, always) {
    if (!watch || !this.router) return undefined;
    const rows = await routedSince(this.router, watch.since);
    if (rows.length === 0) return undefined;
    const models = tally(rows);
    const key = JSON.stringify(models);
    if (key === watch.shown && !always) return undefined;
    watch.shown = key;
    return { type: 'routed', models, latest: rows[rows.length - 1].model };
  }

  stop() {
    this.unwatchRouter();
    if (this.mic) {
      this.mic.kill();
      this.mic = undefined;
    }
    if (this.proc) {
      const p = this.proc;
      this.proc = undefined;
      p.dispose();
    }
  }

  restart() {
    this.stop();
    this.beginSession();
    this.post({ type: 'cleared', reason: 'restart' });
    this.start();
  }

  /** Ends the conversation in the panel (it stays in the history) and starts a new one. */
  beginSession() {
    if (this.turn) {
      this.turn.events = compact(this.turn.events);
      this.turn = undefined;
    }
    this.saveSession();
    this.session = newSession();
    this.carryOver = false;
    this.context.workspaceState.update('suraes.chat.session', undefined);
  }

  /** Opens conversation `id` of the history in the panel. The model goes on from it:
   *  Hermes in its own session, if it still has it; any other model gets the
   *  conversation so far with the next message. */
  /** @param {string} id */
  async openSession(id) {
    const s = this.store && this.store.load(id);
    if (!s) {
      vscode.window.showWarningMessage('That conversation is no longer in the history.');
      return;
    }
    this.stopRuns();
    this.proc?.stop();
    this.beginSession();
    this.session = s;
    this.carryOver = true;
    this.context.workspaceState.update('suraes.chat.session', s.id);
    this.proc?.reset();
    this.post({ type: 'cleared', reason: 'load' });
    this.postSession();
    if (this.proc instanceof HermesProcess && s.hermesSession && (await this.proc.load(s.hermesSession))) {
      this.carryOver = false;
    }
  }

  /** The conversations of the history, newest first; one is opened, or deleted. */
  async showHistory() {
    if (!this.store) {
      vscode.window.showWarningMessage('The chat history is not available: VS Code gave no folder to keep it in.');
      return;
    }
    const trash = { iconPath: new vscode.ThemeIcon('trash'), tooltip: 'Delete this conversation' };
    const store = this.store;
    /** @type {vscode.QuickPick<vscode.QuickPickItem & {id?: string}>} */
    const pick = vscode.window.createQuickPick();
    pick.title = 'Chat history';
    pick.placeholder = 'Open a conversation';
    pick.matchOnDescription = true;
    const fill = () => {
      const all = store.list();
      pick.items = all.length
        ? all.map((x) => ({
            label: (x.id === this.session.id ? '$(comment-discussion) ' : '') + (x.title || '(untitled)'),
            description: [ago(x.updated), x.model ? nameOf(x.model) : '', `${x.turns} message${x.turns === 1 ? '' : 's'}`].filter(Boolean).join(' · '),
            id: x.id,
            buttons: [trash],
          }))
        : [{ label: 'No conversations yet', id: undefined }];
    };
    fill();
    pick.onDidTriggerItemButton((ev) => {
      if (!ev.item.id) return;
      store.delete(ev.item.id);
      if (ev.item.id === this.session.id) {
        this.session = newSession();
        this.carryOver = false;
        this.context.workspaceState.update('suraes.chat.session', undefined);
        this.proc?.reset();
        this.post({ type: 'cleared', reason: 'new' });
      }
      fill();
    });
    pick.onDidAccept(() => {
      const item = pick.selectedItems[0];
      pick.hide();
      if (item && item.id && item.id !== this.session.id) this.openSession(item.id);
    });
    pick.onDidHide(() => pick.dispose());
    pick.show();
  }

  /** The current file (or its selection) as text for the model, and its label. */
  contextOf() {
    const editor = this.editor;
    if (!editor || editor.document.uri.scheme === 'output') return undefined;
    const doc = editor.document;
    const rel = vscode.workspace.asRelativePath(doc.uri, false);
    const lang = doc.languageId === 'plaintext' ? '' : doc.languageId;
    const sel = editor.selection;
    let text;
    let range;
    if (!sel.isEmpty) {
      text = doc.getText(sel);
      range = [sel.start.line + 1, sel.end.line + (sel.end.character === 0 && sel.end.line > sel.start.line ? 0 : 1)];
    } else if (doc.getText().length <= MAX_FILE_CHARS) {
      text = doc.getText();
    } else {
      const c = sel.active.line;
      const from = Math.max(0, c - AROUND_LINES);
      const to = Math.min(doc.lineCount - 1, c + AROUND_LINES);
      text = doc.getText(new vscode.Range(from, 0, to, doc.lineAt(to).text.length));
      range = [from + 1, to + 1];
    }
    const where = range ? (range[0] === range[1] ? ` (line ${range[0]})` : ` (lines ${range[0]}–${range[1]})`) : '';
    const label = path.basename(doc.fileName) + (range ? (range[0] === range[1] ? `:${range[0]}` : `:${range[0]}–${range[1]}`) : '');
    const fence = text.includes('```') ? '````' : '```';
    return { label, file: rel, line: range ? range[0] : undefined, prompt: `\`${rel}\`${where}:\n${fence}${lang}\n${text.replace(/\s+$/, '')}\n${fence}` };
  }

  /** Tells the view which file goes with the next message. */
  sendContext() {
    const c = this.contextOf();
    // a file or selection that was taken out comes back when another one is current
    if (!this.includeContext && (!c || c.label !== this.removed)) this.includeContext = true;
    const on = c && this.includeContext;
    this.post({ type: 'context', label: on ? c.label : undefined, file: on ? c.file : undefined, line: on ? c.line : undefined });
  }

  /** @param {vscode.TextEditor | undefined} editor */
  onEditor(editor) {
    if (editor && editor.document.uri.scheme !== 'output') this.editor = editor;
    this.sendContext();
  }

  /** @param {ViewMessage} m */
  async onMessage(m) {
    switch (m.type) {
      case 'ready':
        this.post({ type: 'status', ...this.status });
        this.post({ type: 'inputHistory', items: this.context.globalState.get('suraes.chat.inputs') || [] });
        if (this.session.turns.length > 0) this.postSession();
        this.sendContext();
        if (this.pendingPrefill) {
          this.post({ type: 'prefill', text: this.pendingPrefill });
          this.pendingPrefill = undefined;
        }
        this.start();
        break;
      case 'send': {
        if (!this.proc) this.start();
        const images = Array.isArray(m.images) ? m.images : [];
        if (images.length > 0 && !(this.proc && this.proc.images)) {
          vscode.window.showWarningMessage('This model reads text only: choose Hermes (with a model that sees images) to send images.');
          break;
        }
        const c = this.includeContext ? this.contextOf() : undefined;
        let text = c ? `${c.prompt}\n\n${m.text}` : m.text;
        if (this.carryOver && this.session.turns.length > 0) {
          const before = transcript(this.session, TRANSCRIPT_CHARS);
          if (before) text = `Our conversation so far:\n\n${before}\n\n---\n\n${text}`;
        }
        if (this.proc && this.proc.send(text, images)) {
          this.carryOver = false;
          if (this.model === HERMES) this.watchRouter();
          const s = this.session;
          if (s.turns.length === 0) {
            s.title = titleOf(m.text);
            s.model = this.model || '';
          }
          if (this.proc instanceof HermesProcess && this.proc.sessionId) s.hermesSession = this.proc.sessionId;
          const where = c ? { context: c.label, contextFile: c.file, contextLine: c.line } : {};
          this.turn = { text: m.text, ...where, images, events: [] };
          s.turns.push(this.turn);
          this.saveSession();
          this.post({ type: 'sent', text: m.text, ...where, images });
        }
        break;
      }
      case 'dropUris': {
        // files dropped from the Explorer come as addresses: their bytes are read here
        const images = [];
        const problems = [];
        for (const file of pathsOfUriList(m.uris).slice(0, 6)) {
          const r = readImageFile(file);
          if (r instanceof Error) problems.push(r.message);
          else images.push(r);
        }
        this.post({ type: 'droppedImages', images, problem: problems[0] });
        break;
      }
      case 'inputHistory':
        if (Array.isArray(m.items)) this.context.globalState.update('suraes.chat.inputs', m.items.slice(-MAX_INPUTS));
        break;
      case 'stop':
        this.proc?.stop();
        break;
      case 'approve':
        if (this.proc?.approve(m.id)) {
          this.recordAnswer(m.id, 'accepted');
          this.post({ type: 'editState', id: m.id, state: 'accepted' });
        }
        this.closeDiff(m.id);
        break;
      case 'reject':
        if (this.proc?.reject(m.id, m.reason)) {
          this.recordAnswer(m.id, 'rejected');
          this.post({ type: 'editState', id: m.id, state: 'rejected' });
        }
        this.closeDiff(m.id);
        break;
      case 'permit':
        if (this.proc instanceof HermesProcess && this.proc.permit(m.id, m.option)) {
          const state = m.allow ? 'allowed' : 'denied';
          this.recordAnswer(m.id, state);
          this.post({ type: 'editState', id: m.id, state });
        }
        break;
      case 'showDiff':
        await this.showDiff(m.id, m.path);
        break;
      case 'openFile':
        await this.openFile(m.path, m.line);
        break;
      case 'new':
        this.newConversation();
        break;
      case 'removeContext':
        this.includeContext = false;
        this.removed = this.contextOf()?.label;
        this.sendContext();
        break;
      case 'copy':
        await vscode.env.clipboard.writeText(m.code);
        break;
      case 'insert':
        await this.insert(m.code);
        break;
      case 'run':
        this.run(m.id, m.code);
        break;
      case 'stopRun':
        this.runs.get(m.id)?.stop();
        break;
      case 'newFile': {
        const doc = await vscode.workspace.openTextDocument({ content: m.code, language: m.lang || undefined });
        await vscode.window.showTextDocument(doc, { viewColumn: vscode.ViewColumn.One });
        break;
      }
      case 'setupHermes':
        await this.setupHermes();
        break;
      case 'chooseModel':
        await this.chooseModel();
        break;
      case 'settings':
        vscode.commands.executeCommand('workbench.action.openSettings', 'suraes.chat');
        break;
      case 'retry':
        this.restart();
        break;
      case 'link':
        if (/^https?:\/\//.test(m.url)) vscode.env.openExternal(vscode.Uri.parse(m.url));
        break;
      case 'mic':
        this.toggleMic();
        break;
      default:
        assertNever(m, 'message from the view');
    }
  }

  /** Starts recording the microphone with `suraes transcribe --mic`, or stops it: the
   *  text of what was said goes into the input. */
  toggleMic() {
    if (this.mic) {
      // Enter stops the recording; the text comes when the model has read it
      this.mic.stdin.write('\n');
      this.post({ type: 'mic', state: 'transcribing' });
      return;
    }
    const model = speechModel();
    if (!model || !fs.existsSync(model)) {
      this.post({ type: 'mic', state: 'idle' });
      vscode.window.showWarningMessage(
        'The microphone needs a Whisper model: put a whisper.cpp model such as ggml-base.en.bin in ~/models, or set "suraes.speech.model".',
        'Get ggml-base.en.bin',
      ).then((pick) => {
        if (pick) vscode.env.openExternal(vscode.Uri.parse('https://huggingface.co/ggerganov/whisper.cpp/blob/main/ggml-base.en.bin'));
      });
      return;
    }
    const language = config().get('speech.language') || 'auto';
    // --live: the text comes while it is spoken (a JSON line about once a second)
    const args = ['transcribe', '--mic', '--live', '--json', '--language', language, '--model', model];
    const hint = (config().get('speech.prompt') || '').trim();
    if (hint) args.push('--prompt', hint);
    const proc = spawn(suraesPath(), args, { stdio: ['pipe', 'pipe', 'pipe'] });
    this.mic = proc;
    let rest = '';
    let err = '';
    let text = '';
    const line = (/** @type {string} */ l) => {
      let m;
      try {
        m = JSON.parse(l);
      } catch {
        // not a piece: a message of the command
        if (l.trim()) err += l + '\n';
        return;
      }
      if (typeof m.live === 'string') {
        text = m.live;
        if (!m.final && this.mic === proc) this.post({ type: 'micLive', text });
      } else if (typeof m.text === 'string') {
        text = (text + ' ' + m.text).trim();
      }
    };
    proc.stdout.on('data', (d) => {
      rest += d;
      const lines = rest.split('\n');
      rest = lines.pop() || '';
      lines.forEach(line);
    });
    proc.stderr.on('data', (d) => (err += d));
    proc.on('error', (e) => (err += e.message));
    proc.on('close', (code) => {
      if (this.mic === proc) this.mic = undefined;
      if (rest) line(rest);
      if (code !== 0) {
        vscode.window.showErrorMessage(`suraes transcribe: ${(err.trim() || `exit code ${code}`).replace(/^suraes transcribe: /, '')}`);
      }
      this.post({ type: 'mic', state: 'idle', text: text.trim(), autoSend: Boolean(config().get('speech.autoSend')) });
    });
    this.post({ type: 'mic', state: 'recording' });
  }

  /** Runs the code of a block with `suraes run` (in the sandbox on macOS), its output
   *  sent to the webview as it comes.
   *  @param {string} id @param {string} code */
  run(id, code) {
    if (this.runs.has(id)) return;
    const r = runProgram(suraesPath(), code, {
      onOutput: (text) => this.post({ type: 'runOutput', id, text }),
    });
    this.runs.set(id, r);
    r.done.then((res) => {
      this.runs.delete(id);
      this.post({ type: 'runDone', id, code: res.code, signal: res.signal, timedOut: res.timedOut, stopped: res.stopped });
    });
  }

  stopRuns() {
    for (const r of this.runs.values()) r.stop();
  }

  newConversation() {
    this.stopRuns();
    this.proc?.stop();
    this.proc?.reset();
    this.beginSession();
    this.post({ type: 'cleared', reason: 'new' });
  }

  /** The file of the agent's project at `rel`.
   *  @param {unknown} rel @returns {vscode.Uri | undefined} */
  projectUri(rel) {
    const root = vscode.workspace.workspaceFolders?.[0];
    if (!root || typeof rel !== 'string' || !rel) return undefined;
    // a path in full is taken as it is, if it is in the project; never one outside it
    const inside = path.relative(root.uri.fsPath, path.resolve(root.uri.fsPath, rel));
    if (inside.startsWith('..') || path.isAbsolute(inside)) return undefined;
    return vscode.Uri.joinPath(root.uri, inside);
  }

  /** The text of a file as the agent's change `id` would make it.
   *  @param {vscode.Uri} uri */
  proposed(uri) {
    const id = Number(new URLSearchParams(uri.query).get('id'));
    const e = this.edits?.get(id);
    if (!e) return '';
    if (e.whole) return e.new;
    const file = this.projectUri(e.path);
    let text = '';
    try {
      if (!file) return e.new;
      text = fs.readFileSync(file.fsPath, 'utf8');
    } catch {
      return e.new;
    }
    const at = text.indexOf(e.old);
    return at < 0 ? text : text.slice(0, at) + e.new + text.slice(at + e.old.length);
  }

  /** Opens VS Code's diff of the change `id`: the file now, and as it would be.
   *  @param {QuestionId} id @param {string} [rel] */
  async showDiff(id, rel) {
    const e = this.edits?.get(Number(id));
    // a change answered already (or from an earlier window) has no diff: its file is opened
    if (!e) return rel ? this.openFile(rel) : undefined;
    const file = this.projectUri(e.path);
    if (!file) return;
    const right = vscode.Uri.from({ scheme: PROPOSED, path: '/' + e.path, query: `id=${id}` });
    const left = fs.existsSync(file.fsPath) ? file : vscode.Uri.from({ scheme: PROPOSED, path: '/empty/' + e.path, query: 'id=-1' });
    await vscode.commands.executeCommand('vscode.diff', left, right, `${path.basename(e.path)} (proposed change)`, {
      preview: true,
      viewColumn: vscode.ViewColumn.One,
    });
  }

  /** Closes the diff of change `id`, if it is open.
   *  @param {QuestionId} id */
  closeDiff(id) {
    for (const group of vscode.window.tabGroups.all) {
      for (const tab of group.tabs) {
        const input = tab.input;
        if (input instanceof vscode.TabInputTextDiff && input.modified.scheme === PROPOSED && input.modified.query === `id=${id}`) {
          vscode.window.tabGroups.close(tab);
        }
      }
    }
  }

  /** Opens a file of the project, at a line (1-based) if given.
   *  @param {string} rel @param {number} [line] */
  async openFile(rel, line) {
    const file = this.projectUri(rel);
    if (!file) {
      vscode.window.showWarningMessage(`${rel} is not a file of this project.`);
      return;
    }
    try {
      const doc = await vscode.workspace.openTextDocument(file);
      const shown = await vscode.window.showTextDocument(doc, { viewColumn: vscode.ViewColumn.One, preview: true });
      if (line) {
        const pos = new vscode.Position(Math.max(0, line - 1), 0);
        shown.selection = new vscode.Selection(pos, pos);
        shown.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.InCenter);
      }
    } catch {
      vscode.window.showWarningMessage(`Cannot open ${rel}`);
    }
  }

  /** Replaces the selection of the last editor with `code`.
   *  @param {string} code */
  async insert(code) {
    const editor = this.editor;
    if (!editor) {
      vscode.window.showWarningMessage('Open a file to insert the code into.');
      return;
    }
    const shown = await vscode.window.showTextDocument(editor.document, editor.viewColumn);
    await shown.edit((b) => b.replace(shown.selection, code));
  }

  /** A list of the models, by short name, in their folders; also "Browse…" for a file elsewhere and "Add a folder…". Choosing one
   *  saves "suraes.chat.model", which restarts the model.
   *  @returns {Promise<void>} */
  async chooseModel() {
    const current = this.model || chosenModel();
    const memory = os.totalmem();
    const models = allModels();
    const item = (/** @type {ReturnType<typeof allModels>[number]} */ m) => {
      const notes = [m.bits ? `${m.bits}-bit` : '', gigabytes(m.size)].filter(Boolean);
      if (m.size > memory * 0.75) notes.push("too big for this Mac's memory");
      else if (m.params !== undefined && m.params < 1.5) notes.push('small: quick, simple answers');
      return {
        label: (m.file === current ? '$(check) ' : '') + m.name,
        description: notes.join(' · '),
        file: m.file,
      };
    };
    /** @type {(vscode.QuickPickItem & {action?: string, file?: string})[]} */
    const items = [];
    items.push({ label: 'Agent', kind: vscode.QuickPickItemKind.Separator });
    if (fs.existsSync(hermesPath())) {
      items.push({
        label: (current === HERMES ? '$(check) ' : '') + 'Hermes',
        description: 'agent with its own models (~/.hermes/config.yaml) · may write only in this folder',
        file: HERMES,
      });
    } else if (process.platform === 'darwin') {
      items.push({
        label: '$(cloud-download) Set up Hermes…',
        description: 'an agent with free models, no account: installs Hermes and 9router (a few minutes)',
        action: 'setupHermes',
      });
    }
    const folders = [...new Set(models.map((m) => m.folder))];
    for (const folder of folders) {
      const here = models
        .filter((m) => m.folder === folder)
        .sort((x, y) => (y.params || 0) - (x.params || 0) || x.name.localeCompare(y.name) || (x.bits || 0) - (y.bits || 0));
      if (here.length === 0) continue;
      const external = folder.startsWith('/Volumes/') ? ' (external disk: the first load is slow)' : '';
      items.push({ label: folder.replace(os.homedir(), '~') + external, kind: vscode.QuickPickItemKind.Separator });
      for (const m of here) items.push(item(m));
    }
    if (models.length === 0) {
      items.push({ label: 'No models found: connect the disk, or add the folder of your GGUF files', kind: vscode.QuickPickItemKind.Separator });
    }
    items.push({ label: '', kind: vscode.QuickPickItemKind.Separator });
    items.push({ label: '$(folder-opened) Browse for a model file…', action: 'browse' });
    items.push({ label: '$(new-folder) Add a folder of models…', action: 'folder' });
    const picked = await vscode.window.showQuickPick(items, {
      title: 'Model',
      placeHolder: current ? `Now: ${nameOf(current)}` : 'Choose the model for the chat',
      matchOnDescription: true,
    });
    if (!picked) return;
    if (picked.action === 'setupHermes') return this.setupHermes();
    if (picked.action === 'browse') return this.browseModel();
    if (picked.action === 'folder') return this.addModelFolder();
    if (picked.file && picked.file !== current) {
      await config().update('chat.model', picked.file, vscode.ConfigurationTarget.Global);
    }
  }

  /** @returns {Promise<void>} */
  async addModelFolder() {
    const picked = await vscode.window.showOpenDialog({
      canSelectFiles: false,
      canSelectFolders: true,
      openLabel: 'Use this folder',
      title: 'A folder with GGUF models',
    });
    if (!picked || picked.length === 0) return;
    const folders = config().get('chat.modelFolders') || [];
    if (!folders.includes(picked[0].fsPath)) {
      await config().update('chat.modelFolders', [...folders, picked[0].fsPath], vscode.ConfigurationTarget.Global);
    }
    return this.chooseModel();
  }

  async browseModel() {
    const picked = await vscode.window.showOpenDialog({
      canSelectMany: false,
      openLabel: 'Use this model',
      filters: { 'GGUF models': ['gguf'] },
      title: 'Choose a model file (GGUF), such as Qwen3-8B Q4_K_M',
    });
    if (!picked || picked.length === 0) return;
    await config().update('chat.model', picked[0].fsPath, vscode.ConfigurationTarget.Global);
  }

  /** Puts the selection in the input, with the file as context, and shows the panel. */
  async askAboutSelection() {
    this.includeContext = true;
    await vscode.commands.executeCommand('suraes.chat.focus');
    this.sendContext();
    if (this.view) this.post({ type: 'focus' });
    else this.pendingPrefill = '';
  }

  dispose() {
    this.stopRuns();
    this.saveSession();
    this.stop();
  }
}

/** @param {vscode.ExtensionContext} context */
function activateChat(context) {
  const provider = new ChatViewProvider(context);
  context.subscriptions.push(
    vscode.workspace.registerTextDocumentContentProvider(PROPOSED, { provideTextDocumentContent: (uri) => provider.proposed(uri) }),
    vscode.window.registerWebviewViewProvider('suraes.chat', provider, { webviewOptions: { retainContextWhenHidden: true } }),
    vscode.commands.registerCommand('suraes.chat.open', () => vscode.commands.executeCommand('suraes.chat.focus')),
    vscode.commands.registerCommand('suraes.chat.new', () => provider.newConversation()),
    vscode.commands.registerCommand('suraes.chat.history', () => provider.showHistory()),
    vscode.commands.registerCommand('suraes.hermes.setup', () => provider.setupHermes()),
    vscode.commands.registerCommand('suraes.chat.askSelection', () => provider.askAboutSelection()),
    vscode.commands.registerCommand('suraes.chat.chooseModel', () => provider.chooseModel()),
    vscode.commands.registerCommand('suraes.chat.settings', () =>
      vscode.commands.executeCommand('workbench.action.openSettings', 'suraes.chat'),
    ),
    vscode.workspace.onDidChangeWorkspaceFolders(() => {
      if (provider.view) provider.restart();
      else provider.stop();
    }),
    vscode.window.onDidChangeActiveTextEditor((e) => provider.onEditor(e)),
    vscode.window.onDidChangeTextEditorSelection((e) => provider.onEditor(e.textEditor)),
    // a folder trusted while Hermes runs: its edits are made at once from now on
    vscode.workspace.onDidGrantWorkspaceTrust(() => {
      if (provider.proc instanceof HermesProcess) {
        provider.proc.editPolicy = hermesEditPolicy();
        provider.proc.applyEditPolicy();
      }
      if (provider.status && provider.status.hermes) provider.setStatus({ ...provider.status, trusted: true, autoEdits: hermesEditPolicy() !== 'ask' });
    }),
    vscode.workspace.onDidChangeConfiguration((e) => {
      // Hermes's approval of edits changes in its session, without a restart
      if (e.affectsConfiguration('suraes.chat.hermesEdits') && provider.proc instanceof HermesProcess) {
        provider.proc.editPolicy = hermesEditPolicy();
        provider.proc.applyEditPolicy();
        if (provider.status && provider.status.hermes) provider.setStatus({ ...provider.status, autoEdits: hermesEditPolicy() !== 'ask' });
      }
      const used = ['model', 'languageReference', 'think', 'contextLength', 'systemMessage', 'agent', 'agentContextLength', 'hermesPath'];
      if (used.some((k) => e.affectsConfiguration(`suraes.chat.${k}`)) || e.affectsConfiguration('suraes.path')) {
        if (provider.view) provider.restart();
        else provider.stop();
      }
    }),
    { dispose: () => provider.dispose() },
  );
}

module.exports = { activateChat };
