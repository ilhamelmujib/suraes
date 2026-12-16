// A list of listeners, for an agent's `onEvent` and `onExit`.

import type {Disposable} from '../../../chat-core/src/index.ts';

export class Listeners<T> {
  private readonly all = new Set<(value: T) => void>();

  add(listener: (value: T) => void): Disposable {
    this.all.add(listener);
    return {dispose: () => this.all.delete(listener)};
  }

  fire(value: T): void {
    for (const l of [...this.all]) l(value);
  }
}

/** The last lines of a process's stderr kept: enough to say why it stopped. */
export function keepTail(text: string): string {
  return text.slice(-4000);
}
