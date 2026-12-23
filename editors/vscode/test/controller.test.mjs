// The chat's controller (src/chat/controller.ts) against fakes of its ports: which agent
// starts, what goes with a message, events to the view and to the history, answers to
// questions, images to a text-only model, a conversation opened from the history, and
// Hermes's edits following the settings.

import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ChatController } from '../src/chat/controller.ts';
import { SessionStore } from '../src/services/sessions.ts';

const dir = mkdtempSync(path.join(tmpdir(), 'controller-test-'));
const modelFile = path.join(dir, 'tiny-0.5b-q4_k_m.gguf');
writeFileSync(modelFile, 'not a real model');

class FakeAgent {
  constructor(kind, args) {
    this.kind = kind;
    this.args = args;
    this.capabilities = { images: false, loadSession: false };
    this.ready = false;
    this.sessionId = undefined;
    this.sent = [];
    this.answers = [];
    this.auto = [];
    this.chosen = [];
    this.offered = [];
    this.listeners = [];
    this.exitListeners = [];
  }
  onEvent(l) {
    this.listeners.push(l);
    return { dispose: () => {} };
  }
  onExit(l) {
    this.exitListeners.push(l);
    return { dispose: () => {} };
  }
  fire(e) {
    if (e.type === 'ready') this.ready = true;
    for (const l of this.listeners) l(e);
  }
  start() {}
  send(text, images) {
    this.sent.push({ text, images });
    return this.ready;
  }
  answer(id, choice) {
    this.answers.push({ id, choice });
    return this.kind === 'hermes' || choice.kind !== 'option';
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
  autoEdits(on) {
    this.auto.push(on);
    return Promise.resolve();
  }
  models() {
    return this.offered;
  }
  chooseModel(id) {
    this.chosen.push(id);
    return Promise.resolve(true);
  }
  dispose() {}
}

function setup(over = {}, agentsOver = {}) {
  const posted = [];
  const warned = [];
  const closed = [];
  const made = [];
  let settings = {
    model: modelFile,
    suraesPath: 'suraes',
    hermesPath: '/nowhere/hermes-here',
    folder: dir,
    agent: false,
    agentContextLength: 16384,
    contextLength: 8192,
    languageReference: false,
    think: false,
    systemMessage: '',
    agentShowDiff: false,
    trusted: true,
    hermesAutoEdits: true,
    hermesModel: '',
    modelFolders: [],
    speech: { model: '', language: 'auto', prompt: '', autoSend: false },
    ...over,
  };
  const memory = () => {
    const m = new Map();
    return { get: (k) => m.get(k), update: (k, v) => m.set(k, v) };
  };
  const store = new SessionStore(mkdtempSync(path.join(dir, 'sessions-')));
  const c = new ChatController({
    view: { post: (m) => posted.push(m), shown: true },
    settings: () => settings,
    workspace: {
      context: () => ({ label: 'a.sur:1', file: 'a.sur', line: 1, prompt: '`a.sur` (line 1):\n```\nx\n```' }),
      openFile: async () => {},
      showDiff: async () => {},
      closeDiff: (id) => closed.push(id),
      insert: async () => {},
      newFile: async () => {},
      copy: async () => {},
      openLink: () => {},
    },
    ui: {
      warn: async (m) => {
        warned.push(m);
        return undefined;
      },
      error: () => {},
      openSettings: () => {},
      chooseModel: async () => {},
      setupHermes: async () => {},
    },
    workspaceState: memory(),
    globalState: memory(),
    store,
    agents: {
      suraes: (cmd, args, head) => {
        const a = new FakeAgent('suraes', [cmd, ...(head || []), ...args]);
        made.push(a);
        return a;
      },
      hermes: (launcher, project) => {
        const a = new FakeAgent('hermes', [launcher, project]);
        a.capabilities = { images: true, loadSession: true };
        a.sessionId = 'h1';
        made.push(a);
        return a;
      },
      hermesReady: () => true,
      router: () => undefined,
      combos: async () => [],
      ...agentsOver,
    },
    platform: 'linux',
  });
  return {
    c,
    posted,
    warned,
    closed,
    made,
    store,
    set: (o) => (settings = { ...settings, ...o }),
    last: (type) => posted.filter((m) => m.type === type).at(-1),
  };
}

// no model: nothing runs, and the view says where models are looked for
{
  const t = setup({ model: '' });
  await t.c.onMessage({ type: 'ready' });
  assert.equal(t.made.length, 0);
  assert.equal(t.last('status').state, 'nomodel');
}

// a model: `suraes chat` starts with the settings; a message goes with the file
{
  const t = setup();
  await t.c.onMessage({ type: 'ready' });
  const a = t.made[0];
  assert.deepEqual(a.args.slice(0, 3), ['suraes', '--model', modelFile]);
  assert.equal(t.last('status').state, 'loading');
  a.fire({ type: 'ready', device: 'metal' });
  assert.equal(t.last('status').state, 'ready');
  assert.equal(t.last('context').label, 'a.sur:1');

  await t.c.onMessage({ type: 'send', text: 'hello', images: [] });
  assert.match(a.sent[0].text, /^`a\.sur` \(line 1\):[\s\S]*\n\nhello$/);
  assert.equal(t.last('sent').text, 'hello');
  assert.equal(t.last('sent').context, 'a.sur:1');

  a.fire({ type: 'piece', text: 'hi' });
  a.fire({ type: 'done', tokens: 1 });
  assert.deepEqual(
    t.posted.filter((m) => m.type === 'event').map((m) => m.event.type),
    ['ready', 'piece', 'done'],
  );
  const saved = t.store.load(t.c.session.id);
  assert.equal(saved.title, 'hello');
  assert.deepEqual(saved.turns[0].events.map((e) => e.type), ['piece', 'done']);

  // images to a model that reads text only: refused before anything is sent
  await t.c.onMessage({ type: 'send', text: 'look', images: [{ mime: 'image/png', data: 'x' }] });
  assert.equal(a.sent.length, 1);
  assert.match(t.warned[0], /reads text only/);

  // the file taken out of the next message
  await t.c.onMessage({ type: 'removeContext' });
  assert.equal(t.last('context').label, undefined);
}

// the agent on the open folder: an edit asked, accepted, kept with its turn
{
  const t = setup({ agent: true });
  await t.c.onMessage({ type: 'ready' });
  const a = t.made[0];
  assert.deepEqual(a.args.slice(0, 4), ['suraes', 'agent', '--root', dir]);
  a.fire({ type: 'ready' });
  await t.c.onMessage({ type: 'send', text: 'edit it', images: [] });
  a.fire({ type: 'edit', id: 1, path: 'a.sur', old: 'x', new: 'y' });
  await t.c.onMessage({ type: 'approve', id: 1 });
  assert.deepEqual(a.answers[0], { id: 1, choice: { kind: 'accept' } });
  assert.deepEqual(t.last('editState'), { type: 'editState', id: 1, state: 'accepted' });
  assert.deepEqual(t.closed, [1]);
  // a permission option means nothing to `suraes agent`: no answer is shown
  await t.c.onMessage({ type: 'permit', id: 2, option: 'allow', allow: true });
  assert.equal(t.posted.filter((m) => m.type === 'editState').length, 1);
  a.fire({ type: 'done' });
  const events = t.store.load(t.c.session.id).turns[0].events;
  assert.deepEqual(events.at(-2), { type: 'editState', id: 1, state: 'accepted' });

  // a conversation opened again: the model gets it with the next message
  const id = t.c.session.id;
  t.c.newConversation();
  assert.equal(t.last('cleared').reason, 'new');
  await t.c.openSession(id);
  assert.equal(t.last('restore').turns.length, 1);
  await t.c.onMessage({ type: 'send', text: 'and now?', images: [] });
  assert.match(a.sent.at(-1).text, /^Our conversation so far:\n\n[\s\S]*edit it[\s\S]*and now\?$/);
}

// Hermes: started on the folder, its edits follow the settings, its session is kept
{
  const t = setup({ model: 'hermes' });
  await t.c.onMessage({ type: 'ready' });
  const h = t.made[0];
  assert.equal(h.kind, 'hermes');
  assert.deepEqual(h.args, ['/nowhere/hermes-here', dir]);
  assert.deepEqual(h.auto, [true]);
  h.fire({ type: 'ready', device: 'hermes', model: 'hermes-combo' });
  const st = t.last('status');
  assert.deepEqual([st.state, st.hermes, st.images, st.autoEdits], ['ready', true, true, true]);
  t.set({ hermesAutoEdits: false });
  t.c.editsChanged();
  assert.deepEqual(h.auto, [true, false]);
  assert.equal(t.last('status').autoEdits, false);
  await t.c.onMessage({ type: 'send', text: 'look', images: [{ mime: 'image/png', data: 'x' }] });
  assert.equal(h.sent[0].images.length, 1);
  assert.equal(t.c.session.hermesSession, 'h1');
  await t.c.onMessage({ type: 'permit', id: 'p1', option: 'allow_once', allow: true });
  assert.deepEqual(t.last('editState'), { type: 'editState', id: 'p1', state: 'allowed' });
}

console.log('controller: ok');

// Hermes in the editor: this machine's 9router, never Hermes's own default (which may
// be a server's, through a tunnel): the combo of the setting, else the local
// provider's default; its combos named by strategy, as on the page
{
  const router = { db: '/x.sqlite', key: 'k', provider: '9router', model: 'tokenrouter' };
  const combos = [
    { name: 'hermes-combo', models: 15, strategy: 'round-robin' },
    { name: 'tokenrouter', models: 2, strategy: 'fallback' },
    { name: 'made-later', models: 1, strategy: 'smart' },
  ];
  const t = setup({ model: 'hermes' }, { router: () => router, combos: async () => combos });
  await t.c.onMessage({ type: 'ready' });
  const h = t.made[0];
  assert.deepEqual(h.chosen, ['custom:9router:tokenrouter'], "the local provider's default");
  h.offered = [
    { name: 'suraes-tokenrouter', id: 'custom:9router-azure:suraes-tokenrouter' },
    { name: 'hermes-combo', id: 'custom:9router:hermes-combo' },
    { name: 'tokenrouter', id: 'custom:9router:tokenrouter' },
  ];
  h.fire({ type: 'ready', device: 'hermes', model: 'tokenrouter', modelId: 'custom:9router:tokenrouter' });
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(t.last('status').hermesModel, '9Router · Fallback');
  assert.deepEqual(
    t.c.hermesRouters().map((r) => [r.id, r.label, r.models]),
    [
      ['custom:9router:hermes-combo', '9Router · Round Robin', 15],
      ['custom:9router:tokenrouter', '9Router · Fallback', 2],
      ['custom:9router:made-later', '9Router · Smart Router', 1],
    ],
    "all of the local 9router's combos, also those Hermes's list does not name; not the server's",
  );
  assert.match(t.c.hermesRouters()[0].description, /in turn/);
  h.fire({ type: 'model', name: 'hermes-combo', id: 'custom:9router:hermes-combo' });
  assert.equal(t.last('status').hermesModel, '9Router · Round Robin');

  // chosen in the picker: Hermes changes in its session, no restart
  t.set({ hermesModel: 'custom:9router:hermes-combo' });
  t.c.hermesModelChanged();
  assert.deepEqual(h.chosen.at(-1), 'custom:9router:hermes-combo');
  assert.equal(t.made.length, 1);

  // the setting, when Hermes starts
  const t2 = setup({ model: 'hermes', hermesModel: 'custom:9router:hermes-combo' }, { router: () => router });
  await t2.c.onMessage({ type: 'ready' });
  assert.deepEqual(t2.made[0].chosen, ['custom:9router:hermes-combo']);

  // no 9router on this machine: Hermes as it is set up
  const t3 = setup({ model: 'hermes' });
  await t3.c.onMessage({ type: 'ready' });
  assert.deepEqual(t3.made[0].chosen, []);
  assert.deepEqual(t3.c.hermesRouters(), []);
}

console.log('controller: routers ok');
