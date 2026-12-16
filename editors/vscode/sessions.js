// The chat panel's conversations, kept between windows: one JSON file per session in a
// folder of the extension's storage. A session has its id (made when it is created,
// never empty), its title (the first message), the model it ran with, Hermes's own
// session id when the model is Hermes, and its turns: the user's message (with the
// file that went with it and the images) and the answer as the events that drew it,
// so that the panel draws it again the same way. No VS Code API here, so that the
// tests can run it with plain Node.

'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/** @typedef {import('../chat-core/src/index.ts').Session} Session */
/** @typedef {import('../chat-core/src/index.ts').SessionSummary} SessionSummary */
/** @typedef {import('../chat-core/src/index.ts').TurnEvent} TurnEvent */

/** The most sessions kept; the oldest go first. */
const MAX_SESSIONS = 200;

// the session's rules (ids, titles, compacting, the transcript) are chat-core's; files are here
const { validId, titleOf, compact, transcript } = require('../chat-core/src/index.ts');

/** A new, empty session. @param {string} [model] @returns {Session} */
function newSession(model) {
  const now = new Date().toISOString();
  return { id: crypto.randomUUID(), title: '', created: now, updated: now, model: model || '', turns: [] };
}

class SessionStore {
  /** @param {string | undefined} dir the folder of the sessions */
  constructor(dir) {
    if (!dir) throw new Error('the chat history has no folder to be kept in');
    this.dir = dir;
  }

  /** @param {string} id */
  file(id) {
    if (!validId(id)) throw new Error(`not a session id: ${id}`);
    return path.join(this.dir, `${id}.json`);
  }

  /** Writes the session (once it has a turn): to a new file, then renamed over the old. */
  /** @param {Session | undefined} session */
  save(session) {
    if (!session || !validId(session.id) || session.turns.length === 0) return false;
    fs.mkdirSync(this.dir, { recursive: true });
    const file = this.file(session.id);
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(session));
    fs.renameSync(tmp, file);
    return true;
  }

  /** The session `id`, or undefined when it is not there or not readable.
   *  @param {string} id @returns {Session | undefined} */
  load(id) {
    if (!validId(id)) return undefined;
    try {
      const s = JSON.parse(fs.readFileSync(this.file(id), 'utf8'));
      return s && s.id === id && Array.isArray(s.turns) ? s : undefined;
    } catch {
      return undefined;
    }
  }

  /** The sessions, newest first: their id, title, model, time, and number of turns. */
  list() {
    let names = [];
    try {
      names = fs.readdirSync(this.dir).filter((n) => n.endsWith('.json'));
    } catch {
      return [];
    }
    const all = [];
    for (const n of names) {
      const s = this.load(n.slice(0, -5));
      if (s) all.push({ id: s.id, title: s.title, model: s.model, updated: s.updated, turns: s.turns.length });
    }
    all.sort((a, b) => (a.updated < b.updated ? 1 : a.updated > b.updated ? -1 : 0));
    for (const old of all.slice(MAX_SESSIONS)) this.delete(old.id);
    return all.slice(0, MAX_SESSIONS);
  }

  /** @param {string} id */
  delete(id) {
    try {
      fs.unlinkSync(this.file(id));
      return true;
    } catch {
      return false;
    }
  }
}

module.exports = { SessionStore, newSession, titleOf, compact, transcript, validId };
