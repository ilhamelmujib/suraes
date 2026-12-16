// The page's two dialogs: the settings (the OpenRouter key and the model) and the
// history of conversations. Plain DOM, in <dialog> elements.

import type {SessionSummary} from '../../chat-core/src/index.ts';
import type {RouterModel} from './openrouter-agent.ts';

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
  head.append(
    el('h2', '', title),
    button('Close', () => d.close()),
  );
  const body = el('div', 'sx-dialog-body');
  d.append(head, body);
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  return {d, body};
}

export interface SettingsState {
  /** The key's last characters, when there is one. */
  readonly keyEnd: string;
  readonly models: readonly RouterModel[];
  readonly model: string;
}

export interface SettingsActions {
  signIn(): void;
  saveKey(key: string): void;
  forgetKey(): void;
  chooseModel(id: string): void;
}

/** The key and the model. */
export function showSettings(s: SettingsState, a: SettingsActions): void {
  const {d, body} = dialog('Settings');
  const key = el('section');
  key.append(el('h3', '', 'OpenRouter key'));
  if (s.keyEnd) {
    key.append(
      el(
        'p',
        '',
        `Signed in: a key ending in …${s.keyEnd}, kept in this browser.`,
      ),
      button('Forget the key', () => {
        a.forgetKey();
        d.close();
      }),
    );
  } else {
    key.append(
      el(
        'p',
        '',
        'Sign in with OpenRouter: it makes a key for this page, which stays in this browser and expires in 30 days. Its free models need no payment.',
      ),
      button('Sign in with OpenRouter', a.signIn, true),
    );
    const form = el('form', 'sx-key-form');
    const input = el('input');
    input.type = 'password';
    input.placeholder = 'or paste a key (sk-or-…)';
    input.autocomplete = 'off';
    form.append(
      input,
      button('Save', () => form.requestSubmit()),
    );
    form.addEventListener('submit', ev => {
      ev.preventDefault();
      if (!input.value.trim()) return;
      a.saveKey(input.value.trim());
      d.close();
    });
    key.append(form);
  }
  body.append(key);
  if (s.models.length > 0) {
    const models = el('section');
    models.append(el('h3', '', 'Model'));
    const select = el('select');
    for (const m of s.models) {
      const o = el('option', '', m.name + (m.images ? ' · reads images' : ''));
      o.value = m.id;
      o.selected = m.id === s.model;
      select.append(o);
    }
    select.addEventListener('change', () => a.chooseModel(select.value));
    models.append(
      select,
      el(
        'p',
        'sx-note',
        'Free models allow about 20 messages a minute and 50 a day (1,000 after buying 10 credits on OpenRouter). Your messages go to OpenRouter and the model’s provider.',
      ),
    );
    body.append(models);
  }
  d.showModal();
}

export interface HistoryActions {
  open(id: string): void;
  delete(id: string): Promise<void>;
  list(): Promise<SessionSummary[]>;
}

/** The conversations kept in this browser. */
export function showHistory(current: string, a: HistoryActions): void {
  const {d, body} = dialog('History');
  const fill = async () => {
    const rows = await a.list();
    body.textContent = '';
    if (rows.length === 0) {
      body.append(el('p', 'sx-note', 'No conversations yet.'));
      return;
    }
    const list = el('ul', 'sx-history');
    for (const r of rows) {
      const li = el('li', r.id === current ? 'current' : '');
      const open = button(r.title || '(untitled)', () => {
        a.open(r.id);
        d.close();
      });
      open.className = 'sx-history-open';
      const when = new Date(r.updated).toLocaleString();
      open.title = `${when} · ${r.turns} message${r.turns === 1 ? '' : 's'}`;
      const del = button('Delete', () => void a.delete(r.id).then(fill));
      del.className = 'sx-history-delete';
      li.append(open, del);
      list.append(li);
    }
    body.append(list);
  };
  void fill();
  d.showModal();
}
