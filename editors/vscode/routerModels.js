// Which models answered Hermes, when Hermes goes through 9router (a local router that
// sends each request to one model of a combo). 9router keeps a log of its requests in
// its SQLite database; this reads it, read only, with the sqlite3 of the system. No
// VS Code API here: it is tested on its own.

'use strict';

const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const SQLITE = '/usr/bin/sqlite3';

/** @typedef {{db: string, key: string}} Router */
/** @typedef {{provider: string, model: string}} RoutedRow */

/** The value of `key` in the `model:` block of Hermes's config.yaml (a plain or quoted scalar).
 *  @param {string} yaml @param {string} key @returns {string | undefined} */
function modelSetting(yaml, key) {
  let inModel = false;
  for (const line of yaml.split('\n')) {
    if (/^\S/.test(line)) inModel = /^model:\s*(#.*)?$/.test(line);
    else if (inModel) {
      const m = line.match(new RegExp(`^\\s+${key}:\\s*(.*?)\\s*$`));
      if (m) return m[1].replace(/\s+#.*$/, '').replace(/^(["'])(.*)\1$/, '$2');
    }
  }
  return undefined;
}

/** `VAR` of a .env file's text.
 *  @param {string} text @param {string} name @returns {string | undefined} */
function envValue(text, name) {
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m && m[1] === name) return m[2].replace(/^(["'])(.*)\1$/, '$2');
  }
  return undefined;
}

/**
 * Where to look for the models of Hermes's requests: 9router's database, and the key
 * Hermes calls it with (so that the requests of other programs are left out). Undefined
 * when Hermes does not go through a router on this machine, or 9router has no database.
 * @param {{home?: string, env?: NodeJS.ProcessEnv}} [where]
 * @returns {Router | undefined}
 */
function hermesRouter({ home = os.homedir(), env = process.env } = {}) {
  const hermes = env.HERMES_HOME || path.join(home, '.hermes');
  const db = path.join(home, '.9router', 'db', 'data.sqlite');
  let yaml;
  try {
    yaml = fs.readFileSync(path.join(hermes, 'config.yaml'), 'utf8');
  } catch {
    return undefined;
  }
  const base = modelSetting(yaml, 'base_url') || '';
  if (!/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/.test(base) || !fs.existsSync(db) || !fs.existsSync(SQLITE)) return undefined;
  /** @type {string | undefined} */
  let key = modelSetting(yaml, 'api_key') || '';
  const ref = key.match(/^\$\{([A-Za-z_][A-Za-z0-9_]*)\}$/);
  if (ref) {
    key = env[ref[1]];
    if (key === undefined) {
      try {
        key = envValue(fs.readFileSync(path.join(hermes, '.env'), 'utf8'), ref[1]);
      } catch {
        key = undefined;
      }
    }
  }
  return { db, key: key || '' };
}

/** A string as an SQL literal.
 *  @param {unknown} s */
function quote(s) {
  return `'${String(s).replace(/'/g, "''")}'`;
}

/**
 * The requests 9router answered for Hermes after `since` (an ISO time), in order:
 * [{provider, model}]. Resolves to [] when the database cannot be read.
 * @param {Router} router @param {string} since
 * @param {{sqlite?: string, timeoutMs?: number}} [options]
 * @returns {Promise<RoutedRow[]>}
 */
function routedSince(router, since, { sqlite = SQLITE, timeoutMs = 3000 } = {}) {
  return new Promise((resolve) => {
    let out = '';
    /** @type {import('child_process').ChildProcessByStdio<import('stream').Writable, import('stream').Readable, null>} */
    let child;
    try {
      // the key goes in by stdin, never on the command line (where `ps` shows it)
      child = spawn(sqlite, ['-readonly', '-json', router.db], { stdio: ['pipe', 'pipe', 'ignore'] });
    } catch {
      resolve([]);
      return;
    }
    const timer = setTimeout(() => child.kill(), timeoutMs);
    child.stdout.on('data', (d) => (out += d));
    child.on('error', () => {
      clearTimeout(timer);
      resolve([]);
    });
    child.on('close', () => {
      clearTimeout(timer);
      /** @type {{provider?: string, model?: unknown}[]} */
      let rows = [];
      try {
        rows = out.trim() ? JSON.parse(out) : [];
      } catch {
        rows = [];
      }
      resolve(rows.filter((r) => r && r.model).map((r) => ({ provider: r.provider || '', model: String(r.model) })));
    });
    child.stdin.on('error', () => {});
    child.stdin.end(
      [
        '.timeout 1000',
        `select provider, model from usageHistory where timestamp > ${quote(since)}` +
          (router.key ? ` and apiKey = ${quote(router.key)}` : '') +
          " and (status is null or status = 'ok') order by id;",
        '',
      ].join('\n'),
    );
  });
}

/** The models of `rows`, each once, in the order of their first request, with how many: [{model, count}].
 *  @param {readonly RoutedRow[]} rows
 *  @returns {import('../chat-core/src/index.ts').RoutedModel[]} */
function tally(rows) {
  const seen = new Map();
  for (const r of rows) seen.set(r.model, (seen.get(r.model) || 0) + 1);
  return [...seen].map(([model, count]) => ({ model, count }));
}

module.exports = { hermesRouter, routedSince, tally, modelSetting, envValue };
