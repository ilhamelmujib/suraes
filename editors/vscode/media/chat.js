// The chat panel's page: messages, the answer as it is written, the input, and the
// model's state. It talks with chat.js in the extension through postMessage.

(function () {
  'use strict';

  /** @typedef {import('../../chat-core/src/index.ts').AgentEvent} AgentEvent */
  /** @typedef {import('../../chat-core/src/index.ts').HostMessage} HostMessage */
  /** @typedef {import('../../chat-core/src/index.ts').Status} Status */
  /** @typedef {import('../../chat-core/src/index.ts').Turn} Turn */
  /** @typedef {import('../../chat-core/src/index.ts').Image} Image */
  /** @typedef {import('../../chat-core/src/index.ts').Answer} Answer */

  const vscode = acquireVsCodeApi();
  const md = window.SuraesMarkdown;
  /** chat-core (bundled as dist/chat-core.js): the answer's model, shared with the extension. */
  const core = window.SuraesChatCore;
  /**
   * The page's element `id`, of the kind `type`; a page without it is a bug.
   * @template {HTMLElement} T
   * @param {string} id
   * @param {new () => T} type
   * @returns {T}
   */
  const $ = (id, type) => {
    const e = document.getElementById(id);
    if (!(e instanceof type)) throw new Error(`the chat page has no #${id}`);
    return e;
  };
  const messages = $('messages', HTMLElement);
  const empty = $('empty', HTMLElement);
  const emptyText = $('empty-text', HTMLParagraphElement);
  const emptyActions = $('empty-actions', HTMLDivElement);
  const input = $('input', HTMLTextAreaElement);
  const form = $('composer', HTMLFormElement);
  const send = $('send', HTMLButtonElement);
  const statusText = $('status-text', HTMLSpanElement);
  const contextBox = $('context', HTMLDivElement);
  const statusButton = $('status', HTMLButtonElement);
  const mic = $('mic', HTMLButtonElement);
  const usage = $('usage', HTMLSpanElement);
  const attach = $('attach', HTMLButtonElement);
  const imageInput = $('image-input', HTMLInputElement);
  const attachments = $('attachments', HTMLDivElement);
  const dropHint = $('drop-hint', HTMLDivElement);
  const placeholder = input.placeholder;

  let state = 'idle';
  let busy = false;
  /** Whether the model takes images (Hermes, with a model that sees them). */
  let imagesAllowed = false;
  /** The images that go with the next message: {mime, data (base64), name, url}. */
  let pending = [];
  /** The messages sent before, for ArrowUp/ArrowDown; `at` is the one shown (its
   *  length: none, the draft), `draft` what was typed before going back. */
  let inputs = [];
  let at = 0;
  let draft = '';
  /** The status line when nothing is being written, and whether the model is Hermes. */
  let readyText = '';
  let hermes = false;
  let restoring = false;
  /** While the microphone records: the text of the input before it started (what is said comes after). */
  let voiceBase = null;
  /** Whether the text said is sent as soon as it is written (Enter while speaking). */
  let sendAfterVoice = false;

  const FILE_ICON = '<svg viewBox="0 0 16 16"><path d="M4 1.5h5l3 3v10H4z M9 1.5v3h3"/></svg>';

  function el(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  }

  function nearBottom() {
    return messages.scrollHeight - messages.scrollTop - messages.clientHeight < 60;
  }

  function scrollDown(force) {
    if (force || nearBottom()) messages.scrollTop = messages.scrollHeight;
  }

  function setBusy(b) {
    busy = b;
    document.body.classList.toggle('busy', b);
    send.title = b ? 'Stop (Esc)' : 'Send (Enter)';
    send.setAttribute('aria-label', b ? 'Stop' : 'Send');
    updateSend();
  }

  function updateSend() {
    send.disabled = !busy && (state !== 'ready' || (!input.value.trim() && pending.length === 0));
  }

  function showEmpty() {
    empty.hidden = messages.childElementCount > 0;
  }

  function button(label, onClick, secondary) {
    const b = el('button', secondary ? 'button secondary' : 'button');
    b.type = 'button';
    b.textContent = label;
    b.addEventListener('click', onClick);
    return b;
  }

  // ---------- the model's state ----------

  function onStatus(s) {
    state = s.state;
    hermes = Boolean(s.hermes);
    if (state !== 'ready') statusText.title = '';
    document.body.dataset.state = state;
    const model = s.model || 'the model';
    const device = s.device && !String(s.device).startsWith('cpu') ? 'GPU' : 'CPU';
    emptyActions.textContent = '';
    switch (state) {
      case 'nomodel':
        statusText.textContent = 'No model';
        emptyText.textContent = s.setup
          ? (s.message ? s.message + '. ' : '') +
            'Hermes is an agent with free models that need no account; setting it up installs Hermes and 9router (a few minutes). Or choose a model that runs on your own machine (a GGUF file).'
          : (s.message ? s.message + '. ' : '') + 'Choose a model (a GGUF file) to start. It runs on your own machine.';
        if (s.setup) emptyActions.append(button('Set up Hermes', () => vscode.postMessage({ type: 'setupHermes' })));
        emptyActions.append(button('Choose a model…', () => vscode.postMessage({ type: 'chooseModel' }), Boolean(s.setup)));
        emptyActions.append(button('Settings', () => vscode.postMessage({ type: 'settings' }), true));
        break;
      case 'loading':
        statusText.textContent = `Loading ${model}…`;
        emptyText.textContent = s.hermes
          ? 'Hermes Agent, in a sandbox that lets it write only in this folder.'
          : 'A model on your own machine. Nothing you write leaves it.';
        break;
      case 'reading':
        statusText.textContent = 'Reading the suraes reference (once for this model)…';
        break;
      case 'ready':
        readyText = s.hermes
          ? `Hermes · ${s.hermesModel || 'sandboxed to this folder'}`
          : s.agent
          ? `Agent · ${model} · ${device}`
          : `${model} · ${device}`;
        if (!busy) statusText.textContent = readyText;
        statusText.title = s.hermes
          ? `Hermes, sandboxed to this folder${s.hermesModelId ? `. Its model: ${s.hermesModelId}` : ''}`
          : '';
        emptyText.textContent = s.hermes
          ? (s.trusted === false
              ? 'This folder is not trusted (Workspace Trust): Hermes asks before each change to a file. '
              : '') +
            'Ask Hermes for a change in this project. It reads files and runs commands only inside this folder; ' +
            (s.autoEdits ? 'it makes changes to files at once (sensitive files and commands wait for your Accept).' : 'changes to files and commands wait for your Accept.') +
            ' Its model is the one in ~/.hermes/config.yaml (it may be a cloud model). To show it an image: the image button, paste one, or drop it here while holding Shift.'
          : s.agent
          ? 'Ask for a change in this project. The agent reads and searches the files, proposes changes (each one waits for your Accept), and runs Gradle to check them.'
          : 'Ask about suraes, your code, or anything else. The current file goes with your message; click × on it below to leave it out.';
        break;
      case 'error':
        statusText.textContent = s.hermes ? 'Hermes stopped' : 'The model stopped';
        emptyText.textContent = s.message || 'The model could not start.';
        emptyActions.append(button('Try again', () => vscode.postMessage({ type: 'retry' })));
        emptyActions.append(button('Settings', () => vscode.postMessage({ type: 'settings' }), true));
        if (messages.childElementCount > 0) {
          notice(s.message || 'The model stopped.', true).append(button('Try again', () => vscode.postMessage({ type: 'retry' })));
        }
        if (busy) finish();
        break;
      default:
        statusText.textContent = 'Starting…';
    }
    if (state === 'ready') suggest(s.agent);
    imagesAllowed = state === 'ready' && Boolean(s.images);
    attach.disabled = !imagesAllowed;
    attach.title = imagesAllowed
      ? 'Add images (or paste one, or drop them here holding Shift)'
      : 'This model reads text only: choose Hermes to send images';
    input.placeholder = s.hermes ? 'Ask Hermes… (Enter to send, Shift+Enter for a new line)' : placeholder;
    updateSend();
  }

  /** Things to ask, under the welcome text: a click puts one in the input. */
  function suggest(agent) {
    const box = el('div', 'suggestions');
    const asks = agent
      ? ['Explain how this project is organized', 'Find bugs in the current file', 'Write tests for the current file']
      : ['Explain the current file', 'How do I read a file in suraes?', 'Make this code faster'];
    for (const a of asks) {
      const b = el('button', 'suggestion');
      b.type = 'button';
      b.textContent = a;
      b.addEventListener('click', () => {
        input.value = a;
        autosize();
        input.focus();
      });
      box.append(b);
    }
    emptyActions.append(box);
  }

  /** How full the conversation's context is: `used` of `size` tokens. */
  function onUsage(used, size) {
    if (!used) {
      usage.hidden = true;
      return;
    }
    usage.hidden = false;
    const k = (n) => (n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));
    const part = size ? used / size : 0;
    usage.textContent = size ? `${Math.round(part * 100)}%` : k(used);
    usage.style.setProperty('--part', String(Math.min(1, part)));
    usage.title = size ? `Context: ${k(used)} of ${k(size)} tokens used` : `Context: ${k(used)} tokens used`;
    usage.classList.toggle('full', part > 0.8);
  }

  statusButton.addEventListener('click', () => vscode.postMessage({ type: 'chooseModel' }));

  function notice(text, error) {
    const n = el('div', error ? 'notice error' : 'notice');
    n.textContent = text;
    messages.append(n);
    showEmpty();
    scrollDown(true);
    return n;
  }

  /** Makes `node` open the project file `file` (at `line`) when clicked; its tooltip names the file in full. */
  function fileLink(node, file, line) {
    if (!file) return node;
    node.classList.add('link');
    node.title = `Open ${file}${line ? `:${line}` : ''}`;
    node.tabIndex = 0;
    const open = (ev) => {
      if (ev.target.closest && ev.target.closest('.remove')) return;
      ev.preventDefault();
      vscode.postMessage({ type: 'openFile', path: file, line });
    };
    node.addEventListener('click', open);
    node.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') open(ev);
    });
    return node;
  }

  function onContext(c) {
    contextBox.textContent = '';
    if (!c.label) {
      contextBox.hidden = true;
      return;
    }
    contextBox.hidden = false;
    const chip = el('span', 'chip', FILE_ICON);
    chip.append(document.createTextNode(c.label));
    if (c.file) fileLink(chip, c.file, c.line);
    chip.title = `Goes with your message: ${c.file || c.label}${c.file ? ' (click to open)' : ''}`;
    const remove = el('button', 'remove', '<svg viewBox="0 0 16 16"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg>');
    remove.type = 'button';
    remove.title = 'Leave it out';
    remove.setAttribute('aria-label', `Leave ${c.label} out`);
    remove.addEventListener('click', () => vscode.postMessage({ type: 'removeContext' }));
    chip.append(remove);
    contextBox.append(chip);
  }

  // ---------- messages ----------

  function addUser(text, context, images, file, line) {
    const m = el('div', 'msg user');
    if (context) {
      const chip = el('span', 'chip', FILE_ICON);
      chip.append(document.createTextNode(context));
      fileLink(chip, file, line);
      m.append(chip);
    }
    const b = el('div', 'bubble');
    if (images && images.length) {
      const row = el('div', 'bubble-images');
      for (const i of images) {
        const img = el('img');
        img.src = `data:${i.mime};base64,${i.data}`;
        img.alt = i.name || 'image';
        img.title = i.name || '';
        row.append(img);
      }
      b.append(row);
    }
    if (text) b.append(document.createTextNode(text));
    m.append(b);
    messages.append(m);
  }

  /**
   * An answer on the page: its element, its model (chat-core's `Answer`, changed only by
   * `core.update`), and the element of each part of the model. The live answer and the
   * answers of a restored conversation are drawn by the same functions from the model.
   * @typedef {{el: HTMLElement, model: Answer, nodes: HTMLElement[], waiting: HTMLElement | null,
   *   details: HTMLDetailsElement | null, started: number, thoughtFor: number, frame: number,
   *   dirty: Set<number>, restored: boolean}} Drawn
   */

  /** The answers drawn since the conversation was last cleared (their questions can
   *  still be answered). */
  /** @type {Drawn[]} */
  let drawn = [];
  /** The answer being written. @type {Drawn | null} */
  let current = null;

  /** @param {boolean} restored @returns {Drawn} */
  function newAnswerEl(restored) {
    const m = el('div', restored ? 'msg assistant' : 'msg assistant writing');
    messages.append(m);
    /** @type {Drawn} */
    const d = { el: m, model: core.EMPTY_ANSWER, nodes: [], waiting: null, details: null, started: performance.now(), thoughtFor: 0, frame: 0, dirty: new Set(), restored };
    drawn.push(d);
    return d;
  }

  function addAnswer() {
    current = newAnswerEl(false);
    syncWaiting(current);
    showEmpty();
    scrollDown(true);
  }

  /** Folds event `e` into answer `d` and draws what changed.
   *  @param {Drawn} d @param {import('../../chat-core/src/index.ts').TurnEvent} e */
  function apply(d, e) {
    const before = d.model;
    d.model = core.update(before, e);
    if (d.model !== before) sync(d, before);
  }

  /** Draws the parts of `d.model` that are new or changed since `before`.
   *  @param {Drawn} d @param {Answer} before */
  function sync(d, before) {
    const a = d.model;
    if (a.thinking !== before.thinking) drawThinking(d);
    a.parts.forEach((p, i) => {
      if (i >= d.nodes.length) {
        const node = partEl(p, d);
        d.nodes.push(node);
        d.el.append(node);
        if (p.kind === 'text') d.dirty.add(i);
      } else if (p !== before.parts[i]) {
        if (p.kind === 'text') d.dirty.add(i);
        else redrawPart(d.nodes[i], p);
      }
    });
    if (d.dirty.size > 0) {
      if (d.restored) renderText(d);
      else if (!d.frame) d.frame = requestAnimationFrame(() => renderText(d));
    }
    syncWaiting(d);
    // a question is scrolled to; the rest only when the page is at its end
    const added = a.parts.slice(before.parts.length);
    if (!d.restored) scrollDown(added.some((p) => p.kind === 'edit' || p.kind === 'permission'));
  }

  /** The dots that say an answer is coming: before anything, and after a step's result. */
  /** @param {Drawn} d */
  function syncWaiting(d) {
    const parts = d.model.parts;
    const last = parts[parts.length - 1];
    const want = !d.restored && !d.model.end && (!last || (last.kind === 'step' && Boolean(last.result)));
    if (want && !d.waiting) {
      d.waiting = el('div', 'waiting');
      d.el.append(d.waiting);
    } else if (!want && d.waiting) {
      d.waiting.remove();
      d.waiting = null;
    } else if (want && d.waiting && d.waiting !== d.el.lastChild) {
      d.el.append(d.waiting);
    }
  }

  /** @param {Drawn} d */
  function drawThinking(d) {
    if (!d.details) {
      d.details = /** @type {HTMLDetailsElement} */ (el('details', 'thinking'));
      d.details.append(el('summary', '', d.restored ? 'Thoughts' : 'Thinking…'));
      d.details.append(el('div', 'think-text'));
      d.el.insertBefore(d.details, d.el.firstChild);
    }
    d.details.querySelector('.think-text').textContent = d.model.thinking.trim();
  }

  /** Renders the text parts that changed (Markdown, then the code blocks' buttons). */
  /** @param {Drawn} d */
  function renderText(d) {
    d.frame = 0;
    const stick = nearBottom();
    for (const i of d.dirty) {
      const p = d.model.parts[i];
      const node = d.nodes[i];
      if (!p || p.kind !== 'text' || !node) continue;
      const codes = [];
      node.innerHTML = md.render(p.text, codes);
      addCodeButtons(node, codes);
    }
    d.dirty.clear();
    // how long the model thought: until its first text
    if (d.details && !d.thoughtFor && !d.restored && core.hasText(d.model)) {
      d.thoughtFor = (performance.now() - d.started) / 1000;
      d.details.querySelector('summary').textContent = `Thought for ${Math.max(1, Math.round(d.thoughtFor))} s`;
    }
    if (stick && !d.restored) scrollDown(true);
  }

  /** Programs run from code blocks, by id (`answer:block`): their output stays when
   *  the answer is drawn again. */
  const runs = new Map();
  let answers = 0;

  /** Whether a code block is a suraes program that can run. */
  function runnable(lang, code) {
    return (lang === 'sur' || lang === 'suraes') && /\bfun\s+main\s*\(/.test(code || '');
  }

  /** Shows run `r` under its block (again, after the answer was drawn again). */
  function drawRun(block, r) {
    let box = block.querySelector('.run');
    if (!box) {
      box = el('div', 'run');
      r.pre = el('pre', 'run-output');
      r.state = el('div', 'run-state');
      box.append(r.pre, r.state);
      block.append(box);
    } else {
      r.pre = box.querySelector('.run-output');
      r.state = box.querySelector('.run-state');
    }
    r.pre.textContent = r.out;
    r.pre.hidden = !r.out;
    r.state.textContent = r.status;
    if (r.button) r.button.textContent = r.running ? 'Stop' : 'Run';
  }

  function addCodeButtons(root, codes) {
    if (!root.dataset.answer) root.dataset.answer = String(++answers);
    root.querySelectorAll('.code').forEach((block) => {
      const actions = block.querySelector('.code-actions');
      const i = Number(block.dataset.index);
      const lang = block.dataset.lang;
      const act = (label, title, onClick) => {
        const b = el('button');
        b.type = 'button';
        b.textContent = label;
        b.title = title;
        b.addEventListener('click', () => onClick(b));
        actions.append(b);
      };
      act('Copy', 'Copy the code', (b) => {
        vscode.postMessage({ type: 'copy', code: codes[i] });
        b.textContent = 'Copied';
        setTimeout(() => (b.textContent = 'Copy'), 1500);
      });
      act('Insert', 'Insert at the cursor of the editor (replaces the selection)', () =>
        vscode.postMessage({ type: 'insert', code: codes[i] }),
      );
      act('New file', 'Open the code in a new file', () => vscode.postMessage({ type: 'newFile', code: codes[i], lang: languageId(lang) }));
      if (runnable(lang, codes[i])) {
        const id = `${root.dataset.answer}:${i}`;
        const title =
          navigator.platform.startsWith('Mac')
            ? 'Run with suraes run, in the sandbox: only its own folder, no network'
            : 'Run with suraes run';
        act('Run', title, (b) => {
          const r = runs.get(id);
          if (r && r.running) {
            vscode.postMessage({ type: 'stopRun', id });
            return;
          }
          const next = { out: '', status: 'Running…', running: true, button: b, block };
          runs.set(id, next);
          drawRun(block, next);
          vscode.postMessage({ type: 'run', id, code: codes[i] });
        });
        const r = runs.get(id);
        if (r) {
          r.button = actions.lastChild;
          r.block = block;
          drawRun(block, r);
        }
      }
    });
  }

  /** The VS Code language of a code block's language. */
  function languageId(lang) {
    const ids = { sur: 'suraes', py: 'python', js: 'javascript', ts: 'typescript', sh: 'shellscript', bash: 'shellscript', rs: 'rust' };
    return ids[lang] || lang || 'plaintext';
  }

  /** Ends the answer being written: its last text, then how it ended (from its model). */
  function finish() {
    const d = current;
    setBusy(false);
    if (state === 'ready' && readyText) statusText.textContent = readyText;
    if (!d) return;
    current = null;
    if (d.frame) cancelAnimationFrame(d.frame);
    renderText(d);
    drawEnd(d);
    scrollDown(false);
  }

  /** How answer `d` ended, under it: the time and context (or tokens and speed), the
   *  models 9router used, an error, or that nothing came. */
  /** @param {Drawn} d */
  function drawEnd(d) {
    const a = d.model;
    const end = a.end;
    d.el.classList.remove('writing');
    if (d.waiting) {
      d.waiting.remove();
      d.waiting = null;
    }
    if (d.details && !d.thoughtFor && !d.restored) d.details.querySelector('summary').textContent = 'Thinking (stopped)';
    const error = end && end.kind === 'error' ? end.message : end && end.kind === 'interrupted' && end.wrote ? 'Stopped (the window was closed).' : '';
    // no text and no question at all: say so
    if (!error && !core.hasText(a) && !a.parts.some((p) => p.kind === 'edit' || p.kind === 'permission')) {
      d.el.append(el('div', 'meta', end && end.kind === 'done' && end.event.stopped ? 'Stopped before the answer started.' : '(no answer)'));
    }
    if (error) {
      const n = el('div', 'notice error');
      n.textContent = error;
      d.el.append(n);
    } else if (end && end.kind === 'done') {
      const meta = el('div', 'meta', core.doneText(end.event));
      if (end.event.tokens === undefined && a.routed.length) {
        meta.append(document.createTextNode(' · via '));
        meta.append(el('span', 'via', core.viaText(a.routed)));
        meta.title = 'The models 9router sent this answer\'s requests to, and how many requests each';
      }
      d.el.append(meta);
    }
  }

  /** The models 9router has answered Hermes with: in the status line while it writes. */
  function onRouted(e) {
    if (busy && !restoring && hermes && e.latest) {
      statusText.textContent = `Hermes → ${e.latest}`;
      statusText.title = `9router sent the last request to ${e.latest}`;
    }
  }

  /** An event of the agent: into the answer being written; the rest to the page.
   *  @param {AgentEvent} e */
  function onEvent(e) {
    switch (e.type) {
      case 'error':
        if (current) {
          apply(current, e);
          finish();
        } else if (state === 'ready') notice(e.message, true);
        return;
      case 'done':
        if (e.used) onUsage(e.used, e.size);
        if (current) {
          apply(current, e);
          finish();
        }
        return;
      case 'usage':
        onUsage(e.used, e.size);
        break;
      case 'routed':
        onRouted(e);
        break;
      case 'piece':
      case 'thinking':
      case 'tool':
      case 'result':
      case 'edit':
      case 'permission':
      case 'reset':
        break;
      case 'loading':
      case 'ready':
      case 'model':
        // the extension shows these in the status
        return;
      default:
        passOver(e);
        return;
    }
    if (current) apply(current, e);
    else if (e.type === 'reset' && e.reason === 'full') notice('The conversation filled the model\'s context: a new one started.');
  }

  /** A message or event this page does not draw: a type error when one is left out
   *  (at run time, from a newer extension, it is passed over).
   *  @param {never} _m */
  function passOver(_m) {}

  // ---------- the parts of an answer ----------

  /** The element of a part of an answer.
   *  @param {import('../../chat-core/src/index.ts').AnswerPart} p @param {Drawn} d @returns {HTMLElement} */
  function partEl(p, d) {
    switch (p.kind) {
      case 'text':
        return el('div', 'md');
      case 'notice': {
        const n = el('div', 'notice');
        n.textContent = p.text;
        return n;
      }
      case 'step':
        return stepEl(p);
      case 'edit':
        return editEl(p, d);
      case 'permission':
        return permissionEl(p, d);
      default:
        passOver(p);
        return el('div');
    }
  }

  /** Draws a part again that changed: a step's result, a question's answer, a notice. */
  /** @param {HTMLElement} node @param {import('../../chat-core/src/index.ts').AnswerPart} p */
  function redrawPart(node, p) {
    if (p.kind === 'step') drawResult(node, p);
    else if (p.kind === 'edit' || p.kind === 'permission') drawAnswered(node, p.answer);
  }

  /** @param {import('../../chat-core/src/index.ts').StepPart} p */
  function stepEl(p) {
    const step = el('details', 'step running');
    const summary = el('summary');
    summary.append(el('span', 'step-dot'));
    summary.append(el('span', 'step-verb', ''));
    const target = el('span', 'step-target');
    target.textContent = p.target || '';
    summary.append(target);
    summary.append(el('span', 'step-preview'));
    step.append(summary);
    step.append(el('pre', 'step-result'));
    step.dataset.tool = p.tool;
    step.querySelector('.step-verb').textContent = p.verb;
    if (p.path) fileLink(target, p.path, p.line);
    drawResult(step, p);
    return step;
  }

  /** @param {HTMLElement} step @param {import('../../chat-core/src/index.ts').StepPart} p */
  function drawResult(step, p) {
    step.querySelector('.step-verb').textContent = p.verb;
    if (!p.result) return;
    step.classList.remove('running');
    step.querySelector('.step-result').textContent = p.result.text;
    step.querySelector('.step-preview').textContent = p.result.preview;
    if (p.result.failed) step.classList.add('failed');
  }

  /** Lines of a change as a small diff (chat-core's rows). */
  function diffEl(oldText, newText) {
    const box = el('div', 'diff');
    for (const r of core.diffRows(oldText, newText)) {
      const d = el('div', r.kind);
      d.textContent = r.text;
      box.append(d);
    }
    return box;
  }

  /** @param {import('../../chat-core/src/index.ts').EditPart} p @param {Drawn} d */
  function editEl(p, d) {
    const e = p.event;
    const card = el('div', 'edit-card');
    card.dataset.id = d.restored ? 'earlier-' + e.id : String(e.id);
    const head = el('div', 'edit-head');
    const title = el('span', 'edit-path');
    title.textContent = (e.whole && !e.old ? 'New file ' : '') + e.path;
    fileLink(title, e.path);
    head.append(title);
    const diffButton = el('button', 'link-button');
    diffButton.type = 'button';
    diffButton.textContent = 'Open diff';
    diffButton.addEventListener('click', () => vscode.postMessage({ type: 'showDiff', id: card.dataset.id, path: e.path }));
    head.append(diffButton);
    card.append(head);
    card.append(diffEl(e.old, e.new));
    card.classList.add('pending');
    card.append(el('div', 'ask', `Make this ${e.whole && !e.old ? 'new file' : 'edit'}?`));
    const actions = el('div', 'edit-actions choices');
    const reason = el('input', 'edit-reason');
    reason.placeholder = 'Tell it what to do instead (optional)';
    actions.append(choice(1, 'Yes', true, () => vscode.postMessage({ type: 'approve', id: e.id })));
    actions.append(choice(2, 'No', false, () => vscode.postMessage({ type: 'reject', id: e.id, reason: reason.value.trim() })));
    actions.append(reason);
    card.append(actions);
    drawAnswered(card, p.answer);
    return card;
  }

  /** An answer of a question card: its number (also its key), and its words. */
  function choice(n, label, yes, onClick) {
    const b = el('button', yes ? 'choice yes' : 'choice no');
    b.type = 'button';
    b.dataset.key = String(n);
    b.append(el('span', 'choice-key', String(n)));
    b.append(document.createTextNode(label));
    b.addEventListener('click', onClick);
    return b;
  }

  /** A question card once answered (or no longer open). */
  /** @param {HTMLElement} card @param {import('../../chat-core/src/index.ts').AnswerState | 'unanswered' | undefined} answer */
  function drawAnswered(card, answer) {
    if (!answer) return;
    card.classList.remove('pending');
    const words = { accepted: 'Accepted: written to the file.', rejected: 'Rejected.', allowed: 'Allowed.', denied: 'Denied.', unanswered: 'Not answered.' };
    if (answer !== 'unanswered') card.classList.add(answer === 'allowed' ? 'accepted' : answer === 'denied' ? 'rejected' : answer);
    card.querySelector('.edit-actions').textContent = words[answer] || answer;
  }

  /** The answer the extension took for question `m.id`: in the answer that asked it.
   *  @param {{id: import('../../chat-core/src/index.ts').QuestionId, state: import('../../chat-core/src/index.ts').AnswerState}} m */
  function onEditState(m) {
    const ask = (p) => (p.kind === 'edit' || p.kind === 'permission') && p.event.id === m.id;
    for (let i = drawn.length - 1; i >= 0; i--) {
      if (drawn[i].model.parts.some(ask)) {
        apply(drawn[i], { type: 'editState', id: m.id, state: m.state });
        return;
      }
    }
  }

  /** Hermes asks before something other than an edit (a command it thinks risky): its
   *  question, what it would run, and its options (allow once, for the session, deny). */
  /** @param {import('../../chat-core/src/index.ts').PermissionPart} p @param {Drawn} d */
  function permissionEl(p, d) {
    const e = p.event;
    const card = el('div', 'edit-card');
    card.dataset.id = d.restored ? 'earlier-' + e.id : String(e.id);
    const head = el('div', 'edit-head');
    const title = el('span', 'edit-path');
    title.textContent = e.title;
    head.append(title);
    card.append(head);
    if (e.text) {
      const pre = el('pre', 'step-result');
      pre.textContent = e.text;
      card.append(pre);
    }
    card.classList.add('pending', 'permission');
    card.insertBefore(el('div', 'ask', 'Allow this?'), card.children[1] || null);
    const actions = el('div', 'edit-actions choices');
    const names = { allow_once: 'Yes', allow_session: 'Yes, for this conversation', allow_always: 'Yes, always', deny: 'No', deny_always: 'No, never' };
    e.options.forEach((o, i) => {
      const allow = o.kind.startsWith('allow');
      actions.append(choice(i + 1, names[o.id] || o.name, allow, () => vscode.postMessage({ type: 'permit', id: e.id, option: o.id, allow })));
    });
    card.append(actions);
    drawAnswered(card, p.answer);
    return card;
  }

  // ---------- the input ----------

  function autosize() {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 220) + 'px';
    updateSend();
  }

  function submit() {
    if (busy) {
      vscode.postMessage({ type: 'stop' });
      return;
    }
    const text = input.value.trim();
    if ((!text && pending.length === 0) || state !== 'ready') return;
    vscode.postMessage({ type: 'send', text, images: pending.map(({ mime, data, name }) => ({ mime, data, name })) });
    if (text && inputs[inputs.length - 1] !== text) {
      inputs.push(text);
      inputs = inputs.slice(-100);
      vscode.postMessage({ type: 'inputHistory', items: inputs });
    }
    at = inputs.length;
    draft = '';
  }

  // ---------- images: the button, paste, and drop ----------

  /** The largest side of an image that is sent; a bigger one is made smaller. */
  const MAX_SIDE = 1568;
  const MAX_IMAGES = 6;

  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let flashTimer;

  function flash(text) {
    dropHint.textContent = text;
    form.classList.add('hint');
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => {
      form.classList.remove('hint');
      dropHint.textContent = 'Drop images to add them';
    }, 2600);
  }

  /** Reads an image file, made at most MAX_SIDE pixels wide and high. */
  function readImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('cannot read ' + file.name));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('not an image: ' + file.name));
        img.onload = () => {
          const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
          let url = /** @type {string} */ (reader.result);
          if (scale < 1 || file.size > 3e6) {
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(img.width * scale);
            canvas.height = Math.round(img.height * scale);
            canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
            url = file.type === 'image/png' && scale === 1 ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.88);
          }
          const comma = url.indexOf(',');
          const mime = url.slice(5, url.indexOf(';'));
          resolve({ mime, data: url.slice(comma + 1), name: file.name || 'image', url });
        };
        img.src = /** @type {string} */ (reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  async function addImages(files) {
    const list = [...files].filter((f) => f.type && f.type.startsWith('image/'));
    if (list.length === 0) return;
    if (!imagesAllowed) {
      flash('This model reads text only: choose Hermes to send images');
      return;
    }
    for (const f of list) {
      if (pending.length >= MAX_IMAGES) {
        flash(`At most ${MAX_IMAGES} images in a message`);
        break;
      }
      try {
        pending.push(await readImage(f));
      } catch (err) {
        flash(err.message);
      }
    }
    drawAttachments();
    input.focus();
  }

  function drawAttachments() {
    attachments.textContent = '';
    attachments.hidden = pending.length === 0;
    pending.forEach((p, i) => {
      const box = el('div', 'thumb');
      const img = el('img');
      img.src = p.url;
      img.alt = p.name;
      img.title = p.name;
      const x = el('button', 'thumb-remove', '<svg viewBox="0 0 16 16"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg>');
      x.type = 'button';
      x.title = 'Remove';
      x.setAttribute('aria-label', `Remove ${p.name}`);
      x.addEventListener('click', () => {
        pending.splice(i, 1);
        drawAttachments();
      });
      box.append(img, x);
      attachments.append(box);
    });
    updateSend();
  }

  attach.addEventListener('click', () => imageInput.click());
  imageInput.addEventListener('change', () => {
    addImages(imageInput.files);
    imageInput.value = '';
  });
  input.addEventListener('paste', (ev) => {
    const files = [...(ev.clipboardData?.items || [])].filter((i) => i.kind === 'file').map((i) => i.getAsFile()).filter(Boolean);
    if (files.some((f) => f.type.startsWith('image/'))) {
      ev.preventDefault();
      addImages(files);
    }
  });
  // VS Code lets a drop reach a panel like this one only while Shift is held; without it,
  // it opens the file in an editor. From the Explorer the files come as addresses
  // (uri-list), read by the extension.
  let dragDepth = 0;
  const URI_TYPES = ['application/vnd.code.uri-list', 'text/uri-list'];
  const hasFiles = (ev) => {
    const types = [...(ev.dataTransfer?.types || [])];
    return types.includes('Files') || URI_TYPES.some((t) => types.includes(t));
  };
  document.addEventListener('dragenter', (ev) => {
    if (!hasFiles(ev)) return;
    ev.preventDefault();
    dragDepth++;
    form.classList.add('dragging');
  });
  document.addEventListener('dragover', (ev) => {
    if (!hasFiles(ev)) return;
    ev.preventDefault();
    ev.dataTransfer.dropEffect = 'copy';
  });
  document.addEventListener('dragleave', (ev) => {
    if (!hasFiles(ev)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) form.classList.remove('dragging');
  });
  document.addEventListener('drop', (ev) => {
    if (!hasFiles(ev)) return;
    ev.preventDefault();
    dragDepth = 0;
    form.classList.remove('dragging');
    const files = ev.dataTransfer.files;
    if (files && files.length > 0) {
      addImages(files);
      return;
    }
    if (!imagesAllowed) {
      flash('This model reads text only: choose Hermes to send images');
      return;
    }
    let uris = '';
    for (const t of URI_TYPES) {
      const v = ev.dataTransfer.getData(t);
      if (v) {
        // VS Code's own list is JSON; the standard one is a line each
        try {
          uris = t === URI_TYPES[0] && v.trim().startsWith('[') ? JSON.parse(v).join('\n') : v;
        } catch {
          uris = '';
        }
        if (uris) break;
      }
    }
    if (uris) vscode.postMessage({ type: 'dropUris', uris });
  });

  /** Images the extension read (dropped from the Explorer): added like dropped files. */
  function onDroppedImages(m) {
    if (m.problem) flash(m.problem);
    const files = (m.images || []).map((i) => {
      const bytes = Uint8Array.from(atob(i.data), (c) => c.charCodeAt(0));
      return new File([bytes], i.name, { type: i.mime });
    });
    if (files.length) addImages(files);
  }

  // ---------- a conversation of the history, drawn again ----------

  /** Draws a saved conversation: each answer from chat-core's `replay`, by the same
   *  functions as a live one. */
  function restore(turns) {
    if (busy) finish();
    restoring = true;
    messages.textContent = '';
    runs.clear();
    drawn = [];
    onUsage(0);
    for (const { turn, answer } of core.replay(turns)) {
      addUser(turn.text, turn.context, turn.images, turn.contextFile, turn.contextLine);
      const d = newAnswerEl(true);
      d.model = answer;
      sync(d, core.EMPTY_ANSWER);
      drawEnd(d);
      if (answer.usage) onUsage(answer.usage.used, answer.usage.size);
    }
    setBusy(false);
    restoring = false;
    showEmpty();
    scrollDown(true);
  }

  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    submit();
  });

  input.addEventListener('input', autosize);
  mic.addEventListener('click', () => vscode.postMessage({ type: 'mic' }));
  input.addEventListener('keydown', (ev) => {
    // ArrowUp on the first line goes to the message sent before; ArrowDown on the last
    // line comes back, to what was being typed at the end
    if ((ev.key === 'ArrowUp' || ev.key === 'ArrowDown') && !input.readOnly && !ev.shiftKey && !ev.altKey && !ev.metaKey && !ev.ctrlKey && !ev.isComposing) {
      const v = input.value;
      const caret = input.selectionStart;
      const collapsed = caret === input.selectionEnd;
      const up = ev.key === 'ArrowUp';
      const edge = up ? !v.slice(0, caret).includes('\n') : !v.slice(caret).includes('\n');
      if (collapsed && edge && inputs.length > 0 && (up ? at > 0 : at < inputs.length)) {
        ev.preventDefault();
        if (at === inputs.length) draft = v;
        at += up ? -1 : 1;
        input.value = at === inputs.length ? draft : inputs[at];
        autosize();
        input.setSelectionRange(input.value.length, input.value.length);
        updateSend();
        return;
      }
    }
    if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing && document.body.dataset.mic === 'recording') {
      // Enter while speaking: stop, and send the text when it is written
      ev.preventDefault();
      sendAfterVoice = true;
      vscode.postMessage({ type: 'mic' });
    } else if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
      ev.preventDefault();
      if (!busy && !input.readOnly) submit();
    } else if (ev.key === 'Escape' && document.body.dataset.mic === 'recording') {
      ev.preventDefault();
      vscode.postMessage({ type: 'mic' });
    } else if (ev.key === 'Escape' && busy) {
      ev.preventDefault();
      vscode.postMessage({ type: 'stop' });
    }
  });

  document.addEventListener('keydown', (ev) => {
    if (!/^[1-9]$/.test(ev.key) || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (ev.target instanceof Element && ev.target.classList.contains('edit-reason')) return;
    if (ev.target === input && input.value) return;
    const cards = messages.querySelectorAll('.edit-card.pending');
    const card = cards[cards.length - 1];
    const b = card && card.querySelector(`.choice[data-key="${ev.key}"]`);
    if (b instanceof HTMLElement) {
      ev.preventDefault();
      b.click();
    }
  });

  messages.addEventListener('click', (ev) => {
    const a = ev.target instanceof Element ? ev.target.closest('a[data-link]') : null;
    if (a instanceof HTMLElement) {
      ev.preventDefault();
      vscode.postMessage({ type: 'link', url: a.dataset.link });
    }
  });

  window.addEventListener('message', (/** @type {MessageEvent<HostMessage>} */ ev) => {
    const m = ev.data;
    switch (m.type) {
      case 'status':
        onStatus(m);
        break;
      case 'context':
        onContext(m);
        break;
      case 'sent':
        addUser(m.text, m.context, m.images, m.contextFile, m.contextLine);
        pending = [];
        drawAttachments();
        addAnswer();
        input.value = '';
        autosize();
        setBusy(true);
        break;
      case 'event':
        onEvent(m.event);
        break;
      case 'cleared':
        if (busy) finish();
        messages.textContent = '';
        runs.clear();
        onUsage(0);
        if (m.reason === 'restart') notice('The model restarted with the new settings: a new conversation.');
        pending = [];
        drawAttachments();
        showEmpty();
        input.focus();
        break;
      case 'editState':
        onEditState(m);
        break;
      case 'runOutput': {
        const r = runs.get(m.id);
        if (!r) break;
        const stick = nearBottom();
        r.out += m.text;
        r.pre.textContent = r.out;
        r.pre.hidden = false;
        if (stick) scrollDown(true);
        break;
      }
      case 'runDone': {
        const r = runs.get(m.id);
        if (!r) break;
        r.running = false;
        if (m.timedOut) r.status = 'Stopped after 60 s.';
        else if (m.stopped) r.status = 'Stopped.';
        else if (m.code === 0) r.status = 'Done.';
        else if (m.code !== null) r.status = `Exit code ${m.code}.`;
        else r.status = m.signal ? `Ended by ${m.signal}.` : 'Could not run.';
        drawRun(r.block, r);
        break;
      }
      case 'focus':
        input.focus();
        break;
      case 'micLive':
        // what is said so far, after what was written before the microphone started
        if (voiceBase !== null) {
          input.value = voiceBase + m.text;
          autosize();
          updateSend();
          input.scrollTop = input.scrollHeight;
        }
        break;
      case 'mic': {
        if (m.state === 'recording' && voiceBase === null) {
          const before = input.value.replace(/\s+$/, '');
          voiceBase = before ? before + ' ' : '';
        }
        document.body.dataset.mic = m.state;
        mic.title = m.state === 'recording' ? 'Stop and write the text' : m.state === 'transcribing' ? 'Writing the text…' : 'Speak (the text is written on this machine)';
        mic.disabled = m.state === 'transcribing';
        input.placeholder =
          m.state === 'recording' ? 'Listening… the text comes as you speak; click ■ (or press Esc) when you are done' : m.state === 'transcribing' ? 'Writing what you said…' : placeholder;
        // while it records, the input shows what is said (and is not typed in)
        input.readOnly = m.state !== 'idle';
        if (m.state === 'idle' && voiceBase !== null) {
          // the last text replaces the one written while speaking
          input.value = (voiceBase + (m.text || '')).replace(/\s+$/, '');
          voiceBase = null;
          autosize();
          updateSend();
          input.focus();
          if (m.text && (m.autoSend || sendAfterVoice) && !busy && state === 'ready') submit();
        }
        if (m.state === 'idle') sendAfterVoice = false;
        break;
      }
      case 'restore':
        restore(m.turns || []);
        break;
      case 'setupStep':
        // the set-up's step, in the status line while it runs
        if (m.title) statusText.textContent = `Setting up Hermes: ${m.title}…`;
        else if (readyText && state === 'ready') statusText.textContent = readyText;
        else if (state === 'nomodel') statusText.textContent = 'No model';
        break;
      case 'droppedImages':
        onDroppedImages(m);
        break;
      case 'inputHistory':
        inputs = Array.isArray(m.items) ? m.items : [];
        at = inputs.length;
        break;
      case 'prefill':
        input.value = m.text;
        autosize();
        input.focus();
        break;
      default:
        passOver(m);
    }
  });

  showEmpty();
  autosize();
  vscode.postMessage({ type: 'ready' });
  input.focus();
})();
