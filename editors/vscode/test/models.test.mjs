// The model list of the chat panel: GGUF files in a folder and one level down (without
// macOS `._` files and image encoders), their short names, and the recommended model.
//
//     npm test

import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { modelsIn, ggufGeneral, describe, recommend } = require('../models.js');

/** A GGUF file with only `general.*` string and number keys. */
function gguf(keys) {
  const parts = [Buffer.from('GGUF'), u32(3), u64(0), u64(Object.keys(keys).length)];
  for (const [k, v] of Object.entries(keys)) {
    parts.push(str(k));
    if (typeof v === 'number') parts.push(u32(4), u32(v));
    else parts.push(u32(8), str(v));
  }
  return Buffer.concat(parts);
}
function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n);
  return b;
}
function u64(n) {
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(BigInt(n));
  return b;
}
function str(s) {
  return Buffer.concat([u64(Buffer.byteLength(s)), Buffer.from(s)]);
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'suraes-models-'));
try {
  const write = (name, bytes) => {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), bytes);
  };
  write('qwen3-8b-q4_k_m.gguf', gguf({ 'general.architecture': 'qwen3', 'general.name': 'Qwen3 8B Awq Compatible Instruct', 'general.basename': 'Qwen3', 'general.size_label': '8B' }));
  write('._qwen3-8b-q4_k_m.gguf', Buffer.alloc(1));
  write('a-mmproj-f16.gguf', Buffer.alloc(1));
  write('notes.txt', Buffer.alloc(1));
  write('coder/coder7b-q4_k_m.gguf', gguf({ 'general.name': 'Qwen2.5 Coder 7B Instruct GGUF', 'general.basename': 'Qwen2.5-Coder', 'general.size_label': '7B', 'general.file_type': 15 }));
  write('deep/er/too-deep.gguf', Buffer.alloc(1));
  const found = modelsIn(dir).map((m) => path.relative(dir, m.file));
  assert.deepEqual(found, ['coder/coder7b-q4_k_m.gguf', 'qwen3-8b-q4_k_m.gguf']);
  assert.deepEqual(modelsIn(path.join(dir, 'missing')), []);

  assert.equal(ggufGeneral(path.join(dir, 'qwen3-8b-q4_k_m.gguf'))['general.size_label'], '8B');
  assert.deepEqual(ggufGeneral(path.join(dir, 'notes.txt')), {});
  assert.deepEqual(describe(path.join(dir, 'qwen3-8b-q4_k_m.gguf')), { name: 'Qwen 3 8B', params: 8, quant: 'Q4_K_M', bits: 4 });
  assert.deepEqual(describe(path.join(dir, 'coder/coder7b-q4_k_m.gguf')), { name: 'Qwen 2.5 Coder 7B', params: 7, quant: 'Q4_K_M', bits: 4 });
} finally {
  fs.rmSync(dir, { recursive: true });
}

// names from the metadata of the files people have
const name = (file, general) => describe(file, general).name;
assert.equal(name('ornith15-9b-q6_k.gguf', { 'general.name': 'Ornith-1.5-9B', 'general.basename': 'ornith-1.5', 'general.size_label': '9B' }), 'Ornith 1.5 9B');
assert.equal(name('qwen05-q8_0.gguf', { 'general.name': 'qwen2.5-0.5b-instruct', 'general.size_label': '630M', 'general.file_type': 7 }), 'Qwen 2.5 0.5B');
assert.equal(name('qwen3-06b-q8_0.gguf', { 'general.name': 'Qwen3 0.6B Instruct', 'general.basename': 'Qwen3', 'general.size_label': '0.6B' }), 'Qwen 3 0.6B');
assert.equal(name('smol-q8.gguf', { 'general.name': 'Smollm2 360M 8k Lc100K Mix1 Ep2', 'general.basename': 'smollm2', 'general.size_label': '360M' }), 'SmolLM 2 360M');
assert.equal(name('Llama-3.2-3B-Instruct-Q4_K_M.gguf', {}), 'Llama 3.2 3B');
assert.equal(describe('qwen05-f32.gguf', {}).bits, 32);
assert.equal(describe('ornith15-9b-q6_k.gguf', {}).bits, 6);

// the recommended model: measured first, then the largest; it must fit in memory
const GB = 1e9;
const m = (n, params, bits, size) => ({ name: n, params, bits, size: size * GB });
const qwen8 = m('Qwen 3 8B', 8, 4, 5);
const ornith = m('Ornith 1.5 9B', 9, 6, 7.6);
const coder = m('Qwen 2.5 Coder 7B', 7, 4, 4.7);
const small = m('Qwen 2.5 0.5B', 0.5, 8, 0.7);
assert.equal(recommend([small, coder, ornith, qwen8], 16 * GB), qwen8);
assert.equal(recommend([small, coder, ornith], 16 * GB), ornith);
assert.equal(recommend([small, coder], 16 * GB), coder);
assert.equal(recommend([small, coder, ornith, qwen8], 6 * GB), small);
assert.equal(recommend([m('Qwen 3 8B', 8, 8, 8.7), qwen8], 32 * GB), qwen8);
assert.equal(recommend([], 16 * GB), undefined);

console.log('models: all passed');
