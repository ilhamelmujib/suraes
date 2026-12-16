// What the parts of one chat share: the channel to the host, and the programs run from
// code blocks (their output stays when an answer is drawn again).

import type {HostChannel} from './host-channel.ts';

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
  constructor(channel: HostChannel) {
    this.channel = channel;
  }

  /** A number for a block of text, so its code blocks' runs have ids (`3:0`). */
  nextBlock(): number {
    return ++this.blocks;
  }
}
