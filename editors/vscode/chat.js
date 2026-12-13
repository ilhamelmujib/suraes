// The chat panel: a webview in the suraes side bar that talks with a local model through
// `suraes chat --json` (chatProcess.js). The model is a GGUF file: "suraes.chat.model",
// else $SURAES_AI_MODEL, else the recommended one of the model folders (models.js). The
// current file or selection can go with a message.

'use strict';

const vscode = require('vscode');
const os = require('os');
const path = require('path');
const fs = require('fs');
const { ChatProcess } = require('./chatProcess');
const { modelsIn, describe, recommend } = require('./models');

/** Files longer than this go with a message as the lines around the cursor. */
const MAX_FILE_CHARS = 16000;
const AROUND_LINES = 120;

function config() {
  return vscode.workspace.getConfiguration('suraes');
}

function suraesPath() {
  return config().get('path') || 'suraes';
}

function expand(p) {
  return p.startsWith('~/') ? path.join(os.homedir(), p.slice(2)) : p;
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
  return [...new Set(folders.map((f) => path.resolve(f)))].filter((f) => {
    try {
      return fs.statSync(f).isDirectory();
    } catch {
      return false;
    }
  });
}

/** The short names of model files, kept while the file stays the same. */
const described = new Map();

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

function nameOf(file) {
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

function gigabytes(n) {
  return n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.round(n / 1e6)} MB`;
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
    /** @type {ChatProcess | undefined} */
    this.proc = undefined;
    /** The last text editor, which keeps being the target while the panel has focus. */
    /** @type {vscode.TextEditor | undefined} */
    this.editor = vscode.window.activeTextEditor;
    this.includeContext = true;
    this.status = { state: 'idle' };
    /** The model file that runs, or ran last. */
    this.model = undefined;
    /** A message to put in the input once the view is there. */
    this.pendingPrefill = undefined;
  }

  /** @param {vscode.WebviewView} view */
  resolveWebviewView(view) {
    this.view = view;
    const media = vscode.Uri.joinPath(this.context.extensionUri, 'media');
    view.webview.options = { enableScripts: true, localResourceRoots: [media] };
    view.webview.html = this.html(view.webview, media);
    view.webview.onDidReceiveMessage((m) => this.onMessage(m));
    view.onDidDispose(() => {
      this.view = undefined;
    });
  }

  /** @param {vscode.Webview} webview @param {vscode.Uri} media */
  html(webview, media) {
    const n = nonce();
    const uri = (f) => webview.asWebviewUri(vscode.Uri.joinPath(media, f));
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
  <div id="context" hidden></div>
  <textarea id="input" rows="1" placeholder="Ask anything… (Enter to send, Shift+Enter for a new line)"></textarea>
  <div class="bar">
    <button type="button" id="status" title="Choose the model"><span class="dot"></span><span id="status-text">Starting…</span><svg viewBox="0 0 16 16" class="chevron"><path d="M4.5 6.5L8 10l3.5-3.5"/></svg></button>
    <button type="submit" id="send" title="Send (Enter)" aria-label="Send">
      <svg viewBox="0 0 16 16" class="icon-send"><path d="M8 13V3M3.5 7.5L8 3l4.5 4.5"/></svg>
      <svg viewBox="0 0 16 16" class="icon-stop"><rect x="4" y="4" width="8" height="8" rx="1.5"/></svg>
    </button>
  </div>
</form>
<script nonce="${n}" src="${uri('markdown.js')}"></script>
<script nonce="${n}" src="${uri('chat.js')}"></script>
</body>
</html>`;
  }

  post(message) {
    this.view?.webview.postMessage(message);
  }

  setStatus(status) {
    this.status = status;
    this.post({ type: 'status', ...status });
  }

  /** Starts the model's process, unless it runs or there is no model. */
  start() {
    if (this.proc) return;
    // the chosen model, else the recommended one of the model folders
    let model = chosenModel();
    if (!model) {
      const best = recommend(allModels(), os.totalmem());
      if (best) model = best.file;
    }
    this.model = model;
    if (!model) {
      this.setStatus({ state: 'nomodel', message: whereModelsAre() });
      return;
    }
    if (!fs.existsSync(model)) {
      this.setStatus({ state: 'nomodel', message: `The model file was not found: ${model}` });
      return;
    }
    const args = ['--model', model, '--context', String(config().get('chat.contextLength') || 8192)];
    if (config().get('chat.languageReference')) args.push('--reference');
    if (config().get('chat.think')) args.push('--think');
    const system = config().get('chat.systemMessage');
    if (system) args.push('--system', system);
    const proc = new ChatProcess(suraesPath(), args);
    this.proc = proc;
    const name = nameOf(model);
    this.setStatus({ state: 'loading', model: name });
    proc.on('event', (e) => {
      if (this.proc !== proc) return;
      if (e.type === 'loading' && e.stage === 'reference') {
        this.setStatus({ state: 'reading', model: name });
      } else if (e.type === 'ready') {
        this.setStatus({ state: 'ready', model: name, device: e.device });
      } else if (e.type === 'error' && !proc.ready) {
        this.setStatus({ state: 'error', model: name, message: e.message });
      }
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

  stop() {
    if (this.proc) {
      const p = this.proc;
      this.proc = undefined;
      p.dispose();
    }
  }

  restart() {
    this.stop();
    this.post({ type: 'cleared', reason: 'restart' });
    this.start();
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
    return { label, prompt: `\`${rel}\`${where}:\n${fence}${lang}\n${text.replace(/\s+$/, '')}\n${fence}` };
  }

  /** Tells the view which file goes with the next message. */
  sendContext() {
    const c = this.contextOf();
    // a file or selection that was taken out comes back when another one is current
    if (!this.includeContext && (!c || c.label !== this.removed)) this.includeContext = true;
    this.post({ type: 'context', label: c && this.includeContext ? c.label : undefined });
  }

  /** @param {vscode.TextEditor | undefined} editor */
  onEditor(editor) {
    if (editor && editor.document.uri.scheme !== 'output') this.editor = editor;
    this.sendContext();
  }

  async onMessage(m) {
    switch (m.type) {
      case 'ready':
        this.post({ type: 'status', ...this.status });
        this.sendContext();
        if (this.pendingPrefill) {
          this.post({ type: 'prefill', text: this.pendingPrefill });
          this.pendingPrefill = undefined;
        }
        this.start();
        break;
      case 'send': {
        if (!this.proc) this.start();
        const c = this.includeContext ? this.contextOf() : undefined;
        const text = c ? `${c.prompt}\n\n${m.text}` : m.text;
        if (this.proc && this.proc.send(text)) {
          this.post({ type: 'sent', text: m.text, context: c ? c.label : undefined });
        }
        break;
      }
      case 'stop':
        this.proc?.stop();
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
      case 'newFile': {
        const doc = await vscode.workspace.openTextDocument({ content: m.code, language: m.lang || undefined });
        await vscode.window.showTextDocument(doc, { viewColumn: vscode.ViewColumn.One });
        break;
      }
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
    }
  }

  newConversation() {
    this.proc?.stop();
    this.proc?.reset();
    this.post({ type: 'cleared', reason: 'new' });
  }

  /** Replaces the selection of the last editor with `code`. */
  async insert(code) {
    const editor = this.editor;
    if (!editor) {
      vscode.window.showWarningMessage('Open a file to insert the code into.');
      return;
    }
    const shown = await vscode.window.showTextDocument(editor.document, editor.viewColumn);
    await shown.edit((b) => b.replace(shown.selection, code));
  }

  /** A list of the models, by short name: the recommended one first, then the others of
   *  each folder; also "Browse…" for a file elsewhere and "Add a folder…". Choosing one
   *  saves "suraes.chat.model", which restarts the model. */
  async chooseModel() {
    const current = this.model || chosenModel();
    const memory = os.totalmem();
    const models = allModels();
    const best = recommend(models, memory);
    const item = (m, why) => {
      const notes = [m.bits ? `${m.bits}-bit` : '', gigabytes(m.size)].filter(Boolean);
      if (m.size > memory * 0.75) notes.push("too big for this Mac's memory");
      else if (m.params !== undefined && m.params < 1.5) notes.push('small: quick, simple answers');
      return {
        label: (m.file === current ? '$(check) ' : '') + m.name,
        description: notes.join(' · '),
        detail: why,
        file: m.file,
      };
    };
    const items = [];
    if (best) {
      items.push({ label: 'Recommended', kind: vscode.QuickPickItemKind.Separator });
      items.push(item(best, 'The best at suraes of the models that fit in memory'));
    }
    const folders = [...new Set(models.map((m) => m.folder))];
    for (const folder of folders) {
      const here = models
        .filter((m) => m.folder === folder && m !== best)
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
    if (picked.action === 'browse') return this.browseModel();
    if (picked.action === 'folder') return this.addModelFolder();
    if (picked.file && picked.file !== current) {
      await config().update('chat.model', picked.file, vscode.ConfigurationTarget.Global);
    }
  }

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
    this.stop();
  }
}

/** @param {vscode.ExtensionContext} context */
function activateChat(context) {
  const provider = new ChatViewProvider(context);
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('suraes.chat', provider, { webviewOptions: { retainContextWhenHidden: true } }),
    vscode.commands.registerCommand('suraes.chat.open', () => vscode.commands.executeCommand('suraes.chat.focus')),
    vscode.commands.registerCommand('suraes.chat.new', () => provider.newConversation()),
    vscode.commands.registerCommand('suraes.chat.askSelection', () => provider.askAboutSelection()),
    vscode.commands.registerCommand('suraes.chat.chooseModel', () => provider.chooseModel()),
    vscode.commands.registerCommand('suraes.chat.settings', () =>
      vscode.commands.executeCommand('workbench.action.openSettings', 'suraes.chat'),
    ),
    vscode.window.onDidChangeActiveTextEditor((e) => provider.onEditor(e)),
    vscode.window.onDidChangeTextEditorSelection((e) => provider.onEditor(e.textEditor)),
    vscode.workspace.onDidChangeConfiguration((e) => {
      const used = ['model', 'languageReference', 'think', 'contextLength', 'systemMessage'];
      if (used.some((k) => e.affectsConfiguration(`suraes.chat.${k}`)) || e.affectsConfiguration('suraes.path')) {
        if (provider.view) provider.restart();
        else provider.stop();
      }
    }),
    { dispose: () => provider.dispose() },
  );
}

module.exports = { activateChat };
