// The page's sidebar: the conversations kept in this browser, newest first and grouped
// by day (Today, Yesterday, Previous 7 days, Older), each one opened with a click and
// deleted with its × button. On a narrow screen it slides over the chat; on a wide one
// it can be closed, and stays so on the next visit. Without conversations it is not there.

import type {SessionSummary} from '../../chat-core/src/index.ts';

/** A group of the list, by when its conversations last changed. */
export interface SessionGroup {
  readonly label: string;
  readonly rows: readonly SessionSummary[];
}

const DAY = 24 * 3600 * 1000;

/** The conversations in groups by day, before `now`; the order of `rows` is kept. */
export function groupByDay(
  rows: readonly SessionSummary[],
  now: Date,
): SessionGroup[] {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const start = today.getTime();
  const labels = ['Today', 'Yesterday', 'Previous 7 days', 'Older'];
  const groups = labels.map(label => ({
    label,
    rows: [] as SessionSummary[],
  }));
  for (const r of rows) {
    const t = Date.parse(r.updated);
    const i = Number.isNaN(t)
      ? 3
      : t >= start
        ? 0
        : t >= start - DAY
          ? 1
          : t >= start - 7 * DAY
            ? 2
            : 3;
    groups[i]?.rows.push(r);
  }
  return groups.filter(g => g.rows.length > 0);
}

export interface SidebarParts {
  readonly side: HTMLElement;
  readonly list: HTMLElement;
  /** The buttons that open and close it. */
  readonly toggles: readonly HTMLElement[];
  readonly scrim: HTMLElement;
}

export interface SidebarActions {
  list(): Promise<SessionSummary[]>;
  current(): string;
  open(id: string): void;
  delete(id: string): Promise<void>;
}

const CLOSED_KEY = 'suraes.chat.sidebarClosed';
const NARROW = '(max-width: 820px)';

export class Sidebar {
  private readonly p: SidebarParts;
  private readonly a: SidebarActions;
  private drawing = 0;

  constructor(parts: SidebarParts, actions: SidebarActions) {
    this.p = parts;
    this.a = actions;
    const narrow = window.matchMedia(NARROW);
    if (!narrow.matches && localStorage.getItem(CLOSED_KEY) === '1')
      document.body.classList.add('side-closed');
    for (const t of parts.toggles)
      t.addEventListener('click', () => this.toggle());
    parts.scrim.addEventListener('click', () => this.closeOnNarrow());
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') this.closeOnNarrow();
    });
  }

  private narrow(): boolean {
    return window.matchMedia(NARROW).matches;
  }

  toggle(): void {
    const b = document.body.classList;
    if (this.narrow()) {
      b.toggle('side-open');
      return;
    }
    const closed = b.toggle('side-closed');
    localStorage.setItem(CLOSED_KEY, closed ? '1' : '0');
  }

  /** After a conversation is opened or started: the chat is in front again. */
  closeOnNarrow(): void {
    document.body.classList.remove('side-open');
  }

  /** Draws the list again (the last call wins). */
  async draw(): Promise<void> {
    const n = ++this.drawing;
    let rows: SessionSummary[];
    try {
      rows = await this.a.list();
    } catch {
      rows = [];
    }
    if (n !== this.drawing) return;
    const list = this.p.list;
    list.textContent = '';
    // with no conversations there is no list, and the first one does not push the chat
    // aside while it is read: the list is then a button away
    const page = document.body.classList;
    page.toggle('no-chats', rows.length === 0);
    if (rows.length === 0) page.add('side-closed');
    if (rows.length === 0) {
      const p = document.createElement('p');
      p.className = 'sx-recent-none';
      p.textContent = 'Your conversations will show here.';
      list.append(p);
      return;
    }
    const current = this.a.current();
    for (const g of groupByDay(rows, new Date())) {
      const h = document.createElement('h2');
      h.className = 'sx-recent-label';
      h.textContent = g.label;
      list.append(h);
      for (const r of g.rows) list.append(this.row(r, r.id === current));
    }
  }

  private row(r: SessionSummary, current: boolean): HTMLElement {
    const row = document.createElement('div');
    row.className = current ? 'sx-recent-row current' : 'sx-recent-row';
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'sx-recent-open';
    open.textContent = r.title || 'New conversation';
    open.title = `${new Date(r.updated).toLocaleString()} · ${r.turns} message${r.turns === 1 ? '' : 's'}`;
    if (current) open.setAttribute('aria-current', 'page');
    open.addEventListener('click', () => {
      this.a.open(r.id);
      this.closeOnNarrow();
    });
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'sx-recent-delete';
    del.title = 'Delete this conversation';
    del.setAttribute('aria-label', `Delete “${open.textContent}”`);
    del.textContent = '×';
    del.addEventListener('click', () => void this.a.delete(r.id));
    row.append(open, del);
    return row;
  }
}
