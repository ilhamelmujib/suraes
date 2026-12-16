// The visitor's conversations, kept in this browser (IndexedDB): one record per
// session, the newest kept.

import type {Session, SessionSummary} from '../../chat-core/src/index.ts';

/** The history the page's host needs (the tests give one in memory). */
export interface WebSessionStore {
  list(): Promise<SessionSummary[]>;
  load(id: string): Promise<Session | undefined>;
  save(session: Session): Promise<void>;
  delete(id: string): Promise<void>;
}

const MAX_SESSIONS = 100;

function done<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB failed'));
  });
}

/** The store in IndexedDB; undefined when the browser keeps none (a private window of
 *  some browsers). */
export async function openIndexedStore(): Promise<WebSessionStore | undefined> {
  let db: IDBDatabase;
  try {
    const req = indexedDB.open('suraes-chat', 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore('sessions', {keyPath: 'id'});
    db = await done(req);
  } catch {
    return undefined;
  }
  const store = (mode: IDBTransactionMode) =>
    db.transaction('sessions', mode).objectStore('sessions');
  const self: WebSessionStore = {
    async list() {
      const all = (await done(store('readonly').getAll())) as Session[];
      const rows = all
        .map(s => ({
          id: s.id,
          title: s.title,
          model: s.model,
          updated: s.updated,
          turns: s.turns.length,
        }))
        .sort((a, b) =>
          a.updated < b.updated ? 1 : a.updated > b.updated ? -1 : 0,
        );
      for (const old of rows.slice(MAX_SESSIONS)) await self.delete(old.id);
      return rows.slice(0, MAX_SESSIONS);
    },
    async load(id) {
      return (await done(store('readonly').get(id))) as Session | undefined;
    },
    async save(session) {
      await done(store('readwrite').put(session));
    },
    async delete(id) {
      await done(store('readwrite').delete(id));
    },
  };
  return self;
}
