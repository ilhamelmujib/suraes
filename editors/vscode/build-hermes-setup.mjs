// Builds dist/hermes-setup.cjs (src/cli/hermes-setup.ts): one file, with the bridge and the
// files of hermes/ inside, for the JetBrains plugin and for a terminal.
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {build} from 'esbuild';

const here = path.dirname(fileURLToPath(import.meta.url));
const options = {
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  absWorkingDir: here,
};
const bridge = await build({
  ...options,
  entryPoints: ['src/cli/hermes-acp.ts'],
  write: false,
});
const files = {'hermes-acp.cjs': bridge.outputFiles[0].text};
for (const name of fs.readdirSync(path.join(here, 'hermes')).sort())
  files[name] = fs.readFileSync(path.join(here, 'hermes', name), 'utf8');
await build({
  ...options,
  entryPoints: ['src/cli/hermes-setup.ts'],
  outfile: 'dist/hermes-setup.cjs',
  mainFields: ['module', 'main'],
  define: {FILES: JSON.stringify(files)},
});
