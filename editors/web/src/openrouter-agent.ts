// An agent over OpenRouter's chat completions, called from the page with the visitor's
// own key: the conversation is kept here, each message is sent with it, and the
// streamed answer becomes the chat's events. Nothing goes through a server of ours.

import type {
  AgentBackend,
  AgentCapabilities,
  AgentEvent,
  AgentExit,
  Choice,
  Disposable,
  Image,
  QuestionId,
} from '../../chat-core/src/index.ts';
import {SseReader} from './sse.ts';

export const OPENROUTER_API = 'https://openrouter.ai/api/v1';

/** The model the visitor chose, as OpenRouter lists it. */
export interface RouterModel {
  readonly id: string;
  readonly name: string;
  readonly context: number;
  readonly images: boolean;
}

type Part =
  {type: 'text'; text: string} | {type: 'image_url'; image_url: {url: string}};
interface Message {
  role: 'system' | 'user' | 'assistant';
  content: string | Part[];
}

/** One chunk of the stream, read field by field. */
interface Chunk {
  choices?: {
    delta?: {content?: string | null; reasoning?: string | null};
    finish_reason?: string | null;
  }[];
  usage?: {prompt_tokens?: number; completion_tokens?: number};
  error?: {code?: number; message?: string};
}

/** What the visitor reads for an HTTP error of OpenRouter. */
export function httpError(status: number, body: string): string {
  let message = '';
  try {
    message =
      (JSON.parse(body) as {error?: {message?: string}}).error?.message ?? '';
  } catch {
    message = body.slice(0, 200);
  }
  if (status === 401) {
    return 'OpenRouter did not accept the key: sign in again, or paste another key in the settings';
  }
  if (status === 429) {
    return "The free models' limit was reached (about 20 messages a minute and 50 a day without credits on OpenRouter): wait a little, or choose another model";
  }
  if (status === 402)
    return `OpenRouter: ${message || 'this model needs credits'}`;
  return `OpenRouter answered ${status}${message ? `: ${message}` : ''}`;
}

export class OpenRouterAgent implements AgentBackend {
  readonly sessionId = undefined;
  ready = false;
  private readonly key: string;
  private readonly model: RouterModel;
  private readonly system: string;
  private readonly fetchFn: typeof fetch;
  private readonly events = new Set<(e: AgentEvent) => void>();
  private messages: Message[] = [];
  private busy: AbortController | undefined;
  private stopped = false;

  constructor(
    key: string,
    model: RouterModel,
    system: string,
    fetchFn: typeof fetch = (...a) => fetch(...a),
  ) {
    this.key = key;
    this.model = model;
    this.system = system;
    this.fetchFn = fetchFn;
  }

  get capabilities(): AgentCapabilities {
    return {images: this.model.images, loadSession: false};
  }

  onEvent(listener: (e: AgentEvent) => void): Disposable {
    this.events.add(listener);
    return {dispose: () => this.events.delete(listener)};
  }

  /** A web request has no process that exits. */
  onExit(_listener: (x: AgentExit) => void): Disposable {
    return {dispose: () => {}};
  }

  private emit(e: AgentEvent): void {
    for (const l of [...this.events]) l(e);
  }

  start(): void {
    this.ready = true;
    this.emit({
      type: 'ready',
      model: this.model.name,
      context: this.model.context,
    });
  }

  send(text: string, images: readonly Image[] = []): boolean {
    if (!this.ready || this.busy) return false;
    if (images.length > 0 && !this.model.images) return false;
    const content: string | Part[] =
      images.length === 0
        ? text
        : [
            ...images.map((i): Part => ({
              type: 'image_url',
              image_url: {url: `data:${i.mime};base64,${i.data}`},
            })),
            {type: 'text', text},
          ];
    this.messages.push({role: 'user', content});
    const ctl = new AbortController();
    this.busy = ctl;
    this.stopped = false;
    void this.stream(ctl);
    return true;
  }

  private async stream(ctl: AbortController): Promise<void> {
    const started = Date.now();
    let text = '';
    let tokens: number | undefined;
    let used: number | undefined;
    let failed: string | undefined;
    const end = () => {
      this.busy = undefined;
      // what was written stays in the conversation, even when it was stopped
      if (text) this.messages.push({role: 'assistant', content: text});
      else if (failed) this.messages.pop();
      if (failed && !this.stopped) {
        this.emit({type: 'error', message: failed});
        return;
      }
      this.emit({
        type: 'done',
        seconds: (Date.now() - started) / 1000,
        tokens,
        used,
        size: this.model.context,
        stopped: this.stopped,
      });
    };
    const read = new SseReader(data => {
      if (data === '[DONE]') return;
      let c: Chunk;
      try {
        c = JSON.parse(data) as Chunk;
      } catch {
        return;
      }
      if (c.error) {
        failed = httpError(
          c.error.code ?? 500,
          JSON.stringify({error: c.error}),
        );
        return;
      }
      const d = c.choices?.[0]?.delta;
      if (d?.reasoning) this.emit({type: 'thinking', text: d.reasoning});
      if (d?.content) {
        text += d.content;
        this.emit({type: 'piece', text: d.content});
      }
      if (c.usage) {
        tokens = c.usage.completion_tokens;
        used = (c.usage.prompt_tokens ?? 0) + (c.usage.completion_tokens ?? 0);
        this.emit({type: 'usage', used, size: this.model.context});
      }
    });
    try {
      const res = await this.fetchFn(`${OPENROUTER_API}/chat/completions`, {
        method: 'POST',
        signal: ctl.signal,
        headers: {
          Authorization: `Bearer ${this.key}`,
          'Content-Type': 'application/json',
          'X-Title': 'suraes chat',
        },
        body: JSON.stringify({
          model: this.model.id,
          stream: true,
          messages: [{role: 'system', content: this.system}, ...this.messages],
        }),
      });
      if (!res.ok || !res.body) {
        failed = httpError(res.status, await res.text());
        end();
        return;
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      for (;;) {
        const {value, done} = await reader.read();
        if (done) break;
        read.push(value);
      }
      read.end();
    } catch (err) {
      if (!this.stopped) {
        failed = `OpenRouter could not be reached: ${(err as Error).message}`;
      }
    }
    end();
  }

  /** The visitor's model asks no questions. */
  answer(_id: QuestionId, _choice: Choice): boolean {
    return false;
  }

  stop(): boolean {
    if (!this.busy) return false;
    this.stopped = true;
    this.busy.abort();
    return true;
  }

  reset(): boolean {
    this.stop();
    this.messages = [];
    return true;
  }

  load(_sessionId: string): Promise<boolean> {
    return Promise.resolve(false);
  }

  autoEdits(_on: boolean): Promise<void> {
    return Promise.resolve();
  }

  dispose(): void {
    this.reset();
    this.ready = false;
  }
}
