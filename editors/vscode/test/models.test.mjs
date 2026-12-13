// The model list of the chat panel: GGUF files in a folder and one level down, without
// macOS `._` files and image encoders.
//
//     npm test

import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const Module = require('node:module');
const load = Module._load;
Module._load = function (request, ...rest) {
  return request === 'vscode' ? {} : load.call(this, request, ...rest);
};
const { modelsIn } = require('../chat.js');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'suraes-models-'));
try {
  const write = (name, bytes) => {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), Buffer.alloc(bytes));
  };
  write('qwen3-8b-q4_k_m.gguf', 3);
  write('._qwen3-8b-q4_k_m.gguf', 1);
  write('a-mmproj-f16.gguf', 1);
  write('notes.txt', 1);
  write('coder/Coder-7B.GGUF', 2);
  write('deep/er/too-deep.gguf', 1);
  const found = modelsIn(dir).map((m) => [path.relative(dir, m.file), m.size]);
  assert.deepEqual(found, [['coder/Coder-7B.GGUF', 2], ['qwen3-8b-q4_k_m.gguf', 3]]);
  assert.deepEqual(modelsIn(path.join(dir, 'missing')), []);
} finally {
  fs.rmSync(dir, { recursive: true });
}

console.log('models: all passed');
