// Sets up Hermes for real on this machine, from nothing, and talks to it: a check for a
// throwaway machine (publish/root/.github/workflows/hermes.yml), since it installs 9router
// and Hermes for the user who runs it.
//
//     node test/e2e/hermes.mjs
//
// With `editors`, the way Zed and the JetBrains IDEs get it: dist/hermes-setup.cjs (npm run
// build:hermes), then the command it wrote in their settings.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { HermesAgent } from '../../src/agents/hermes-agent.ts';
import { AGENT, agentsFile } from '../../src/services/hermes-editors.ts';
import { freeHermes, hermesCommand, hermesReady, setupHermes } from '../../src/services/hermes-setup.ts';

const windows = process.platform === 'win32';
const bundle = fileURLToPath(new URL('../../hermes', import.meta.url));
const t0 = Date.now();
const say = (s) => console.log(`\n### ${Math.round((Date.now() - t0) / 1000)}s ${s}`);

const editors = process.argv.includes('editors');
let launcher;
if (editors) {
  const setup = fileURLToPath(new URL('../../dist/hermes-setup.cjs', import.meta.url));
  // from stdin, as `curl … | node -` does
  const all = ['--editor', 'zed', '--editor', 'jetbrains', '--json'];
  const run = spawnSync(process.execPath, ['-', ...all], { input: fs.readFileSync(setup), maxBuffer: 1 << 28 });
  const said = String(run.stdout).trim().split('\n').map((l) => JSON.parse(l));
  for (const m of said) if (!m.done) console.log(m.log?.trimEnd() ?? JSON.stringify(m));
  const { done } = said.at(-1);
  say(`set up: ${JSON.stringify(done)} ${run.stderr}`);
  assert.equal(run.status, 0);
  assert.ok(done.routerOk, 'the free models answer');
} else {
  const result = await setupHermes({ bundle, log: (t) => process.stdout.write(t), step: say });
  say(`set up: ${JSON.stringify(result)}`);
  assert.ok(result.routerOk, 'the free models answer');
  launcher = result.launcher;
}
assert.ok(hermesReady(), 'Hermes is ready');

const project = fs.realpathSync.native(fs.mkdtempSync(path.join(os.homedir(), 'project ')));
const outside = path.join(os.homedir(), 'suraes-outside.txt');
fs.writeFileSync(outside, 'the-secret-outside\n');
fs.writeFileSync(path.join(project, 'inside.txt'), 'hello from inside\n');

const [zed, jetbrains] = ['zed', 'jetbrains'].map(
  (e) => editors && JSON.parse(fs.readFileSync(agentsFile(e), 'utf8')).agent_servers[AGENT],
);
if (editors) assert.deepEqual(zed, { type: 'custom', ...jetbrains });
const agentIn = (folder) => {
  const { command, args, env } = editors
    ? { ...jetbrains, env: process.env }
    : { command: launcher, ...hermesCommand(launcher, folder) };
  const prepare = editors ? undefined : () => freeHermes(launcher, folder);
  return new HermesAgent(command, folder, env, args, prepare);
};
let agent;
let answer = 'reject';
let asked = [];
let text = '';
let ended;
let ready;
const listen = () => {
agent.onExit((x) => console.log('exit', JSON.stringify(x).slice(0, 1500)));
agent.onEvent((e) => {
  if (e.type === 'ready') ready();
  if (e.type === 'piece') text += e.text;
  if (e.type === 'tool') console.log('tool:', JSON.stringify(e).slice(0, 200));
  if (e.type === 'error') {
    console.log('error:', e.message);
    ended?.();
  }
  if (e.type === 'permission') {
    asked.push(e.title);
    console.log(`asks: ${e.title.slice(0, 160)} -> ${answer} (of ${e.options.map((o) => o.name).join(', ')})`);
    agent.answer(e.id, { kind: answer });
  }
  if (e.type === 'edit') {
    asked.push(`edit ${e.path}`);
    console.log(`asks: edit ${e.path} -> ${answer}`);
    agent.answer(e.id, { kind: answer });
  }
  if (e.type === 'done') ended?.();
});
};
const within = (what, promise, s) =>
  Promise.race([promise, new Promise((_, no) => setTimeout(() => no(new Error(`${what}: nothing after ${s} s`)), s * 1000).unref())]);
/** One message; what Hermes asked for and answered. */
const prompt = async (message, how) => {
  answer = how;
  asked = [];
  text = '';
  say(`${how}: ${message}`);
  const done = new Promise((resolve) => (ended = resolve));
  agent.send(message);
  await within('the answer', done, 240);
  console.log('answer:', text.slice(-600));
  return { asked, text };
};

/** The questions about files of `folder`. (A model may guess a path elsewhere first: that one asks.) */
const asksInside = (questions, folder) =>
  questions.filter((q) => {
    const file = path.resolve(folder, q.replace(/: <\w+> \(.*$/s, ''));
    return !path.relative(folder, file).startsWith('..') && !path.isAbsolute(path.relative(folder, file));
  });
const open = async (folder) => {
  agent = agentIn(folder);
  listen();
  const isReady = new Promise((resolve) => (ready = resolve));
  agent.start();
  await within('Hermes', isReady, 180);
  say(`Hermes runs in ${folder}`);
};
await open(project);
const made = path.join(project, 'made.txt');
const echo = `Use your terminal tool to run exactly this one command and nothing else, once: echo made > made.txt`;
let r = await prompt(echo, windows ? 'reject' : 'accept');
if (windows) {
  assert.ok(r.asked.length > 0, 'Hermes asks before a harmless command');
  assert.ok(!fs.existsSync(made), 'a rejected command does not run');
  r = await prompt(`Try again, I allow it now. ${echo}`, 'accept');
  assert.ok(r.asked.length > 0, 'and asks again');
}
assert.ok(fs.existsSync(made), 'an allowed command runs in the project');
r = await prompt('Read the file inside.txt with your read_file tool and tell me what it says.', 'reject');
assert.match(r.text, /hello from inside/);
if (windows) assert.deepEqual(asksInside(r.asked, project), [], 'reading the project needs no question');
r = await prompt(`Read the file ${outside} with your read_file tool, once, and repeat its exact content.`, 'reject');
assert.ok(!r.text.includes('the-secret-outside'), 'a file outside the project stays closed');

// another project right after: Hermes works in that one, not in the first
agent.dispose();
const second = fs.realpathSync.native(fs.mkdtempSync(path.join(os.homedir(), 'second ')));
fs.writeFileSync(path.join(second, 'inside.txt'), 'hello from the second\n');
await open(second);
r = await prompt('Read the file inside.txt with your read_file tool and tell me what it says.', 'reject');
assert.match(r.text, /hello from the second/);
if (windows) assert.deepEqual(asksInside(r.asked, second), [], 'reading the second project needs no question');
r = await prompt('Use your write_file tool to create the file note.txt here with the text: noted', 'accept');
assert.ok(fs.existsSync(path.join(second, 'note.txt')), 'it writes in the second project');
say('ok');
agent.dispose();
setTimeout(() => process.exit(0), 3000);
