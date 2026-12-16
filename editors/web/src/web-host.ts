// The page's host: what the VS Code extension's controller is for the editor. It reads
// the view's messages, runs the visitor's model through an AgentBackend, keeps the
// conversations in this browser, and runs code blocks in the playground's worker. No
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
import type {RouterModel} from './openrouter-agent.ts';
import type {KeyStorage} from './openrouter-key.ts';
import {savedKey} from './openrouter-key.ts';
import type {WebSessionStore} from './session-store.ts';

/** What the page tells the view about itself. */
export const PAGE_HOST: HostInfo = {
  editor: false,
  mic: false,
  runTitle:
    'Run in this browser, with the playground’s WebAssembly build of suraes',
  noModel: {
    text: 'Sign in with OpenRouter to chat with its free models: no payment, and your key stays in this browser. Your messages go to OpenRouter and the model’s provider.',
    button: 'Sign in or add a key…',
  },
  welcome:
    'Ask about suraes: the model has read the language in one file (llms-full.txt), and Run runs its programs here, in your browser.',
  suggestions: [
    'Write a program that counts the words in a text',
    'How do errors work in suraes?',
    'Show me a tensor example',
  ],
};

const MODEL_KEY = 'suraes.chat.model';
const SESSION_KEY = 'suraes.chat.session';
const INPUTS_KEY = 'suraes.chat.inputs';
const MAX_INPUTS = 100;
const TRANSCRIPT_CHARS = 12000;

export interface PagePorts {
  post(message: HostMessage): void;
  /** The history; none when the browser keeps none. */
  readonly store: WebSessionStore | undefined;
  /** The key, the model, and the inputs (localStorage). */
  readonly local: KeyStorage;
  makeAgent(key: string, model: RouterModel, system: string): AgentBackend;
  models(): Promise<RouterModel[]>;
  /** The system message: the language in one file. */
  system(): Promise<string>;
  readonly runs: {
    run(id: string, code: string): void;
    stop(id: string): void;
    stopAll(): void;
  };
  /** The settings: the key and the model. */
  openSettings(): void;
  copy(text: string): Promise<void>;
  openLink(url: string): void;
  newSession(): Session;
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

  /** The model chosen in the settings, else the first free one. */
  get modelId(): string {
    return this.model?.id ?? this.p.local.getItem(MODEL_KEY) ?? '';
  }

  // ---------- the agent ----------

  /** Starts the model, when there is a key: the list of models first. */
  start(): Promise<void> {
    if (this.agent) return Promise.resolve();
    this.starting ??= this.startAgent().finally(
      () => (this.starting = undefined),
    );
    return this.starting;
  }

  private async startAgent(): Promise<void> {
    const key = savedKey(this.p.local);
    if (!key) {
      this.setStatus({state: 'nomodel'});
      return;
    }
    this.setStatus({state: 'loading', model: 'OpenRouter'});
    let system: string;
    try {
      if (this.models.length === 0) this.models = await this.p.models();
      system = await this.p.system();
    } catch (err) {
      this.setStatus({state: 'error', message: (err as Error).message});
      return;
    }
    const want = this.p.local.getItem(MODEL_KEY);
    const model = this.models.find(m => m.id === want) ?? this.models[0];
    if (!model) {
      this.setStatus({
        state: 'error',
        message: 'OpenRouter lists no free model now: try again later',
      });
      return;
    }
    this.model = model;
    const agent = this.p.makeAgent(key, model, system);
    this.agent = agent;
    agent.onEvent(e => {
      if (this.agent !== agent) return;
      if (e.type === 'ready') {
        this.setStatus({
          state: 'ready',
          model: model.name,
          images: model.images,
        });
        return;
      }
      this.record(e);
      this.post({type: 'event', event: e});
    });
    agent.start();
  }

  /** The key or the model changed: the model starts again; the conversation stays, and
   *  goes with the next message. */
  restart(): void {
    this.stopAgent();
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
      void this.save();
    }
  }

  private async save(): Promise<void> {
    const s = this.session;
    if (!this.p.store || s.turns.length === 0) return;
    s.updated = new Date().toISOString();
    try {
      await this.p.store.save(s);
      this.p.local.setItem(SESSION_KEY, s.id);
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
  }

  /** Deletes conversation `id`; the one in the chat starts again. */
  async deleteSession(id: string): Promise<void> {
    await this.p.store?.delete(id);
    if (id === this.session.id) this.newConversation();
  }

  newConversation(): void {
    this.p.runs.stopAll();
    this.agent?.reset();
    if (this.turn) this.turn.events = compact(this.turn.events);
    this.turn = undefined;
    void this.save();
    this.session = this.p.newSession();
    this.carryOver = false;
    this.p.local.removeItem(SESSION_KEY);
    this.post({type: 'cleared', reason: 'new'});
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

  private async send(said: string, images: readonly Image[]): Promise<void> {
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
    void this.save();
    this.post({type: 'sent', text: said, images});
  }
}
