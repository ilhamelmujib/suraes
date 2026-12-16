// <sx-step>: one tool call of an answer: its verb, what it is about (a link when it is
// one file of the project), and its result, folded.

import type {StepPart} from '../../chat-core/src/index.ts';
import {el, fileLink} from './dom.ts';
import type {ChatEnv} from './env.ts';

export class SxStep extends HTMLElement {
  private readonly details = el('details', 'step running');
  private readonly verb = el('span', 'step-verb');
  private readonly preview = el('span', 'step-preview');
  private readonly result = el('pre', 'step-result');

  /** Builds the step from its part (once). */
  init(p: StepPart, env: ChatEnv): this {
    const summary = el('summary');
    summary.append(el('span', 'step-dot'), this.verb);
    const target = el('span', 'step-target');
    target.textContent = p.target || '';
    summary.append(target, this.preview);
    this.details.append(summary, this.result);
    this.details.dataset['tool'] = p.tool;
    if (p.path) fileLink(target, env.channel, p.path, p.line);
    this.append(this.details);
    this.update(p);
    return this;
  }

  /** Shows the part as it is now: its verb, and its result once it came. */
  update(p: StepPart): void {
    this.verb.textContent = p.verb;
    if (!p.result) return;
    this.details.classList.remove('running');
    this.result.textContent = p.result.text;
    this.preview.textContent = p.result.preview;
    this.details.classList.toggle('failed', p.result.failed);
  }
}
