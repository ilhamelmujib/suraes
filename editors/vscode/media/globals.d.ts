// What the chat's page gets from outside its own script: VS Code's webview API, and
// markdown.js (loaded before it). Types only.

import type {HostMessage, ViewMessage} from '../../chat-core/src/index.ts';
import type * as ChatCore from '../../chat-core/src/index.ts';

declare global {
  /** VS Code's handle of the webview: messages to the extension. */
  function acquireVsCodeApi(): {postMessage(message: ViewMessage): void};

  interface Window {
    /** chat-core, bundled for the page (dist/chat-core.js). */
    SuraesChatCore: typeof ChatCore;
    SuraesMarkdown: {
      /** Markdown as HTML; the code of each fenced block is pushed to `codes`. */
      render(src: string, codes: string[]): string;
      highlight(code: string, lang: string): string;
      escape(s: string): string;
    };
  }

  /** A message from the extension. */
  interface HostMessageEvent extends MessageEvent {
    readonly data: HostMessage;
  }
}

export {};
