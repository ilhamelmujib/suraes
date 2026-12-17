// The chat gate: the public chat page's door to 9router on the suraes server. It runs
// next to 9router, behind the HTTPS proxy, and makes the router safe to open to the
// web:
//
// - only the site's pages may call it (CORS, by Origin);
// - each visitor has a few messages a minute and a day, and all visitors together a
//   number a day, so the free providers' quota lasts;
// - only the models it lists, and the suraes knowledge (llms-full.txt) as the system
//   message, which it adds itself: it is a suraes assistant, not a free model for all;
//   with it, the sections of the documentation that match the question (knowledge.ts);
// - the router's key stays here, never in the page.
//
//     node gate.ts                    (configuration: the GATE_* variables below)
//
// GET /v1/models lists the models; POST /v1/chat/completions streams an answer (the
// OpenAI form); GET /health answers ok.

import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import type {IncomingMessage, Server, ServerResponse} from 'node:http';
import {homedir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {Knowledge, readFolder} from './knowledge.ts';
import type {Chunk} from './knowledge.ts';

export interface GateModel {
  readonly id: string;
  readonly name: string;
  readonly context: number;
  readonly images: boolean;
  /** What it does, for the page's Model dialog. */
  readonly description?: string;
}

export interface GateConfig {
  /** The router's API, as http://127.0.0.1:20128/v1. */
  readonly upstream: string;
  readonly key: string;
  /** The pages that may call (their origins). */
  readonly origins: readonly string[];
  readonly models: readonly GateModel[];
  /** The system message; a function so that it can be refreshed. */
  readonly system: () => string;
  /** The documentation that matches a question, for the system message ("" if none). */
  readonly knowledge?: (question: string) => string;
  readonly perMinute: number;
  readonly perDay: number;
  readonly totalPerDay: number;
  readonly maxTokens: number;
  /** The visitor's address from the proxy's header (CF-Connecting-IP, X-Forwarded-For),
   *  for requests that come from this machine. */
  readonly trustProxy: boolean;
  readonly fetchFn?: typeof fetch;
  readonly now?: () => number;
  readonly log?: (line: string) => void;
}

const MAX_BODY = 8 * 1024 * 1024;
const MAX_MESSAGES = 80;
const MAX_TEXT = 200_000;

/** The error a visitor reads (the page shows `message` as it is). */
class Refused extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

type Part =
  {type: 'text'; text: string} | {type: 'image_url'; image_url: {url: string}};
interface Message {
  role: 'user' | 'assistant';
  content: string | Part[];
}

/** The messages of the page, checked: users and the assistant only, text and images. */
export function checkMessages(raw: unknown, images: boolean): Message[] {
  if (!Array.isArray(raw) || raw.length === 0)
    throw new Refused(400, 'No message to answer');
  if (raw.length > MAX_MESSAGES)
    throw new Refused(
      400,
      'This conversation is too long for the free server: start a new chat',
    );
  let size = 0;
  const out: Message[] = [];
  for (const m of raw as {role?: unknown; content?: unknown}[]) {
    if (m.role !== 'user' && m.role !== 'assistant')
      throw new Refused(400, 'A message has an unknown role');
    if (typeof m.content === 'string') {
      size += m.content.length;
      out.push({role: m.role, content: m.content});
      continue;
    }
    if (!Array.isArray(m.content))
      throw new Refused(400, 'A message has no text');
    const parts: Part[] = [];
    for (const p of m.content as {
      type?: unknown;
      text?: unknown;
      image_url?: {url?: unknown};
    }[]) {
      if (p.type === 'text' && typeof p.text === 'string') {
        size += p.text.length;
        parts.push({type: 'text', text: p.text});
      } else if (
        p.type === 'image_url' &&
        images &&
        typeof p.image_url?.url === 'string' &&
        p.image_url.url.startsWith('data:image/')
      ) {
        parts.push({type: 'image_url', image_url: {url: p.image_url.url}});
      } else {
        throw new Refused(400, 'This model takes text only');
      }
    }
    out.push({role: m.role, content: parts});
  }
  if (size > MAX_TEXT)
    throw new Refused(
      400,
      'This conversation is too long for the free server: start a new chat',
    );
  return out;
}

/** Counts of messages: each visitor's by minute and by day, and the day's total. */
export class Limits {
  private readonly c: GateConfig;
  private day = '';
  private total = 0;
  private readonly daily = new Map<string, number>();
  private readonly recent = new Map<string, number[]>();

  constructor(config: GateConfig) {
    this.c = config;
  }

  /** Takes one message for `who`, or refuses it. */
  take(who: string, now: number): void {
    const day = new Date(now).toISOString().slice(0, 10);
    if (day !== this.day) {
      this.day = day;
      this.total = 0;
      this.daily.clear();
    }
    const minute = (this.recent.get(who) ?? []).filter(t => now - t < 60_000);
    if (minute.length >= this.c.perMinute)
      throw new Refused(429, 'Too many messages in a minute: wait a little');
    const today = this.daily.get(who) ?? 0;
    if (today >= this.c.perDay)
      throw new Refused(
        429,
        `That was today’s ${this.c.perDay} free messages: come back tomorrow`,
      );
    if (this.total >= this.c.totalPerDay)
      throw new Refused(
        429,
        'The free server has answered all it can today: come back tomorrow',
      );
    minute.push(now);
    this.recent.set(who, minute);
    this.daily.set(who, today + 1);
    this.total++;
    // old visitors leave the minute's table
    if (this.recent.size > 10_000) {
      for (const [k, v] of this.recent)
        if (v.every(t => now - t >= 60_000)) this.recent.delete(k);
    }
  }
}

/** What to look up in the documentation: the visitor's last two messages (a follow-up
 *  as "and in a file?" needs the one before). */
export function question(messages: readonly Message[]): string {
  return messages
    .filter(m => m.role === 'user')
    .slice(-2)
    .map(m =>
      typeof m.content === 'string'
        ? m.content
        : m.content.map(p => (p.type === 'text' ? p.text : '')).join('\n'),
    )
    .join('\n');
}

function visitor(req: IncomingMessage, trustProxy: boolean): string {
  const own = req.socket.remoteAddress ?? '';
  const local =
    own === '127.0.0.1' || own === '::1' || own === '::ffff:127.0.0.1';
  if (trustProxy && local) {
    const cf = req.headers['cf-connecting-ip'];
    if (typeof cf === 'string' && cf) return cf;
    const xff = req.headers['x-forwarded-for'];
    if (typeof xff === 'string' && xff) return xff.split(',')[0]!.trim();
  }
  return own;
}

async function body(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req as AsyncIterable<Buffer>) {
    size += c.length;
    if (size > MAX_BODY) throw new Refused(413, 'The message is too large');
    chunks.push(c);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
  } catch {
    throw new Refused(400, 'The request is not JSON');
  }
}

function send(res: ServerResponse, status: number, value: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(value));
}

/** The router's refusal, for the visitor. */
function upstreamError(status: number): Refused {
  if ([402, 403, 429, 503].includes(status))
    return new Refused(
      503,
      'The free models are busy or used up for now: try again later',
    );
  return new Refused(502, `The models' router answered ${status}`);
}

export function createGate(c: GateConfig): Server {
  const limits = new Limits(c);
  const fetchFn = c.fetchFn ?? ((...a) => fetch(...a));
  const now = c.now ?? Date.now;
  const log = c.log ?? (() => {});
  const upstream = c.upstream.replace(/\/+$/, '');

  return createServer((req, res) => {
    const origin = req.headers.origin;
    const allowed = typeof origin === 'string' && c.origins.includes(origin);
    if (allowed) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    const path = (req.url ?? '').split('?')[0];
    void (async () => {
      try {
        if (path === '/health') {
          send(res, 200, {ok: true});
          return;
        }
        if (req.method === 'OPTIONS') {
          if (!allowed) throw new Refused(403, 'Not from the suraes site');
          res.setHeader('Access-Control-Allow-Methods', 'GET, POST');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
          res.setHeader('Access-Control-Max-Age', '86400');
          res.statusCode = 204;
          res.end();
          return;
        }
        if (!allowed) throw new Refused(403, 'Not from the suraes site');
        if (req.method === 'GET' && path === '/v1/models') {
          send(res, 200, {data: c.models});
          return;
        }
        if (req.method !== 'POST' || path !== '/v1/chat/completions')
          throw new Refused(404, 'Not found');
        const asked = (await body(req)) as {
          model?: unknown;
          messages?: unknown;
        };
        const model = c.models.find(m => m.id === asked.model);
        if (!model) throw new Refused(400, 'This model is not offered');
        const messages = checkMessages(asked.messages, model.images);
        limits.take(visitor(req, c.trustProxy), now());

        const found = c.knowledge?.(question(messages)) ?? '';
        const system = found ? `${c.system()}\n\n${found}` : c.system();

        const ctl = new AbortController();
        res.on('close', () => ctl.abort());
        const started = now();
        const up = await fetchFn(`${upstream}/chat/completions`, {
          method: 'POST',
          signal: ctl.signal,
          headers: {
            Authorization: `Bearer ${c.key}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: model.id,
            stream: true,
            max_tokens: c.maxTokens,
            messages: [{role: 'system', content: system}, ...messages],
          }),
        });
        if (!up.ok || !up.body) {
          log(
            `chat ${model.id}: router ${up.status} ${(await up.text()).slice(0, 200)}`,
          );
          throw upstreamError(up.status);
        }
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-store');
        res.flushHeaders();
        const reader = up.body.getReader();
        for (;;) {
          const {value, done} = await reader.read();
          if (done) break;
          res.write(value);
        }
        res.end();
        log(`chat ${model.id}: ${((now() - started) / 1000).toFixed(1)} s`);
      } catch (err) {
        if (res.headersSent) {
          res.end();
          return;
        }
        if (err instanceof Refused) {
          send(res, err.status, {error: {message: err.message}});
          return;
        }
        if ((err as Error).name === 'AbortError') return;
        log(`error: ${(err as Error).message}`);
        send(res, 502, {
          error: {message: 'The models’ router could not be reached'},
        });
      }
    })();
  });
}

// ---------- run from the command line ----------

/** What the page's Run can do, after the language: the model writes programs that run
 *  there (GATE_SYSTEM_NOTE replaces it). */
export const RUN_NOTE =
  "About this chat: each suraes code block you write has a Run button that runs it in the visitor's browser, with the WebAssembly build of suraes. There are no files, no command-line arguments, no standard input and no network there. Unless the question asks for those, write programs that run as they are: put sample data in the program itself (a string literal for a text, an array for numbers) and print the result.";

function env(name: string, fallback: string): string {
  const v = process.env[name];
  return v === undefined || v === '' ? fallback : v;
}

async function main(): Promise<void> {
  const keyFile = env(
    'GATE_KEY_FILE',
    `${homedir()}/.config/suraes/9router.key`,
  );
  const systemUrl = env(
    'GATE_SYSTEM_URL',
    'https://ilhamelmujib.github.io/suraes/llms-full.txt',
  );
  let system = '';
  const refresh = async () => {
    try {
      const r = await fetch(systemUrl);
      if (r.ok) system = await r.text();
      else console.error(`gate: ${systemUrl}: ${r.status}`);
    } catch (err) {
      console.error(`gate: ${systemUrl}: ${(err as Error).message}`);
    }
  };
  // the documentation by section: the site's (reference, errors, standard library) and
  // the gate's own folder (the packages' READMEs, from a repository that is not public)
  const knowledgeUrl = env(
    'GATE_KNOWLEDGE_URL',
    'https://ilhamelmujib.github.io/suraes/chat/knowledge.json',
  );
  const knowledgeDir = env(
    'GATE_KNOWLEDGE_DIR',
    `${homedir()}/suraes-chat-gate/knowledge`,
  );
  const budget = Number(env('GATE_KNOWLEDGE_CHARS', '10000'));
  let site: Chunk[] = [];
  let knowledge = new Knowledge(readFolder(knowledgeDir));
  const learn = async () => {
    try {
      const r = await fetch(knowledgeUrl);
      if (r.ok) site = ((await r.json()) as {chunks: Chunk[]}).chunks;
      else console.error(`gate: ${knowledgeUrl}: ${r.status}`);
    } catch (err) {
      console.error(`gate: ${knowledgeUrl}: ${(err as Error).message}`);
    }
    knowledge = new Knowledge([...site, ...readFolder(knowledgeDir)]);
    console.log(`gate: ${knowledge.chunks.length} sections of documentation`);
  };
  await Promise.all([refresh(), learn()]);
  setInterval(() => void Promise.all([refresh(), learn()]), 3600_000).unref();
  const models = JSON.parse(
    env(
      'GATE_MODELS',
      '[{"id":"suraes","name":"9Router · Fallback","context":32768,"images":false}]',
    ),
  ) as GateModel[];
  const gate = createGate({
    upstream: env('GATE_UPSTREAM', 'http://127.0.0.1:20128/v1'),
    key: readFileSync(keyFile, 'utf8').trim(),
    origins: env('GATE_ORIGINS', 'https://ilhamelmujib.github.io').split(','),
    models,
    system: () =>
      (system ||
        'You are the assistant of the suraes programming language. Answer in the language of the question.') +
      '\n\n' +
      env('GATE_SYSTEM_NOTE', RUN_NOTE),
    knowledge: q => knowledge.context(q, budget),
    perMinute: Number(env('GATE_PER_MINUTE', '6')),
    perDay: Number(env('GATE_PER_DAY', '40')),
    totalPerDay: Number(env('GATE_TOTAL_PER_DAY', '800')),
    maxTokens: Number(env('GATE_MAX_TOKENS', '4096')),
    trustProxy: env('GATE_TRUST_PROXY', '1') === '1',
    log: line => console.log(`${new Date().toISOString()} ${line}`),
  });
  const host = env('GATE_HOST', '127.0.0.1');
  const port = Number(env('GATE_PORT', '20130'));
  gate.listen(port, host, () =>
    console.log(
      `gate: http://${host}:${port}/v1 → ${env('GATE_UPSTREAM', 'http://127.0.0.1:20128/v1')}`,
    ),
  );
}

// started as a program (node gate.ts), not imported by the tests
if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
