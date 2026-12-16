// <sx-composer>: where a message is written: the input (Enter sends, ↑/↓ go through the
// messages sent before), the file that goes with it, images (button, paste, drop), the
// microphone, the model's status (a button that chooses the model), and how full the
// context is. It posts to the host itself; <sx-chat> tells it the model's state.

import type {Image} from '../../chat-core/src/index.ts';
import {ICONS, el, fileLink} from './dom.ts';
import type {ChatEnv} from './env.ts';

/** The largest side of an image that is sent; a bigger one is made smaller. */
const MAX_SIDE = 1568;
const MAX_IMAGES = 6;
const MAX_INPUTS = 100;
const URI_TYPES = ['application/vnd.code.uri-list', 'text/uri-list'];
export const PLACEHOLDER =
  'Ask anything… (Enter to send, Shift+Enter for a new line)';

/** An image waiting to be sent, with its data URL for the thumbnail. */
interface Pending extends Image {
  readonly url: string;
}

export type MicState = 'idle' | 'recording' | 'transcribing';

/** Reads an image file, made at most MAX_SIDE pixels wide and high. */
function readImage(file: File): Promise<Pending> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('cannot read ' + file.name));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('not an image: ' + file.name));
      img.onload = () => {
        const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
        let url = String(reader.result);
        if (scale < 1 || file.size > 3e6) {
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          canvas
            .getContext('2d')
            ?.drawImage(img, 0, 0, canvas.width, canvas.height);
          url =
            file.type === 'image/png' && scale === 1
              ? canvas.toDataURL('image/png')
              : canvas.toDataURL('image/jpeg', 0.88);
        }
        const comma = url.indexOf(',');
        const mime = url.slice(5, url.indexOf(';'));
        resolve({
          mime,
          data: url.slice(comma + 1),
          name: file.name || 'image',
          url,
        });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export class SxComposer extends HTMLElement {
  private env!: ChatEnv;
  readonly form = el('form');
  readonly input = el('textarea');
  private readonly dropHint = el('div');
  private readonly attachments = el('div');
  private readonly context = el('div');
  private readonly status = el('button');
  readonly statusText = el('span');
  private readonly usage = el('span');
  private readonly imageInput = el('input');
  private readonly attach = el('button');
  readonly mic = el('button');
  private readonly send = el('button');

  /** The model takes a message now. */
  ready = false;
  /** An answer is being written: the send button stops it. */
  busy = false;
  private imagesAllowed = false;
  private micState: MicState = 'idle';
  private pending: Pending[] = [];
  private inputs: string[] = [];
  private at = 0;
  private draft = '';
  /** While the microphone records: the text before it started (what is said comes after). */
  private voiceBase: string | null = null;
  /** The text said is sent as soon as it is written (Enter while speaking). */
  private sendAfterVoice = false;
  private flashTimer: ReturnType<typeof setTimeout> | undefined;
  private dragDepth = 0;
  private placeholder = PLACEHOLDER;

  init(env: ChatEnv): this {
    this.env = env;
    this.form.id = 'composer';
    this.dropHint.id = 'drop-hint';
    this.dropHint.setAttribute('aria-hidden', 'true');
    this.dropHint.textContent = 'Drop images to add them';
    this.attachments.id = 'attachments';
    this.attachments.hidden = true;
    this.context.id = 'context';
    this.context.hidden = true;
    this.input.id = 'input';
    this.input.rows = 1;
    this.input.placeholder = PLACEHOLDER;
    const bar = el('div', 'bar');
    this.status.type = 'button';
    this.status.id = 'status';
    this.status.title = 'Choose the model';
    this.statusText.id = 'status-text';
    this.statusText.textContent = 'Starting…';
    this.status.append(el('span', 'dot'), this.statusText);
    this.status.insertAdjacentHTML('beforeend', ICONS.chevron);
    const actions = el('div', 'actions');
    this.usage.id = 'usage';
    this.usage.hidden = true;
    this.imageInput.type = 'file';
    this.imageInput.id = 'image-input';
    this.imageInput.accept = 'image/png,image/jpeg,image/gif,image/webp';
    this.imageInput.multiple = true;
    this.imageInput.hidden = true;
    this.attach.type = 'button';
    this.attach.id = 'attach';
    this.attach.title = 'Add images (or paste, or drop them here)';
    this.attach.setAttribute('aria-label', 'Add images');
    this.attach.innerHTML = ICONS.attach;
    this.mic.type = 'button';
    this.mic.id = 'mic';
    this.mic.title = 'Speak (the text is written on this machine)';
    this.mic.setAttribute('aria-label', 'Speak');
    this.mic.innerHTML = ICONS.mic + ICONS.micStop;
    this.send.type = 'submit';
    this.send.id = 'send';
    this.send.title = 'Send (Enter)';
    this.send.setAttribute('aria-label', 'Send');
    this.send.innerHTML = ICONS.send + ICONS.stop;
    actions.append(
      this.usage,
      this.imageInput,
      this.attach,
      this.mic,
      this.send,
    );
    bar.append(this.status, actions);
    this.form.append(
      this.dropHint,
      this.attachments,
      this.context,
      this.input,
      bar,
    );
    this.append(this.form);
    this.listen();
    return this;
  }

  private post = (...a: Parameters<ChatEnv['channel']['post']>) =>
    this.env.channel.post(...a);

  private listen(): void {
    this.form.addEventListener('submit', ev => {
      ev.preventDefault();
      this.submit();
    });
    this.input.addEventListener('input', () => this.autosize());
    this.status.addEventListener('click', () =>
      this.post({type: 'chooseModel'}),
    );
    this.mic.addEventListener('click', () => this.post({type: 'mic'}));
    this.input.addEventListener('keydown', ev => this.onKey(ev));
    this.attach.addEventListener('click', () => this.imageInput.click());
    this.imageInput.addEventListener('change', () => {
      if (this.imageInput.files) void this.addImages(this.imageInput.files);
      this.imageInput.value = '';
    });
    this.input.addEventListener('paste', ev => {
      const files = [...(ev.clipboardData?.items ?? [])]
        .filter(i => i.kind === 'file')
        .map(i => i.getAsFile())
        .filter((f): f is File => f !== null);
      if (files.some(f => f.type.startsWith('image/'))) {
        ev.preventDefault();
        void this.addImages(files);
      }
    });
    // VS Code lets a drop reach a panel like this one only while Shift is held; without
    // it, it opens the file in an editor. From the Explorer the files come as addresses
    // (uri-list), read by the extension.
    const hasFiles = (ev: DragEvent) => {
      const types = [...(ev.dataTransfer?.types ?? [])];
      return types.includes('Files') || URI_TYPES.some(t => types.includes(t));
    };
    document.addEventListener('dragenter', ev => {
      if (!hasFiles(ev)) return;
      ev.preventDefault();
      this.dragDepth++;
      this.form.classList.add('dragging');
    });
    document.addEventListener('dragover', ev => {
      if (!hasFiles(ev)) return;
      ev.preventDefault();
      if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'copy';
    });
    document.addEventListener('dragleave', ev => {
      if (!hasFiles(ev)) return;
      this.dragDepth = Math.max(0, this.dragDepth - 1);
      if (this.dragDepth === 0) this.form.classList.remove('dragging');
    });
    document.addEventListener('drop', ev => this.onDrop(ev, hasFiles(ev)));
  }

  private onDrop(ev: DragEvent, files: boolean): void {
    if (!files || !ev.dataTransfer) return;
    ev.preventDefault();
    this.dragDepth = 0;
    this.form.classList.remove('dragging');
    const dropped = ev.dataTransfer.files;
    if (dropped && dropped.length > 0) {
      void this.addImages(dropped);
      return;
    }
    if (!this.imagesAllowed) {
      this.flash('This model reads text only: choose Hermes to send images');
      return;
    }
    let uris = '';
    for (const t of URI_TYPES) {
      const v = ev.dataTransfer.getData(t);
      if (!v) continue;
      // VS Code's own list is JSON; the standard one is a line each
      try {
        uris =
          t === URI_TYPES[0] && v.trim().startsWith('[')
            ? (JSON.parse(v) as string[]).join('\n')
            : v;
      } catch {
        uris = '';
      }
      if (uris) break;
    }
    if (uris) this.post({type: 'dropUris', uris});
  }

  private onKey(ev: KeyboardEvent): void {
    const input = this.input;
    // ArrowUp on the first line goes to the message sent before; ArrowDown on the last
    // line comes back, to what was being typed at the end
    if (
      (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') &&
      !input.readOnly &&
      !ev.shiftKey &&
      !ev.altKey &&
      !ev.metaKey &&
      !ev.ctrlKey &&
      !ev.isComposing
    ) {
      const v = input.value;
      const caret = input.selectionStart;
      const collapsed = caret === input.selectionEnd;
      const up = ev.key === 'ArrowUp';
      const edge = up
        ? !v.slice(0, caret).includes('\n')
        : !v.slice(caret).includes('\n');
      if (
        collapsed &&
        edge &&
        this.inputs.length > 0 &&
        (up ? this.at > 0 : this.at < this.inputs.length)
      ) {
        ev.preventDefault();
        if (this.at === this.inputs.length) this.draft = v;
        this.at += up ? -1 : 1;
        input.value =
          this.at === this.inputs.length
            ? this.draft
            : (this.inputs[this.at] ?? '');
        this.autosize();
        input.setSelectionRange(input.value.length, input.value.length);
        this.updateSend();
        return;
      }
    }
    if (
      ev.key === 'Enter' &&
      !ev.shiftKey &&
      !ev.isComposing &&
      this.micState === 'recording'
    ) {
      // Enter while speaking: stop, and send the text when it is written
      ev.preventDefault();
      this.sendAfterVoice = true;
      this.post({type: 'mic'});
    } else if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
      ev.preventDefault();
      if (!this.busy && !input.readOnly) this.submit();
    } else if (ev.key === 'Escape' && this.micState === 'recording') {
      ev.preventDefault();
      this.post({type: 'mic'});
    } else if (ev.key === 'Escape' && this.busy) {
      ev.preventDefault();
      this.post({type: 'stop'});
    }
  }

  submit(): void {
    if (this.busy) {
      this.post({type: 'stop'});
      return;
    }
    const text = this.input.value.trim();
    if ((!text && this.pending.length === 0) || !this.ready) return;
    this.post({
      type: 'send',
      text,
      images: this.pending.map(({mime, data, name}) => ({mime, data, name})),
    });
    if (text && this.inputs[this.inputs.length - 1] !== text) {
      this.inputs.push(text);
      this.inputs = this.inputs.slice(-MAX_INPUTS);
      this.post({type: 'inputHistory', items: this.inputs});
    }
    this.at = this.inputs.length;
    this.draft = '';
  }

  autosize(): void {
    this.input.style.height = 'auto';
    this.input.style.height = Math.min(this.input.scrollHeight, 220) + 'px';
    this.updateSend();
  }

  updateSend(): void {
    this.send.disabled =
      !this.busy &&
      (!this.ready || (!this.input.value.trim() && this.pending.length === 0));
  }

  setBusy(busy: boolean): void {
    this.busy = busy;
    this.send.title = busy ? 'Stop (Esc)' : 'Send (Enter)';
    this.send.setAttribute('aria-label', busy ? 'Stop' : 'Send');
    this.updateSend();
  }

  /** Whether images may go with a message (a model that sees them). */
  setImagesAllowed(allowed: boolean): void {
    this.imagesAllowed = allowed;
    this.attach.disabled = !allowed;
    this.attach.title = allowed
      ? 'Add images (or paste one, or drop them here holding Shift)'
      : 'This model reads text only: choose one that reads images to send them';
  }

  /** Whether the host offers speech: the microphone button only then. */
  setMicAvailable(available: boolean): void {
    this.mic.hidden = !available;
  }

  setStatusText(text: string, title?: string): void {
    this.statusText.textContent = text;
    if (title !== undefined) this.statusText.title = title;
  }

  /** How full the conversation's context is: `used` of `size` tokens. */
  setUsage(used: number, size?: number): void {
    const usage = this.usage;
    if (!used) {
      usage.hidden = true;
      return;
    }
    usage.hidden = false;
    const k = (n: number) =>
      n >= 1000 ? `${Math.round(n / 1000)}k` : String(n);
    const part = size ? used / size : 0;
    usage.textContent = size ? `${Math.round(part * 100)}%` : k(used);
    usage.style.setProperty('--part', String(Math.min(1, part)));
    usage.title = size
      ? `Context: ${k(used)} of ${k(size)} tokens used`
      : `Context: ${k(used)} tokens used`;
    usage.classList.toggle('full', part > 0.8);
  }

  /** The file or selection that goes with the next message. */
  setContext(c: {label?: string; file?: string; line?: number}): void {
    const box = this.context;
    box.textContent = '';
    if (!c.label) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const chip = el('span', 'chip', ICONS.file);
    chip.append(document.createTextNode(c.label));
    if (c.file) fileLink(chip, this.env.channel, c.file, c.line);
    chip.title = `Goes with your message: ${c.file || c.label}${c.file ? ' (click to open)' : ''}`;
    const remove = el('button', 'remove', ICONS.close);
    remove.type = 'button';
    remove.title = 'Leave it out';
    remove.setAttribute('aria-label', `Leave ${c.label} out`);
    remove.addEventListener('click', () => this.post({type: 'removeContext'}));
    chip.append(remove);
    box.append(chip);
  }

  setPlaceholder(text: string): void {
    if (this.micState === 'idle') this.input.placeholder = text;
    this.placeholder = text;
  }

  /** The message was sent: the input and the images are cleared. */
  sent(): void {
    this.pending = [];
    this.drawAttachments();
    this.input.value = '';
    this.autosize();
  }

  clearImages(): void {
    this.pending = [];
    this.drawAttachments();
  }

  setInputHistory(items: readonly string[]): void {
    this.inputs = [...items];
    this.at = this.inputs.length;
  }

  prefill(text: string): void {
    this.input.value = text;
    this.autosize();
    this.input.focus();
  }

  /** What is said so far, after what was written before the microphone started. */
  micLive(text: string): void {
    if (this.voiceBase === null) return;
    this.input.value = this.voiceBase + text;
    this.autosize();
    this.updateSend();
    this.input.scrollTop = this.input.scrollHeight;
  }

  /** The microphone's state; when it ends, its last text replaces the one written while
   *  speaking, and is sent when asked (Enter while speaking, or the setting). */
  setMic(state: MicState, text?: string, autoSend?: boolean): void {
    const input = this.input;
    if (state === 'recording' && this.voiceBase === null) {
      const before = input.value.replace(/\s+$/, '');
      this.voiceBase = before ? before + ' ' : '';
    }
    this.micState = state;
    this.mic.title =
      state === 'recording'
        ? 'Stop and write the text'
        : state === 'transcribing'
          ? 'Writing the text…'
          : 'Speak (the text is written on this machine)';
    this.mic.disabled = state === 'transcribing';
    input.placeholder =
      state === 'recording'
        ? 'Listening… the text comes as you speak; click ■ (or press Esc) when you are done'
        : state === 'transcribing'
          ? 'Writing what you said…'
          : this.placeholder;
    // while it records, the input shows what is said (and is not typed in)
    input.readOnly = state !== 'idle';
    if (state === 'idle' && this.voiceBase !== null) {
      input.value = (this.voiceBase + (text || '')).replace(/\s+$/, '');
      this.voiceBase = null;
      this.autosize();
      this.updateSend();
      input.focus();
      if (text && (autoSend || this.sendAfterVoice) && !this.busy && this.ready)
        this.submit();
    }
    if (state === 'idle') this.sendAfterVoice = false;
  }

  flash(text: string): void {
    this.dropHint.textContent = text;
    this.form.classList.add('hint');
    clearTimeout(this.flashTimer);
    this.flashTimer = setTimeout(() => {
      this.form.classList.remove('hint');
      this.dropHint.textContent = 'Drop images to add them';
    }, 2600);
  }

  async addImages(files: FileList | readonly File[]): Promise<void> {
    const list = [...files].filter(f => f.type && f.type.startsWith('image/'));
    if (list.length === 0) return;
    if (!this.imagesAllowed) {
      this.flash('This model reads text only: choose Hermes to send images');
      return;
    }
    for (const f of list) {
      if (this.pending.length >= MAX_IMAGES) {
        this.flash(`At most ${MAX_IMAGES} images in a message`);
        break;
      }
      try {
        this.pending.push(await readImage(f));
      } catch (err) {
        this.flash(err instanceof Error ? err.message : String(err));
      }
    }
    this.drawAttachments();
    this.input.focus();
  }

  /** Images the host read (dropped from the Explorer): added like dropped files. */
  addDropped(images: readonly Image[], problem?: string): void {
    if (problem) this.flash(problem);
    const files = images.map(i => {
      const bytes = Uint8Array.from(atob(i.data), c => c.charCodeAt(0));
      return new File([bytes], i.name ?? 'image', {type: i.mime});
    });
    if (files.length) void this.addImages(files);
  }

  private drawAttachments(): void {
    const box = this.attachments;
    box.textContent = '';
    box.hidden = this.pending.length === 0;
    this.pending.forEach((p, i) => {
      const thumb = el('div', 'thumb');
      const img = el('img');
      img.src = p.url;
      img.alt = p.name ?? '';
      img.title = p.name ?? '';
      const x = el('button', 'thumb-remove', ICONS.close);
      x.type = 'button';
      x.title = 'Remove';
      x.setAttribute('aria-label', `Remove ${p.name}`);
      x.addEventListener('click', () => {
        this.pending.splice(i, 1);
        this.drawAttachments();
      });
      thumb.append(img, x);
      box.append(thumb);
    });
    this.updateSend();
  }
}
