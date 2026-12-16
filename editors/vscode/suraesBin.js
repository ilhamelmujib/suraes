// Where the `suraes` command is: the setting "suraes.path", else `suraes` on the PATH,
// else a build of it in an open folder (build/suraes: the suraes repository itself), else
// ~/.suraes/bin/suraes. No VS Code API here: it is tested on its own.

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

/** @param {string} file */
function executable(file) {
  try {
    fs.accessSync(file, fs.constants.X_OK);
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
}

/** The `suraes` to run: `setting` when given, else the first one found; 'suraes' when
 *  none is (so that the error names the command).
 *  @param {string | undefined} setting
 *  @param {{folders?: string[], env?: NodeJS.ProcessEnv, home?: string}} [where]
 *  @returns {string} */
function findSuraes(setting, { folders = [], env = process.env, home = os.homedir() } = {}) {
  if (setting) return setting.startsWith('~/') ? path.join(home, setting.slice(2)) : setting;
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

module.exports = { findSuraes };
