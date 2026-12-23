// Hermes and the 9router of this machine (a local router that sends each request to
// one model of a combo): which provider of Hermes's config.yaml is that 9router, its
// combos and their strategies, and which models answered Hermes. 9router keeps them
// in its SQLite database; this reads it, read only, with the sqlite3 of the system.
// The editor's chat uses this machine's 9router, never a remote one (a tunnel to a
// server's router is for the terminal's Hermes). No VS Code API here: it is tested on
// its own.

import {spawn} from 'node:child_process';
import type {ChildProcessByStdio} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {Readable, Writable} from 'node:stream';
import {strategyOf} from '../../../chat-core/src/index.ts';
import type {RoutedModel, Strategy} from '../../../chat-core/src/index.ts';

const SQLITE = '/usr/bin/sqlite3';
/** The port 9router listens on. */
export const ROUTER_PORT = 20128;

/** 9router's database, the key Hermes calls it with, and the provider of Hermes's
 *  config.yaml that is this 9router, with its default combo. */
export interface Router {
  readonly db: string;
  readonly key: string;
  /** Its name in Hermes's custom_providers ("9router"); Hermes's models of it are
   *  `custom:<provider>:<combo>`. */
  readonly provider?: string;
  readonly model?: string;
}

/** A combo of 9router: its name, how many models it has, and how it chooses. */
export interface Combo {
  readonly name: string;
  readonly models: number;
  readonly strategy: Strategy;
}

/** A provider of Hermes's `custom_providers`. */
export interface CustomProvider {
  readonly name: string;
  readonly baseUrl: string;
  readonly keyEnv?: string;
  readonly apiKey?: string;
  readonly model?: string;
}

function scalar(v: string): string {
  return v.replace(/\s+#.*$/, '').replace(/^(["'])(.*)\1$/, '$2');
}

/** The providers of Hermes's `custom_providers:` list. */
export function customProviders(yaml: string): CustomProvider[] {
  const out: CustomProvider[] = [];
  let inList = false;
  let cur: Record<string, string> | undefined;
  const flush = () => {
    if (cur && cur.name && cur.base_url)
      out.push({
        name: cur.name,
        baseUrl: cur.base_url,
        ...(cur.key_env ? {keyEnv: cur.key_env} : {}),
        ...(cur.api_key ? {apiKey: cur.api_key} : {}),
        ...(cur.model ? {model: cur.model} : {}),
      });
    cur = undefined;
  };
  for (const line of yaml.split('\n')) {
    if (/^\S/.test(line)) {
      flush();
      inList = /^custom_providers:\s*(#.*)?$/.test(line);
      continue;
    }
    if (!inList) continue;
    const item = line.match(/^ {2}- (\w+):\s*(.*?)\s*$/);
    if (item) {
      flush();
      cur = {[item[1] ?? '']: scalar(item[2] ?? '')};
      continue;
    }
    const field = line.match(/^ {4}(\w+):\s*(.*?)\s*$/);
    if (field && cur) cur[field[1] ?? ''] = scalar(field[2] ?? '');
  }
  flush();
  return out;
}

/** Whether `url` is this machine's 9router. */
export function isLocalRouter(url: string, port = ROUTER_PORT): boolean {
  const m = url.match(
    /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::(\d+))?(\/|$)/,
  );
  return Boolean(m) && Number(m?.[2] ?? 80) === port;
}

/** One request 9router answered: the provider and the model. */
export interface RoutedRow {
  readonly provider: string;
  readonly model: string;
}

/** The value of `key` in the `model:` block of Hermes's config.yaml (a plain or quoted scalar). */
export function modelSetting(yaml: string, key: string): string | undefined {
  let inModel = false;
  for (const line of yaml.split('\n')) {
    if (/^\S/.test(line)) inModel = /^model:\s*(#.*)?$/.test(line);
    else if (inModel) {
      const m = line.match(new RegExp(`^\\s+${key}:\\s*(.*?)\\s*$`));
      if (m)
        return (m[1] ?? '')
          .replace(/\s+#.*$/, '')
          .replace(/^(["'])(.*)\1$/, '$2');
    }
  }
  return undefined;
}

/** `VAR` of a .env file's text. */
export function envValue(text: string, name: string): string | undefined {
  for (const line of text.split('\n')) {
    const m = line.match(
      /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/,
    );
    if (m && m[1] === name) return (m[2] ?? '').replace(/^(["'])(.*)\1$/, '$2');
  }
  return undefined;
}

/** A key of config.yaml: as it is, or `${VAR}` / a variable's name from the
 *  environment, then from Hermes's .env. */
function resolveKey(
  value: string | undefined,
  env: NodeJS.ProcessEnv,
  hermes: string,
): string {
  if (!value) return '';
  const name = value.match(/^\$\{([A-Za-z_][A-Za-z0-9_]*)\}$/)?.[1];
  if (!name) return value;
  return byName(name, env, hermes);
}

function byName(name: string, env: NodeJS.ProcessEnv, hermes: string): string {
  if (env[name] !== undefined) return env[name] || '';
  try {
    return (
      envValue(fs.readFileSync(path.join(hermes, '.env'), 'utf8'), name) || ''
    );
  } catch {
    return '';
  }
}

/**
 * This machine's 9router as Hermes knows it: its database, the key Hermes calls it with
 * (so that the requests of other programs are left out), and the provider of Hermes's
 * config.yaml that points to it. Undefined when Hermes has no provider on this
 * machine's 9router, or 9router has no database.
 */
export function hermesRouter({
  home = os.homedir(),
  env = process.env,
  port = ROUTER_PORT,
}: {home?: string; env?: NodeJS.ProcessEnv; port?: number} = {}):
  Router | undefined {
  const hermes = env.HERMES_HOME || path.join(home, '.hermes');
  const db = path.join(home, '.9router', 'db', 'data.sqlite');
  let yaml;
  try {
    yaml = fs.readFileSync(path.join(hermes, 'config.yaml'), 'utf8');
  } catch {
    return undefined;
  }
  if (!fs.existsSync(db) || !fs.existsSync(SQLITE)) return undefined;
  const local = customProviders(yaml).find(p => isLocalRouter(p.baseUrl, port));
  if (local) {
    const key = local.keyEnv
      ? byName(local.keyEnv, env, hermes)
      : resolveKey(local.apiKey, env, hermes);
    return {
      db,
      key,
      provider: local.name,
      ...(local.model ? {model: local.model} : {}),
    };
  }
  // Hermes's own model on this 9router, without a custom provider
  const base = modelSetting(yaml, 'base_url') || '';
  if (!isLocalRouter(base, port)) return undefined;
  return {db, key: resolveKey(modelSetting(yaml, 'api_key'), env, hermes)};
}

/** A string as an SQL literal. */
function quote(s: unknown): string {
  return `'${String(s).replace(/'/g, "''")}'`;
}

interface QueryOptions {
  sqlite?: string;
  timeoutMs?: number;
}

/**
 * The requests 9router answered for Hermes after `since` (an ISO time), in order:
 * [{provider, model}]. Resolves to [] when the database cannot be read.
 */
export async function routedSince(
  router: Router,
  since: string,
  options: QueryOptions = {},
): Promise<RoutedRow[]> {
  const rows = (await query(
    router,
    `select provider, model from usageHistory where timestamp > ${quote(since)}` +
      (router.key ? ` and apiKey = ${quote(router.key)}` : '') +
      " and (status is null or status = 'ok') order by id;",
    options,
  )) as {provider?: string; model?: unknown}[];
  return rows
    .filter(r => r && r.model)
    .map(r => ({provider: r.provider || '', model: String(r.model)}));
}

/** 9router's combos, by name, each with its strategy. [] when it cannot be read. */
export async function combos(
  router: Router,
  options: QueryOptions = {},
): Promise<Combo[]> {
  const rows = (await query(
    router,
    'select name, models from combos order by name;',
    options,
  )) as {name?: unknown; models?: unknown}[];
  const settings = (await query(
    router,
    'select data from settings where id = 1;',
    options,
  )) as {data?: unknown}[];
  let strategies: Record<string, {fallbackStrategy?: unknown}> = {};
  try {
    const data = JSON.parse(String(settings[0]?.data ?? '{}')) as {
      comboStrategies?: typeof strategies;
    };
    strategies = data.comboStrategies || {};
  } catch {
    strategies = {};
  }
  return rows
    .filter(r => typeof r.name === 'string' && r.name)
    .map(r => {
      let models = 0;
      try {
        const list: unknown = JSON.parse(String(r.models ?? '[]'));
        models = Array.isArray(list) ? list.length : 0;
      } catch {
        models = 0;
      }
      const name = r.name as string;
      return {
        name,
        models,
        strategy: strategyOf(strategies[name]?.fallbackStrategy),
      };
    });
}

/** The rows of `sql` (JSON objects); [] when the database cannot be read. The
 *  statement goes in by stdin, never on the command line (where `ps` shows the key). */
function query(
  router: Router,
  sql: string,
  {sqlite = SQLITE, timeoutMs = 3000}: QueryOptions = {},
): Promise<unknown[]> {
  return new Promise(resolve => {
    let out = '';
    let child: ChildProcessByStdio<Writable, Readable, null>;
    try {
      child = spawn(sqlite, ['-readonly', '-json', router.db], {
        stdio: ['pipe', 'pipe', 'ignore'],
      });
    } catch {
      resolve([]);
      return;
    }
    const timer = setTimeout(() => child.kill(), timeoutMs);
    child.stdout.on('data', (d: Buffer) => (out += String(d)));
    child.on('error', () => {
      clearTimeout(timer);
      resolve([]);
    });
    child.on('close', () => {
      clearTimeout(timer);
      let rows: unknown = [];
      try {
        rows = out.trim() ? JSON.parse(out) : [];
      } catch {
        rows = [];
      }
      resolve(Array.isArray(rows) ? rows : []);
    });
    child.stdin.on('error', () => {});
    child.stdin.end(['.timeout 1000', sql, ''].join('\n'));
  });
}

/** The models of `rows`, each once, in the order of their first request, with how many. */
export function tally(rows: readonly RoutedRow[]): RoutedModel[] {
  const seen = new Map<string, number>();
  for (const r of rows) seen.set(r.model, (seen.get(r.model) || 0) + 1);
  return [...seen].map(([model, count]) => ({model, count}));
}
