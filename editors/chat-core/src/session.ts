// A conversation as it is kept between windows: the user's messages and the events
// that drew each answer, so the history is drawn again the same way.

import type {Image, TurnEvent} from './events.ts';

export interface Turn {
  readonly text: string;
  /** The file or selection that went with the message: its label, file, and line. */
  readonly context?: string;
  readonly contextFile?: string;
  readonly contextLine?: number;
  readonly images: readonly Image[];
  events: TurnEvent[];
}

export interface Session {
  readonly id: string;
  title: string;
  readonly created: string;
  updated: string;
  model: string;
  /** Hermes's own session id, to load it again when the model is Hermes. */
  hermesSession?: string;
  turns: Turn[];
}

/** One line of the history list. */
export interface SessionSummary {
  readonly id: string;
  readonly title: string;
  readonly model: string;
  readonly updated: string;
  readonly turns: number;
}

/** A session's id: letters, digits and `-` only, so that it is a safe file name. */
export function validId(id: unknown): id is string {
  return typeof id === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(id);
}

/** The title of a session: its first message, on one line, at most 60 characters. */
export function titleOf(text: unknown): string {
  const line = String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
  return line.length > 60 ? line.slice(0, 59) + '…' : line || 'Images';
}

/** Consecutive `piece` and `thinking` events as one each: a saved answer stays small. */
export function compact(events: readonly TurnEvent[]): TurnEvent[] {
  const out: TurnEvent[] = [];
  for (const e of events) {
    const last = out[out.length - 1];
    if (
      last &&
      (e.type === 'piece' || e.type === 'thinking') &&
      last.type === e.type
    ) {
      out[out.length - 1] = {...e, text: last.text + e.text};
    } else {
      out.push({...e});
    }
  }
  return out;
}

/** The conversation so far as text, for a model that starts again without it: the
 *  last turns that fit in `max` characters. */
export function transcript(session: Session, max: number): string {
  const parts: string[] = [];
  let size = 0;
  for (let i = session.turns.length - 1; i >= 0; i--) {
    const t = session.turns[i];
    if (!t) continue;
    const answer = (t.events || [])
      .map(e => (e.type === 'piece' ? e.text : ''))
      .join('')
      .trim();
    const part = `User: ${t.text || '(images)'}\nAssistant: ${answer || '(no answer)'}`;
    if (size + part.length > max) break;
    parts.unshift(part);
    size += part.length + 2;
  }
  return parts.join('\n\n');
}
