// The buttons of a reply's code blocks: Copy, Insert and New file (when the host has an
// editor), and Run for a suraes program, with its output under the block.

import {el} from './dom.ts';
import type {ChatEnv, Run} from './env.ts';

/** Whether a code block is a suraes program that can run. */
export function runnable(lang: string, code: string): boolean {
  return (
    (lang === 'sur' || lang === 'suraes') &&
    /\bfun\s+main\s*\(/.test(code || '')
  );
}

/** The VS Code language of a code block's language. */
export function languageId(lang: string): string {
  const ids: Record<string, string> = {
    sur: 'suraes',
    py: 'python',
    js: 'javascript',
    ts: 'typescript',
    sh: 'shellscript',
    bash: 'shellscript',
    rs: 'rust',
  };
  return ids[lang] || lang || 'plaintext';
}

/** Shows run `r` under its block (again, after the answer was drawn again). */
export function drawRun(block: HTMLElement, r: Run): void {
  let box = block.querySelector<HTMLElement>('.run');
  if (!box) {
    box = el('div', 'run');
    r.pre = el('pre', 'run-output');
    r.state = el('div', 'run-state');
    box.append(r.pre, r.state);
    block.append(box);
  } else {
    r.pre = box.querySelector<HTMLPreElement>('.run-output') ?? undefined;
    r.state = box.querySelector<HTMLElement>('.run-state') ?? undefined;
  }
  if (r.pre) {
    r.pre.textContent = r.out;
    r.pre.hidden = !r.out;
  }
  if (r.state) r.state.textContent = r.status;
  if (r.button) r.button.textContent = r.running ? 'Stop' : 'Run';
}

/** Adds the buttons to the code blocks in `root` (rendered Markdown); `codes` holds
 *  their text, by `data-index`. */
export function addCodeButtons(
  root: HTMLElement,
  codes: readonly string[],
  env: ChatEnv,
): void {
  if (!root.dataset['answer']) root.dataset['answer'] = String(env.nextBlock());
  const channel = env.channel;
  root.querySelectorAll<HTMLElement>('.code').forEach(block => {
    const actions = block.querySelector<HTMLElement>('.code-actions');
    if (!actions) return;
    const i = Number(block.dataset['index']);
    const lang = block.dataset['lang'] ?? '';
    const code = codes[i] ?? '';
    const act = (
      label: string,
      title: string,
      onClick: (b: HTMLButtonElement) => void,
    ) => {
      const b = el('button');
      b.type = 'button';
      b.textContent = label;
      b.title = title;
      b.addEventListener('click', () => onClick(b));
      actions.append(b);
      return b;
    };
    act('Copy', 'Copy the code', b => {
      channel.post({type: 'copy', code});
      b.textContent = 'Copied';
      setTimeout(() => (b.textContent = 'Copy'), 1500);
    });
    if (env.host.editor) {
      act(
        'Insert',
        'Insert at the cursor of the editor (replaces the selection)',
        () => channel.post({type: 'insert', code}),
      );
      act('New file', 'Open the code in a new file', () =>
        channel.post({type: 'newFile', code, lang: languageId(lang)}),
      );
    }
    if (runnable(lang, code)) {
      const id = `${root.dataset['answer']}:${i}`;
      const title =
        env.host.runTitle ??
        (navigator.platform.startsWith('Mac')
          ? 'Run with suraes run, in the sandbox: only its own folder, no network'
          : 'Run with suraes run');
      const button = act('Run', title, b => {
        const r = env.runs.get(id);
        if (r && r.running) {
          channel.post({type: 'stopRun', id});
          return;
        }
        const next: Run = {
          out: '',
          status: 'Running…',
          running: true,
          button: b,
          block,
        };
        env.runs.set(id, next);
        drawRun(block, next);
        channel.post({type: 'run', id, code});
      });
      const r = env.runs.get(id);
      if (r) {
        r.button = button;
        r.block = block;
        drawRun(block, r);
      }
    }
  });
}
