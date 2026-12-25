// The page's host: what the VS Code extension's controller is for the editor. It reads
// the view's messages, runs a model of the suraes server (9router, through the gate)
// through an AgentBackend, keeps the
// conversations in this browser, and runs code blocks in the playground's worker,
// where it also checks the programs of each answer (answer-check.ts). No
// DOM here: the page gives its parts as ports (main.ts), the tests give fakes.

import {
  assertNever,
  compact,
  titleOf,
  transcript,
} from '../../chat-core/src/index.ts';
import type {
  AgentBackend,
  AgentEvent,
  HostInfo,
  HostMessage,
  Image,
  Session,
  Status,
  Turn,
  ViewMessage,
} from '../../chat-core/src/index.ts';
import {
  MAX_FIXES,
  checkResult,
  checkTitle,
  fixRequest,
  programs,
} from './answer-check.ts';
import type {Failure} from './answer-check.ts';
import {shortModel} from './chat-agent.ts';
import type {RouterModel} from './chat-agent.ts';
import type {Checked} from './code-runs.ts';
import type {WebSessionStore} from './session-store.ts';

/** The agent's name: the page's answers come from Hermes, whatever model 9router
 *  sends each one to. */
export const AGENT = 'Hermes';

/** What the status names: Hermes, its router, and the model of the last answer once there is one. */
export function agentLabel(
  router: string,
  routed: string | null | undefined,
): string {
  return [AGENT, router, routed].filter(Boolean).join(' · ');
}

/** What the page tells the view about itself. */
export const PAGE_HOST: HostInfo = {
  editor: false,
  mic: false,
  heading: 'What shall we build?',
  runTitle:
    'Run it in this browser; a program with a screen opens in the playground',
  welcome:
    'Say it in plain words. The answer is suraes code you can run right here.',
  placeholder: 'Ask anything about suraes',
  stopped: 'Not connected',
  suggestions: [
    'Build a sign-in screen for a phone',
    'Count the words in a text',
    'Write a small HTTP server',
    'How do errors work in suraes?',
  ],
};

const MODEL_KEY = 'suraes.chat.model';
const ROUTED_KEY = 'suraes.chat.routed';
const USED_KEY = 'suraes.chat.used';
const MAX_USED = 10;

/** A model that answered, and when it last did. */
export interface UsedModel {
  readonly model: string;
  /** An ISO time. */
  readonly at: string;
}

/** `list` with `model` first, used `at`; each model once, at most MAX_USED. */
export function useModel(
  list: readonly UsedModel[],
  model: string,
  at: string,
): UsedModel[] {
  return [{model, at}, ...list.filter(u => u.model !== model)].slice(
    0,
    MAX_USED,
  );
}
const SESSION_KEY = 'suraes.chat.session';
const INPUTS_KEY = 'suraes.chat.inputs';
const MAX_INPUTS = 100;
const TRANSCRIPT_CHARS = 12000;

/** Where the model and the inputs are kept (localStorage; a Map in the tests). */
export interface KeyValue {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface PagePorts {
  post(message: HostMessage): void;
  /** The history; none when the browser keeps none. */
  readonly store: WebSessionStore | undefined;
  /** The model and the inputs (localStorage). */
  readonly local: KeyValue;
  makeAgent(model: RouterModel): AgentBackend;
  models(): Promise<RouterModel[]>;
  readonly runs: {
    run(id: string, code: string): void;
    stop(id: string): void;
    stopAll(): void;
    /** Compiles `code` without running it; null if the compiler could not tell. */
    check?(code: string): Promise<Checked | null>;
  };
  /** The settings: the model. */
  openSettings(): void;
  copy(text: string): Promise<void>;
  openLink(url: string): void;
  newSession(): Session;
  /** The conversations, or the one in the chat, changed (the sidebar draws them again). */
  changed?(): void;
}

export class WebHost {
  private readonly p: PagePorts;
  private agent: AgentBackend | undefined;
  private status: Status = {state: 'idle'};
  private model: RouterModel | undefined;
  /** The free models, once loaded. */
  models: RouterModel[] = [];
  session: Session;
  private turn: Turn | undefined;
  /** The model does not know the conversation: the next message takes it along. */
  private carryOver = false;
  private starting: Promise<void> | undefined;
  /** The corrections asked for since the visitor's last message. */
  private fixes = 0;

  constructor(ports: PagePorts) {
    this.p = ports;
    this.session = ports.newSession();
  }

  private post(m: HostMessage): void {
    this.p.post(m);
  }

  private setStatus(s: Status): void {
    this.status = s;
    this.post({type: 'status', ...s});
  }

  /** The model chosen in the settings, else the server's first. */
  get modelId(): string {
    return this.model?.id ?? this.p.local.getItem(MODEL_KEY) ?? '';
  }

  // ---------- the agent ----------

  /** Starts the model: the list of models first. */
  start(): Promise<void> {
    if (this.agent) return Promise.resolve();
    this.starting ??= this.startAgent().finally(
      () => (this.starting = undefined),
    );
    return this.starting;
  }

  private async startAgent(): Promise<void> {
    this.setStatus({state: 'loading', model: AGENT});
    try {
      if (this.models.length === 0) this.models = await this.p.models();
    } catch (err) {
      this.setStatus({state: 'error', message: (err as Error).message});
      return;
    }
    const want = this.p.local.getItem(MODEL_KEY);
    const model = this.models.find(m => m.id === want) ?? this.models[0];
    if (!model) {
      this.setStatus({
        state: 'error',
        message: 'The chat server offers no model now: try again later',
      });
      return;
    }
    this.model = model;
    const agent = this.p.makeAgent(model);
    this.agent = agent;
    agent.onEvent(e => {
      if (this.agent !== agent) return;
      if (e.type === 'ready') {
        this.ready(model);
        return;
      }
      if (e.type === 'routed' && e.latest) {
        this.p.local.setItem(ROUTED_KEY, e.latest);
        this.p.local.setItem(
          USED_KEY,
          JSON.stringify(
            useModel(this.used, shortModel(e.latest), new Date().toISOString()),
          ),
        );
        this.ready(model);
      }
      // an answer's programs are checked before it ends
      const check = this.p.runs.check?.bind(this.p.runs);
      if (e.type === 'done' && !e.stopped && this.turn && check) {
        void this.checkAnswer(this.turn, e, check);
        return;
      }
      this.record(e);
      this.post({type: 'event', event: e});
    });
    agent.start();
  }

  /** Checks the programs of turn `t`'s answer, shows the result as a step, then ends
   *  the answer with `done`; asks for a correction when the compiler finds errors. */
  private async checkAnswer(
    t: Turn,
    done: AgentEvent,
    check: (code: string) => Promise<Checked | null>,
  ): Promise<void> {
    // the visitor may start another conversation meanwhile: then nothing more is shown
    const emit = (e: AgentEvent) => {
      if (this.turn !== t) return;
      this.record(e);
      this.post({type: 'event', event: e});
    };
    const found = programs(
      t.events.map(e => (e.type === 'piece' ? e.text : '')).join(''),
    );
    if (found.length === 0) {
      emit(done);
      return;
    }
    const id = `check-${Date.now()}`;
    const name = 'suraes check';
    emit({
      type: 'tool',
      name,
      id,
      verb: 'Compiler',
      title: checkTitle(found.length),
    });
    const failures: Failure[] = [];
    for (const program of found) {
      const r = await check(program.code);
      if (!r) {
        emit({
          type: 'result',
          name,
          id,
          text: 'Not checked: the compiler did not load',
        });
        emit(done);
        return;
      }
      if (!r.ok) failures.push({program, output: r.output});
    }
    if (this.turn !== t) return;
    const left = failures.length > 0 ? MAX_FIXES - this.fixes : 0;
    emit({
      type: 'result',
      name,
      id,
      text: checkResult(found.length, failures, left),
      failed: failures.length > 0,
    });
    emit(done);
    if (left > 0) {
      this.fixes++;
      await this.send(fixRequest(failures, found.length, this.fixes), [], true);
    }
  }

  /** Ready, named as Hermes and the model 9router last answered with. */
  private ready(model: RouterModel): void {
    this.setStatus({
      state: 'ready',
      model: agentLabel(model.name, this.routed),
      images: model.images,
    });
  }

  /** The model 9router last answered with, in this browser. */
  get routed(): string {
    return shortModel(this.p.local.getItem(ROUTED_KEY) ?? '');
  }

  /** The models that answered in this browser, the latest first. */
  get used(): UsedModel[] {
    try {
      const v: unknown = JSON.parse(this.p.local.getItem(USED_KEY) ?? '[]');
      if (Array.isArray(v)) {
        const list = v.filter(
          (u): u is UsedModel =>
            typeof (u as UsedModel)?.model === 'string' &&
            typeof (u as UsedModel)?.at === 'string',
        );
        if (list.length > 0) return list;
      }
    } catch {
      // read as none
    }
    // before the list was kept: the last model alone
    const last = this.routed;
    return last ? [{model: last, at: ''}] : [];
  }

  /** The model changed, or the server failed: the model starts again; the conversation stays, and
   *  goes with the next message. */
  restart(): void {
    this.stopAgent();
    this.models = [];
    this.carryOver = this.session.turns.length > 0;
    void this.start();
  }

  /** The visitor chose model `id`. */
  chooseModel(id: string): void {
    this.p.local.setItem(MODEL_KEY, id);
    if (id !== this.model?.id) this.restart();
  }

  private stopAgent(): void {
    this.agent?.dispose();
    this.agent = undefined;
    this.model = undefined;
  }

  // ---------- the conversation ----------

  private record(e: AgentEvent): void {
    const t = this.turn;
    if (!t || ['loading', 'ready', 'reset', 'model'].includes(e.type)) return;
    t.events.push(e);
    if (e.type === 'done' || e.type === 'error') {
      t.events = compact(t.events);
      this.turn = undefined;
      void this.save(true);
    }
  }

  /** Keeps the conversation; `touched`: a message or an answer is new, so it is now the
   *  latest (the sidebar's order), not when it was only opened or left. */
  private async save(touched = false): Promise<void> {
    const s = this.session;
    if (!this.p.store || s.turns.length === 0) return;
    if (touched || !s.updated) s.updated = new Date().toISOString();
    try {
      await this.p.store.save(s);
      this.p.local.setItem(SESSION_KEY, s.id);
      this.p.changed?.();
    } catch (err) {
      console.warn(`suraes chat: not saved: ${(err as Error).message}`);
    }
  }

  /** The conversation of the last visit, drawn again. */
  async restoreLast(): Promise<void> {
    const id = this.p.local.getItem(SESSION_KEY);
    const s = id ? await this.p.store?.load(id) : undefined;
    if (!s) return;
    this.session = s;
    this.carryOver = s.turns.length > 0;
    this.post({type: 'restore', turns: s.turns});
    this.p.changed?.();
  }

  /** Opens conversation `id` of the history. */
  async openSession(id: string): Promise<void> {
    const s = await this.p.store?.load(id);
    if (!s) return;
    this.newConversation();
    this.session = s;
    this.carryOver = true;
    this.p.local.setItem(SESSION_KEY, s.id);
    this.post({type: 'cleared', reason: 'load'});
    this.post({type: 'restore', turns: s.turns});
    this.p.changed?.();
  }

  /** Deletes conversation `id`; the one in the chat starts again. */
  async deleteSession(id: string): Promise<void> {
    await this.p.store?.delete(id);
    if (id === this.session.id) this.newConversation();
    else this.p.changed?.();
  }

  newConversation(): void {
    this.p.runs.stopAll();
    this.fixes = 0;
    this.agent?.reset();
    if (this.turn) this.turn.events = compact(this.turn.events);
    this.turn = undefined;
    void this.save();
    this.session = this.p.newSession();
    this.carryOver = false;
    this.p.local.removeItem(SESSION_KEY);
    this.post({type: 'cleared', reason: 'new'});
    this.p.changed?.();
  }

  // ---------- the view's messages ----------

  async onMessage(m: ViewMessage): Promise<void> {
    switch (m.type) {
      case 'ready':
        this.post({type: 'host', host: PAGE_HOST});
        this.post({type: 'status', ...this.status});
        this.post({type: 'inputHistory', items: this.inputs()});
        await this.restoreLast();
        await this.start();
        break;
      case 'send':
        await this.send(m.text, Array.isArray(m.images) ? m.images : []);
        break;
      case 'inputHistory':
        if (Array.isArray(m.items)) {
          this.p.local.setItem(
            INPUTS_KEY,
            JSON.stringify(m.items.slice(-MAX_INPUTS)),
          );
        }
        break;
      case 'stop':
        this.agent?.stop();
        break;
      case 'new':
        this.newConversation();
        break;
      case 'copy':
        await this.p.copy(m.code);
        break;
      case 'run':
        this.p.runs.run(m.id, m.code);
        break;
      case 'stopRun':
        this.p.runs.stop(m.id);
        break;
      case 'chooseModel':
      case 'settings':
        this.p.openSettings();
        break;
      case 'retry':
        this.restart();
        break;
      case 'link':
        if (/^https?:\/\//.test(m.url)) this.p.openLink(m.url);
        break;
      // what the page does not offer (PAGE_HOST): the view does not send these
      case 'dropUris':
      case 'approve':
      case 'reject':
      case 'permit':
      case 'showDiff':
      case 'openFile':
      case 'removeContext':
      case 'insert':
      case 'newFile':
      case 'setupHermes':
      case 'mic':
        break;
      default:
        assertNever(m, 'message from the view');
    }
  }

  private inputs(): string[] {
    try {
      const v: unknown = JSON.parse(this.p.local.getItem(INPUTS_KEY) ?? '[]');
      return Array.isArray(v)
        ? v.filter((x): x is string => typeof x === 'string')
        : [];
    } catch {
      return [];
    }
  }

  /** Sends a message: the visitor's, or (`auto`) the page's request for a correction. */
  private async send(
    said: string,
    images: readonly Image[],
    auto = false,
  ): Promise<void> {
    if (!auto) this.fixes = 0;
    if (!this.agent) await this.start();
    const agent = this.agent;
    if (!agent) {
      this.p.openSettings();
      return;
    }
    let text = said;
    if (this.carryOver && this.session.turns.length > 0) {
      const before = transcript(this.session, TRANSCRIPT_CHARS);
      if (before)
        text = `Our conversation so far:\n\n${before}\n\n---\n\n${said}`;
    }
    if (!agent.send(text, images)) return;
    this.carryOver = false;
    const s = this.session;
    if (s.turns.length === 0) {
      s.title = titleOf(said);
      s.model = this.model?.id ?? '';
    }
    this.turn = {text: said, images, events: []};
    s.turns.push(this.turn);
    void this.save(true);
    this.post({type: 'sent', text: said, images});
  }
}
