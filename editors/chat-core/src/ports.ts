// The ports of the chat: what a host gives the chat for each thing that differs between
// hosts. An agent (`suraes chat`, `suraes agent`, Hermes, a model in the browser) is an
// `AgentBackend`; the host's controller drives any of them the same way. Pure types.

import type {AgentEvent, Image, QuestionId} from './events.ts';

/** Something to undo: a listener to remove. */
export interface Disposable {
  dispose(): void;
}

/** What an agent can do, which decides what the chat offers. */
export interface AgentCapabilities {
  /** A message may carry images. */
  readonly images: boolean;
  /** A conversation of an earlier window can be opened again in the agent itself. */
  readonly loadSession: boolean;
}

/** The answer to a question the agent asked (an edit, a permission). */
export type Choice =
  | {readonly kind: 'accept'}
  | {readonly kind: 'reject'; readonly reason?: string}
  /** One of the options of a permission question, by its id. */
  | {readonly kind: 'option'; readonly option: string};

/** How an agent's process ended. */
export interface AgentExit {
  readonly code: number | null;
  readonly signal: string | null;
  /** Its last words: why it stopped, for the programmer. */
  readonly stderr: string;
}

/** An agent or model that answers. Its answers come as `AgentEvent`s; requests return
 *  false when the agent cannot take them now (not ready, busy, no such question). */
/** A model an agent can answer with: its name in the agent's list, and its id. */
export interface AgentModel {
  readonly name: string;
  readonly id: string;
}

export interface AgentBackend {
  readonly capabilities: AgentCapabilities;
  /** It has started and takes messages. */
  readonly ready: boolean;
  /** The agent's own id of the conversation, when it keeps one. */
  readonly sessionId: string | undefined;
  start(): void;
  send(text: string, images: readonly Image[]): boolean;
  answer(id: QuestionId, choice: Choice): boolean;
  /** Ends the answer being written. */
  stop(): boolean;
  /** Starts a new conversation. */
  reset(): boolean;
  /** Opens the agent's conversation `sessionId` again; false when it cannot. */
  load(sessionId: string): Promise<boolean>;
  /** Whether the agent makes changes to the project's files without asking. */
  autoEdits(on: boolean): Promise<void>;
  /** The models it can answer with (Hermes's list); none when it has no choice. */
  models?(): readonly AgentModel[];
  /** Answers with model `id` from now on, in this conversation and the next ones; false
   *  when the agent refused it. */
  chooseModel?(id: string): Promise<boolean>;
  onEvent(listener: (e: AgentEvent) => void): Disposable;
  onExit(listener: (x: AgentExit) => void): Disposable;
  dispose(): void;
}
