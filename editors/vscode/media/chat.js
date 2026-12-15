// The chat panel's page: messages, the answer as it is written, the input, and the
// model's state. It talks with chat.js in the extension through postMessage.

(function () {
  'use strict';

  const vscode = acquireVsCodeApi();
  const md = window.SuraesMarkdown;
  const $ = (id) => document.getElementById(id);
  const messages = $('messages');
  const empty = $('empty');
  const emptyText = $('empty-text');
  const emptyActions = $('empty-actions');
  const input = $('input');
  const form = $('composer');
  const send = $('send');
  const statusText = $('status-text');
  const contextBox = $('context');
  const statusButton = $('status');
  const mic = $('mic');

  let state = 'idle';
  let busy = false;
  /** The answer being written. */
  let current = null;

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
    send.disabled = !busy && (state !== 'ready' || !input.value.trim());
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
    document.body.dataset.state = state;
    const model = s.model || 'the model';
    const device = s.device && !String(s.device).startsWith('cpu') ? 'GPU' : 'CPU';
    emptyActions.textContent = '';
    switch (state) {
      case 'nomodel':
        statusText.textContent = 'No model';
        emptyText.textContent =
          (s.message ? s.message + '. ' : '') +
          'Choose a model (a GGUF file) to start. It runs on your own machine.';
        emptyActions.append(button('Choose a model…', () => vscode.postMessage({ type: 'chooseModel' })));
        emptyActions.append(button('Settings', () => vscode.postMessage({ type: 'settings' }), true));
        break;
      case 'loading':
        statusText.textContent = `Loading ${model}…`;
        emptyText.textContent = 'A model on your own machine. Nothing you write leaves it.';
        break;
      case 'reading':
        statusText.textContent = 'Reading the suraes reference (once for this model)…';
        break;
      case 'ready':
        statusText.textContent = s.agent ? `Agent · ${model} · ${device}` : `${model} · ${device}`;
        emptyText.textContent = s.agent
          ? 'Ask for a change in this project. The agent reads and searches the files, proposes changes (each one waits for your Accept), and runs Gradle to check them.'
          : 'Ask about suraes, your code, or anything else. The current file goes with your message; click × on it below to leave it out.';
        break;
      case 'error':
        statusText.textContent = 'The model stopped';
        emptyText.textContent = s.message || 'The model could not start.';
        emptyActions.append(button('Try again', () => vscode.postMessage({ type: 'retry' })));
        emptyActions.append(button('Settings', () => vscode.postMessage({ type: 'settings' }), true));
        if (messages.childElementCount > 0) {
          notice(s.message || 'The model stopped.', true).append(button('Try again', () => vscode.postMessage({ type: 'retry' })));
        }
        if (busy) finish(null);
        break;
      default:
        statusText.textContent = 'Starting…';
    }
    updateSend();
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

  function onContext(c) {
    contextBox.textContent = '';
    if (!c.label) {
      contextBox.hidden = true;
      return;
    }
    contextBox.hidden = false;
    const chip = el('span', 'chip', FILE_ICON);
    chip.append(document.createTextNode(c.label));
    chip.title = 'Goes with your message: the selection, or the whole file';
    const remove = el('button', 'remove', '<svg viewBox="0 0 16 16"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg>');
    remove.type = 'button';
    remove.title = 'Leave it out';
    remove.setAttribute('aria-label', `Leave ${c.label} out`);
    remove.addEventListener('click', () => vscode.postMessage({ type: 'removeContext' }));
    chip.append(remove);
    contextBox.append(chip);
  }

  // ---------- messages ----------

  function addUser(text, context) {
    const m = el('div', 'msg user');
    if (context) {
      const chip = el('span', 'chip', FILE_ICON);
      chip.append(document.createTextNode(context));
      m.append(chip);
    }
    const b = el('div', 'bubble');
    b.textContent = text;
    m.append(b);
    messages.append(m);
  }

  function addAnswer() {
    const m = el('div', 'msg assistant writing');
    const waiting = el('div', 'waiting');
    m.append(waiting);
    messages.append(m);
    current = { el: m, waiting, text: '', thinking: '', details: null, md: null, codes: [], started: performance.now(), thoughtFor: 0, frame: 0 };
    showEmpty();
    scrollDown(true);
  }

  function renderCurrent() {
    const c = current;
    if (!c) return;
    c.frame = 0;
    const stick = nearBottom();
    if (c.thinking) {
      if (!c.details) {
        c.details = el('details', 'thinking');
        c.details.append(el('summary', '', 'Thinking…'));
        c.details.append(el('div', 'think-text'));
        c.el.insertBefore(c.details, c.el.firstChild);
      }
      c.details.querySelector('.think-text').textContent = c.thinking.trim();
    }
    if (c.text) {
      if (c.waiting) {
        c.waiting.remove();
        c.waiting = null;
      }
      if (!c.md) {
        c.md = el('div', 'md');
        c.el.append(c.md);
        if (c.details && !c.thoughtFor) {
          c.thoughtFor = (performance.now() - c.started) / 1000;
          c.details.querySelector('summary').textContent = `Thought for ${Math.max(1, Math.round(c.thoughtFor))} s`;
        }
      }
      c.codes = [];
      c.md.innerHTML = md.render(c.text, c.codes);
      addCodeButtons(c.md, c.codes);
    }
    if (stick) scrollDown(true);
  }

  function schedule() {
    if (current && !current.frame) current.frame = requestAnimationFrame(renderCurrent);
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

  /** Ends the answer being written: `e` is its `done` event (nil after an error). */
  function finish(e, error) {
    const c = current;
    setBusy(false);
    if (!c) return;
    if (c.frame) cancelAnimationFrame(c.frame);
    // the last pieces, then no more
    renderCurrent();
    current = null;
    c.el.classList.remove('writing');
    if (c.waiting) {
      c.waiting.remove();
      if (!c.text && !error) c.el.append(el('div', 'meta', e && e.stopped ? 'Stopped before the answer started.' : '(no answer)'));
    }
    if (c.details && !c.thoughtFor) c.details.querySelector('summary').textContent = 'Thinking (stopped)';
    if (error) {
      const n = el('div', 'notice error');
      n.textContent = error;
      c.el.append(n);
    } else if (e && e.tokens === undefined) {
      // the agent: the time of the whole request, and how full its context is
      const parts = [`${e.seconds.toFixed(1)} s`];
      if (e.used) parts.push(`${Math.round(e.used / 1000)}k tokens of context used`);
      if (e.stopped) parts.push('stopped');
      c.el.append(el('div', 'meta', parts.join(' · ')));
    } else if (e) {
      const rate = e.seconds > 0 ? Math.round(e.tokens / e.seconds) : 0;
      const parts = [`${e.tokens} tokens`, `${e.seconds.toFixed(1)} s`];
      if (rate) parts.push(`${rate} tokens/s`);
      if (e.stopped) parts.push('stopped');
      c.el.append(el('div', 'meta', parts.join(' · ')));
    }
    scrollDown(false);
  }

  function onEvent(e) {
    switch (e.type) {
      case 'piece':
        if (current) {
          current.text += e.text;
          schedule();
        }
        break;
      case 'thinking':
        if (current) {
          current.thinking += e.text;
          schedule();
        }
        break;
      case 'tool':
        onTool(e);
        break;
      case 'result':
        onResult(e);
        break;
      case 'edit':
        onEdit(e);
        break;
      case 'done':
        finish(e);
        break;
      case 'error':
        if (busy) finish(null, e.message);
        else if (state === 'ready') notice(e.message, true);
        break;
      case 'reset':
        if (e.reason === 'full') notice('The conversation filled the model\'s context: a new one started.');
        break;
    }
  }

  // ---------- the agent's steps ----------

  /** What a tool call does, in a few words: the tool and its main argument. */
  function describeCall(name, args) {
    let a = {};
    try {
      a = JSON.parse(args);
    } catch {
      // (shown as the tool's name only)
    }
    switch (name) {
      case 'listFiles':
        return ['List files', [a.folder, a.contains && `“${a.contains}”`].filter(Boolean).join(' ') || 'the project'];
      case 'readFile':
        return ['Read', a.path + (a.fromLine > 1 ? `:${a.fromLine}` : '')];
      case 'search':
        return ['Search', `“${a.text}”` + (a.folder ? ` in ${a.folder}` : '')];
      case 'editFile':
        return ['Edit', a.path];
      case 'writeFile':
        return ['Write', a.path];
      case 'gradle':
        return ['Gradle', a.tasks];
      default:
        return [name, ''];
    }
  }

  /** Ends the text written so far: what comes after a step goes below it. */
  function breakText() {
    if (!current) return;
    if (current.frame) cancelAnimationFrame(current.frame);
    renderCurrent();
    if (current.waiting) {
      current.waiting.remove();
      current.waiting = null;
    }
    current.md = null;
    current.text = '';
  }

  function onTool(e) {
    if (!current) return;
    breakText();
    const [verb, what] = describeCall(e.name, e.args);
    const step = el('details', 'step running');
    const summary = el('summary');
    summary.append(el('span', 'step-verb', verb));
    const target = el('span', 'step-target');
    target.textContent = what || '';
    summary.append(target);
    step.append(summary);
    step.append(el('pre', 'step-result'));
    step.dataset.tool = e.name;
    current.el.append(step);
    current.step = step;
    if (e.name === 'readFile') {
      try {
        const p = JSON.parse(e.args).path;
        target.classList.add('link');
        target.addEventListener('click', (ev) => {
          ev.preventDefault();
          vscode.postMessage({ type: 'openFile', path: p });
        });
      } catch {
        // (no link)
      }
    }
    scrollDown(false);
  }

  function onResult(e) {
    const step = current && current.step;
    if (!step) return;
    step.classList.remove('running');
    const text = e.text || '';
    step.querySelector('.step-result').textContent = text;
    const failed = /^(BUILD FAILED|cannot |`old` |the path must|the programmer rejected)/.test(text);
    if (failed) step.classList.add('failed');
    if (e.name === 'gradle') {
      const verb = step.querySelector('.step-verb');
      verb.textContent = text.startsWith('BUILD SUCCESSFUL') ? 'Gradle ✓' : 'Gradle ✗';
    }
    current.step = null;
    // the answer goes on below
    current.waiting = el('div', 'waiting');
    current.el.append(current.waiting);
    scrollDown(false);
  }

  /** Lines of a change as a small diff: the old ones, then the new ones. */
  function diffLines(oldText, newText) {
    const box = el('div', 'diff');
    const add = (cls, line) => {
      const d = el('div', cls);
      d.textContent = line;
      box.append(d);
    };
    const a = oldText ? oldText.split('\n') : [];
    const b = newText.split('\n');
    // lines the same at the start and the end are shown once
    let s = 0;
    while (s < a.length && s < b.length && a[s] === b[s]) s++;
    let ea = a.length;
    let eb = b.length;
    while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) {
      ea--;
      eb--;
    }
    const ctx = (lines) => lines.slice(-2).forEach((l) => add('ctx', '  ' + l));
    ctx(a.slice(0, s));
    a.slice(s, ea).slice(0, 60).forEach((l) => add('del', '- ' + l));
    b.slice(s, eb).slice(0, 80).forEach((l) => add('ins', '+ ' + l));
    if (eb - s > 80 || ea - s > 60) add('ctx', '  …');
    a.slice(ea, ea + 2).forEach((l) => add('ctx', '  ' + l));
    return box;
  }

  function onEdit(e) {
    if (!current) return;
    const card = el('div', 'edit-card');
    card.dataset.id = e.id;
    const head = el('div', 'edit-head');
    const title = el('span', 'edit-path');
    title.textContent = (e.whole && !e.old ? 'New file ' : '') + e.path;
    head.append(title);
    const diffButton = el('button', 'link-button');
    diffButton.type = 'button';
    diffButton.textContent = 'Open diff';
    diffButton.addEventListener('click', () => vscode.postMessage({ type: 'showDiff', id: e.id }));
    head.append(diffButton);
    card.append(head);
    card.append(diffLines(e.old, e.new));
    const actions = el('div', 'edit-actions');
    const reason = el('input', 'edit-reason');
    reason.placeholder = 'Why not? (optional, for Reject)';
    actions.append(button('Accept', () => vscode.postMessage({ type: 'approve', id: e.id })));
    actions.append(button('Reject', () => vscode.postMessage({ type: 'reject', id: e.id, reason: reason.value.trim() }), true));
    actions.append(reason);
    card.append(actions);
    current.el.append(card);
    scrollDown(true);
  }

  function onEditState(m) {
    const card = messages.querySelector(`.edit-card[data-id="${m.id}"]`);
    if (!card) return;
    card.classList.add(m.state);
    const actions = card.querySelector('.edit-actions');
    actions.textContent = m.state === 'accepted' ? 'Accepted: written to the file.' : 'Rejected.';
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
    if (!text || state !== 'ready') return;
    vscode.postMessage({ type: 'send', text });
  }

  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    submit();
  });

  input.addEventListener('input', autosize);
  mic.addEventListener('click', () => vscode.postMessage({ type: 'mic' }));
  input.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
      ev.preventDefault();
      if (!busy) submit();
    } else if (ev.key === 'Escape' && busy) {
      ev.preventDefault();
      vscode.postMessage({ type: 'stop' });
    }
  });

  messages.addEventListener('click', (ev) => {
    const a = ev.target.closest('a[data-link]');
    if (a) {
      ev.preventDefault();
      vscode.postMessage({ type: 'link', url: a.dataset.link });
    }
  });

  window.addEventListener('message', (ev) => {
    const m = ev.data;
    switch (m.type) {
      case 'status':
        onStatus(m);
        break;
      case 'context':
        onContext(m);
        break;
      case 'sent':
        addUser(m.text, m.context);
        addAnswer();
        input.value = '';
        autosize();
        setBusy(true);
        break;
      case 'event':
        onEvent(m.event);
        break;
      case 'cleared':
        if (busy) finish(null);
        messages.textContent = '';
        runs.clear();
        if (m.reason === 'restart') notice('The model restarted with the new settings: a new conversation.');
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
      case 'mic': {
        document.body.dataset.mic = m.state;
        mic.title = m.state === 'recording' ? 'Stop and write the text' : m.state === 'transcribing' ? 'Writing the text…' : 'Speak (the text is written on this machine)';
        mic.disabled = m.state === 'transcribing';
        if (m.text) {
          input.value = input.value.trim() ? `${input.value.replace(/\s+$/, '')} ${m.text}` : m.text;
          autosize();
          updateSend();
          input.focus();
        }
        break;
      }
      case 'prefill':
        input.value = m.text;
        autosize();
        input.focus();
        break;
    }
  });

  showEmpty();
  autosize();
  vscode.postMessage({ type: 'ready' });
  input.focus();
})();
