// The page's dialog: the model (the router, and the model of the last answer). Plain DOM.
// The history of conversations is in the sidebar (sidebar.ts).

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
  /** The model 9router last answered with, if any. */
  readonly routed: string;
}

export interface SettingsActions {
  chooseModel(id: string): void;
}

/** The router the server offers, and the model that answered last. */
export function showSettings(s: SettingsState, a: SettingsActions): void {
  const {d, body} = dialog('Model');
  const models = el('section');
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
    select.addEventListener('change', () => a.chooseModel(select.value));
    label.append(select);
    models.append(label);
  } else {
    models.append(el('p', '', 'The chat server is not reachable now.'));
  }
  const now = el('div', 'sx-field');
  now.append(el('span', '', 'Last answer from'));
  const name = el('p', 'sx-model-now');
  name.append(el('span', 'sx-model-name', s.routed || 'none yet'));
  now.append(name);
  models.append(now);
  models.append(
    el(
      'p',
      'sx-note',
      '9router sends each message to one of its free models. A daily limit of messages for each visitor; conversations stay in this browser.',
    ),
  );
  body.append(models);
  d.showModal();
}
