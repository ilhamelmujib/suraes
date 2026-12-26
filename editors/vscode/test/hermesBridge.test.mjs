// The bridge between an editor (Zed, JetBrains) and Hermes (src/cli/hermes-acp.ts), with a
// stand-in for Hermes that tells what it got: Hermes runs in the folder of the session, one folder at a time;
// nothing of the editor that is outside the sandbox; questions and answers find their way.

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lines, tooWide } from '../src/services/hermes-bridge.ts';

if (process.platform === 'win32') process.exit(0); // (the stand-in is a script; e2e/hermes-editors.mjs runs there)

const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bridge-home-')));
const [a, b] = ['a', 'b é'].map((n) => path.join(home, n));
fs.mkdirSync(a);
fs.mkdirSync(b);
const launcher = path.join(home, 'fake-hermes');
fs.writeFileSync(
  launcher,
  `#!${process.execPath}
const out = (m) => process.stdout.write(JSON.stringify({jsonrpc: '2.0', ...m}) + '\\n');
const cwd = process.cwd();
let init, prompt;
if (cwd.endsWith('refused')) { console.error('noise\\nhermes-here: not here\\nmore'); process.exit(1); }
require('readline').createInterface({input: process.stdin}).on('line', (line) => {
  const m = JSON.parse(line);
  if (m.method === 'initialize') { init = m.params; setTimeout(() => out({id: m.id, result: {protocolVersion: 1}}), 50); }
  else if (m.method === 'session/new') out({id: m.id, result: {sessionId: 's' + process.pid, cwd, pid: process.pid, init, params: m.params}});
  else if (m.method === 'session/load') out({id: m.id, result: {cwd}});
  else if (m.method === 'session/prompt') {
    if (m.params.prompt === 'die') process.exit(3);
    prompt = m.id;
    out({id: 7, method: 'terminal/create', params: {}});
  }
  else if (m.id === 7) { out({method: 'session/update', params: {refused: m.error.code}}); out({id: 1, method: 'session/request_permission', params: {cwd}}); }
  else if (m.id === 1) out({id: prompt, result: {cwd, answer: m.result}});
  else if (m.method === 'session/cancel') out({method: 'session/update', params: {cancelled: cwd}});
});
`,
  { mode: 0o755 },
);

const bridge = spawn(process.execPath, ['--no-warnings', fileURLToPath(new URL('../src/cli/hermes-acp.ts', import.meta.url))], {
  cwd: '/',
  env: { ...process.env, HOME: home, HERMES_PROJECT: '/wrong', SURAES_HERMES_LAUNCHER: launcher },
  stdio: ['pipe', 'pipe', 'inherit'],
});
const got = [];
const waiting = [];
bridge.stdout.on('data', lines((l) => {
  const m = JSON.parse(l);
  const i = waiting.findIndex((w) => w.wants(m));
  if (i >= 0) waiting.splice(i, 1)[0].resolve(m);
  else got.push(m);
}));
const next = (wants) =>
  new Promise((resolve, reject) => {
    const i = got.findIndex(wants);
    if (i >= 0) return resolve(got.splice(i, 1)[0]);
    waiting.push({ wants, resolve });
    setTimeout(() => reject(new Error('nothing came: ' + JSON.stringify(got))), 8000).unref();
  });
let ids = 0;
const send = (m) => bridge.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n');
const ask = (method, params) => {
  const id = ids++;
  send({ id, method, params });
  return next((m) => m.id === id && !m.method);
};

const hello = await ask('initialize', {
  protocolVersion: 2,
  clientInfo: { name: 'zed' },
  clientCapabilities: { fs: { readTextFile: true, writeTextFile: true }, terminal: true, _meta: { terminal_output: true } },
});
assert.equal(hello.result.protocolVersion, 1);

const mcp = [{ name: 'ide', url: 'http://localhost:1/' }];
const one = await ask('session/new', { cwd: a, mcpServers: mcp, additionalDirectories: [home] });
assert.equal(one.result.cwd, a);
assert.deepEqual(one.result.params, { cwd: a, mcpServers: [] });
assert.deepEqual(one.result.init.clientCapabilities, { fs: { readTextFile: false, writeTextFile: false }, terminal: false });
assert.equal(one.result.init.clientInfo.name, 'zed');
assert.equal((await ask('session/new', { cwd: a })).result.pid, one.result.pid, 'the same folder, the same Hermes');

// a turn: its question goes to the editor and the answer back; the terminal is not offered
const gone = (s) => assert.throws(() => process.kill(s.result.pid, 0), 'it is gone');
const turn = ask('session/prompt', { sessionId: one.result.sessionId, prompt: 'x' });
const question = await next((m) => m.method === 'session/request_permission');
assert.equal((await next((m) => m.method === 'session/update')).params.refused, -32601, "the editor's terminal is not offered");
// meanwhile another folder has to wait
assert.match((await ask('session/new', { cwd: b })).error.message, /is working in/);
send({ id: question.id, result: 'yes' });
assert.deepEqual((await turn).result, { cwd: a, answer: 'yes' });

// another folder: the Hermes of the first one is gone before it starts
const two = await ask('session/new', { cwd: b });
assert.equal(two.result.cwd, b);
gone(one);
assert.match((await ask('session/prompt', { sessionId: one.result.sessionId, prompt: 'x' })).error.message, /one project at a time/);
send({ method: 'session/cancel', params: { sessionId: two.result.sessionId } });
assert.equal((await next((m) => m.params?.cancelled)).params.cancelled, b);

// two at once: one after the other, and an old session opens in its folder
const [first, second] = await Promise.all([ask('session/new', { cwd: a }), ask('session/load', { sessionId: 'old', cwd: b })]);
assert.ok(first.error || first.result.cwd === a);
assert.equal(second.result.cwd, b);
send({ method: 'session/cancel', params: { sessionId: 'old' } });
assert.equal((await next((m) => m.params?.cancelled)).params.cancelled, b);

// what is no project is refused
for (const cwd of [home, '/', path.dirname(home)]) assert.match((await ask('session/new', { cwd })).error.message, /too wide/);
assert.match((await ask('session/new', {})).error.message, /Open a project/);
fs.mkdirSync(path.join(home, 'refused'));
assert.equal((await ask('session/new', { cwd: path.join(home, 'refused') })).error.message, 'hermes-here: not here');

// a Hermes that dies says so, and a new conversation starts another one
const { sessionId } = (await ask('session/new', { cwd: a })).result;
assert.ok((await ask('session/prompt', { sessionId, prompt: 'die' })).error);
assert.match((await ask('session/prompt', { sessionId, prompt: 'x' })).error.message, /Start a new one/);
const again = await ask('session/new', { cwd: a });
assert.equal(again.result.cwd, a);

// the end of the editor ends Hermes
const ended = new Promise((resolve) => bridge.on('exit', resolve));
bridge.stdin.end();
assert.equal(await ended, 0);
gone(again);

assert.ok(tooWide('/home/u', '/home/u') && tooWide('/', '/home/u') && tooWide('/home', '/home/u'));
assert.ok(!tooWide('/home/u/p', '/home/u') && !tooWide('/srv/p', '/home/u') && !tooWide('/home/u/..p', '/home/u'));
const seen = [];
const each = lines((l) => seen.push(l));
const bytes = Buffer.from('é1\n\né2\n');
for (const byte of bytes) each(Buffer.from([byte]));
assert.deepEqual(seen, ['é1', 'é2'], 'a letter cut in two is one letter');
fs.rmSync(home, { recursive: true });
console.log('hermesBridge: ok');
