// An agent over the chat gate (gate/gate.ts), the suraes server's door to its router:
// OpenAI's chat completions, streamed. The conversation is kept here and each message
// is sent with it; the gate adds the language (llms-full.txt) as the system message.
// The streamed answer becomes the chat's events.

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

/** A model the gate offers. */
export interface RouterModel {
  readonly id: string;
  readonly name: string;
  readonly context: number;
  readonly images: boolean;
  /** What the server says it does (a router's strategy), if anything. */
  readonly description?: string;
}

type Part =
  {type: 'text'; text: string} | {type: 'image_url'; image_url: {url: string}};
interface Message {
  role: 'user' | 'assistant';
  content: string | Part[];
}

/** One chunk of the stream, read field by field. */
interface Chunk {
  /** The model that answered: 9router names the model of the combo it chose. */
  model?: unknown;
  choices?: {
    /** The thinking: `reasoning_content` from 9router (DeepSeek's name), `reasoning` from others. */
    delta?: {
      content?: unknown;
      reasoning?: unknown;
      reasoning_content?: unknown;
    };
    finish_reason?: string | null;
  }[];
  usage?: {prompt_tokens?: number; completion_tokens?: number};
  error?: {code?: number; message?: string};
}

/** A model's name without its provider's path: `@cf/qwen/qwen2.5-coder-32b-instruct` is
 *  `qwen2.5-coder-32b-instruct`. */
export function shortModel(model: string): string {
  return model.split('/').filter(Boolean).at(-1) ?? model;
}

/** What the visitor reads for an HTTP error: the gate writes its messages for them. */
export function httpError(status: number, body: string): string {
  let message = '';
  try {
    message =
      (JSON.parse(body) as {error?: {message?: string}}).error?.message ?? '';
  } catch {
    message = body.slice(0, 200);
  }
  if (message) return message;
  if (status === 429)
    return 'Too many messages: wait a little, or come back tomorrow';
  return `The chat server answered ${status}`;
}

/** A piece of the stream as text: some providers send a number token as a JSON
 *  number (`"content": 1`); anything else is no text. */
export function asText(v: unknown): string {
  if (typeof v === 'string') return v;
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return '';
}

export class ChatAgent implements AgentBackend {
  readonly sessionId = undefined;
  ready = false;
  private readonly api: string;
  private readonly model: RouterModel;
  private readonly fetchFn: typeof fetch;
  private readonly events = new Set<(e: AgentEvent) => void>();
  private messages: Message[] = [];
  private busy: AbortController | undefined;
  private stopped = false;

  /** `api`: the gate's address, as `https://host/v1`. */
  constructor(
    api: string,
    model: RouterModel,
    fetchFn: typeof fetch = (...a) => fetch(...a),
  ) {
    this.api = api.replace(/\/+$/, '');
    this.model = model;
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

  /** Asks again, once, when the model only thought and wrote nothing (free models
   *  do, sometimes); `again`: this is that second time. */
  private async stream(ctl: AbortController, again = false): Promise<void> {
    const started = Date.now();
    let text = '';
    let tokens: number | undefined;
    let used: number | undefined;
    // some providers send usage in every chunk, the prompt only in the first
    let prompt = 0;
    let failed: string | undefined;
    // the model 9router sent this request to, told once
    let routed = '';
    const end = () => {
      if (!text && !failed && !this.stopped && !again) {
        // the thinking of the first try stays on the page; the answer follows it
        this.emit({
          type: 'thinking',
          text: '\n\n(no answer came: asking again)\n\n',
        });
        void this.stream(ctl, true);
        return;
      }
      if (!text && !failed && !this.stopped)
        failed =
          'The model wrote no answer, twice: send it again, or choose another router in the Model dialog';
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
      const answered =
        typeof c.model === 'string' ? shortModel(c.model.trim()) : '';
      if (answered && answered !== routed && answered !== this.model.id) {
        routed = answered;
        this.emit({
          type: 'routed',
          models: [{model: answered, count: 1}],
          latest: answered,
        });
      }
      const d = c.choices?.[0]?.delta;
      const thought = asText(d?.reasoning_content) || asText(d?.reasoning);
      if (thought) this.emit({type: 'thinking', text: thought});
      const piece = asText(d?.content);
      if (piece) {
        text += piece;
        this.emit({type: 'piece', text: piece});
      }
      if (c.usage) {
        prompt = Math.max(prompt, c.usage.prompt_tokens ?? 0);
        tokens = Math.max(tokens ?? 0, c.usage.completion_tokens ?? 0);
        used = prompt + tokens;
        this.emit({type: 'usage', used, size: this.model.context});
      }
    });
    try {
      const res = await this.fetchFn(`${this.api}/chat/completions`, {
        method: 'POST',
        signal: ctl.signal,
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          model: this.model.id,
          stream: true,
          messages: this.messages,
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
        failed = `The chat server could not be reached: ${(err as Error).message}`;
      }
    }
    end();
  }

  /** The model asks no questions. */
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
