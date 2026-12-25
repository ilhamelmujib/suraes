// <sx-chat>: the chat. It holds the model's state and the messages, reads the host's
// messages from its channel, and draws them with <sx-answer> and <sx-composer>. The
// host gives the mark's address in `mark` and the channel with `connect`.

import {replay} from '../../chat-core/src/index.ts';
import type {
  AgentEvent,
  HostMessage,
  Image,
  Status,
  Turn,
} from '../../chat-core/src/index.ts';
import {SxAnswer} from './answer.ts';
import {PLACEHOLDER, SxComposer} from './composer.ts';
import {drawRun} from './code-blocks.ts';
import {ICONS, el, fileLink} from './dom.ts';
import {ChatEnv} from './env.ts';
import type {HostChannel} from './host-channel.ts';

/** A message or event left out of a switch: a type error; at run time (from a newer
 *  host) it is passed over. */
function passOver(_m: never): void {}

export class SxChat extends HTMLElement {
  private env!: ChatEnv;
  private readonly messages = el('main');
  private readonly empty = el('section');
  private readonly emptyText = el('p');
  private readonly heading = el('h1', '', 'suraes chat');
  private readonly emptyActions = el('div');
  private composer!: SxComposer;
  private state: Status['state'] = 'idle';
  private busy = false;
  /** The status line when nothing is being written. */
  private readyText = '';
  private restoring = false;
  /** The messages follow what is written at their end. */
  private following = true;
  private lastTop = 0;
  /** The answer being written. */
  private current: SxAnswer | null = null;
  /** The answers drawn since the conversation was last cleared (their questions can
   *  still be answered). */
  private drawn: SxAnswer[] = [];

  /** Starts the chat on `channel`: builds the page and tells the host it is ready. */
  connect(channel: HostChannel): void {
    this.env = new ChatEnv(channel);
    this.build();
    channel.onMessage(m => this.onMessage(m));
    this.showEmpty();
    this.composer.autosize();
    channel.post({type: 'ready'});
    this.composer.input.focus();
  }

  private build(): void {
    this.messages.id = 'messages';
    this.messages.setAttribute('aria-live', 'polite');
    this.empty.id = 'empty';
    const mark = el('img', 'mark');
    mark.src = this.getAttribute('mark') ?? '';
    mark.alt = '';
    this.emptyText.id = 'empty-text';
    this.emptyText.textContent =
      'A model on your own machine. Nothing you write leaves it.';
    this.emptyActions.id = 'empty-actions';
    this.empty.append(mark, this.heading, this.emptyText, this.emptyActions);
    this.composer = (document.createElement('sx-composer') as SxComposer).init(
      this.env,
    );
    this.append(this.messages, this.empty, this.composer);
    const channel = this.env.channel;
    // keys 1–9 answer the last open question
    document.addEventListener('keydown', ev => {
      if (!/^[1-9]$/.test(ev.key) || ev.metaKey || ev.ctrlKey || ev.altKey)
        return;
      if (
        ev.target instanceof Element &&
        ev.target.classList.contains('edit-reason')
      )
        return;
      if (ev.target === this.composer.input && this.composer.input.value)
        return;
      const cards = this.messages.querySelectorAll('.edit-card.pending');
      const card = cards[cards.length - 1];
      const b = card?.querySelector(`.choice[data-key="${ev.key}"]`);
      if (b instanceof HTMLElement) {
        ev.preventDefault();
        b.click();
      }
    });
    this.messages.addEventListener('scroll', () => this.onMessagesScroll(), {
      passive: true,
    });
    // links of answers open outside (the host decides how)
    this.messages.addEventListener('click', ev => {
      const a =
        ev.target instanceof Element ? ev.target.closest('a[data-link]') : null;
      if (a instanceof HTMLElement) {
        ev.preventDefault();
        channel.post({type: 'link', url: a.dataset['link'] ?? ''});
      }
    });
  }

  // ---------- helpers ----------

  /** Whether the messages follow the answer: from being at their end until the
      reader scrolls up. (Measuring after a large piece was drawn is too late: the end
      has moved by then.) */
  private nearBottom(): boolean {
    // the scroll event of a reader who has just scrolled up may still be on its way
    this.onMessagesScroll();
    return this.following;
  }

  private onMessagesScroll(): void {
    const m = this.messages;
    const left = m.scrollHeight - m.scrollTop - m.clientHeight;
    if (m.scrollTop < this.lastTop) this.following = left < 2;
    else if (left < 60) this.following = true;
    this.lastTop = m.scrollTop;
  }

  private scrollDown(force: boolean): void {
    if (!force && !this.nearBottom()) return;
    this.following = true;
    this.messages.scrollTop = this.messages.scrollHeight;
    this.lastTop = this.messages.scrollTop;
  }

  private showEmpty(): void {
    this.empty.hidden = this.messages.childElementCount > 0;
  }

  private setBusy(b: boolean): void {
    this.busy = b;
    this.classList.toggle('busy', b);
    this.composer.setBusy(b);
  }

  private button(
    label: string,
    onClick: () => void,
    secondary?: boolean,
  ): HTMLButtonElement {
    const b = el('button', secondary ? 'button secondary' : 'button');
    b.type = 'button';
    b.textContent = label;
    b.addEventListener('click', onClick);
    return b;
  }

  private notice(text: string, error?: boolean): HTMLElement {
    const n = el('div', error ? 'notice error' : 'notice');
    n.textContent = text;
    this.messages.append(n);
    this.showEmpty();
    this.scrollDown(true);
    return n;
  }

  // ---------- the model's state ----------

  private onStatus(s: Status): void {
    const channel = this.env.channel;
    const c = this.composer;
    this.state = s.state;
    if (s.state !== 'ready') c.statusText.title = '';
    this.dataset['state'] = s.state;
    const model = s.model || 'the model';
    const host = this.env.host;
    // where the model runs, when it runs on this machine
    const device = s.device
      ? ` · ${String(s.device).startsWith('cpu') ? 'CPU' : 'GPU'}`
      : '';
    const actions = this.emptyActions;
    actions.textContent = '';
    const msg = s.message ? s.message + '. ' : '';
    switch (s.state) {
      case 'nomodel':
        c.setStatusText('No model');
        if (host.noModel) {
          this.emptyText.textContent = msg + host.noModel.text;
          actions.append(
            this.button(host.noModel.button, () =>
              channel.post({type: 'chooseModel'}),
            ),
          );
          break;
        }
        this.emptyText.textContent = s.setup
          ? msg +
            'Hermes is an agent with free models that need no account; setting it up installs Hermes and 9Router (a few minutes). Or choose a model that runs on your own machine (a GGUF file).'
          : msg +
            'Choose a model (a GGUF file) to start. It runs on your own machine.';
        if (s.setup)
          actions.append(
            this.button('Set up Hermes', () =>
              channel.post({type: 'setupHermes'}),
            ),
          );
        actions.append(
          this.button(
            'Choose a model…',
            () => channel.post({type: 'chooseModel'}),
            Boolean(s.setup),
          ),
        );
        actions.append(
          this.button('Settings', () => channel.post({type: 'settings'}), true),
        );
        break;
      case 'loading':
        c.setStatusText(`Loading ${model}…`);
        this.emptyText.textContent = s.hermes
          ? 'Hermes Agent, in a sandbox that lets it write only in this folder.'
          : 'A model on your own machine. Nothing you write leaves it.';
        break;
      case 'reading':
        c.setStatusText('Reading the suraes reference (once for this model)…');
        break;
      case 'ready':
        this.readyText = s.hermes
          ? `Hermes · ${s.hermesModel || 'sandboxed to this folder'}`
          : s.agent
            ? `Agent · ${model}${device}`
            : `${model}${device}`;
        if (!this.busy) c.setStatusText(this.readyText);
        c.statusText.title = s.hermes
          ? `Hermes, sandboxed to this folder${s.hermesModelId ? `. Its model: ${s.hermesModelId}` : ''}`
          : '';
        this.emptyText.textContent = s.hermes
          ? (s.trusted === false
              ? 'This folder is not trusted (Workspace Trust): Hermes asks before each change to a file. '
              : '') +
            'Ask Hermes for a change in this project. It reads files and runs commands only inside this folder; ' +
            (s.autoEdits
              ? 'it makes changes to files at once (sensitive files and commands wait for your Accept).'
              : 'changes to files and commands wait for your Accept.') +
            ' Its model is the one in ~/.hermes/config.yaml (it may be a cloud model). To show it an image: the image button, paste one, or drop it here while holding Shift.'
          : s.agent
            ? 'Ask for a change in this project. The agent reads and searches the files, proposes changes (each one waits for your Accept), and runs Gradle to check them.'
            : (host.welcome ??
              'Ask about suraes, your code, or anything else. The current file goes with your message; click × on it below to leave it out.');
        break;
      case 'error':
        c.setStatusText(
          host.stopped ?? (s.hermes ? 'Hermes stopped' : 'The model stopped'),
        );
        this.emptyText.textContent = s.message || 'The model could not start.';
        actions.append(
          this.button('Try again', () => channel.post({type: 'retry'})),
        );
        actions.append(
          this.button('Settings', () => channel.post({type: 'settings'}), true),
        );
        if (this.messages.childElementCount > 0) {
          this.notice(s.message || 'The model stopped.', true).append(
            this.button('Try again', () => channel.post({type: 'retry'})),
          );
        }
        if (this.busy) this.finish();
        break;
      default:
        c.setStatusText('Starting…');
    }
    if (s.state === 'ready') this.suggest(Boolean(s.agent));
    c.ready = s.state === 'ready';
    c.setImagesAllowed(s.state === 'ready' && Boolean(s.images));
    c.setPlaceholder(
      s.hermes
        ? 'Ask Hermes… (Enter to send, Shift+Enter for a new line)'
        : (host.placeholder ?? PLACEHOLDER),
    );
    c.updateSend();
  }

  /** Things to ask, under the welcome text: a click puts one in the input. */
  private suggest(agent: boolean): void {
    const box = el('div', 'suggestions');
    const asks =
      this.env.host.suggestions ??
      (agent
        ? [
            'Explain how this project is organized',
            'Find bugs in the current file',
            'Write tests for the current file',
          ]
        : [
            'Explain the current file',
            'How do I read a file in suraes?',
            'Make this code faster',
          ]);
    for (const a of asks) {
      const b = el('button', 'suggestion');
      b.type = 'button';
      b.textContent = a;
      b.addEventListener('click', () => this.composer.prefill(a));
      box.append(b);
    }
    this.emptyActions.append(box);
  }

  // ---------- messages ----------

  private addUser(
    text: string,
    context: string | undefined,
    images: readonly Image[],
    file?: string,
    line?: number,
  ): void {
    const m = el('div', 'msg user');
    if (context) {
      const chip = el('span', 'chip', ICONS.file);
      chip.append(document.createTextNode(context));
      fileLink(chip, this.env.channel, file, line);
      m.append(chip);
    }
    const b = el('div', 'bubble');
    if (images.length) {
      const row = el('div', 'bubble-images');
      for (const i of images) {
        const img = el('img');
        img.src = `data:${i.mime};base64,${i.data}`;
        img.alt = i.name || 'image';
        img.title = i.name || '';
        row.append(img);
      }
      b.append(row);
    }
    if (text) b.append(document.createTextNode(text));
    m.append(b);
    this.messages.append(m);
  }

  private newAnswer(restored: boolean): SxAnswer {
    const a = (document.createElement('sx-answer') as SxAnswer).init(
      this.env,
      restored,
    );
    a.onScroll = force => this.scrollDown(force);
    a.atEnd = () => this.nearBottom();
    this.messages.append(a);
    this.drawn.push(a);
    return a;
  }

  /** Ends the answer being written. */
  private finish(): void {
    const a = this.current;
    this.setBusy(false);
    if (this.state === 'ready' && this.readyText)
      this.composer.setStatusText(this.readyText);
    if (!a) return;
    this.current = null;
    a.finish();
    this.scrollDown(false);
  }

  /** An event of the agent: into the answer being written; the rest to the page. */
  private onEvent(e: AgentEvent): void {
    const c = this.composer;
    switch (e.type) {
      case 'error':
        if (this.current) {
          this.current.apply(e);
          this.finish();
        } else if (this.state === 'ready') this.notice(e.message, true);
        return;
      case 'done':
        if (e.used) c.setUsage(e.used, e.size);
        if (this.current) {
          this.current.apply(e);
          this.finish();
        }
        return;
      case 'usage':
        c.setUsage(e.used, e.size);
        break;
      case 'routed':
        // the model 9router sent the last request to, while Hermes writes (in the
        // editor, or on the page, whose answers come from Hermes through 9router)
        if (this.busy && !this.restoring && e.latest) {
          c.setStatusText(
            `Hermes → ${e.latest}`,
            `9Router sent the last request to ${e.latest}`,
          );
        }
        break;
      case 'piece':
      case 'thinking':
      case 'tool':
      case 'result':
      case 'edit':
      case 'permission':
      case 'reset':
        break;
      case 'loading':
      case 'ready':
      case 'model':
        // the host shows these in the status
        return;
      default:
        passOver(e);
        return;
    }
    if (this.current) this.current.apply(e);
    else if (e.type === 'reset' && e.reason === 'full') {
      this.notice(
        "The conversation filled the model's context: a new one started.",
      );
    }
  }

  /** Draws a saved conversation: each answer from chat-core's `replay`. */
  private restore(turns: readonly Turn[]): void {
    if (this.busy) this.finish();
    this.restoring = true;
    this.clearMessages();
    for (const {turn, answer} of replay(turns)) {
      this.addUser(
        turn.text,
        turn.context,
        turn.images,
        turn.contextFile,
        turn.contextLine,
      );
      this.newAnswer(true).show(answer);
      if (answer.usage)
        this.composer.setUsage(answer.usage.used, answer.usage.size);
    }
    this.setBusy(false);
    this.restoring = false;
    this.showEmpty();
    this.scrollDown(true);
  }

  private clearMessages(): void {
    this.messages.textContent = '';
    this.env.runs.clear();
    this.drawn = [];
    this.composer.setUsage(0);
  }

  private onMessage(m: HostMessage): void {
    const c = this.composer;
    switch (m.type) {
      case 'host':
        this.env.host = m.host;
        if (m.host.heading) this.heading.textContent = m.host.heading;
        c.setMicAvailable(m.host.mic);
        break;
      case 'status':
        this.onStatus(m);
        break;
      case 'context':
        c.setContext(m);
        break;
      case 'sent':
        this.addUser(m.text, m.context, m.images, m.contextFile, m.contextLine);
        c.sent();
        this.current = this.newAnswer(false);
        this.current.start();
        this.showEmpty();
        this.scrollDown(true);
        this.setBusy(true);
        break;
      case 'event':
        this.onEvent(m.event);
        break;
      case 'cleared':
        if (this.busy) this.finish();
        this.clearMessages();
        if (m.reason === 'restart')
          this.notice(
            'The model restarted with the new settings: a new conversation.',
          );
        c.clearImages();
        this.showEmpty();
        c.input.focus();
        break;
      case 'editState':
        for (let i = this.drawn.length - 1; i >= 0; i--) {
          const a = this.drawn[i];
          if (a && a.asked(m.id)) {
            a.apply({type: 'editState', id: m.id, state: m.state});
            break;
          }
        }
        break;
      case 'runOutput': {
        const r = this.env.runs.get(m.id);
        if (!r || !r.pre) break;
        const stick = this.nearBottom();
        r.out += m.text;
        r.pre.textContent = r.out;
        r.pre.hidden = false;
        if (stick) this.scrollDown(true);
        break;
      }
      case 'runDone': {
        const r = this.env.runs.get(m.id);
        if (!r) break;
        r.running = false;
        if (m.timedOut) r.status = 'Stopped after 60 s.';
        else if (m.stopped) r.status = 'Stopped.';
        else if (m.code === 0) r.status = 'Done.';
        else if (m.code !== null) r.status = `Exit code ${m.code}.`;
        else r.status = m.signal ? `Ended by ${m.signal}.` : 'Could not run.';
        drawRun(r.block, r);
        break;
      }
      case 'focus':
        c.input.focus();
        break;
      case 'micLive':
        c.micLive(m.text);
        break;
      case 'mic':
        this.dataset['mic'] = m.state;
        c.setMic(m.state, m.text, m.autoSend);
        break;
      case 'restore':
        this.restore(m.turns || []);
        break;
      case 'setupStep':
        // the set-up's step, in the status line while it runs
        if (m.title) c.setStatusText(`Setting up Hermes: ${m.title}…`);
        else if (this.readyText && this.state === 'ready')
          c.setStatusText(this.readyText);
        else if (this.state === 'nomodel') c.setStatusText('No model');
        break;
      case 'droppedImages':
        c.addDropped(m.images, m.problem);
        break;
      case 'inputHistory':
        c.setInputHistory(Array.isArray(m.items) ? m.items : []);
        break;
      case 'prefill':
        c.prefill(m.text);
        break;
      default:
        passOver(m);
    }
  }
}
