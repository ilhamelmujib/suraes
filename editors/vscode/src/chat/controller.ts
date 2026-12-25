// The chat's flow: which agent runs, what goes with a message, the answer's events to
// the view and to the history, and the questions' answers. It knows the host only
// through its ports (ports.ts), so it is tested with fakes. The conversation, the
// microphone, code runs, and proposed changes are its parts (conversation.ts, …).

import fs from 'node:fs';
import {
  STRATEGIES,
  assertNever,
  strategyLabel,
  titleOf,
  transcript,
} from '../../../chat-core/src/index.ts';
import type {
  AgentBackend,
  AgentEvent,
  AgentExit,
  AnswerState,
  HostMessage,
  Image,
  QuestionId,
  Session,
  Status,
  ViewMessage,
} from '../../../chat-core/src/index.ts';

/** A combo of this machine's 9router in the model picker. */
export interface HermesRouter {
  /** Its model id in Hermes's list: custom:<provider>:<combo>. */
  readonly id: string;
  readonly combo: string;
  readonly models: number;
  /** "9Router · Round Robin" */
  readonly label: string;
  readonly description: string;
}
import {pathsOfUriList, readImageFile} from '../services/images.ts';
import {HERMES, nameOf, whereModelsAre} from '../services/model-catalog.ts';
import {canSetUpHermes} from '../services/hermes-setup.ts';
import type {Combo, Router} from '../services/router-models.ts';
import {RouterWatch} from '../services/router-watch.ts';
import type {SessionStore} from '../services/sessions.ts';
import {CodeRuns} from './code-runs.ts';
import {Conversation} from './conversation.ts';
import {Microphone} from './microphone.ts';
import type {
  Agents,
  ChatSettings,
  ChatView,
  HostUi,
  KeyValue,
  Workspace,
} from './ports.ts';
import {ProposedEdits} from './proposed-edits.ts';

/** How long after Hermes's answer 9router's log is read for the last time (9router
 *  writes a request down when it has sent all of it). */
const ROUTED_AFTER_MS = 600;
/** How much of an earlier conversation goes with the first message to a model that
 *  starts again without it (characters). */
const TRANSCRIPT_CHARS = 12000;
/** The inputs kept for ArrowUp/ArrowDown in the message box. */
const MAX_INPUTS = 100;
const INPUTS_KEY = 'suraes.chat.inputs';

export interface ControllerDeps {
  readonly view: ChatView;
  readonly settings: () => ChatSettings;
  readonly workspace: Workspace;
  readonly ui: HostUi;
  /** This workspace's values, and this user's. */
  readonly workspaceState: KeyValue;
  readonly globalState: KeyValue;
  /** The history; none when the host has no place to keep it. */
  readonly store: SessionStore | undefined;
  readonly agents: Agents;
  /** `process.platform`, for the tests. */
  readonly platform?: string;
}

export class ChatController {
  private readonly d: ControllerDeps;
  private readonly platform: string;
  private readonly conversation: Conversation;
  private readonly mic: Microphone;
  private readonly runs: CodeRuns;
  private readonly edits = new ProposedEdits();
  /** The agent that runs, and whether it is Hermes. */
  private proc: AgentBackend | undefined;
  private hermes = false;
  status: Status = {state: 'idle'};
  /** The model file that runs, or ran last. */
  model: string | undefined;
  /** A message to put in the input once the view is there. */
  private pendingPrefill: string | undefined;
  /** An agent on the open folder (`suraes agent` or Hermes), not a plain chat. */
  private agent = false;
  private router: Router | undefined;
  /** The combos of this machine's 9router, once read. */
  private combos: Combo[] = [];
  private routing: RouterWatch | undefined;
  private includeContext = true;
  /** The label of the file the programmer took out of the next message. */
  private removed: string | undefined;

  constructor(deps: ControllerDeps) {
    this.d = deps;
    this.platform = deps.platform ?? process.platform;
    this.conversation = new Conversation(deps.store, deps.workspaceState);
    const post = (m: HostMessage) => this.post(m);
    this.mic = new Microphone(deps.settings, post, deps.ui, deps.workspace);
    this.runs = new CodeRuns(post);
  }

  /** The conversation in the chat. */
  get session(): Session {
    return this.conversation.session;
  }

  private get settings(): ChatSettings {
    return this.d.settings();
  }

  private post(message: HostMessage): void {
    this.d.view.post(message);
  }

  setStatus(status: Status): void {
    this.status = status;
    this.post({type: 'status', ...status});
  }

  // ---------- the history ----------

  /** Opens conversation `id` of the history. The model goes on from it: Hermes in its
   *  own session, if it still has it; any other model gets the conversation so far with
   *  the next message. */
  async openSession(id: string): Promise<void> {
    const opened = this.conversation.open(id, () => {
      this.runs.stopAll();
      this.proc?.stop();
    });
    if (!opened) {
      void this.d.ui.warn('That conversation is no longer in the history.');
      return;
    }
    const s = this.conversation.session;
    this.proc?.reset();
    this.post({type: 'cleared', reason: 'load'});
    this.post({type: 'restore', turns: s.turns});
    if (
      this.proc &&
      s.hermesSession &&
      (await this.proc.load(s.hermesSession))
    ) {
      this.conversation.carryOver = false;
    }
  }

  /** Deletes conversation `id` of the history; the one in the chat starts again. */
  deleteSession(id: string): void {
    if (this.conversation.delete(id)) {
      this.proc?.reset();
      this.post({type: 'cleared', reason: 'new'});
    }
  }

  // ---------- the agent ----------

  /** Starts the agent, unless it runs or there is no model. */
  start(): void {
    if (this.proc) return;
    const s = this.settings;
    const agents = this.d.agents;
    // only a model that was chosen: none is picked for you
    const model = s.model;
    this.model = model;
    const canSetUp = canSetUpHermes(this.platform);
    if (!model) {
      this.setStatus({
        state: 'nomodel',
        message: whereModelsAre(),
        setup: canSetUp && !agents.hermesReady(s.hermesPath),
      });
      return;
    }
    if (model === HERMES) {
      if (!agents.hermesReady(s.hermesPath)) {
        this.setStatus({
          state: 'nomodel',
          message: 'Hermes is not set up on this machine yet',
          setup: canSetUp,
        });
        return;
      }
      this.startHermes(s);
      return;
    }
    if (!fs.existsSync(model)) {
      this.setStatus({
        state: 'nomodel',
        message: `The model file was not found: ${model}`,
      });
      return;
    }
    this.startSuraes(s, model);
  }

  /** `suraes agent` on the open folder, or a plain `suraes chat`. */
  private startSuraes(s: ChatSettings, model: string): void {
    const root = s.agent ? s.folder : undefined;
    let proc: AgentBackend;
    if (root) {
      const args = ['--root', root, '--model', model];
      args.push('--context', String(s.agentContextLength));
      if (s.think) args.push('--think');
      proc = this.d.agents.suraes(s.suraesPath, args, ['agent']);
    } else {
      const args = ['--model', model, '--context', String(s.contextLength)];
      if (s.languageReference) args.push('--reference');
      if (s.think) args.push('--think');
      if (s.systemMessage) args.push('--system', s.systemMessage);
      proc = this.d.agents.suraes(s.suraesPath, args);
    }
    const name = nameOf(model);
    this.begin(proc, Boolean(root), false);
    this.setStatus({state: 'loading', model: name});
    proc.onEvent(e => {
      if (this.proc !== proc) return;
      if (e.type === 'loading' && e.stage === 'reference') {
        this.setStatus({state: 'reading', model: name});
      } else if (e.type === 'ready') {
        this.setStatus({
          state: 'ready',
          model: name,
          device: e.device,
          agent: this.agent,
          images: false,
        });
      } else this.onCommonEvent(proc, e, {state: 'error', model: name});
      this.deliver(e);
    });
    proc.onExit(x => this.onExit(proc, x, 'The model stopped', {model: name}));
    proc.start();
  }

  /** Starts Hermes Agent on the open folder, in its sandbox (`hermes-here acp`). */
  private startHermes(s: ChatSettings): void {
    if (!s.folder) {
      this.setStatus({
        state: 'nomodel',
        message: 'Hermes works on a folder: open one first',
      });
      return;
    }
    const proc = this.d.agents.hermes(s.hermesPath, s.folder);
    // edits in the project are made at once (the sandbox keeps them in it), unless set to ask
    void proc.autoEdits(s.hermesAutoEdits);
    this.router = this.d.agents.router();
    // the chat uses this machine's 9router: the combo chosen in the model picker, else
    // the default of Hermes's provider of it (not Hermes's own default, which may be a
    // remote router)
    const local = this.router?.provider ? this.router : undefined;
    const wanted =
      s.hermesModel ||
      (local?.model ? `custom:${local.provider}:${local.model}` : '');
    if (wanted) void proc.chooseModel?.(wanted);
    this.combos = [];
    if (local)
      void this.d.agents.combos(local).then(c => {
        if (this.proc !== proc) return;
        this.combos = c;
        // the status names the combo by its strategy, once they are known
        if (this.status.hermes && this.status.hermesModelId)
          this.setStatus({
            ...this.status,
            hermesModel: this.modelLabel(
              this.status.hermesModelId,
              this.status.hermesModel,
            ),
          });
      });
    this.begin(proc, true, true);
    const name = 'Hermes';
    this.setStatus({state: 'loading', model: name, hermes: true});
    proc.onEvent(e => {
      if (this.proc !== proc) return;
      if ((e.type === 'done' || e.type === 'error') && this.routing) {
        // the models of the answer go with it: 9router's log is read once more first
        const watch = this.routing;
        this.unwatchRouter();
        setTimeout(() => {
          void watch.read(true).then(routed => {
            if (routed) this.deliver(routed);
            this.deliver(e);
          });
        }, ROUTED_AFTER_MS);
        return;
      }
      if (e.type === 'model') {
        if (this.status.state === 'ready' && this.status.hermes) {
          this.setStatus({
            ...this.status,
            hermesModel: this.modelLabel(e.id, e.name),
            hermesModelId: e.id,
          });
        }
        return;
      }
      if (e.type === 'ready')
        this.hermesReady(proc, e.device, e.model, e.modelId);
      else
        this.onCommonEvent(proc, e, {
          state: 'error',
          model: name,
          hermes: true,
        });
      this.deliver(e);
    });
    proc.onExit(x =>
      this.onExit(proc, x, 'Hermes stopped', {model: name, hermes: true}),
    );
    proc.start();
  }

  private begin(proc: AgentBackend, agent: boolean, hermes: boolean): void {
    this.agent = agent;
    this.hermes = hermes;
    this.edits.clear();
    this.proc = proc;
  }

  private hermesReady(
    proc: AgentBackend,
    device?: string,
    model?: string,
    modelId?: string,
  ): void {
    const now = this.settings;
    this.setStatus({
      state: 'ready',
      model: 'Hermes',
      device,
      agent: true,
      hermes: true,
      images: proc.capabilities.images,
      hermesModel: modelId ? this.modelLabel(modelId, model) : model,
      hermesModelId: modelId,
      trusted: now.trusted,
      autoEdits: now.hermesAutoEdits,
    });
    // the conversation of the history goes on in Hermes's own session, if Hermes still has it
    const id = this.session.hermesSession;
    if (id && this.conversation.carryOver) {
      void proc.load(id).then(loaded => {
        if (loaded && this.proc === proc) this.conversation.carryOver = false;
      });
    }
  }

  /** What both agents' events do: a proposed change is kept (its diff shown if set),
   *  an error before the agent is ready is its status. */
  private onCommonEvent(
    proc: AgentBackend,
    e: AgentEvent,
    failed: Status,
  ): void {
    if (e.type === 'edit') {
      this.edits.set(e.id, {
        path: e.path,
        old: e.old,
        new: e.new,
        whole: Boolean(e.whole),
      });
      if (this.settings.agentShowDiff) void this.showDiff(e.id);
    } else if (e.type === 'error' && !proc.ready) {
      this.setStatus({...failed, message: e.message});
    }
  }

  private onExit(
    proc: AgentBackend,
    {code, signal, stderr}: AgentExit,
    what: string,
    status: Omit<Status, 'state'>,
  ): void {
    if (this.proc !== proc) return;
    this.proc = undefined;
    if (this.status.state === 'error') return;
    const why =
      stderr || (signal ? `stopped by ${signal}` : `exit code ${code}`);
    this.setStatus({...status, state: 'error', message: `${what}: ${why}`});
  }

  /** An event of the answer: kept with its turn, and drawn. */
  private deliver(e: AgentEvent): void {
    this.conversation.record(e);
    this.post({type: 'event', event: e});
  }

  /** The settings of Hermes's edits changed (Workspace Trust, or the setting): Hermes
   *  is told in its session, without a restart. */
  editsChanged(): void {
    const s = this.settings;
    if (this.proc && this.hermes) void this.proc.autoEdits(s.hermesAutoEdits);
    if (this.status.hermes) {
      this.setStatus({
        ...this.status,
        trusted: s.trusted,
        autoEdits: s.hermesAutoEdits,
      });
    }
  }

  /** The combo of this machine's 9router that Hermes model `id` is
   *  (custom:<provider>:<combo>), if it is one. */
  private comboOf(id: string): Combo | undefined {
    const provider = this.router?.provider;
    if (!provider || !id.startsWith(`custom:${provider}:`)) return undefined;
    const name = id.slice(provider.length + 8);
    return this.combos.find(c => c.name === name);
  }

  /** Hermes model `id` for people: a combo of this machine's 9router by its strategy
   *  ("9Router · Round Robin", with the combo's name when two share one), else `name`. */
  private modelLabel(id: string, name: string | undefined): string | undefined {
    const c = this.comboOf(id);
    if (!c) return name;
    const twin = this.combos.some(o => o !== c && o.strategy === c.strategy);
    return strategyLabel(c.strategy) + (twin ? ` · ${c.name}` : '');
  }

  /** The combos of this machine's 9router, as its database has them now (also those
   *  made after Hermes was set up: Hermes takes any model of its provider), for the
   *  model picker: each with its id for Hermes, its name for people, and what it does. */
  hermesRouters(): HermesRouter[] {
    const provider = this.router?.provider;
    if (!this.hermes || !provider) return [];
    return this.combos
      .map(c => ({c, id: `custom:${provider}:${c.name}`}))
      .map(({c, id}) => ({
        id,
        combo: c.name,
        models: c.models,
        label: this.modelLabel(id, c.name) || c.name,
        description: STRATEGIES[c.strategy].description,
      }));
  }

  /** The model of "suraes.chat.hermesModel" changed: Hermes answers with it from the
   *  next message, in the same session (no restart). */
  hermesModelChanged(): void {
    const id = this.settings.hermesModel;
    if (this.proc && this.hermes && id) void this.proc.chooseModel?.(id);
  }

  /** Reads 9router's log while Hermes answers, to show which models it answers with. */
  private watchRouter(): void {
    this.unwatchRouter();
    if (!this.router) return;
    const watch = new RouterWatch(this.router, routed => {
      if (this.routing === watch) this.post({type: 'event', event: routed});
    });
    this.routing = watch;
  }

  private unwatchRouter(): void {
    this.routing?.stop();
    this.routing = undefined;
  }

  stop(): void {
    this.unwatchRouter();
    this.mic.kill();
    if (this.proc) {
      const p = this.proc;
      this.proc = undefined;
      p.dispose();
    }
  }

  restart(): void {
    this.stop();
    this.conversation.renew();
    this.post({type: 'cleared', reason: 'restart'});
    this.start();
  }

  /** The settings the agent starts with changed: it starts again (when the view is
   *  open; else when it opens). */
  settingsChanged(): void {
    if (this.d.view.shown) this.restart();
    else this.stop();
  }

  newConversation(): void {
    this.runs.stopAll();
    this.proc?.stop();
    this.proc?.reset();
    this.conversation.renew();
    this.post({type: 'cleared', reason: 'new'});
  }

  // ---------- the file that goes with a message ----------

  /** Tells the view which file goes with the next message. */
  sendContext(): void {
    const c = this.d.workspace.context();
    // a file or selection that was taken out comes back when another one is current
    if (!this.includeContext && (!c || c.label !== this.removed)) {
      this.includeContext = true;
    }
    const on = c && this.includeContext ? c : undefined;
    this.post({
      type: 'context',
      label: on?.label,
      file: on?.file,
      line: on?.line,
    });
  }

  /** Puts the selection in the input, with the file as context. */
  askAboutSelection(): void {
    this.includeContext = true;
    this.sendContext();
    if (this.d.view.shown) this.post({type: 'focus'});
    else this.pendingPrefill = '';
  }

  // ---------- the view's messages ----------

  async onMessage(m: ViewMessage): Promise<void> {
    const ws = this.d.workspace;
    switch (m.type) {
      case 'ready':
        this.onReady();
        break;
      case 'send':
        this.send(m.text, Array.isArray(m.images) ? m.images : []);
        break;
      case 'dropUris':
        this.readDropped(m.uris);
        break;
      case 'inputHistory':
        if (Array.isArray(m.items)) {
          this.d.globalState.update(INPUTS_KEY, m.items.slice(-MAX_INPUTS));
        }
        break;
      case 'stop':
        this.proc?.stop();
        break;
      case 'approve':
        if (this.proc?.answer(m.id, {kind: 'accept'}))
          this.answered(m.id, 'accepted');
        ws.closeDiff(m.id);
        break;
      case 'reject':
        if (this.proc?.answer(m.id, {kind: 'reject', reason: m.reason})) {
          this.answered(m.id, 'rejected');
        }
        ws.closeDiff(m.id);
        break;
      case 'permit':
        if (this.proc?.answer(m.id, {kind: 'option', option: m.option})) {
          this.answered(m.id, m.allow ? 'allowed' : 'denied');
        }
        break;
      case 'showDiff':
        await this.showDiff(m.id, m.path);
        break;
      case 'openFile':
        await ws.openFile(m.path, m.line);
        break;
      case 'new':
        this.newConversation();
        break;
      case 'removeContext':
        this.includeContext = false;
        this.removed = ws.context()?.label;
        this.sendContext();
        break;
      case 'copy':
        await ws.copy(m.code);
        break;
      case 'insert':
        await ws.insert(m.code);
        break;
      case 'run':
        this.runs.run(m.id, m.code, this.settings.suraesPath);
        break;
      case 'stopRun':
        this.runs.stop(m.id);
        break;
      case 'newFile':
        await ws.newFile(m.code, m.lang);
        break;
      case 'setupHermes':
        await this.d.ui.setupHermes();
        break;
      case 'chooseModel':
        await this.d.ui.chooseModel();
        break;
      case 'settings':
        this.d.ui.openSettings();
        break;
      case 'retry':
        this.restart();
        break;
      case 'link':
        if (/^https?:\/\//.test(m.url)) ws.openLink(m.url);
        break;
      case 'mic':
        this.mic.toggle();
        break;
      default:
        assertNever(m, 'message from the view');
    }
  }

  /** The view has loaded: its state, the conversation, and the agent. */
  private onReady(): void {
    this.post({type: 'status', ...this.status});
    this.post({
      type: 'inputHistory',
      items: this.d.globalState.get<string[]>(INPUTS_KEY) || [],
    });
    if (this.session.turns.length > 0) {
      this.post({type: 'restore', turns: this.session.turns});
    }
    this.sendContext();
    if (this.pendingPrefill) {
      this.post({type: 'prefill', text: this.pendingPrefill});
      this.pendingPrefill = undefined;
    }
    this.start();
  }

  /** Files dropped from the Explorer come as addresses: their bytes are read here. */
  private readDropped(uris: string): void {
    const images: Image[] = [];
    const problems: string[] = [];
    for (const file of pathsOfUriList(uris).slice(0, 6)) {
      const r = readImageFile(file);
      if (r instanceof Error) problems.push(r.message);
      else images.push(r);
    }
    this.post({type: 'droppedImages', images, problem: problems[0]});
  }

  /** Sends a message, with the file that goes with it and, to a model that does not
   *  know the conversation, the conversation so far. */
  private send(said: string, images: readonly Image[]): void {
    if (!this.proc) this.start();
    const proc = this.proc;
    if (images.length > 0 && !proc?.capabilities.images) {
      void this.d.ui.warn(
        'This model reads text only: choose Hermes (with a model that sees images) to send images.',
      );
      return;
    }
    const c = this.includeContext ? this.d.workspace.context() : undefined;
    let text = c ? `${c.prompt}\n\n${said}` : said;
    if (this.conversation.carryOver && this.session.turns.length > 0) {
      const before = transcript(this.session, TRANSCRIPT_CHARS);
      if (before)
        text = `Our conversation so far:\n\n${before}\n\n---\n\n${text}`;
    }
    if (!proc || !proc.send(text, images)) return;
    if (this.model === HERMES) this.watchRouter();
    const where = c
      ? {context: c.label, contextFile: c.file, contextLine: c.line}
      : {};
    this.conversation.begin(
      {text: said, ...where, images, events: []},
      titleOf(said),
      this.model || '',
      proc.sessionId,
    );
    this.post({type: 'sent', text: said, ...where, images});
  }

  private answered(id: QuestionId, state: AnswerState): void {
    this.conversation.recordAnswer(id, state);
    this.post({type: 'editState', id, state});
  }

  // ---------- proposed changes ----------

  /** The text of a file as the agent's change `id` would make it. */
  proposedText(id: QuestionId): string {
    return this.edits.text(id, this.settings.folder);
  }

  /** Opens the diff of the change `id`; a change answered already (or from an earlier
   *  window) has none: its file is opened. */
  private async showDiff(id: QuestionId, rel?: string): Promise<void> {
    const e = this.edits.get(id);
    if (e) await this.d.workspace.showDiff(id, e);
    else if (rel) await this.d.workspace.openFile(rel);
  }

  dispose(): void {
    this.runs.stopAll();
    this.conversation.save();
    this.stop();
  }
}
