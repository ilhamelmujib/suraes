// The page's dialog: the settings (Hermes's combo of models). Plain DOM, in a <dialog>.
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

/** Hermes: the combo of 9router it answers through, and where the messages go. */
export function showSettings(s: SettingsState, a: SettingsActions): void {
  const {d, body} = dialog('Settings');
  const models = el('section');
  models.append(el('h3', '', 'Hermes'));
  models.append(
    el(
      'p',
      'sx-note',
      s.routed
        ? `The last answer came from ${s.routed}.`
        : 'The model of each answer shows under it, and in the status, once it has answered.',
    ),
  );
  if (s.models.length > 0) {
    const label = el('label', 'sx-field');
    label.append(el('span', '', 'Combo of models (9router)'));
    const select = el('select');
    for (const m of s.models) {
      const o = el('option', '', m.id + (m.images ? ' · reads images' : ''));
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
  models.append(
    el(
      'p',
      'sx-note',
      'Free: Hermes answers on the suraes server, where 9router sends each message to one free model of the combo, with a daily limit of messages for each visitor. Your messages go to the suraes server and the model’s provider; conversations are kept in this browser only.',
    ),
  );
  body.append(models);
  d.showModal();
}
