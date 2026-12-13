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
          'Choose a model (a GGUF file) to start: Qwen3-8B Q4_K_M works well on a Mac with 16 GB. It runs on your own machine.';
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
        statusText.textContent = `${model} · ${device}`;
        emptyText.textContent = 'Ask about suraes, your code, or anything else. The current file goes with your message; click × on it below to leave it out.';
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

  function addCodeButtons(root, codes) {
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
        if (m.reason === 'restart') notice('The model restarted with the new settings: a new conversation.');
        showEmpty();
        input.focus();
        break;
      case 'focus':
        input.focus();
        break;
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
