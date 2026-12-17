// The page's parts without a DOM: the event stream, the agent against a fake gate,
// and the gate's list of models.

import assert from 'node:assert/strict';
import {test} from 'node:test';
import type {AgentEvent} from '../../chat-core/src/index.ts';
import {ChatAgent, asText, httpError, shortModel} from '../src/chat-agent.ts';
import type {RouterModel} from '../src/chat-agent.ts';
import {readModels} from '../src/models.ts';
import {SseReader} from '../src/sse.ts';

const API = 'https://gate.test/v1';
const MODEL: RouterModel = {
  id: 'suraes',
  name: 'suraes (free)',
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

function until(agent: ChatAgent, type: string): Promise<AgentEvent[]> {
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
  const agent = new ChatAgent(
    'https://gate.test/v1/',
    MODEL,
    fakeFetch(
      [
        ': OPENROUTER PROCESSING\n\n',
        chunk({choices: [{delta: {reasoning: 'hmm'}}]}),
        chunk({choices: [{delta: {content: 'Hel'}}]}),
        chunk({choices: [{delta: {content: 'lo '}}]}),
        // a number token as a JSON number (Cloudflare's models through 9router)
        chunk({choices: [{delta: {content: 1}}]}),
        chunk({choices: [{delta: {content: 0}, finish_reason: 'stop'}]}),
        chunk({
          choices: [{delta: {}}],
          usage: {prompt_tokens: 10, completion_tokens: 2},
        }),
        // some providers repeat the usage with the prompt left out
        chunk({
          choices: [{delta: {}}],
          usage: {prompt_tokens: 0, completion_tokens: 2},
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
    ['thinking', 'piece', 'piece', 'piece', 'piece', 'usage', 'usage', 'done'],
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
  assert.equal(body.model, 'suraes');
  assert.equal(body.stream, true);
  // no system message and no key: the gate adds the one and keeps the other
  assert.deepEqual(body.messages, [{role: 'user', content: 'hi'}]);
  assert.equal(
    (seen[0]?.headers as Record<string, string>).Authorization,
    undefined,
  );
  // the answer is part of the conversation that goes with the next message
  const next = until(agent, 'done');
  agent.send('more', []);
  await next;
  const second = JSON.parse(String(seen[1]?.body)) as {
    messages: {role: string; content: string}[];
  };
  assert.deepEqual(
    second.messages.map(m => m.role),
    ['user', 'assistant', 'user'],
  );
  assert.equal(second.messages[1]?.content, 'Hello 10');
  assert.deepEqual(
    [asText('a'), asText(0), asText(null), asText({}), asText(NaN)],
    ['a', '0', '', '', ''],
  );
});

void test("errors: the gate's own message, the limit, and one in the stream", async () => {
  const refused = new ChatAgent(
    API,
    MODEL,
    fakeFetch(
      [
        '{"error":{"message":"That was today’s 40 free messages: come back tomorrow"}}',
      ],
      429,
    ),
  );
  refused.start();
  let turn = until(refused, 'done');
  refused.send('hi', []);
  let e = (await turn).at(-1);
  assert.equal(e?.type, 'error');
  assert.match((e as {message: string}).message, /come back tomorrow/);
  assert.match(httpError(429, '{}'), /Too many messages/);
  assert.match(httpError(502, 'Bad Gateway'), /Bad Gateway/);

  const broken = new ChatAgent(
    API,
    MODEL,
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
  assert.match((e as {message: string}).message, /Provider disconnected/);
});

void test('images go to a model that reads them, as parts before the text', async () => {
  const seen: RequestInit[] = [];
  const text = new ChatAgent(
    API,
    MODEL,
    fakeFetch(['data: [DONE]\n\n'], 200, seen),
  );
  text.start();
  assert.ok(
    !text.send('look', [{mime: 'image/png', data: 'AAA'}]),
    'a text model takes none',
  );
  const vision = new ChatAgent(
    API,
    {...MODEL, images: true},
    fakeFetch(['data: [DONE]\n\n'], 200, seen),
  );
  vision.start();
  const turn = until(vision, 'done');
  assert.ok(vision.send('look', [{mime: 'image/png', data: 'AAA'}]));
  await turn;
  const body = JSON.parse(String(seen[0]?.body)) as {
    messages: {content: unknown}[];
  };
  assert.deepEqual(body.messages[0]?.content, [
    {type: 'image_url', image_url: {url: 'data:image/png;base64,AAA'}},
    {type: 'text', text: 'look'},
  ]);
});

void test("models: the gate's list, read field by field", () => {
  const list = readModels([
    {id: 'suraes', name: 'suraes (free)', context: 32768},
    {id: 'eyes', images: true},
    {id: 42},
    {name: 'no id'},
  ]);
  assert.deepEqual(list, [
    {id: 'suraes', name: 'suraes (free)', context: 32768, images: false},
    {id: 'eyes', name: 'eyes', context: 32768, images: true},
  ]);
});

void test('the model 9router chose: told once, from the chunks', async () => {
  const chunk = (o: object) => `data: ${JSON.stringify(o)}\n\n`;
  const agent = new ChatAgent(
    API,
    MODEL,
    fakeFetch([
      chunk({model: 'deepseek-v4.1-flash-free', choices: [{delta: {}}]}),
      chunk({
        model: 'deepseek-v4.1-flash-free',
        choices: [{delta: {content: 'ok'}}],
      }),
      chunk({model: 'suraes', choices: [{delta: {}, finish_reason: 'stop'}]}),
      'data: [DONE]\n\n',
    ]),
  );
  agent.start();
  const done = until(agent, 'done');
  agent.send('hi');
  const routed = (await done).filter(e => e.type === 'routed');
  assert.deepEqual(routed, [
    {
      type: 'routed',
      models: [{model: 'deepseek-v4.1-flash-free', count: 1}],
      latest: 'deepseek-v4.1-flash-free',
    },
  ]);
});

void test('a model shown without its provider path', () => {
  assert.equal(
    shortModel('@cf/qwen/qwen2.5-coder-32b-instruct'),
    'qwen2.5-coder-32b-instruct',
  );
  assert.equal(
    shortModel('deepseek-v4.1-flash-free'),
    'deepseek-v4.1-flash-free',
  );
});

void test("models: a router's description, when the gate gives one", () => {
  const [a, b] = readModels([
    {id: 'x', name: 'X', description: 'tries in order'},
    {id: 'y', name: 'Y', description: ''},
  ]);
  assert.equal(a?.description, 'tries in order');
  assert.equal(b?.description, undefined);
});

/** A fake `fetch` that answers each request with the next of `answers`. */
function fakeFetches(answers: string[][], seen: RequestInit[] = []) {
  let i = 0;
  return (async (url: string | URL | Request, init?: RequestInit) => {
    const chunks = answers[Math.min(i++, answers.length - 1)]!;
    return fakeFetch(chunks, 200, seen)(url, init);
  }) as typeof fetch;
}

const data = (o: object) => `data: ${JSON.stringify(o)}\n\n`;
const THOUGHT_ONLY = [
  data({choices: [{delta: {reasoning_content: 'let me think'}}]}),
  data({choices: [{delta: {}, finish_reason: 'stop'}]}),
  'data: [DONE]\n\n',
];

void test('9router’s reasoning_content is thinking; a thought with no answer is asked again', async () => {
  const seen: RequestInit[] = [];
  const agent = new ChatAgent(
    API,
    MODEL,
    fakeFetches(
      [
        THOUGHT_ONLY,
        [data({choices: [{delta: {content: 'Hi'}}]}), 'data: [DONE]\n\n'],
      ],
      seen,
    ),
  );
  agent.start();
  const turn = until(agent, 'done');
  agent.send('hi', []);
  const events = await turn;
  assert.deepEqual(
    events.map(e => e.type),
    ['thinking', 'thinking', 'piece', 'done'],
  );
  assert.equal((events[0] as {text: string}).text, 'let me think');
  assert.equal(seen.length, 2);
  // the same conversation both times
  assert.equal(String(seen[0]?.body), String(seen[1]?.body));
});

void test('no answer twice: an error, and the message leaves the conversation', async () => {
  const seen: RequestInit[] = [];
  const agent = new ChatAgent(API, MODEL, fakeFetches([THOUGHT_ONLY], seen));
  agent.start();
  const turn = until(agent, 'done');
  agent.send('hi', []);
  const events = await turn;
  const last = events.at(-1) as {type: string; message: string};
  assert.equal(last.type, 'error');
  assert.match(last.message, /no answer, twice/);
  assert.equal(seen.length, 2);
  const next = until(agent, 'done');
  agent.send('again', []);
  await next;
  const body = JSON.parse(String(seen[2]?.body)) as {messages: unknown[]};
  assert.deepEqual(body.messages, [{role: 'user', content: 'again'}]);
});
