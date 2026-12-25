// The page's dialog: the model (the router, and the model of the last answer). Plain DOM.
// The history of conversations is in the sidebar (sidebar.ts).

import type {RouterModel} from './chat-agent.ts';
import {AGENT} from './web-host.ts';
import type {UsedModel} from './web-host.ts';

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls = '',
  text = '',
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

function button(
  label: string,
  onClick: () => void,
  primary = false,
): HTMLButtonElement {
  const b = el('button', primary ? 'primary' : '', label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

/** A dialog with a title, its body, and a Close button. */
function dialog(title: string): {d: HTMLDialogElement; body: HTMLElement} {
  const d = el('dialog', 'sx-dialog');
  const head = el('div', 'sx-dialog-head');
  const close = button('', () => d.close());
  close.className = 'sx-dialog-close';
  close.title = 'Close';
  close.setAttribute('aria-label', 'Close');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('aria-hidden', 'true');
  const x = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  x.setAttribute('d', 'M4 4l8 8M12 4l-8 8');
  svg.append(x);
  close.append(svg);
  head.append(el('h2', '', title), close);
  const body = el('div', 'sx-dialog-body');
  d.append(head, body);
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  return {d, body};
}

/** The playground with a program of an answer, over the chat; returns what closes it. */
export function showPlayground(url: string, closed: () => void): () => void {
  const {d, body} = dialog('Preview');
  d.classList.add('sx-screen');
  const frame = el('iframe');
  frame.title = 'The program in the playground';
  frame.src = url;
  body.append(frame);
  d.addEventListener('close', closed);
  d.showModal();
  return () => d.close();
}

export interface SettingsState {
  readonly models: readonly RouterModel[];
  readonly model: string;
  /** The models that answered in this browser, the latest first. */
  readonly used: readonly UsedModel[];
}

export interface SettingsActions {
  chooseModel(id: string): void;
}

/** How long ago `iso` was, in words: "just now", "5 min ago", "3 h ago", "2 d ago". */
export function ago(iso: string, now = Date.now()): string {
  const s = Math.max(0, (now - Date.parse(iso)) / 1000);
  if (Number.isNaN(s)) return '';
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

/** A choice of one, for what the page has one of now (the agent). */
function only(label: string, value: string): HTMLElement {
  const field = el('label', 'sx-field');
  field.append(el('span', '', label));
  const select = el('select');
  select.append(el('option', '', value));
  field.append(select);
  return field;
}

/** The agent, the router the server offers, and the models that answered. */
export function showSettings(s: SettingsState, a: SettingsActions): void {
  const {d, body} = dialog('Model');
  const models = el('section');
  models.append(only('Agent', AGENT));
  if (s.models.length > 0) {
    const label = el('label', 'sx-field');
    label.append(el('span', '', 'Router'));
    const select = el('select');
    // the names the server gives (its router: "9router")
    for (const m of s.models) {
      const o = el('option', '', m.name + (m.images ? ' · reads images' : ''));
      o.value = m.id;
      o.selected = m.id === s.model;
      select.append(o);
    }
    // what the chosen one does, as the server says it
    const about = el('p', 'sx-note sx-router-about');
    const describe = () => {
      const m = s.models.find(x => x.id === select.value);
      about.textContent = m?.description ?? '';
      about.hidden = !about.textContent;
    };
    describe();
    select.addEventListener('change', () => {
      describe();
      a.chooseModel(select.value);
    });
    label.append(select);
    models.append(label, about);
  } else {
    models.append(el('p', '', 'The chat server is not reachable now.'));
  }
  const used = el('div', 'sx-field');
  used.append(el('span', '', 'Models used'));
  if (s.used.length === 0) {
    used.append(el('p', 'sx-note', 'None yet: send a message.'));
  } else {
    const list = el('ol', 'sx-used');
    s.used.forEach((u, i) => {
      const li = el('li', i === 0 ? 'latest' : '');
      li.append(el('span', 'sx-model-name', u.model));
      if (i === 0) li.append(el('span', 'sx-used-tag', 'latest'));
      else if (u.at) li.append(el('span', 'sx-used-when', ago(u.at)));
      list.append(li);
    });
    used.append(list);
  }
  models.append(used);
  models.append(
    el(
      'p',
      'sx-note',
      'Free models, with a daily limit of messages for each visitor; conversations stay in this browser.',
    ),
  );
  body.append(models);
  d.showModal();
}
