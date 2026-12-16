// The chat's conversations, kept between windows: one JSON file per session in a folder
// of the extension's storage. The session's rules (ids, titles, compacting, the
// transcript) are chat-core's; the files are here.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {validId} from '../../../chat-core/src/index.ts';
import type {Session, SessionSummary} from '../../../chat-core/src/index.ts';

/** The most sessions kept; the oldest go first. */
const MAX_SESSIONS = 200;

/** A new, empty session. */
export function newSession(model?: string): Session {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    title: '',
    created: now,
    updated: now,
    model: model || '',
    turns: [],
  };
}

export class SessionStore {
  readonly dir: string;

  /** `dir`: the folder of the sessions. */
  constructor(dir: string | undefined) {
    if (!dir) throw new Error('the chat history has no folder to be kept in');
    this.dir = dir;
  }

  file(id: string): string {
    if (!validId(id)) throw new Error(`not a session id: ${id}`);
    return path.join(this.dir, `${id}.json`);
  }

  /** Writes the session (once it has a turn): to a new file, then renamed over the old. */
  save(session: Session | undefined): boolean {
    if (!session || !validId(session.id) || session.turns.length === 0)
      return false;
    fs.mkdirSync(this.dir, {recursive: true});
    const file = this.file(session.id);
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(session));
    fs.renameSync(tmp, file);
    return true;
  }

  /** The session `id`, or undefined when it is not there or not readable. */
  load(id: string): Session | undefined {
    if (!validId(id)) return undefined;
    try {
      const s: unknown = JSON.parse(fs.readFileSync(this.file(id), 'utf8'));
      const session = s as Session | null;
      return session && session.id === id && Array.isArray(session.turns)
        ? session
        : undefined;
    } catch {
      return undefined;
    }
  }

  /** The sessions, newest first: their id, title, model, time, and number of turns. */
  list(): SessionSummary[] {
    let names: string[] = [];
    try {
      names = fs.readdirSync(this.dir).filter(n => n.endsWith('.json'));
    } catch {
      return [];
    }
    const all: SessionSummary[] = [];
    for (const n of names) {
      const s = this.load(n.slice(0, -5));
      if (s) {
        all.push({
          id: s.id,
          title: s.title,
          model: s.model,
          updated: s.updated,
          turns: s.turns.length,
        });
      }
    }
    all.sort((a, b) =>
      a.updated < b.updated ? 1 : a.updated > b.updated ? -1 : 0,
    );
    for (const old of all.slice(MAX_SESSIONS)) this.delete(old.id);
    return all.slice(0, MAX_SESSIONS);
  }

  delete(id: string): boolean {
    try {
      fs.unlinkSync(this.file(id));
      return true;
    } catch {
      return false;
    }
  }
}
