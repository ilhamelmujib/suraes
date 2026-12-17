// The page's host (src/web-host.ts) against fakes: the server down, then up; what the
// page tells the view about itself; a message and its answer kept in the history; Run; a
// conversation of the last visit drawn again and sent along with the next message.

import assert from 'node:assert/strict';
import {test} from 'node:test';
import type {
  AgentBackend,
  AgentEvent,
  HostMessage,
  Session,
} from '../../chat-core/src/index.ts';
import type {RouterModel} from '../src/chat-agent.ts';
import type {WebSessionStore} from '../src/session-store.ts';
import {PAGE_HOST, WebHost, useModel} from '../src/web-host.ts';
import {ago} from '../src/dialogs.ts';
import type {Checked} from '../src/code-runs.ts';

const MODELS: RouterModel[] = [
  {id: 'a:free', name: 'A', context: 1000, images: false},
  {id: 'b:free', name: 'B', context: 2000, images: true},
];

class FakeAgent implements AgentBackend {
  readonly capabilities = {images: false, loadSession: false};
  readonly sessionId = undefined;
  ready = false;
  sent: string[] = [];
  private l: ((e: AgentEvent) => void) | undefined;
  readonly model: RouterModel;
  constructor(model: RouterModel) {
    this.model = model;
  }
  onEvent(l: (e: AgentEvent) => void) {
    this.l = l;
    return {dispose: () => {}};
  }
  onExit() {
    return {dispose: () => {}};
  }
  fire(e: AgentEvent) {
    this.l?.(e);
  }
  start() {
    this.ready = true;
    this.fire({type: 'ready'});
  }
  send(text: string) {
    this.sent.push(text);
    return true;
  }
  answer() {
    return false;
  }
  stop() {
    return true;
  }
  reset() {
    return true;
  }
  load() {
    return Promise.resolve(false);
  }
  autoEdits() {
    return Promise.resolve();
  }
  dispose() {}
}

function setup(
  local = new Map<string, string>(),
  up = true,
  check?: (code: string) => Promise<Checked | null>,
) {
  const posted: HostMessage[] = [];
  const agents: FakeAgent[] = [];
  const runs: string[] = [];
  const saved = new Map<string, Session>();
  let settingsOpened = 0;
  let n = 0;
  const store: WebSessionStore = {
    list: async () => [],
    load: async id => saved.get(id),
    save: async s => void saved.set(s.id, structuredClone(s)),
    delete: async id => void saved.delete(id),
  };
  const host = new WebHost({
    post: m => posted.push(m),
    store,
    local: {
      getItem: k => local.get(k) ?? null,
      setItem: (k, v) => void local.set(k, v),
      removeItem: k => void local.delete(k),
    },
    makeAgent: model => {
      const a = new FakeAgent(model);
      agents.push(a);
      return a;
    },
    models: async () => {
      if (!up) throw new Error('The chat server could not be reached');
      return MODELS;
    },
    runs: {
      run: id => void runs.push(id),
      stop: () => {},
      stopAll: () => {},
      ...(check ? {check} : {}),
    },
    openSettings: () => void settingsOpened++,
    copy: async () => {},
    openLink: () => {},
    newSession: () => ({
      id: `s${++n}`,
      title: '',
      created: '',
      updated: '',
      model: '',
      turns: [],
    }),
  });
  const last = (type: string) => posted.filter(m => m.type === type).at(-1);
  return {
    host,
    posted,
    agents,
    runs,
    saved,
    local,
    last,
    settings: () => settingsOpened,
  };
}

void test('the server down: the view hears what the page offers, and why', async () => {
  const t = setup(new Map(), false);
  await t.host.onMessage({type: 'ready'});
  assert.deepEqual(t.posted[0], {type: 'host', host: PAGE_HOST});
  const st = t.last('status') as {state: string; message: string};
  assert.deepEqual(
    [st.state, st.message],
    ['error', 'The chat server could not be reached'],
  );
  assert.equal(t.agents.length, 0);
  await t.host.onMessage({type: 'send', text: 'hi', images: []});
  assert.equal(t.settings(), 1, 'a message without a model opens the settings');
});

void test('no sign-in: the chosen model answers, and the turn is kept', async () => {
  const t = setup(new Map([['suraes.chat.model', 'b:free']]));
  await t.host.onMessage({type: 'ready'});
  const a = t.agents[0];
  assert.equal(a?.model.id, 'b:free');
  const st = t.last('status') as {
    state: string;
    model: string;
    images: boolean;
  };
  // the page names Hermes, then the router (the gate's name)
  assert.deepEqual(
    [st.state, st.model, st.images],
    ['ready', 'Hermes · B', true],
  );
  await t.host.onMessage({type: 'send', text: 'hello', images: []});
  assert.deepEqual(a?.sent, ['hello']);
  assert.equal((t.last('sent') as {text: string}).text, 'hello');
  a?.fire({type: 'piece', text: 'hi'});
  a?.fire({type: 'done'});
  await new Promise(r => setTimeout(r, 0));
  const s = t.saved.get(t.host.session.id);
  assert.equal(s?.title, 'hello');
  assert.deepEqual(
    s?.turns[0]?.events.map(e => e.type),
    ['piece', 'done'],
  );
  await t.host.onMessage({type: 'run', id: '1:0', code: 'fun main() {}'});
  assert.deepEqual(t.runs, ['1:0']);

  // the next visit: the conversation is drawn, and goes with the next message
  const again = setup(t.local);
  again.saved.set(t.host.session.id, s as Session);
  await again.host.onMessage({type: 'ready'});
  assert.equal(
    (again.last('restore') as unknown as {turns: unknown[]}).turns.length,
    1,
  );
  await again.host.onMessage({type: 'send', text: 'and?', images: []});
  assert.match(
    again.agents[0]?.sent[0] ?? '',
    /^Our conversation so far:[\s\S]*hello[\s\S]*and\?$/,
  );

  // a new conversation forgets it
  again.host.newConversation();
  assert.equal((again.last('cleared') as {reason: string}).reason, 'new');
  assert.equal(again.local.get('suraes.chat.session'), undefined);
});

void test('another model: the agent starts again with it', async () => {
  const t = setup();
  await t.host.onMessage({type: 'ready'});
  assert.equal(
    t.agents[0]?.model.id,
    'a:free',
    "the server's first model by default",
  );
  t.host.chooseModel('b:free');
  await new Promise(r => setTimeout(r, 0));
  assert.equal(t.agents[1]?.model.id, 'b:free');
  assert.equal(t.local.get('suraes.chat.model'), 'b:free');
});

void test('Hermes: named with the model 9router answered with, kept for the next visit', async () => {
  const t = setup();
  await t.host.onMessage({type: 'ready'});
  const a = t.agents[0];
  await t.host.onMessage({type: 'send', text: 'hi', images: []});
  a?.fire({
    type: 'routed',
    models: [{model: 'deepseek-v4.1-flash-free', count: 1}],
    latest: 'deepseek-v4.1-flash-free',
  });
  const st = t.last('status') as {state: string; model: string};
  assert.deepEqual(
    [st.state, st.model],
    ['ready', 'Hermes · A · deepseek-v4.1-flash-free'],
  );
  assert.equal(t.last('event')?.type, 'event', 'the answer hears it too');
  a?.fire({type: 'done'});
  // the next visit names it from the start
  const next = setup(t.local);
  await next.host.onMessage({type: 'ready'});
  assert.equal(
    (next.last('status') as {model: string}).model,
    'Hermes · A · deepseek-v4.1-flash-free',
  );
});

void test('models used: the latest first, each once, at most ten', () => {
  let list = useModel([], 'a', '1');
  list = useModel(list, 'b', '2');
  list = useModel(list, 'a', '3');
  assert.deepEqual(list, [
    {model: 'a', at: '3'},
    {model: 'b', at: '2'},
  ]);
  for (let i = 0; i < 20; i++) list = useModel(list, `m${i}`, `${i}`);
  assert.equal(list.length, 10);
  assert.equal(list[0]?.model, 'm19');
});

void test('models used: kept in the browser, the latest first', async () => {
  const t = setup();
  await t.host.onMessage({type: 'ready'});
  const a = t.agents[0];
  for (const m of ['@cf/qwen/qwen2.5-coder', 'deepseek-v4.1-flash']) {
    await t.host.onMessage({type: 'send', text: 'hi', images: []});
    a?.fire({type: 'routed', models: [{model: m, count: 1}], latest: m});
    a?.fire({type: 'done'});
  }
  assert.deepEqual(
    t.host.used.map(u => u.model),
    ['deepseek-v4.1-flash', 'qwen2.5-coder'],
  );
});

void test('how long ago, in words', () => {
  const now = Date.parse('2026-12-17T12:00:00Z');
  assert.equal(ago('2026-12-17T11:59:30Z', now), 'just now');
  assert.equal(ago('2026-12-17T11:55:00Z', now), '5 min ago');
  assert.equal(ago('2026-12-17T09:00:00Z', now), '3 h ago');
  assert.equal(ago('2026-12-15T12:00:00Z', now), '2 d ago');
});

void test('the sidebar order: a conversation is newer when it gets a message, not when it is left', async () => {
  const t = setup();
  await t.host.onMessage({type: 'ready'});
  const a = t.agents[0];
  await t.host.onMessage({type: 'send', text: 'first', images: []});
  a?.fire({type: 'done'});
  await new Promise(r => setTimeout(r, 0));
  const id = t.host.session.id;
  const before = t.saved.get(id)?.updated;
  assert.ok(before);
  await new Promise(r => setTimeout(r, 5));
  t.host.newConversation();
  await new Promise(r => setTimeout(r, 0));
  assert.equal(
    t.saved.get(id)?.updated,
    before,
    'leaving it does not touch it',
  );
});

const PROGRAM = 'Here:\n\n```suraes\nfun main() {\n    print(1)\n}\n```\n';

/** The events of the answers the view was told of, by type. */
function steps(posted: HostMessage[]): string[] {
  return posted.flatMap(m =>
    m.type === 'event' && ['tool', 'result', 'done'].includes(m.event.type)
      ? [
          m.event.type === 'result'
            ? `result:${m.event.failed ? 'failed' : 'ok'}`
            : m.event.type,
        ]
      : m.type === 'sent'
        ? ['sent']
        : [],
  );
}

const settle = () => new Promise(r => setTimeout(r, 0));

void test('an answer’s program: checked by the compiler before the answer ends', async () => {
  const checked: string[] = [];
  const t = setup(new Map(), true, async code => {
    checked.push(code);
    return {ok: true, output: 'ok: main.sur\n'};
  });
  await t.host.onMessage({type: 'ready'});
  await t.host.onMessage({type: 'send', text: 'print one', images: []});
  const a = t.agents[0]!;
  a.fire({type: 'piece', text: PROGRAM});
  a.fire({type: 'done'});
  await settle();
  assert.deepEqual(checked, ['fun main() {\n    print(1)\n}\n']);
  assert.deepEqual(steps(t.posted), ['sent', 'tool', 'result:ok', 'done']);
  assert.equal(a.sent.length, 1, 'no correction asked');
  const turn = t.saved.get('s1')!.turns[0]!;
  assert.deepEqual(
    turn.events.map(e => e.type),
    ['piece', 'tool', 'result', 'done'],
  );
});

void test('errors: the model corrects its program, at most twice in a row', async () => {
  const t = setup(new Map(), true, async () => ({
    ok: false,
    output: 'error: type `[Int]` has no method `sortt`\n',
  }));
  await t.host.onMessage({type: 'ready'});
  await t.host.onMessage({type: 'send', text: 'sort', images: []});
  const a = t.agents[0]!;
  for (let i = 0; i < 3; i++) {
    a.fire({type: 'piece', text: PROGRAM});
    a.fire({type: 'done'});
    await settle();
  }
  assert.deepEqual(steps(t.posted), [
    'sent',
    'tool',
    'result:failed',
    'done',
    'sent',
    'tool',
    'result:failed',
    'done',
    'sent',
    'tool',
    'result:failed',
    'done',
  ]);
  assert.equal(a.sent.length, 3);
  assert.match(a.sent[1]!, /^Automatic check 1 of 2: [\s\S]*no method `sortt`/);
  assert.match(a.sent[2]!, /^Automatic check 2 of 2/);
  const last = t.posted.filter(
    m => m.type === 'event' && m.event.type === 'result',
  );
  assert.match(JSON.stringify(last.at(-1)), /The compiler still finds errors/);
  // the visitor's next message: two more corrections at most
  await t.host.onMessage({type: 'send', text: 'again', images: []});
  a.fire({type: 'piece', text: PROGRAM});
  a.fire({type: 'done'});
  await settle();
  assert.match(a.sent.at(-1)!, /^Automatic check 1 of 2/);
});

void test('no program, a stopped answer, no compiler: the answer ends as it is', async () => {
  const t = setup(new Map(), true, async () => null);
  await t.host.onMessage({type: 'ready'});
  await t.host.onMessage({type: 'send', text: 'hi', images: []});
  const a = t.agents[0]!;
  a.fire({type: 'piece', text: 'Hello! `fun main()` starts a program.'});
  a.fire({type: 'done'});
  await t.host.onMessage({type: 'send', text: 'more', images: []});
  a.fire({type: 'piece', text: PROGRAM});
  a.fire({type: 'done', stopped: true});
  await t.host.onMessage({type: 'send', text: 'again', images: []});
  a.fire({type: 'piece', text: PROGRAM});
  a.fire({type: 'done'});
  await settle();
  assert.deepEqual(steps(t.posted), [
    'sent',
    'done',
    'sent',
    'done',
    'sent',
    'tool',
    'result:ok',
    'done',
  ]);
  assert.match(
    JSON.stringify(t.posted.at(-2)),
    /Not checked: the compiler did not load/,
  );
  assert.equal(a.sent.length, 3);
});
