// routerModels: the models 9router answered Hermes with, from a database made here.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { hermesRouter, routedSince, tally, modelSetting, envValue } = require('../routerModels.js');

// the settings of Hermes's config.yaml and .env
const yaml = `
agent:
  base_url: http://elsewhere
model:
  provider: custom
  default: hermes-combo
  base_url: "http://localhost:20128/v1"   # 9router
  api_key: "\${ROUTER_KEY}"
terminal:
  backend: local
`;
assert.equal(modelSetting(yaml, 'base_url'), 'http://localhost:20128/v1');
assert.equal(modelSetting(yaml, 'api_key'), '${ROUTER_KEY}');
assert.equal(modelSetting(yaml, 'backend'), undefined, 'only the model block');
assert.equal(envValue('A=1\nexport ROUTER_KEY="sk-1"\n', 'ROUTER_KEY'), 'sk-1');

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'router-'));
try {
  const hermes = path.join(home, '.hermes');
  fs.mkdirSync(hermes);
  fs.writeFileSync(path.join(hermes, 'config.yaml'), yaml);
  fs.writeFileSync(path.join(hermes, '.env'), "ROUTER_KEY=sk-hermes\n");
  assert.equal(hermesRouter({ home, env: {} }), undefined, 'no 9router database');

  const dir = path.join(home, '.9router', 'db');
  fs.mkdirSync(dir, { recursive: true });
  const db = path.join(dir, 'data.sqlite');
  execFileSync('/usr/bin/sqlite3', [
    db,
    `create table usageHistory (id integer primary key autoincrement, timestamp text not null, provider text, model text, apiKey text, status text);
     insert into usageHistory (timestamp, provider, model, apiKey, status) values
       ('2026-12-16T01:00:00.000Z', 'opencode', 'before', 'sk-hermes', 'ok'),
       ('2026-12-16T02:00:01.000Z', 'opencode', 'deepseek-v4.1-flash-free', 'sk-hermes', 'ok'),
       ('2026-12-16T02:00:02.000Z', 'opencode', 'another program', 'sk-other', 'ok'),
       ('2026-12-16T02:00:03.000Z', 'opencode', 'failed', 'sk-hermes', 'error'),
       ('2026-12-16T02:00:04.000Z', 'opencode', 'big-pickle', 'sk-hermes', 'ok'),
       ('2026-12-16T02:00:05.000Z', 'opencode', 'deepseek-v4.1-flash-free', 'sk-hermes', 'ok');`,
  ]);

  const router = hermesRouter({ home, env: {} });
  assert.deepEqual(router, { db, key: 'sk-hermes' }, 'the key from .env');
  assert.equal(hermesRouter({ home, env: { ROUTER_KEY: 'sk-env' } }).key, 'sk-env', 'the environment first');

  const rows = await routedSince(router, '2026-12-16T02:00:00.000Z');
  assert.deepEqual(
    rows.map((r) => r.model),
    ['deepseek-v4.1-flash-free', 'big-pickle', 'deepseek-v4.1-flash-free'],
    'only Hermes, after the time, answered',
  );
  assert.deepEqual(tally(rows), [
    { model: 'deepseek-v4.1-flash-free', count: 2 },
    { model: 'big-pickle', count: 1 },
  ]);
  assert.equal((await routedSince({ db, key: '' }, '2026-12-16T02:00:00.000Z')).length, 4, 'no key: every program');
  assert.deepEqual(await routedSince(router, "x' or 1=1 --"), [], 'quoted');
  assert.deepEqual(await routedSince({ db: path.join(home, 'none.sqlite'), key: '' }, ''), [], 'no database: nothing');

  // a cloud model: not a router on this machine
  fs.writeFileSync(path.join(hermes, 'config.yaml'), yaml.replace('http://localhost:20128/v1', 'https://openrouter.ai/api/v1'));
  assert.equal(hermesRouter({ home, env: {} }), undefined);
} finally {
  fs.rmSync(home, { recursive: true, force: true });
}

console.log('routerModels: ok');
