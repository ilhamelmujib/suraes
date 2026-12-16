// The page's parts without a DOM: the event stream, the agent against a fake
// OpenRouter, the list of free models, and the sign-in's key exchange.

import assert from 'node:assert/strict';
import {test} from 'node:test';
import type {AgentEvent} from '../../chat-core/src/index.ts';
import {freeModels} from '../src/models.ts';
import {OpenRouterAgent, httpError} from '../src/openrouter-agent.ts';
import type {RouterModel} from '../src/openrouter-agent.ts';
import {finishSignIn, signInUrl} from '../src/openrouter-key.ts';
import {SseReader} from '../src/sse.ts';

const MODEL: RouterModel = {
  id: 'a/b:free',
  name: 'A B',
  context: 1000,
  images: false,
};

/** A fake `fetch` that answers with `chunks` as an event stream, and keeps the requests. */
function fakeFetch(chunks: string[], status = 200, seen: RequestInit[] = []) {
  return (async (_url: string | URL | Request, init?: RequestInit) => {
    seen.push(init ?? {});
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        for (const s of chunks) c.enqueue(new TextEncoder().encode(s));
        c.close();
      },
    });
    return new Response(status === 200 ? body : chunks.join(''), {status});
  }) as typeof fetch;
}

function until(agent: OpenRouterAgent, type: string): Promise<AgentEvent[]> {
  return new Promise(resolve => {
    const seen: AgentEvent[] = [];
    const sub = agent.onEvent(e => {
      seen.push(e);
      if (e.type === type || e.type === 'error') {
        sub.dispose();
        resolve(seen);
      }
    });
  });
}

void test('events: cut anywhere, comments skipped, the last one without a blank line', () => {
  const got: string[] = [];
  const r = new SseReader(d => got.push(d));
  r.push(': OPENROUTER PROCESSING\n\nda');
  r.push('ta: {"a":1}\r\n\ndata: x\ndata: y\n\ndata: [DONE]');
  r.end();
  assert.deepEqual(got, ['{"a":1}', 'x\ny', '[DONE]']);
});

void test('an answer: its pieces, its thinking, its usage, and done', async () => {
  const seen: RequestInit[] = [];
  const chunk = (o: object) => `data: ${JSON.stringify(o)}\n\n`;
  const agent = new OpenRouterAgent(
    'sk-test',
    MODEL,
    'SYSTEM',
    fakeFetch(
      [
        ': OPENROUTER PROCESSING\n\n',
        chunk({choices: [{delta: {reasoning: 'hmm'}}]}),
        chunk({choices: [{delta: {content: 'Hel'}}]}),
        chunk({choices: [{delta: {content: 'lo'}, finish_reason: 'stop'}]}),
        chunk({
          choices: [{delta: {}}],
          usage: {prompt_tokens: 10, completion_tokens: 2},
        }),
        'data: [DONE]\n\n',
      ],
      200,
      seen,
    ),
  );
  agent.start();
  const turn = until(agent, 'done');
  assert.ok(agent.send('hi', []));
  assert.ok(!agent.send('again', []), 'one message at a time');
  const events = await turn;
  assert.deepEqual(
    events.map(e => e.type),
    ['thinking', 'piece', 'piece', 'usage', 'done'],
  );
  const done = events.at(-1) as AgentEvent & {type: 'done'};
  assert.deepEqual(
    [done.tokens, done.used, done.size, done.stopped],
    [2, 12, 1000, false],
  );
  const body = JSON.parse(String(seen[0]?.body)) as {
    model: string;
    stream: boolean;
    messages: {role: string; content: string}[];
  };
  assert.equal(body.model, 'a/b:free');
  assert.equal(body.stream, true);
  assert.deepEqual(body.messages, [
    {role: 'system', content: 'SYSTEM'},
    {role: 'user', content: 'hi'},
  ]);
  assert.equal(
    (seen[0]?.headers as Record<string, string>).Authorization,
    'Bearer sk-test',
  );
  // the answer is part of the conversation that goes with the next message
  const next = until(agent, 'done');
  agent.send('more', []);
  await next;
  const second = JSON.parse(String(seen[1]?.body)) as {
    messages: {role: string; content: string}[];
  };
  assert.deepEqual(
    second.messages.slice(1).map(m => m.role),
    ['user', 'assistant', 'user'],
  );
  assert.equal(second.messages[2]?.content, 'Hello');
});

void test('errors: a refused key, the free limit, and one in the stream', async () => {
  const refused = new OpenRouterAgent(
    'bad',
    MODEL,
    '',
    fakeFetch(['{"error":{"code":401,"message":"No auth"}}'], 401),
  );
  refused.start();
  let turn = until(refused, 'done');
  refused.send('hi', []);
  let e = (await turn).at(-1);
  assert.equal(e?.type, 'error');
  assert.match((e as {message: string}).message, /did not accept the key/);
  assert.match(httpError(429, '{}'), /limit/);

  const broken = new OpenRouterAgent(
    'k',
    MODEL,
    '',
    fakeFetch([
      'data: {"choices":[{"delta":{"content":"par"}}]}\n\n',
      'data: {"error":{"code":502,"message":"Provider disconnected"},"choices":[{"delta":{"content":""},"finish_reason":"error"}]}\n\n',
    ]),
  );
  broken.start();
  turn = until(broken, 'done');
  broken.send('hi', []);
  e = (await turn).at(-1);
  assert.equal(e?.type, 'error');
  assert.match((e as {message: string}).message, /502.*Provider disconnected/);
});

void test('images go to a model that reads them, as parts before the text', async () => {
  const seen: RequestInit[] = [];
  const text = new OpenRouterAgent(
    'k',
    MODEL,
    '',
    fakeFetch(['data: [DONE]\n\n'], 200, seen),
  );
  text.start();
  assert.ok(
    !text.send('look', [{mime: 'image/png', data: 'AAA'}]),
    'a text model takes none',
  );
  const vision = new OpenRouterAgent(
    'k',
    {...MODEL, images: true},
    '',
    fakeFetch(['data: [DONE]\n\n'], 200, seen),
  );
  vision.start();
  const turn = until(vision, 'done');
  assert.ok(vision.send('look', [{mime: 'image/png', data: 'AAA'}]));
  await turn;
  const body = JSON.parse(String(seen[0]?.body)) as {
    messages: {content: unknown}[];
  };
  assert.deepEqual(body.messages[1]?.content, [
    {type: 'image_url', image_url: {url: 'data:image/png;base64,AAA'}},
    {type: 'text', text: 'look'},
  ]);
});

void test('free models: only `:free`, the preferred first, then the larger context', () => {
  const list = freeModels([
    {id: 'x/small:free', name: 'Small (free)', context_length: 8000},
    {id: 'x/paid', name: 'Paid', context_length: 99999},
    {
      id: 'x/big:free',
      name: 'Big',
      context_length: 64000,
      architecture: {input_modalities: ['text', 'image']},
    },
    {id: 'z-ai/glm-5.3:free', name: 'GLM 5.3', context_length: 1000},
  ]);
  assert.deepEqual(
    list.map(m => m.id),
    ['z-ai/glm-5.3:free', 'x/big:free', 'x/small:free'],
  );
  assert.equal(list[1]?.images, true);
  assert.equal(list[2]?.name, 'Small');
});

void test('sign-in: the address has the challenge; the code becomes a key', async () => {
  const session = new Map<string, string>();
  const store = {
    getItem: (k: string) => session.get(k) ?? null,
    setItem: (k: string, v: string) => void session.set(k, v),
    removeItem: (k: string) => void session.delete(k),
  };
  const url = new URL(await signInUrl('https://example.org/chat/', store));
  assert.equal(url.origin + url.pathname, 'https://openrouter.ai/auth');
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(
    url.searchParams.get('callback_url'),
    'https://example.org/chat/',
  );
  assert.match(
    url.searchParams.get('code_challenge') ?? '',
    /^[A-Za-z0-9_-]{43}$/,
  );
  const sent: RequestInit[] = [];
  const fetchFn = (async (_u: string | URL | Request, init?: RequestInit) => {
    sent.push(init ?? {});
    return new Response(JSON.stringify({key: 'sk-or-new'}));
  }) as typeof fetch;
  assert.equal(await finishSignIn('the-code', store, fetchFn), 'sk-or-new');
  const body = JSON.parse(String(sent[0]?.body)) as {
    code: string;
    code_verifier: string;
  };
  assert.equal(body.code, 'the-code');
  assert.ok(body.code_verifier.length >= 43);
  await assert.rejects(finishSignIn('again', store, fetchFn), /another tab/);
});
