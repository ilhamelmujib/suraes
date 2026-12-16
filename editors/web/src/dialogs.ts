// The page's two dialogs: the settings (the model) and the
// history of conversations. Plain DOM, in <dialog> elements.

import type {SessionSummary} from '../../chat-core/src/index.ts';
import type {RouterModel} from './chat-agent.ts';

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
  readonly models: readonly RouterModel[];
  readonly model: string;
}

export interface SettingsActions {
  chooseModel(id: string): void;
}

/** The model, and where the messages go. */
export function showSettings(s: SettingsState, a: SettingsActions): void {
  const {d, body} = dialog('Settings');
  const models = el('section');
  models.append(el('h3', '', 'Model'));
  if (s.models.length > 0) {
    const select = el('select');
    for (const m of s.models) {
      const o = el('option', '', m.name + (m.images ? ' · reads images' : ''));
      o.value = m.id;
      o.selected = m.id === s.model;
      select.append(o);
    }
    select.addEventListener('change', () => a.chooseModel(select.value));
    models.append(select);
  } else {
    models.append(el('p', '', 'The chat server is not reachable now.'));
  }
  models.append(
    el(
      'p',
      'sx-note',
      'Free: the models run on the suraes server through 9router, with a daily limit of messages for each visitor. Your messages go to the suraes server and the model’s provider; conversations are kept in this browser only.',
    ),
  );
  body.append(models);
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
