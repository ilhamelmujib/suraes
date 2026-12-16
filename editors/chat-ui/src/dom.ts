// Small helpers for building the view's elements.

import type {HostChannel} from './host-channel.ts';

/** An element with a class and, for markup of our own only, inner HTML. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls?: string,
  html?: string,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
}

export const ICONS = {
  file: '<svg viewBox="0 0 16 16"><path d="M4 1.5h5l3 3v10H4z M9 1.5v3h3"/></svg>',
  close:
    '<svg viewBox="0 0 16 16"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg>',
  chevron:
    '<svg viewBox="0 0 16 16" class="chevron"><path d="M4.5 6.5L8 10l3.5-3.5"/></svg>',
  attach:
    '<svg viewBox="0 0 16 16" class="icon-attach"><rect x="2" y="2.5" width="12" height="11" rx="2"/><circle cx="5.75" cy="6.25" r="1.25"/><path d="M2.5 12l3.5-3.5 2.5 2.5 2-2 3 3"/></svg>',
  mic: '<svg viewBox="0 0 16 16" class="icon-mic"><rect x="6" y="1.5" width="4" height="8" rx="2"/><path d="M3.5 7.5a4.5 4.5 0 0 0 9 0M8 12v2.5"/></svg>',
  micStop:
    '<svg viewBox="0 0 16 16" class="icon-mic-stop"><rect x="4" y="4" width="8" height="8" rx="1.5"/></svg>',
  send: '<svg viewBox="0 0 16 16" class="icon-send"><path d="M8 13V3M3.5 7.5L8 3l4.5 4.5"/></svg>',
  stop: '<svg viewBox="0 0 16 16" class="icon-stop"><rect x="4" y="4" width="8" height="8" rx="1.5"/></svg>',
};

/** Makes `node` open the project file `file` (at `line`) when clicked or on Enter; its
 *  tooltip names the file in full. */
export function fileLink<T extends HTMLElement>(
  node: T,
  channel: HostChannel,
  file: string | undefined,
  line?: number,
): T {
  if (!file) return node;
  node.classList.add('link');
  node.title = `Open ${file}${line ? `:${line}` : ''}`;
  node.tabIndex = 0;
  const open = (ev: Event) => {
    if (ev.target instanceof Element && ev.target.closest('.remove')) return;
    ev.preventDefault();
    channel.post(
      line
        ? {type: 'openFile', path: file, line}
        : {type: 'openFile', path: file},
    );
  };
  node.addEventListener('click', open);
  node.addEventListener('keydown', ev => {
    if (ev.key === 'Enter' || ev.key === ' ') open(ev);
  });
  return node;
}

/** A button of a question card: its number (also its key), and its words. */
export function choice(
  n: number,
  label: string,
  yes: boolean,
  onClick: () => void,
): HTMLButtonElement {
  const b = el('button', yes ? 'choice yes' : 'choice no');
  b.type = 'button';
  b.dataset['key'] = String(n);
  b.append(el('span', 'choice-key', String(n)));
  b.append(document.createTextNode(label));
  b.addEventListener('click', onClick);
  return b;
}
