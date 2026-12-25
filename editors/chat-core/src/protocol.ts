// Every message between a host (the VS Code extension, the public page) and the chat's
// view. This is the only place a message type is spelled: both sides use these types,
// and a `switch` over them ends in `assertNever`, so a new message is a type error
// until each side handles it.

import type {AgentEvent, AnswerState, Image, QuestionId} from './events.ts';
import type {Turn} from './session.ts';

/** Raised when a message changes in a way the other side cannot read. */
export const PROTOCOL_VERSION = 1;

// ---------- host → view ----------

export type StatusState =
  'idle' | 'nomodel' | 'loading' | 'reading' | 'ready' | 'error';

/** The model's state, shown in the status line and the empty panel. */
export interface Status {
  readonly state: StatusState;
  readonly model?: string;
  readonly device?: string;
  /** An agent on the open folder (`suraes agent`), not a plain chat. */
  readonly agent?: boolean;
  /** The model reads images. */
  readonly images?: boolean;
  readonly message?: string;
  /** No model: offer to set up Hermes. */
  readonly setup?: boolean;
  readonly hermes?: boolean;
  readonly hermesModel?: string;
  readonly hermesModelId?: string;
  /** The folder is trusted (Workspace Trust). */
  readonly trusted?: boolean;
  /** Hermes makes changes to files without asking. */
  readonly autoEdits?: boolean;
}

export type MicState = 'recording' | 'transcribing' | 'idle';

/** What the host offers, so the view shows only that. Sent once, before the first
 *  status; a host that sends none offers all of it (the VS Code extension). */
export interface HostInfo {
  /** Code goes into an editor (Insert, New file), and the current file goes with a
   *  message. */
  readonly editor: boolean;
  /** Speech into the input. */
  readonly mic: boolean;
  /** What a code block's Run does, for its tooltip. */
  readonly runTitle?: string;
  /** With no model: what the empty chat says, and its button's label (it asks the host
   *  to choose a model). */
  readonly noModel?: {readonly text: string; readonly button: string};
  /** The empty chat's heading (else "suraes chat"). */
  readonly heading?: string;
  /** When ready: what the empty chat says, and things to ask. */
  readonly welcome?: string;
  readonly suggestions?: readonly string[];
  /** The input's placeholder (else one with the keys). */
  readonly placeholder?: string;
  /** What the status line says after an error (else that the model stopped). */
  readonly stopped?: string;
}

export type HostMessage =
  | {readonly type: 'host'; readonly host: HostInfo}
  | ({readonly type: 'status'} & Status)
  /** The file or selection that goes with the next message (none: all undefined). */
  | {
      readonly type: 'context';
      readonly label?: string;
      readonly file?: string;
      readonly line?: number;
    }
  /** A message was sent: the view draws it and an answer to come. */
  | {
      readonly type: 'sent';
      readonly text: string;
      readonly context?: string;
      readonly contextFile?: string;
      readonly contextLine?: number;
      readonly images: readonly Image[];
    }
  | {readonly type: 'event'; readonly event: AgentEvent}
  | {readonly type: 'cleared'; readonly reason: 'restart' | 'load' | 'new'}
  | {
      readonly type: 'editState';
      readonly id: QuestionId;
      readonly state: AnswerState;
    }
  /** Output of a code block's Run, and its end. */
  | {readonly type: 'runOutput'; readonly id: string; readonly text: string}
  | {
      readonly type: 'runDone';
      readonly id: string;
      readonly code: number | null;
      readonly signal?: string | null;
      readonly timedOut?: boolean;
      readonly stopped?: boolean;
    }
  | {readonly type: 'focus'}
  /** What is said so far, while the microphone records. */
  | {readonly type: 'micLive'; readonly text: string}
  | {
      readonly type: 'mic';
      readonly state: MicState;
      readonly text?: string;
      readonly autoSend?: boolean;
    }
  /** Draw a saved conversation. */
  | {readonly type: 'restore'; readonly turns: readonly Turn[]}
  /** The Hermes set-up's current step (none: it ended). */
  | {readonly type: 'setupStep'; readonly title?: string}
  | {
      readonly type: 'droppedImages';
      readonly images: readonly Image[];
      readonly problem?: string;
    }
  | {readonly type: 'inputHistory'; readonly items: readonly string[]}
  | {readonly type: 'prefill'; readonly text: string};

// ---------- view → host ----------

export type ViewMessage =
  /** The view has loaded and waits for its state. */
  | {readonly type: 'ready'}
  | {
      readonly type: 'send';
      readonly text: string;
      readonly images: readonly Image[];
    }
  /** Files dropped from the Explorer: a `text/uri-list`. */
  | {readonly type: 'dropUris'; readonly uris: string}
  | {readonly type: 'inputHistory'; readonly items: readonly string[]}
  | {readonly type: 'stop'}
  | {readonly type: 'approve'; readonly id: QuestionId}
  | {readonly type: 'reject'; readonly id: QuestionId; readonly reason: string}
  | {
      readonly type: 'permit';
      readonly id: QuestionId;
      readonly option: string;
      readonly allow: boolean;
    }
  | {readonly type: 'showDiff'; readonly id: QuestionId; readonly path: string}
  | {readonly type: 'openFile'; readonly path: string; readonly line?: number}
  | {readonly type: 'new'}
  | {readonly type: 'removeContext'}
  | {readonly type: 'copy'; readonly code: string}
  | {readonly type: 'insert'; readonly code: string}
  /** `id`: the answer's number and the block's, as `3:0`. */
  | {readonly type: 'run'; readonly id: string; readonly code: string}
  | {readonly type: 'stopRun'; readonly id: string}
  | {readonly type: 'newFile'; readonly code: string; readonly lang: string}
  | {readonly type: 'setupHermes'}
  | {readonly type: 'chooseModel'}
  | {readonly type: 'settings'}
  | {readonly type: 'retry'}
  | {readonly type: 'link'; readonly url: string}
  | {readonly type: 'mic'};

export type HostMessageType = HostMessage['type'];
export type ViewMessageType = ViewMessage['type'];

/** Every type of message the view sends; a missing one is a type error. */
const VIEW_TYPES: {readonly [K in ViewMessageType]: true} = {
  ready: true,
  send: true,
  dropUris: true,
  inputHistory: true,
  stop: true,
  approve: true,
  reject: true,
  permit: true,
  showDiff: true,
  openFile: true,
  new: true,
  removeContext: true,
  copy: true,
  insert: true,
  run: true,
  stopRun: true,
  newFile: true,
  setupHermes: true,
  chooseModel: true,
  settings: true,
  retry: true,
  link: true,
  mic: true,
};

/** Whether `m` names a message the view sends. The host reads only those: a page's
 *  message is data from a less trusted side. */
export function isViewMessage(m: unknown): m is ViewMessage {
  if (typeof m !== 'object' || m === null) return false;
  const type = (m as {type?: unknown}).type;
  return (
    typeof type === 'string' &&
    Object.prototype.hasOwnProperty.call(VIEW_TYPES, type)
  );
}
