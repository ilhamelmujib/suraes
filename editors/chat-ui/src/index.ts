// The chat's view: Web Components (`sx-*`) on chat-core. A host defines them once with
// `defineElements`, puts an <sx-chat> in its page, and connects it to a HostChannel.

import {SxAnswer} from './answer.ts';
import {SxChat} from './chat.ts';
import {SxComposer} from './composer.ts';
import {SxQuestion} from './question.ts';
import {SxStep} from './step.ts';

export {SxAnswer, SxChat, SxComposer, SxQuestion, SxStep};
export {LocalChannel, windowChannel} from './host-channel.ts';
export type {Disposable, HostChannel} from './host-channel.ts';
export {escape, highlight, render} from './markdown.ts';

/** Defines the chat's elements (once; again is harmless). */
export function defineElements(): void {
  const all: [string, CustomElementConstructor][] = [
    ['sx-chat', SxChat],
    ['sx-answer', SxAnswer],
    ['sx-composer', SxComposer],
    ['sx-question', SxQuestion],
    ['sx-step', SxStep],
  ];
  for (const [name, type] of all)
    if (!customElements.get(name)) customElements.define(name, type);
}
