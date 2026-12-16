// What an agent says while it answers, the same for every agent (`suraes chat`,
// `suraes agent`, Hermes): the host turns each agent's own output into these events,
// and the view and the saved history draw them. Pure types: no DOM, Node or VS Code.

/** An image sent with a message: base64 bytes and their type. */
export interface Image {
  readonly mime: string;
  readonly data: string;
  readonly name?: string;
}

/** The id of a question the agent asks (an edit, a permission): `suraes agent`
 *  numbers them, Hermes names them. */
export type QuestionId = number | string;

/** One way to answer a permission question. */
export interface PermissionOption {
  readonly id: string;
  readonly name: string;
  /** `allow_once`, `allow_always`, `reject_once`, … (ACP's kinds). */
  readonly kind: string;
}

/** How often 9router answered with a model during one answer. */
export interface RoutedModel {
  readonly model: string;
  readonly count: number;
}

export interface LoadingEvent {
  readonly type: 'loading';
  /** `reference`: reading the suraes reference into the model's context. */
  readonly stage?: 'model' | 'reference';
  readonly model?: string;
}

export interface ReadyEvent {
  readonly type: 'ready';
  readonly model?: string;
  /** Where the model runs: `cpu`, `gpu`, `metal`, …; `hermes` for Hermes. */
  readonly device?: string;
  readonly context?: number;
  readonly root?: string;
  readonly modelId?: string;
}

/** The model an agent answers with changed (Hermes's model option). */
export interface ModelEvent {
  readonly type: 'model';
  readonly name: string;
  readonly id: string;
}

export interface PieceEvent {
  readonly type: 'piece';
  readonly text: string;
}

export interface ThinkingEvent {
  readonly type: 'thinking';
  readonly text: string;
}

/** The agent uses a tool: `suraes agent` gives its name and JSON arguments; Hermes a
 *  verb, a title and, for a step on one file, its path in the project. */
export interface ToolEvent {
  readonly type: 'tool';
  readonly name: string;
  readonly args?: string;
  readonly id?: string;
  readonly verb?: string;
  readonly title?: string;
  readonly path?: string;
  readonly line?: number;
}

export interface ResultEvent {
  readonly type: 'result';
  readonly name: string;
  readonly text: string;
  readonly id?: string;
  readonly failed?: boolean;
}

/** A change to a file that waits for an answer (or, under Accept Edits, does not). */
export interface EditEvent {
  readonly type: 'edit';
  readonly id: QuestionId;
  readonly path: string;
  readonly old: string;
  readonly new: string;
  /** The whole file (a new file when `old` is empty). */
  readonly whole?: boolean;
}

/** A question other than an edit: a command the agent wants to run. */
export interface PermissionEvent {
  readonly type: 'permission';
  readonly id: QuestionId;
  readonly title: string;
  readonly text: string;
  readonly options: readonly PermissionOption[];
}

/** How full the conversation's context is: `used` of `size` tokens. */
export interface UsageEvent {
  readonly type: 'usage';
  readonly used: number;
  readonly size?: number;
}

export interface RoutedEvent {
  readonly type: 'routed';
  readonly models: readonly RoutedModel[];
  readonly latest: string;
}

export interface DoneEvent {
  readonly type: 'done';
  readonly seconds?: number;
  readonly tokens?: number;
  readonly used?: number;
  readonly size?: number;
  readonly stopped?: boolean;
}

export interface ErrorEvent {
  readonly type: 'error';
  readonly message: string;
}

/** The model's conversation started again; `full`: its context was full. */
export interface ResetEvent {
  readonly type: 'reset';
  readonly reason?: 'full';
}

/** Everything an agent says. */
export type AgentEvent =
  | LoadingEvent
  | ReadyEvent
  | ModelEvent
  | PieceEvent
  | ThinkingEvent
  | ToolEvent
  | ResultEvent
  | EditEvent
  | PermissionEvent
  | UsageEvent
  | RoutedEvent
  | DoneEvent
  | ErrorEvent
  | ResetEvent;

export type AgentEventType = AgentEvent['type'];

/** How a question was answered. */
export type AnswerState = 'accepted' | 'rejected' | 'allowed' | 'denied';

/** The answer to a question, kept with the turn that asked it. */
export interface EditStateEvent {
  readonly type: 'editState';
  readonly id: QuestionId;
  readonly state: AnswerState;
}

/** What a saved turn keeps: the agent's events and the answers to its questions. */
export type TurnEvent = AgentEvent | EditStateEvent;

/** Events that only change the host's state and are not kept with a turn. */
export const UNRECORDED_EVENTS: readonly AgentEventType[] = [
  'loading',
  'ready',
  'reset',
  'model',
];
