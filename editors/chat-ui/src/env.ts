// What the parts of one chat share: the channel to the host, and the programs run from
// code blocks (their output stays when an answer is drawn again).

import type {HostInfo} from '../../chat-core/src/index.ts';
import type {HostChannel} from './host-channel.ts';

/** A host that says nothing of itself offers all of it (the VS Code extension). */
export const FULL_HOST: HostInfo = {editor: true, mic: true};

/** A program run from a code block. */
export interface Run {
  out: string;
  status: string;
  running: boolean;
  button?: HTMLButtonElement;
  block: HTMLElement;
  pre?: HTMLPreElement;
  state?: HTMLElement;
}

export class ChatEnv {
  readonly runs = new Map<string, Run>();
  private blocks = 0;
  readonly channel: HostChannel;
  /** What the host offers. */
  host: HostInfo = FULL_HOST;
  constructor(channel: HostChannel) {
    this.channel = channel;
  }

  /** A number for a block of text, so its code blocks' runs have ids (`3:0`). */
  nextBlock(): number {
    return ++this.blocks;
  }
}
