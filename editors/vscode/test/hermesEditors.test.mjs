// Hermes in the settings of Zed and of the JetBrains IDEs (src/services/hermes-editors.ts).

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AGENT, addAgent, agentsFile, editorsHere, withAgent } from '../src/services/hermes-editors.ts';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'editors-'));
const on = (platform, env = {}) => ({ home, env, platform });
assert.equal(agentsFile('zed', on('darwin', { XDG_CONFIG_HOME: '/x' })), path.join(home, '.config', 'zed', 'settings.json'));
assert.equal(agentsFile('zed', on('linux', { XDG_CONFIG_HOME: '/x' })), path.join('/x', 'zed', 'settings.json'));
assert.equal(agentsFile('zed', on('win32', { APPDATA: '/r' })), path.join('/r', 'Zed', 'settings.json'));
assert.equal(agentsFile('jetbrains', on('win32')), path.join(home, '.jetbrains', 'acp.json'));

// comments, trailing commas, and other agents stay
const mine = `// my settings
{
  "theme": "One Dark", // dark
  "agent_servers": {
    "other": { "command": "x", },
  },
}
`;
const next = withAgent(mine, 'zed', '/bin/node', ['/b.cjs']);
for (const kept of ['// my settings', '// dark', '"command": "x",']) assert.ok(next.includes(kept), next);
assert.ok(next.includes(`"${AGENT}"`) && next.includes('"type": "custom"'), next);
assert.equal(withAgent(next, 'zed', '/bin/node', ['/b.cjs']), next, 'a second time changes nothing');
// a new node keeps what the user added to the entry
const added = next.replace('"type": "custom"', '"type": "custom", "default_mode": "ask"');
const moved = withAgent(added, 'zed', '/new/node', ['/b.cjs']);
assert.ok(moved.includes('/new/node') && !moved.includes('/bin/node') && moved.includes('default_mode'));
// an entry with the name from before the capital S takes the new name, and keeps the rest
const renamed = withAgent(added.replace(AGENT, 'Hermes (suraes)'), 'zed', '/bin/node', ['/b.cjs']);
assert.ok(!renamed.includes('Hermes (suraes)') && renamed.includes(`"${AGENT}"`) && renamed.includes('default_mode'), renamed);
assert.ok(renamed.includes('// my settings') && renamed.includes('"other"'), renamed);
for (const broken of ['{ "a": ', '[]', '3']) assert.throws(() => withAgent(broken, 'zed', 'n', []));

assert.deepEqual(editorsHere(on('linux')), []);
assert.equal(addAgent('jetbrains', '/bin/node', ['/b.cjs'], on('linux')), true);
assert.equal(addAgent('jetbrains', '/bin/node', ['/b.cjs'], on('linux')), false);
assert.deepEqual(JSON.parse(fs.readFileSync(path.join(home, '.jetbrains', 'acp.json'), 'utf8')), {
  agent_servers: { [AGENT]: { command: '/bin/node', args: ['/b.cjs'] } },
});
assert.deepEqual(editorsHere(on('linux')), ['jetbrains']);
const zed = agentsFile('zed', on('linux'));
fs.mkdirSync(path.dirname(zed), { recursive: true });
fs.writeFileSync(zed, '{ oops');
assert.throws(() => addAgent('zed', 'n', [], on('linux')), /was not changed/);
assert.equal(fs.readFileSync(zed, 'utf8'), '{ oops');
assert.deepEqual(editorsHere(on('linux')), ['zed', 'jetbrains']);
fs.rmSync(home, { recursive: true });
console.log('hermesEditors: ok');
