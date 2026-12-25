// Where the `suraes` command is: the setting "suraes.path", else `suraes` on the PATH,
// else a build of it in an open folder (build/suraes: the suraes repository itself), else
// ~/.suraes/bin/suraes.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** Whether `file` is a file this user may run. */
export function executable(file: string): boolean {
  try {
    fs.accessSync(file, fs.constants.X_OK);
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
}

/** Where else to look for `suraes`. */
export interface SuraesWhere {
  /** Open folders that may hold a build of it (only trusted ones). */
  readonly folders?: readonly string[];
  readonly env?: NodeJS.ProcessEnv;
  readonly home?: string;
}

/** The `suraes` to run: `setting` when given, else the first one found; 'suraes' when
 *  none is (so that the error names the command). */
export function findSuraes(
  setting: string | undefined,
  {folders = [], env = process.env, home = os.homedir()}: SuraesWhere = {},
): string {
  // the setting's default is the bare name: that is not a choice
  if (setting && setting !== 'suraes') {
    return setting.startsWith('~/')
      ? path.join(home, setting.slice(2))
      : setting;
  }
  const exe = process.platform === 'win32' ? 'suraes.exe' : 'suraes';
  for (const dir of (env.PATH || '').split(path.delimiter)) {
    if (dir && executable(path.join(dir, exe))) return path.join(dir, exe);
  }
  for (const folder of folders) {
    const built = path.join(folder, 'build', exe);
    if (executable(built)) return built;
  }
  const installed = path.join(home, '.suraes', 'bin', exe);
  if (executable(installed)) return installed;
  return 'suraes';
}

/** `p` with a leading `~/` as the home folder. */
export function expandHome(p: string): string {
  return p.startsWith('~/') ? path.join(os.homedir(), p.slice(2)) : p;
}
