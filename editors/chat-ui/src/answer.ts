// <sx-answer>: an answer of the agent, drawn from chat-core's model of it. The live
// answer folds each event in with `apply`; an answer of the history is `show`n whole.
// Both draw with the same code, so the history looks as the answer did.

import {
  EMPTY_ANSWER,
  doneText,
  hasText,
  update,
  viaText,
} from '../../chat-core/src/index.ts';
import type {Answer, AnswerPart, TurnEvent} from '../../chat-core/src/index.ts';
import {addCodeButtons} from './code-blocks.ts';
import {el} from './dom.ts';
import type {ChatEnv} from './env.ts';
import {render} from './markdown.ts';
import {SxQuestion} from './question.ts';
import {SxStep} from './step.ts';

/** A part was left out of a switch: a type error; at run time it is passed over. */
function passOver(_part: never): void {}

export class SxAnswer extends HTMLElement {
  model: Answer = EMPTY_ANSWER;
  private env!: ChatEnv;
  private restored = false;
  private readonly nodes: HTMLElement[] = [];
  private readonly dirty = new Set<number>();
  private waiting: HTMLElement | null = null;
  private details: HTMLDetailsElement | null = null;
  private started = 0;
  private thoughtFor = 0;
  private frame = 0;
  /** Asks to scroll the messages down (`force`: even when not at the end). */
  onScroll: (force: boolean) => void = () => {};
  /** Whether the messages are scrolled to (near) their end. */
  atEnd: () => boolean = () => true;

  /** `restored`: an answer of the history, drawn at once and whole. */
  init(env: ChatEnv, restored: boolean): this {
    this.env = env;
    this.restored = restored;
    this.className = restored ? 'msg assistant' : 'msg assistant writing';
    this.started = performance.now();
    return this;
  }

  /** Folds event `e` in and draws what changed. */
  apply(e: TurnEvent): void {
    const before = this.model;
    this.model = update(before, e);
    if (this.model !== before) this.sync(before);
  }

  /** Draws `answer` whole (an answer of the history), with how it ended. */
  show(answer: Answer): void {
    this.model = answer;
    this.sync(EMPTY_ANSWER);
    this.drawEnd();
  }

  /** Whether question `id` was asked in this answer. */
  asked(id: string | number): boolean {
    return this.model.parts.some(
      p => (p.kind === 'edit' || p.kind === 'permission') && p.event.id === id,
    );
  }

  /** Ends the live answer: its last text, then how it ended. */
  finish(): void {
    if (this.frame) cancelAnimationFrame(this.frame);
    this.renderText();
    this.drawEnd();
  }

  /** Before anything came: the dots. */
  start(): void {
    this.syncWaiting();
  }

  private sync(before: Answer): void {
    const a = this.model;
    if (a.thinking !== before.thinking) this.drawThinking();
    a.parts.forEach((p, i) => {
      const node = this.nodes[i];
      if (!node) {
        const made = this.partEl(p);
        this.nodes.push(made);
        this.append(made);
        if (p.kind === 'text') this.dirty.add(i);
      } else if (p !== before.parts[i]) {
        if (p.kind === 'text') this.dirty.add(i);
        else if (p.kind === 'step' && node instanceof SxStep) node.update(p);
        else if (
          (p.kind === 'edit' || p.kind === 'permission') &&
          node instanceof SxQuestion
        )
          node.update(p);
      }
    });
    if (this.dirty.size > 0) {
      if (this.restored) this.renderText();
      else if (!this.frame)
        this.frame = requestAnimationFrame(() => this.renderText());
    }
    this.syncWaiting();
    // a question is scrolled to; the rest only when the page is at its end
    const added = a.parts.slice(before.parts.length);
    if (!this.restored)
      this.onScroll(
        added.some(p => p.kind === 'edit' || p.kind === 'permission'),
      );
  }

  private partEl(p: AnswerPart): HTMLElement {
    switch (p.kind) {
      case 'text':
        return el('div', 'md');
      case 'notice': {
        const n = el('div', 'notice');
        n.textContent = p.text;
        return n;
      }
      case 'step':
        return (document.createElement('sx-step') as SxStep).init(p, this.env);
      case 'edit':
      case 'permission':
        return (document.createElement('sx-question') as SxQuestion).init(
          p,
          this.env,
          this.restored,
        );
      default:
        passOver(p);
        return el('div');
    }
  }

  /** The dots that say an answer is coming: before anything, and after a step's result. */
  private syncWaiting(): void {
    const parts = this.model.parts;
    const last = parts[parts.length - 1];
    const want =
      !this.restored &&
      !this.model.end &&
      (!last || (last.kind === 'step' && Boolean(last.result)));
    if (want && !this.waiting) {
      this.waiting = el('div', 'waiting');
      this.append(this.waiting);
    } else if (!want && this.waiting) {
      this.waiting.remove();
      this.waiting = null;
    } else if (want && this.waiting && this.waiting !== this.lastChild) {
      this.append(this.waiting);
    }
  }

  private drawThinking(): void {
    if (!this.details) {
      this.details = el('details', 'thinking');
      this.details.append(
        el('summary', '', this.restored ? 'Thoughts' : 'Thinking…'),
        el('div', 'think-text'),
      );
      this.insertBefore(this.details, this.firstChild);
    }
    const text = this.details.querySelector('.think-text');
    if (text) text.textContent = this.model.thinking.trim();
  }

  private summary(text: string): void {
    const s = this.details?.querySelector('summary');
    if (s) s.textContent = text;
  }

  /** Renders the text parts that changed (Markdown, then the code blocks' buttons). */
  private renderText(): void {
    this.frame = 0;
    const stick = this.atEnd();
    for (const i of this.dirty) {
      const p = this.model.parts[i];
      const node = this.nodes[i];
      if (!p || p.kind !== 'text' || !node) continue;
      const codes: string[] = [];
      node.innerHTML = render(p.text, codes);
      addCodeButtons(node, codes, this.env);
    }
    this.dirty.clear();
    // how long the model thought: until its first text
    if (
      this.details &&
      !this.thoughtFor &&
      !this.restored &&
      hasText(this.model)
    ) {
      this.thoughtFor = (performance.now() - this.started) / 1000;
      this.summary(`Thought for ${Math.max(1, Math.round(this.thoughtFor))} s`);
    }
    if (stick && !this.restored) this.onScroll(true);
  }

  /** How the answer ended, under it: the time and context (or tokens and speed), the
   *  models 9router used, an error, or that nothing came. */
  private drawEnd(): void {
    const a = this.model;
    const end = a.end;
    this.classList.remove('writing');
    if (this.waiting) {
      this.waiting.remove();
      this.waiting = null;
    }
    if (this.details && !this.thoughtFor && !this.restored)
      this.summary('Thinking (stopped)');
    const error =
      end?.kind === 'error'
        ? end.message
        : end?.kind === 'interrupted' && end.wrote
          ? 'Stopped (the window was closed).'
          : '';
    // no text and no question at all: say so
    if (
      !error &&
      !hasText(a) &&
      !a.parts.some(p => p.kind === 'edit' || p.kind === 'permission')
    ) {
      const stopped = end?.kind === 'done' && end.event.stopped;
      this.append(
        el(
          'div',
          'meta',
          stopped ? 'Stopped before the answer started.' : '(no answer)',
        ),
      );
    }
    if (error) {
      const n = el('div', 'notice error');
      n.textContent = error;
      this.append(n);
    } else if (end?.kind === 'done') {
      const meta = el('div', 'meta', doneText(end.event));
      if (end.event.tokens === undefined && a.routed.length) {
        meta.append(
          document.createTextNode(' · via '),
          el('span', 'via', viaText(a.routed)),
        );
        meta.title =
          "The models 9router sent this answer's requests to, and how many requests each";
      }
      this.append(meta);
    }
  }
}
