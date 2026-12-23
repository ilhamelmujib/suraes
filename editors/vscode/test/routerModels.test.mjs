// routerModels: the models 9router answered Hermes with, from a database made here.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { hermesRouter, routedSince, tally, modelSetting, envValue, customProviders, isLocalRouter, combos } from '../src/services/router-models.ts';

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

// the chat's router: the provider of Hermes's config.yaml on this machine's 9router,
// not a tunnel to a server's (another port), and its combos with their strategies
const providers = `
model:
  default: suraes-tokenrouter
  base_url: http://localhost:20129/v1
  api_key: "\${REMOTE_KEY}"
custom_providers:
  - name: 9router-azure
    base_url: http://localhost:20129/v1
    key_env: REMOTE_KEY
    model: suraes-tokenrouter
    models:
      suraes: {}
  - name: 9router
    base_url: "http://localhost:20128/v1"
    key_env: LOCAL_KEY
    model: tokenrouter   # the default combo
    models:
      tokenrouter: {}
plugins:
  enabled: []
`;
assert.deepEqual(customProviders(providers), [
  { name: '9router-azure', baseUrl: 'http://localhost:20129/v1', keyEnv: 'REMOTE_KEY', model: 'suraes-tokenrouter' },
  { name: '9router', baseUrl: 'http://localhost:20128/v1', keyEnv: 'LOCAL_KEY', model: 'tokenrouter' },
]);
assert.ok(isLocalRouter('http://127.0.0.1:20128/v1'));
assert.ok(!isLocalRouter('http://localhost:20129/v1'), 'a tunnel to a server');
assert.ok(!isLocalRouter('https://openrouter.ai:20128/v1'));

const home2 = fs.mkdtempSync(path.join(os.tmpdir(), 'router-'));
try {
  const hermes = path.join(home2, '.hermes');
  fs.mkdirSync(hermes);
  fs.writeFileSync(path.join(hermes, 'config.yaml'), providers);
  fs.writeFileSync(path.join(hermes, '.env'), 'REMOTE_KEY=sk-remote\nLOCAL_KEY=sk-local\n');
  const dir = path.join(home2, '.9router', 'db');
  fs.mkdirSync(dir, { recursive: true });
  const db = path.join(dir, 'data.sqlite');
  execFileSync('/usr/bin/sqlite3', [
    db,
    `create table combos (id text, name text, kind text, models text);
     insert into combos values
       ('1', 'tokenrouter', null, '["a","b"]'),
       ('2', 'hermes-combo', null, '["a","b","c"]'),
       ('3', 'judge', null, 'not json');
     create table settings (id integer, data text);
     insert into settings values (1, '{"comboStrategies":{"hermes-combo":{"fallbackStrategy":"round-robin"},"judge":{"fallbackStrategy":"fusion"}}}');`,
  ]);
  const router = hermesRouter({ home: home2, env: {} });
  assert.deepEqual(router, { db, key: 'sk-local', provider: '9router', model: 'tokenrouter' }, "the local provider's key, not the model's");
  assert.deepEqual(await combos(router), [
    { name: 'hermes-combo', models: 3, strategy: 'round-robin' },
    { name: 'judge', models: 0, strategy: 'fusion' },
    { name: 'tokenrouter', models: 2, strategy: 'fallback' },
  ]);
  assert.deepEqual(await combos({ db: path.join(home2, 'none.sqlite'), key: '' }), [], 'no database: none');
} finally {
  fs.rmSync(home2, { recursive: true, force: true });
}

console.log('routerModels: ok');
