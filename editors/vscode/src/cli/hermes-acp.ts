// The agent that Zed and the JetBrains IDEs start: services/hermes-bridge.ts on stdin and
// stdout. The set-up (hermes-setup.ts) puts it, bundled, in ~/.suraes/hermes, where Hermes
// cannot change it from its sandbox.

import os from 'node:os';
import path from 'node:path';
import {HermesBridge, lines} from '../services/hermes-bridge.ts';

const home = os.homedir();
const bridge = new HermesBridge({
  home,
  idle: path.join(home, '.suraes', 'hermes', 'idle'),
  cwd: process.cwd(),
  launcher: process.env.SURAES_HERMES_LAUNCHER,
  output: m => process.stdout.write(JSON.stringify(m) + '\n'),
});
let ending = false;
const end = () => {
  if (ending) return;
  ending = true;
  setTimeout(() => process.exit(0), 4000).unref();
  void bridge.stop().then(() => process.exit(0));
};
process.stdin.on(
  'data',
  lines(line => {
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      return;
    }
    bridge.receive(message);
  }),
);
process.stdin.on('end', end);
process.stdout.on('error', end);
process.on('SIGTERM', end);
process.on('SIGINT', end);
