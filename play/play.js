// The playground page: an editor, a Run button, and an output pane. The
// program is compiled and run by worker.mjs; the page only shows the results.

import { encodeSource, decodeSource } from './playground.mjs';

const DEFAULT_SOURCE = `fun main() {
    let names = ["Ada", "Grace", "Linus"]
    for name in names {
        print("Hello, {name}!")
    }
}
`;

const source = document.getElementById('source');
const output = document.getElementById('output');
const runButton = document.getElementById('run');
const stopButton = document.getElementById('stop');
const shareButton = document.getElementById('share');
const examples = document.getElementById('examples');
const status = document.getElementById('status');

let worker = null;
let running = false;

function append(text, cls) {
  const last = output.lastChild;
  if (last && last.className === cls) {
    last.textContent += text;
  } else {
    const span = document.createElement('span');
    span.className = cls;
    span.textContent = text;
    output.appendChild(span);
  }
  output.scrollTop = output.scrollHeight;
}

function setRunning(on) {
  running = on;
  runButton.disabled = on;
  stopButton.disabled = !on;
}

function seconds(ms) {
  return `${(ms / 1000).toFixed(2)} s`;
}

function startWorker() {
  worker = new Worker(new URL('worker.mjs', import.meta.url), { type: 'module' });
  worker.onmessage = (e) => {
    const m = e.data;
    if (m.type === 'status') {
      status.textContent = m.text;
    } else if (m.type === 'stdout' || m.type === 'stderr') {
      append(m.text, m.type);
    } else if (m.type === 'done') {
      setRunning(false);
      if (m.runMs === null) {
        status.textContent = `Compilation failed (${seconds(m.compileMs)}).`;
      } else {
        status.textContent = `Compiled in ${seconds(m.compileMs)}, ran in ${seconds(m.runMs)}.`;
        if (m.code !== 0) append(`\nexit code ${m.code}\n`, 'info');
      }
    } else if (m.type === 'error') {
      setRunning(false);
      append(`\n${m.text}\n`, 'stderr');
      status.textContent = 'The program stopped with an error.';
    }
  };
  worker.onerror = (e) => {
    setRunning(false);
    status.textContent = `The worker failed: ${e.message}`;
  };
}

function runProgram() {
  if (running) return;
  if (!worker) startWorker();
  output.textContent = '';
  setRunning(true);
  worker.postMessage({ source: source.value });
}

function stopProgram() {
  if (!running) return;
  worker.terminate();
  worker = null;
  setRunning(false);
  append('\nstopped\n', 'info');
  status.textContent = 'Stopped.';
}

function share() {
  const url = `${location.pathname}#code=${encodeSource(source.value)}`;
  history.replaceState(null, '', url);
  navigator.clipboard?.writeText(location.href).then(
    () => { status.textContent = 'The link is in the address bar and the clipboard.'; },
    () => { status.textContent = 'The link is in the address bar.'; },
  );
}

function loadFromHash() {
  const m = /^#code=(.*)$/.exec(location.hash);
  const code = m ? decodeSource(m[1]) : null;
  if (code !== null) source.value = code;
  return code !== null;
}

async function loadExamples() {
  try {
    const list = await (await fetch('examples.json')).json();
    for (const ex of list) {
      const opt = document.createElement('option');
      opt.value = ex.file;
      opt.textContent = ex.title;
      examples.appendChild(opt);
    }
  } catch {
    examples.disabled = true;
  }
}

examples.addEventListener('change', async () => {
  if (!examples.value) return;
  const res = await fetch(`examples/${examples.value}`);
  if (res.ok) {
    source.value = await res.text();
    history.replaceState(null, '', location.pathname);
    output.textContent = '';
  }
});

source.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    runProgram();
  } else if (e.key === 'Tab' && !e.shiftKey) {
    e.preventDefault();
    source.setRangeText('    ', source.selectionStart, source.selectionEnd, 'end');
  }
});

runButton.addEventListener('click', runProgram);
stopButton.addEventListener('click', stopProgram);
shareButton.addEventListener('click', share);
window.addEventListener('hashchange', loadFromHash);

if (!loadFromHash()) source.value = DEFAULT_SOURCE;
loadExamples();
