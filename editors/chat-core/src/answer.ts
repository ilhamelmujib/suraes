// An answer as data: what the agent said, the steps it took, the questions it asked,
// and how it ended. `update` folds one event into it; `replay` builds the answers of a
// saved conversation with the same code, so the history looks as the live answer did.
// Pure: no DOM, no time, no ids made here.

import type {
  AnswerState,
  DoneEvent,
  EditEvent,
  PermissionEvent,
  QuestionId,
  RoutedModel,
  ToolEvent,
  TurnEvent,
} from './events.ts';
import {
  describeCall,
  fileOfCall,
  resultFailed,
  resultPreview,
} from './format.ts';
import type {Turn} from './session.ts';

/** Text of the answer, Markdown; the text after a step is a part of its own. */
export interface TextPart {
  readonly kind: 'text';
  readonly text: string;
}

/** The result of a step, once it came. */
export interface StepResult {
  readonly text: string;
  readonly preview: string;
  readonly failed: boolean;
}

/** A tool call: its verb and what it is about, and the file it names, if one. */
export interface StepPart {
  readonly kind: 'step';
  readonly tool: string;
  readonly verb: string;
  readonly target: string;
  readonly path?: string;
  readonly line?: number;
  readonly result?: StepResult;
}

/** A question: a change to a file (`edit`) or another permission. `answer` once given;
 *  `unanswered` when the answer ended (or the window closed) first. */
export interface EditPart {
  readonly kind: 'edit';
  readonly event: EditEvent;
  readonly answer?: AnswerState | 'unanswered';
}

export interface PermissionPart {
  readonly kind: 'permission';
  readonly event: PermissionEvent;
  readonly answer?: AnswerState | 'unanswered';
}

/** A note in the answer: the model's context was full and a new conversation began. */
export interface NoticePart {
  readonly kind: 'notice';
  readonly text: string;
}

export type AnswerPart =
  TextPart | StepPart | EditPart | PermissionPart | NoticePart;

/** How an answer ended: its `done`, an error, or not at all (the window closed). */
export type AnswerEnd =
  | {readonly kind: 'done'; readonly event: DoneEvent}
  | {readonly kind: 'error'; readonly message: string}
  /** `wrote`: the agent had begun (else nothing came at all). */
  | {readonly kind: 'interrupted'; readonly wrote: boolean};

export interface Answer {
  readonly parts: readonly AnswerPart[];
  readonly thinking: string;
  /** The models 9router answered with, and how often. */
  readonly routed: readonly RoutedModel[];
  /** How full the context is: `used` of `size` tokens. */
  readonly usage?: {readonly used: number; readonly size?: number};
  readonly end?: AnswerEnd;
}

export const EMPTY_ANSWER: Answer = {parts: [], thinking: '', routed: []};

/** Whether `a` has text of its own (not only steps, thinking, or questions). */
export function hasText(a: Answer): boolean {
  return a.parts.some(p => p.kind === 'text' && p.text !== '');
}

/** The step a result belongs to: the last one, while it has none. */
function openStep(parts: readonly AnswerPart[]): number {
  const i = parts.length - 1;
  const p = parts[i];
  if (p && p.kind === 'step' && !p.result) return i;
  // a question may come between a step and its result (Hermes asks during its call)
  for (let j = parts.length - 1; j >= 0; j--) {
    const q = parts[j];
    if (!q) continue;
    if (q.kind === 'step') return q.result ? -1 : j;
    if (q.kind === 'text') return -1;
  }
  return -1;
}

function stepOf(e: ToolEvent): StepPart {
  if (e.title !== undefined) {
    const target = e.path ? e.path + (e.line ? `:${e.line}` : '') : e.title;
    return {
      kind: 'step',
      tool: e.name,
      verb: e.verb ?? 'Tool',
      target,
      ...(e.path ? {path: e.path} : {}),
      ...(e.path && e.line ? {line: e.line} : {}),
    };
  }
  const [verb, target] = describeCall(e.name, e.args);
  const file = fileOfCall(e.name, e.args);
  return {kind: 'step', tool: e.name, verb, target, ...(file ?? {})};
}

function withAnswer(
  parts: readonly AnswerPart[],
  id: QuestionId,
  state: AnswerState,
): AnswerPart[] {
  return parts.map(p =>
    (p.kind === 'edit' || p.kind === 'permission') && p.event.id === id
      ? {...p, answer: state}
      : p,
  );
}

/** The answer after event `e`. Events that do not change an answer leave it as it is
 *  (the same object). An ended answer takes no more events but answers to its questions. */
export function update(a: Answer, e: TurnEvent): Answer {
  if (a.end && e.type !== 'editState') return a;
  switch (e.type) {
    case 'piece': {
      const last = a.parts[a.parts.length - 1];
      if (last && last.kind === 'text') {
        return {
          ...a,
          parts: [
            ...a.parts.slice(0, -1),
            {kind: 'text', text: last.text + e.text},
          ],
        };
      }
      return {...a, parts: [...a.parts, {kind: 'text', text: e.text}]};
    }
    case 'thinking':
      return {...a, thinking: a.thinking + e.text};
    case 'tool':
      return {...a, parts: [...a.parts, stepOf(e)]};
    case 'result': {
      const i = openStep(a.parts);
      const step = a.parts[i];
      if (!step || step.kind !== 'step') return a;
      const failed = Boolean(e.failed);
      const text = e.text || '';
      const verb =
        step.tool === 'gradle'
          ? text.startsWith('BUILD SUCCESSFUL')
            ? 'Gradle ✓'
            : 'Gradle ✗'
          : step.verb;
      const done: StepPart = {
        ...step,
        verb,
        result: {
          text,
          preview: resultPreview(text, failed),
          failed: resultFailed(text, failed),
        },
      };
      return {...a, parts: a.parts.map((p, j) => (j === i ? done : p))};
    }
    case 'edit':
      return {...a, parts: [...a.parts, {kind: 'edit', event: e}]};
    case 'permission':
      return {...a, parts: [...a.parts, {kind: 'permission', event: e}]};
    case 'editState':
      return {...a, parts: withAnswer(a.parts, e.id, e.state)};
    case 'usage':
      return {
        ...a,
        usage:
          e.size === undefined ? {used: e.used} : {used: e.used, size: e.size},
      };
    case 'routed':
      return {...a, routed: e.models};
    case 'reset':
      return e.reason === 'full'
        ? {
            ...a,
            parts: [
              ...a.parts,
              {
                kind: 'notice',
                text: "The conversation filled the model's context: a new one started.",
              },
            ],
          }
        : a;
    case 'done': {
      const usage = e.used
        ? e.size === undefined
          ? {used: e.used}
          : {used: e.used, size: e.size}
        : a.usage;
      return close({
        ...a,
        ...(usage ? {usage} : {}),
        end: {kind: 'done', event: e},
      });
    }
    case 'error':
      return close({...a, end: {kind: 'error', message: e.message}});
    case 'loading':
    case 'ready':
    case 'model':
      return a;
  }
}

/** Questions still open when an answer ends are no longer answered. */
function close(a: Answer): Answer {
  const open = a.parts.some(
    p => (p.kind === 'edit' || p.kind === 'permission') && !p.answer,
  );
  if (!open) return a;
  return {
    ...a,
    parts: a.parts.map(p =>
      (p.kind === 'edit' || p.kind === 'permission') && !p.answer
        ? {...p, answer: 'unanswered'}
        : p,
    ),
  };
}

/** The answer of a saved turn: its events folded, and ended as `interrupted` when the
 *  window closed while it was written (no `done` or `error`). Answers to its questions
 *  that came after it ended are kept. */
export function answerOf(turn: Turn): Answer {
  let a = EMPTY_ANSWER;
  for (const e of turn.events) a = update(a, e);
  if (a.end) return a;
  return close({
    ...a,
    end: {kind: 'interrupted', wrote: turn.events.length > 0},
  });
}

/** The answers of a saved conversation, one a turn. */
export function replay(
  turns: readonly Turn[],
): {readonly turn: Turn; readonly answer: Answer}[] {
  return turns.map(turn => ({turn, answer: answerOf(turn)}));
}
