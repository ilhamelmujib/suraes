// The playground page: an editor, a Run button, and the program's output or screen. The
// program is compiled and run by worker.mjs. A program that imports `pkg.ui` has a screen:
// its trees go to the stage (play/stage/, an app made with the real toolkit, in a frame of
// the chosen device's size), and what is tapped and typed there comes back to it.

import { canWait, encodeSource, decodeSource, usesUi } from './playground.mjs';

// the chat shows a program of an answer here, in a frame of its page
if (window.top !== window) document.documentElement.classList.add('in-chat');

const $ = (id) => document.getElementById(id);
const page = $('pg'), source = $('source'), paint = $('paint'), lines = $('lines'), output = $('output');
const runButton = $('run'), status = $('status'), live = $('live'), menu = $('menu'), examples = $('examples');
const out = $('out'), device = $('device'), screen = $('screen'), consoleBox = $('console');
screen.classList.toggle('none', !canWait);

const DEVICES = { phone: [390, 844], tablet: [1024, 768], desktop: [1280, 800] };
let kind = 'phone', turned = false, dark = true;
let worker = null, busy = false, again = false, badLine = 0;
let frame = null, ready = false, lastTree = null;

// ---------- the editor ----------

const KEYWORDS = new Set('fun let var if else when for in while loop return struct class enum protocol extension import public internal private static const mutating take inout unsafe scope spawn par arena select break continue self true false nil typealias defer is as'.split(' '));
const TOKEN = /(\/\/[^\n]*)|("""[\s\S]*?(?:"""|$)|"(?:\\.|[^"\\\n])*"?)|(@\w+)|(\b\d[\d_]*(?:\.\d+)?\b)|((?<![\w)\]])\.[a-z]\w*)|([A-Za-z_]\w*)|([^\sA-Za-z_"\d/@.]+|[\s\S])/gm;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function color(text) {
  let html = '';
  for (const m of text.matchAll(TOKEN)) {
    const [t, comment, string, mark, number, word, name] = m;
    const cls = comment ? 'c' : string ? 's' : mark ? 't' : number ? 'n' : word ? 'w' : name ? (KEYWORDS.has(name) ? 'k' : /^[A-Z]/.test(name) ? 't' : text[m.index + name.length] === '(' ? 'f' : '') : '';
    // a token over several lines (a long text) is closed and opened again at each end
    html += cls ? esc(t).split('\n').map((l) => `<span class="${cls}">${l}</span>`).join('\n') : esc(t);
  }
  return html;
}

function repaint() {
  const rows = color(source.value).split('\n');
  if (badLine && rows[badLine - 1] !== undefined) rows[badLine - 1] = `<span class="bad-line">${rows[badLine - 1] || ' '}</span>`;
  paint.innerHTML = `${rows.join('\n')}\n`;
  if (lines.childElementCount !== rows.length || lines.dataset.bad !== String(badLine)) {
    lines.innerHTML = rows.map((_, i) => `<div${i + 1 === badLine ? ' class="bad"' : ''}>${i + 1}</div>`).join('');
    lines.dataset.bad = badLine;
  }
}

/** Replaces the selection as typing does, so that undo works. */
function type(text) {
  if (!document.execCommand('insertText', false, text)) {
    source.setRangeText(text, source.selectionStart, source.selectionEnd, 'end');
    source.dispatchEvent(new Event('input'));
  }
}

let pause = 0;
source.addEventListener('input', () => {
  badLine = 0;
  repaint();
  examples.querySelector('span').textContent = 'Your code';
  clearTimeout(pause);
  if (live.checked && usesUi(source.value)) pause = setTimeout(run, 700);
});
source.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    run();
  } else if (e.key === 'Enter' && !e.isComposing) {
    // the next line starts where this one does, one step in after an opening bracket
    const before = source.value.slice(0, source.selectionStart);
    const line = before.slice(before.lastIndexOf('\n') + 1);
    const pad = /^ */.exec(line)[0];
    const opens = /[{[(]\s*$/.test(line) || /(->)\s*$/.test(line);
    const closes = /^[}\])]/.test(source.value.slice(source.selectionEnd));
    e.preventDefault();
    type(`\n${pad}${opens ? '    ' : ''}`);
    if (opens && closes) {
      const at = source.selectionStart;
      type(`\n${pad}`);
      source.setSelectionRange(at, at);
    }
  } else if (e.key === 'Tab') {
    e.preventDefault();
    if (!e.shiftKey) return type('    ');
    const start = source.value.lastIndexOf('\n', source.selectionStart - 1) + 1;
    const gap = /^ {1,4}/.exec(source.value.slice(start));
    if (gap) {
      const at = source.selectionStart - gap[0].length;
      source.setSelectionRange(start, start + gap[0].length);
      type('');
      source.setSelectionRange(Math.max(start, at), Math.max(start, at));
    }
  } else if (e.key === 'Escape') {
    source.blur();
  }
});

// ---------- running ----------

function say(text, bad = false) {
  status.textContent = text;
  status.classList.toggle('bad', bad);
}

function append(text, cls) {
  const last = output.lastChild;
  if (last && last.className === cls) last.textContent += text;
  else {
    const span = document.createElement('span');
    span.className = cls;
    span.textContent = text;
    output.appendChild(span);
  }
  consoleBox.classList.remove('empty');
  output.scrollTop = output.scrollHeight;
  if (cls === 'stderr' && !badLine) {
    const m = /--> main\.sur:(\d+):/.exec(output.textContent);
    if (m) { badLine = Number(m[1]); repaint(); }
  }
}

function clear() {
  output.textContent = '';
  consoleBox.classList.add('empty');
}

const seconds = (ms) => `${(ms / 1000).toFixed(ms < 10000 ? 1 : 0)} s`;

function setBusy(on) {
  busy = on;
  runButton.classList.toggle('busy', on);
  runButton.querySelector('span').textContent = on ? 'Stop' : 'Run';
}

const size = () => { const [w, h] = DEVICES[kind]; return turned ? [h, w] : [w, h]; };
const screenNow = () => `${size().join(' ')} ${dark ? 1 : 0}`;

function startWorker() {
  worker = new Worker(new URL('worker.mjs', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data: m }) => {
    if (m.type === 'status') say(m.text);
    else if (m.type === 'stdout' || m.type === 'stderr') append(m.text, m.type);
    else if (m.type === 'compiled') {
      say(`Compiled in ${seconds(m.compileMs)}`);
      if (out.dataset.kind === 'ui') { clear(); finish(); }
    } else if (m.type === 'frame') {
      lastTree = m.json;
      frame?.contentWindow.postMessage({ tree: m.json }, location.origin);
      if (ready) screen.classList.add('on');
      screen.classList.remove('stale');
    } else if (m.type === 'done') {
      if (m.runMs === null) {
        say(`Does not compile (${seconds(m.compileMs)})`, true);
        screen.classList.add('stale');
      } else if (m.screen) {
        say('The program ended', m.code !== 0);
        screen.classList.add('stale');
      } else {
        say(`Compiled in ${seconds(m.compileMs)}, ran in ${seconds(m.runMs)}`, m.code !== 0);
        if (m.code !== 0) append(`\nexit code ${m.code}\n`, 'info');
      }
      finish();
    } else if (m.type === 'error') {
      append(`${m.text}\n`, 'stderr');
      say('Stopped with an error', true);
      finish();
    }
  };
  worker.onerror = (e) => { say(`The worker failed: ${e.message}`, true); finish(); };
}

function finish() {
  if (!busy) return;
  setBusy(false);
  if (again) { again = false; run(); }
}

function run() {
  clearTimeout(pause);
  if (busy) { again = true; return; }
  if (!worker) startWorker();
  const ui = usesUi(source.value);
  out.dataset.kind = ui ? 'ui' : 'text';
  clear();
  if (!ui) consoleBox.classList.remove('empty');
  badLine = 0;
  repaint();
  if (ui) { openStage(); fit(); }
  setBusy(true);
  worker.postMessage({ source: source.value, screen: screenNow() });
}

function stop() {
  again = false;
  worker?.terminate();
  worker = null;
  setBusy(false);
  say('Stopped');
}

runButton.addEventListener('click', () => {
  if (busy) return stop();
  run();
  if (matchMedia('(max-width: 48rem)').matches) show('out');
});
$('clear').addEventListener('click', clear);

// ---------- the stage ----------

function openStage() {
  if (frame) return;
  frame = document.createElement('iframe');
  frame.title = 'The screen of the program';
  frame.src = 'stage/index.html';
  screen.appendChild(frame);
}

addEventListener('message', (e) => {
  if (e.origin !== location.origin || !frame || e.source !== frame.contentWindow) return;
  if (e.data?.stage === 'ready') {
    ready = true;
    if (lastTree) {
      frame.contentWindow.postMessage({ tree: lastTree }, location.origin);
      screen.classList.add('on');
    }
  } else if (e.data?.stage === 'event') worker?.postMessage({ event: e.data.line });
});

function fit() {
  const [w, h] = size();
  const bar = kind === 'desktop' ? 40 : 0, edge = kind === 'phone' ? 13 : kind === 'tablet' ? 21 : 1;
  const box = $('stage').getBoundingClientRect();
  if (!box.width) return;
  const k = Math.min(1, (box.width - 48) / (w + 2 * edge), (box.height - 40) / (h + bar + 2 * edge));
  device.dataset.device = kind;
  device.style.setProperty('--w', w);
  device.style.setProperty('--h', h);
  device.style.setProperty('--k', k.toFixed(4));
  $('size').textContent = `${w} × ${h}${k < 0.995 ? ` · ${Math.round(k * 100)}%` : ''}`;
}

function resized() {
  fit();
  worker?.postMessage({ event: `- size ${size().join(' ')}` });
}

for (const b of document.querySelectorAll('.pg-devices button')) {
  b.addEventListener('click', () => {
    kind = b.dataset.device;
    turned = false;
    for (const o of document.querySelectorAll('.pg-devices button')) o.setAttribute('aria-pressed', o === b ? 'true' : 'false');
    $('turn').disabled = kind === 'desktop';
    resized();
  });
}
$('turn').addEventListener('click', () => { turned = !turned && kind !== 'desktop'; resized(); });
$('dark').addEventListener('click', (e) => {
  dark = !dark;
  e.currentTarget.setAttribute('aria-pressed', dark ? 'true' : 'false');
  worker?.postMessage({ event: `- dark ${dark ? 1 : 0}` });
});
new ResizeObserver(fit).observe($('stage'));

// ---------- the two sides ----------

function show(view) {
  page.dataset.view = view;
  for (const b of document.querySelectorAll('.pg-views button')) b.setAttribute('aria-pressed', b.dataset.view === view ? 'true' : 'false');
}
for (const b of document.querySelectorAll('.pg-views button')) b.addEventListener('click', () => show(b.dataset.view));

const split = $('split');
const setLeft = (x) => page.style.setProperty('--left', `${Math.max(22, Math.min(78, x))}%`);
split.addEventListener('pointerdown', (e) => {
  split.setPointerCapture(e.pointerId);
  split.classList.add('on');
  if (frame) frame.style.pointerEvents = 'none';
  const move = (m) => setLeft((m.clientX / innerWidth) * 100);
  const end = () => {
    split.classList.remove('on');
    if (frame) frame.style.pointerEvents = '';
    split.removeEventListener('pointermove', move);
  };
  split.addEventListener('pointermove', move);
  split.addEventListener('lostpointercapture', end, { once: true });
});
split.addEventListener('keydown', (e) => {
  const now = parseFloat(getComputedStyle(page).getPropertyValue('--left')) || 50;
  if (e.key === 'ArrowLeft') setLeft(now - 3);
  if (e.key === 'ArrowRight') setLeft(now + 3);
});

// ---------- examples and links ----------

const openMenu = (on) => { menu.hidden = !on; examples.setAttribute('aria-expanded', on ? 'true' : 'false'); };
examples.addEventListener('click', (e) => { e.stopPropagation(); openMenu(menu.hidden); });
addEventListener('click', (e) => { if (!menu.contains(e.target)) openMenu(false); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { openMenu(false); examples.focus(); } });

async function load(ex) {
  const res = await fetch(`examples/${ex.file}`);
  if (!res.ok) return say('The example could not be loaded', true);
  source.value = await res.text();
  badLine = 0;
  repaint();
  examples.querySelector('span').textContent = ex.title;
  for (const b of menu.querySelectorAll('button')) b.classList.toggle('current', b.dataset.file === ex.file);
  history.replaceState(null, '', `#${ex.file.replace(/\.sur$/, '')}`);
  $('editor').scrollTo(0, 0);
  run();
}

$('share').addEventListener('click', () => {
  history.replaceState(null, '', `${location.pathname}#code=${encodeSource(source.value)}`);
  navigator.clipboard?.writeText(location.href).then(() => say('Link copied'), () => say('The link is in the address bar'));
});

/** Opens what the address names: a program, or an example. */
function open(list) {
  const code = /^#code=(.*)$/.exec(location.hash);
  const text = code ? decodeSource(code[1]) : null;
  if (text !== null) {
    source.value = text;
    repaint();
    examples.querySelector('span').textContent = 'Your code';
    if (window.top !== window && usesUi(text)) show('out');
    return run();
  }
  load(list.find((ex) => `#${ex.file.replace(/\.sur$/, '')}` === location.hash) ?? list[0]);
}

const list = await (await fetch('examples.json')).json();
for (const group of ['Screens', 'The language']) {
  const box = document.createElement('div');
  box.innerHTML = `<h3>${group}</h3>`;
  for (const ex of list.filter((x) => x.group === group)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.file = ex.file;
    b.textContent = ex.title;
    if (ex.about) b.append(Object.assign(document.createElement('span'), { textContent: ex.about }));
    b.addEventListener('click', () => { openMenu(false); load(ex); });
    box.append(b);
  }
  menu.append(box);
}
addEventListener('hashchange', () => open(list));
open(list);
