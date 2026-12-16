// How the view talks with its host: messages out, messages in. The VS Code webview is
// one channel; the public page gives its own. The view never asks which host it is in.

import type {HostMessage, ViewMessage} from '../../chat-core/src/index.ts';

export interface Disposable {
  dispose(): void;
}

export interface HostChannel {
  post(message: ViewMessage): void;
  onMessage(listener: (message: HostMessage) => void): Disposable;
}

/** A channel over `window` messages, posting with `post` (VS Code's `postMessage`). */
export function windowChannel(
  post: (message: ViewMessage) => void,
): HostChannel {
  return {
    post,
    onMessage(listener) {
      const on = (ev: MessageEvent<HostMessage>) => listener(ev.data);
      window.addEventListener('message', on);
      return {dispose: () => window.removeEventListener('message', on)};
    },
  };
}

/** A channel inside the page, for a host written in the page itself (and for tests):
 *  `send` gives the view a host message; `sent` has what the view posted. */
export class LocalChannel implements HostChannel {
  readonly sent: ViewMessage[] = [];
  private readonly listeners = new Set<(m: HostMessage) => void>();
  private readonly onPost: ((m: ViewMessage) => void) | undefined;
  constructor(onPost?: (m: ViewMessage) => void) {
    this.onPost = onPost;
  }

  post(message: ViewMessage): void {
    this.sent.push(message);
    this.onPost?.(message);
  }

  onMessage(listener: (m: HostMessage) => void): Disposable {
    this.listeners.add(listener);
    return {dispose: () => this.listeners.delete(listener)};
  }

  send(message: HostMessage): void {
    for (const l of this.listeners) l(message);
  }
}
