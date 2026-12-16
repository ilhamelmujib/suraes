// The conversation in the chat and its place in the history: the turns, the answer
// being written, and whether the model knows what was said before.

import {compact} from '../../../chat-core/src/index.ts';
import type {
  AgentEvent,
  AnswerState,
  QuestionId,
  Session,
  Turn,
} from '../../../chat-core/src/index.ts';
import {newSession} from '../services/sessions.ts';
import type {SessionStore} from '../services/sessions.ts';
import type {KeyValue} from './ports.ts';

/** The key of this workspace's conversation. */
const SESSION_KEY = 'suraes.chat.session';

export class Conversation {
  private readonly store: SessionStore | undefined;
  private readonly state: KeyValue;
  /** The conversation in the chat: the last one of this workspace, or a new one. */
  session: Session;
  /** The model does not know the conversation (it was opened from the history, or the
   *  model started again): the first message takes the conversation so far with it. */
  carryOver: boolean;
  /** The answer being written: its events, kept with the session when it ends. */
  private turn: Turn | undefined;

  constructor(store: SessionStore | undefined, state: KeyValue) {
    this.store = store;
    this.state = state;
    const last = state.get<string>(SESSION_KEY);
    this.session = (store && last && store.load(last)) || newSession();
    this.carryOver = this.session.turns.length > 0;
  }

  /** Writes the conversation to the history, and remembers it as this workspace's. */
  save(): void {
    const s = this.session;
    if (!this.store || s.turns.length === 0) return;
    s.updated = new Date().toISOString();
    try {
      this.store.save(s);
      this.state.update(SESSION_KEY, s.id);
    } catch (err) {
      console.warn(
        `suraes chat: the conversation was not saved: ${(err as Error).message}`,
      );
    }
  }

  /** A message was sent: its turn starts, and a new conversation gets its title. */
  begin(turn: Turn, title: string, model: string, agentSession?: string): void {
    const s = this.session;
    if (s.turns.length === 0) {
      s.title = title;
      s.model = model;
    }
    if (agentSession) s.hermesSession = agentSession;
    this.turn = turn;
    s.turns.push(turn);
    this.carryOver = false;
    this.save();
  }

  /** Keeps an event of the answer being written with its turn; the turn is saved when
   *  the answer ends. */
  record(e: AgentEvent): void {
    const t = this.turn;
    if (!t || ['loading', 'ready', 'reset', 'model'].includes(e.type)) return;
    t.events.push(e);
    if (e.type === 'done' || e.type === 'error') {
      t.events = compact(t.events);
      this.turn = undefined;
      this.save();
    }
  }

  /** The answer given to the question `id`, kept with the turn that asked it so that
   *  the history shows it answered. */
  recordAnswer(id: QuestionId, state: AnswerState): void {
    for (let i = this.session.turns.length - 1; i >= 0; i--) {
      const events = this.session.turns[i]?.events ?? [];
      const asked = events.some(
        e => (e.type === 'edit' || e.type === 'permission') && e.id === id,
      );
      if (asked) {
        events.push({type: 'editState', id, state});
        if (!this.turn) this.save();
        return;
      }
    }
  }

  /** Ends the conversation (it stays in the history) and starts a new one. */
  renew(): void {
    if (this.turn) {
      this.turn.events = compact(this.turn.events);
      this.turn = undefined;
    }
    this.save();
    this.forgetCurrent();
  }

  /** Conversation `id` of the history in the chat, the current one kept; `before` runs
   *  first. False when it is no longer there (and nothing is done). */
  open(id: string, before: () => void): boolean {
    const s = this.store?.load(id);
    if (!s) return false;
    before();
    this.renew();
    this.session = s;
    this.carryOver = true;
    this.state.update(SESSION_KEY, s.id);
    return true;
  }

  /** Deletes conversation `id` of the history; true when it was the current one, which
   *  starts again. */
  delete(id: string): boolean {
    this.store?.delete(id);
    if (id !== this.session.id) return false;
    this.forgetCurrent();
    return true;
  }

  private forgetCurrent(): void {
    this.session = newSession();
    this.carryOver = false;
    this.state.update(SESSION_KEY, undefined);
  }
}
