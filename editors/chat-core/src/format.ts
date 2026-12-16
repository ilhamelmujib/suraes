// Text the view shows for an answer, worked out from values only: what a tool call
// does, the first line of its result, a change as diff rows, the line under an answer.
// Shared by every view and tested without a page.

import type {DoneEvent, RoutedModel} from './events.ts';

/** A tool call in a few words: its verb and its main argument (`["Read", "src/a.sur:3"]`).
 *  `args` is the JSON the agent sent; a call it cannot read is named by its tool only. */
export function describeCall(
  name: string,
  args: string | undefined,
): [verb: string, what: string] {
  const a = parseArgs(args);
  const s = (k: string): string =>
    typeof a[k] === 'string' ? (a[k] as string) : '';
  const n = (k: string): number =>
    typeof a[k] === 'number' ? (a[k] as number) : 0;
  switch (name) {
    case 'listFiles':
      return [
        'List files',
        [s('folder'), s('contains') && `“${s('contains')}”`]
          .filter(Boolean)
          .join(' ') || 'the project',
      ];
    case 'readFile':
      return [
        'Read',
        String(a['path']) + (n('fromLine') > 1 ? `:${n('fromLine')}` : ''),
      ];
    case 'search':
      return [
        'Search',
        `“${String(a['text'])}”` + (s('folder') ? ` in ${s('folder')}` : ''),
      ];
    case 'editFile':
      return ['Edit', String(a['path'])];
    case 'writeFile':
      return ['Write', String(a['path'])];
    case 'gradle':
      return ['Gradle', String(a['tasks'])];
    default:
      return [name, ''];
  }
}

/** The file a call of `suraes agent` is about (read, edit, write), and its line. */
export function fileOfCall(
  name: string,
  args: string | undefined,
): {path: string; line?: number} | undefined {
  if (!['readFile', 'editFile', 'writeFile'].includes(name)) return undefined;
  const a = parseArgs(args);
  if (typeof a['path'] !== 'string' || !a['path']) return undefined;
  const from = typeof a['fromLine'] === 'number' ? a['fromLine'] : 0;
  return from > 1 ? {path: a['path'], line: from} : {path: a['path']};
}

function parseArgs(args: string | undefined): Record<string, unknown> {
  try {
    const v: unknown = JSON.parse(args ?? '');
    return typeof v === 'object' && v !== null
      ? (v as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

/** The first line of a tool's result, shown under its step while it is closed (of a
 *  command: its output, not Hermes's heading); at most 140 characters. */
export function resultPreview(text: string, failed: boolean): string {
  const output = /\*\*output:\*\* ?(.*)/.exec(text);
  const lines = (output ? (output[1] ?? '') : text)
    .split('\n')
    .map(l => l.trim());
  const first =
    lines.find(l => l && !/^```/.test(l) && l !== 'terminal result') ||
    (failed ? 'failed' : 'done');
  return first.slice(0, 140);
}

/** Whether a tool's result says it failed (the agent's own words for it, or `failed`). */
export function resultFailed(text: string, failed: boolean): boolean {
  return (
    failed ||
    /^(BUILD FAILED|cannot |`old` |the path must|the programmer rejected)/.test(
      text,
    )
  );
}

/** "deepseek-v4.1-flash-free ×2, big-pickle": the models of an answer's requests. */
export function viaText(models: readonly RoutedModel[]): string {
  return models
    .map(m => (m.count > 1 ? `${m.model} ×${m.count}` : m.model))
    .join(', ');
}

/** The line under an ended answer: an agent's time and context; a chat's tokens and speed. */
export function doneText(e: DoneEvent): string {
  const seconds = (e.seconds ?? 0).toFixed(1);
  if (e.tokens === undefined) {
    const parts = [`${seconds} s`];
    if (e.used)
      parts.push(`${Math.round(e.used / 1000)}k tokens of context used`);
    if (e.stopped) parts.push('stopped');
    return parts.join(' · ');
  }
  const rate =
    e.seconds && e.seconds > 0 ? Math.round(e.tokens / e.seconds) : 0;
  const parts = [`${e.tokens} tokens`, `${seconds} s`];
  if (rate) parts.push(`${rate} tokens/s`);
  if (e.stopped) parts.push('stopped');
  return parts.join(' · ');
}

export type DiffRowKind = 'ctx' | 'del' | 'ins';
export interface DiffRow {
  readonly kind: DiffRowKind;
  readonly text: string;
}

/** A change as a small diff: two lines of context, the old lines (at most 60), the new
 *  ones (at most 80), `…` when there were more, then two lines of context. */
export function diffRows(oldText: string, newText: string): DiffRow[] {
  const rows: DiffRow[] = [];
  const add = (kind: DiffRowKind, text: string) => rows.push({kind, text});
  const a = oldText ? oldText.split('\n') : [];
  const b = newText.split('\n');
  // lines the same at the start and the end are shown once
  let s = 0;
  while (s < a.length && s < b.length && a[s] === b[s]) s++;
  let ea = a.length;
  let eb = b.length;
  while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) {
    ea--;
    eb--;
  }
  a.slice(0, s)
    .slice(-2)
    .forEach(l => add('ctx', '  ' + l));
  a.slice(s, ea)
    .slice(0, 60)
    .forEach(l => add('del', '- ' + l));
  b.slice(s, eb)
    .slice(0, 80)
    .forEach(l => add('ins', '+ ' + l));
  if (eb - s > 80 || ea - s > 60) add('ctx', '  …');
  a.slice(ea, ea + 2).forEach(l => add('ctx', '  ' + l));
  return rows;
}
