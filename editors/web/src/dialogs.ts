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

/** What a combo of 9router is called here: the first is "Auto", the others by what
 *  their name adds to the first's (`suraes-tokenrouter` after `suraes`: "Auto ·
 *  tokenrouter"). */
export function comboLabel(id: string, first: string): string {
  if (id === first) return 'Auto';
  const rest = id.startsWith(first) ? id.slice(first.length) : id;
  return `Auto · ${rest.replace(/^[-_.:]+/, '') || id}`;
}

/** Hermes: its model, and where the messages go. */
export function showSettings(s: SettingsState, a: SettingsActions): void {
  const {d, body} = dialog('Settings');
  const models = el('section');
  models.append(el('h3', '', 'Model'));
  const now = el('p', 'sx-model-now');
  now.append(
    el('span', 'sx-model-name', s.routed || 'Chosen with your first message'),
  );
  models.append(now);
  models.append(
    el(
      'p',
      'sx-note',
      'Hermes takes a free model for each message: the one that answered shows here, in the status, and under each answer.',
    ),
  );
  // a choice only when the server offers more than one
  if (s.models.length > 1) {
    const label = el('label', 'sx-field');
    label.append(el('span', '', 'Models to choose from'));
    const select = el('select');
    const first = s.models[0]?.id ?? '';
    for (const m of s.models) {
      const o = el(
        'option',
        '',
        comboLabel(m.id, first) + (m.images ? ' · reads images' : ''),
      );
      o.value = m.id;
      o.selected = m.id === s.model;
      select.append(o);
    }
    select.addEventListener('change', () => a.chooseModel(select.value));
    label.append(select);
    models.append(label);
  } else if (s.models.length === 0) {
    models.append(el('p', '', 'The chat server is not reachable now.'));
  }
  models.append(
    el(
      'p',
      'sx-note',
      'Free, with a daily limit of messages for each visitor. Your messages go to the suraes server and the model’s provider; conversations are kept in this browser only.',
    ),
  );
  body.append(models);
  d.showModal();
}
