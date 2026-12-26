// Sets up Hermes for Zed and the JetBrains IDEs, from a terminal or from the suraes plugin
// for JetBrains: services/hermes-setup.ts, then the bridge and the editors' entries. Built
// into one file (build-hermes-setup.mjs) that needs only Node.js:
//
//     node hermes-setup.cjs [--editor zed] [--editor jetbrains] [--yes] [--json]
//
// Without --editor: every editor found here. --yes: Hermes uses the free models even when it
// has a model of its own. --json: one JSON object a line ({step}, {log}, then {done} or
// {error}), for the plugin.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  AGENT,
  EDITORS,
  addAgent,
  agentsFile,
  editorsHere,
} from '../services/hermes-editors.ts';
import type {Editor} from '../services/hermes-editors.ts';
import {SetupError, findNode, setupHermes} from '../services/hermes-setup.ts';

/** The files of ../../hermes and the bridge, by name (put in by the build). */
declare const FILES: Record<string, string>;
const BRIDGE = 'hermes-acp.cjs';
const NAMES: Record<Editor, string> = {
  zed: 'Zed',
  jetbrains: 'JetBrains IDEs and Android Studio',
};

const args = process.argv.slice(2);
const json = args.includes('--json');
const yes = args.includes('--yes');
const say = (kind: string, value: unknown, text = String(value)) =>
  process.stdout.write(json ? `${JSON.stringify({[kind]: value})}\n` : text);

function chosen(): Editor[] {
  const editors: Editor[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--json' || arg === '--yes') continue;
    const editor = EDITORS.find(e => arg === '--editor' && e === args[i + 1]);
    if (!editor)
      throw new SetupError(
        `Unknown option ${args.slice(i, i + 2).join(' ')}. Usage: [--editor ${EDITORS.join('|')}] [--yes] [--json]`,
      );
    editors.push(editor);
    i++;
  }
  if (editors.length > 0) return editors;
  const here = editorsHere();
  if (here.length === 0)
    throw new SetupError(
      `No Zed or JetBrains IDE found here. Name one: --editor ${EDITORS.join(' or --editor ')}`,
    );
  return here;
}

/** Writes the bridge and the entries that start it. */
function register(editors: readonly Editor[]): string[] {
  const changed: string[] = [];
  const bridge = path.join(os.homedir(), '.suraes', 'hermes', BRIDGE);
  const want = FILES[BRIDGE] || '';
  if (!fs.existsSync(bridge) || fs.readFileSync(bridge, 'utf8') !== want) {
    fs.mkdirSync(path.dirname(bridge), {recursive: true});
    fs.writeFileSync(bridge, want);
    changed.push(`wrote ${bridge}`);
  }
  // (the path of the running one may name a version that an update removes)
  const dir = findNode();
  const node = dir
    ? path.join(dir, process.platform === 'win32' ? 'node.exe' : 'node')
    : process.execPath;
  for (const editor of editors)
    if (addAgent(editor, node, [bridge]))
      changed.push(`added "${AGENT}" to ${agentsFile(editor)}`);
  return changed;
}

async function main(): Promise<void> {
  const editors = chosen();
  const bundle = fs.mkdtempSync(path.join(os.tmpdir(), 'suraes-hermes-'));
  let kept: string | undefined;
  try {
    for (const [name, text] of Object.entries(FILES))
      fs.writeFileSync(path.join(bundle, name), text);
    const result = await setupHermes({
      bundle,
      log: text => say('log', text),
      step: title => say('step', title, `\n— ${title}\n`),
      confirm: async question => {
        if (!yes) kept = question;
        return yes;
      },
    });
    const changed = [...result.changed, ...register(editors)];
    const done = {changed, routerOk: result.routerOk, kept, editors};
    const text = [
      '',
      '',
      ...changed.map(c => `  ${c}`),
      `Hermes is ready. Choose "${AGENT}" in the agent panel of ${editors.map(e => NAMES[e]).join(' and of ')}.`,
      ...(kept
        ? [`${kept} To do that, run this again with --yes.`]
        : result.routerOk
          ? []
          : ['The free models did not answer now: try again later.']),
      '',
    ].join('\n');
    say('done', done, text);
  } finally {
    fs.rmSync(bundle, {recursive: true, force: true});
  }
}

main().catch((err: Error) => {
  const {action, command} = err instanceof SetupError ? err : {};
  const more = command
    ? `\nRun this, then the set-up again:\n\n    ${command}\n`
    : '';
  say(
    'error',
    {message: err.message, action, command},
    `\nHermes was not set up: ${err.message}\n${more}`,
  );
  process.exitCode = 1;
});
