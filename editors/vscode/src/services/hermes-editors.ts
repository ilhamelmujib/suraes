// Hermes in editors with an agent panel of their own: Zed (its settings.json) and the
// JetBrains IDEs with Android Studio (AI Assistant's ~/.jetbrains/acp.json). Both get one
// entry that starts the bridge (hermes-bridge.ts); the rest of the file stays as it is,
// comments too.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {applyEdits, modify, parse, printParseErrorCode} from 'jsonc-parser';
import type {ParseError} from 'jsonc-parser';

export const EDITORS = ['zed', 'jetbrains'] as const;
export type Editor = (typeof EDITORS)[number];
/** The agent's name in the editor's list. */
export const AGENT = 'Hermes (Suraes)';
/** Its name before the brand got a capital S; an entry with it takes the new name. */
const OLD_AGENT = 'Hermes (suraes)';

export interface Machine {
  readonly home?: string;
  readonly env?: NodeJS.ProcessEnv;
  readonly platform?: string;
}

function roaming(home: string, env: NodeJS.ProcessEnv): string {
  return env.APPDATA || path.join(home, 'AppData', 'Roaming');
}

/** The file where `editor` keeps its agents. */
export function agentsFile(
  editor: Editor,
  {
    home = os.homedir(),
    env = process.env,
    platform = process.platform,
  }: Machine = {},
): string {
  if (editor === 'jetbrains') return path.join(home, '.jetbrains', 'acp.json');
  if (platform === 'win32')
    return path.join(roaming(home, env), 'Zed', 'settings.json');
  const config =
    (platform === 'linux' && env.XDG_CONFIG_HOME) || path.join(home, '.config');
  return path.join(config, 'zed', 'settings.json');
}

/** The editors this user has started before. */
export function editorsHere(machine: Machine = {}): Editor[] {
  const {
    home = os.homedir(),
    env = process.env,
    platform = process.platform,
  } = machine;
  const config =
    platform === 'win32'
      ? roaming(home, env)
      : platform === 'darwin'
        ? path.join(home, 'Library', 'Application Support')
        : env.XDG_CONFIG_HOME || path.join(home, '.config');
  const has = (dir: string, start: string) => {
    try {
      return fs.readdirSync(dir).some(f => f.startsWith(start));
    } catch {
      return false;
    }
  };
  const found: Editor[] = [];
  if (fs.existsSync(path.dirname(agentsFile('zed', machine))))
    found.push('zed');
  if (
    fs.existsSync(path.join(home, '.jetbrains')) ||
    has(path.join(config, 'JetBrains'), '') ||
    has(path.join(config, 'Google'), 'AndroidStudio')
  )
    found.push('jetbrains');
  return found;
}

/** `text` (JSON with comments) with the agent in it. */
export function withAgent(
  text: string,
  editor: Editor,
  command: string,
  args: readonly string[],
): string {
  const errors: ParseError[] = [];
  const now = parse(text, errors, {allowTrailingComma: true});
  const [error] = errors;
  if (text.trim() && error)
    throw new Error(
      `it has an error at character ${error.offset} (${printParseErrorCode(error.error)})`,
    );
  if (now !== undefined && (typeof now !== 'object' || Array.isArray(now)))
    throw new Error('it does not hold an object');
  const servers = now?.agent_servers ?? {};
  const have = servers[AGENT] ?? servers[OLD_AGENT] ?? {};
  // what the user added to the entry stays
  const entry = {
    ...have,
    ...(editor === 'zed' ? {type: 'custom'} : {}),
    command,
    args,
  };
  const old = OLD_AGENT in servers;
  if (!old && JSON.stringify(entry) === JSON.stringify(have)) return text;
  const options = {
    formattingOptions: {insertSpaces: true, tabSize: 2, eol: '\n'},
  };
  const kept = old
    ? applyEdits(
        text,
        modify(text, ['agent_servers', OLD_AGENT], undefined, options),
      )
    : text;
  const next = applyEdits(
    kept,
    modify(kept, ['agent_servers', AGENT], entry, options),
  );
  return next.endsWith('\n') ? next : next + '\n';
}

/** Puts the agent, `command` with `args`, in the editor's file; whether it changed. */
export function addAgent(
  editor: Editor,
  command: string,
  args: readonly string[],
  machine: Machine = {},
): boolean {
  const file = agentsFile(editor, machine);
  let text = '';
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
  }
  let next: string;
  try {
    next = withAgent(text, editor, command, args);
  } catch (err) {
    throw new Error(`${file} was not changed: ${(err as Error).message}.`);
  }
  if (next === text) return false;
  fs.mkdirSync(path.dirname(file), {recursive: true});
  fs.writeFileSync(file, next);
  return true;
}
