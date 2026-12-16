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
