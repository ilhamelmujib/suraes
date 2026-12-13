// The models of the chat panel: GGUF files in the model folders, a short name for each
// ("Qwen 3 8B", 4-bit) from the file's metadata and name, and the model to use when
// none was chosen. No VS Code here, so that it can be tested with plain Node.

'use strict';

const fs = require('fs');
const path = require('path');

/** The GGUF files in `folder` and in its folders one level down. */
function modelsIn(folder) {
  const found = [];
  const scan = (dir, depth) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      // `._name` files are macOS metadata on disks formatted for other systems;
      // mmproj files are image encoders, not chat models
      if (e.name.startsWith('.') || /mmproj/i.test(e.name)) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory() && depth > 0) scan(full, depth - 1);
      else if (e.isFile() && e.name.toLowerCase().endsWith('.gguf')) {
        try {
          found.push({ file: full, size: fs.statSync(full).size });
        } catch {
          // removed while listing
        }
      }
    }
  };
  scan(folder, 1);
  return found.sort((a, b) => a.file.localeCompare(b.file));
}

/** The `general.*` keys of a GGUF file. They come before the tokenizer, at the start of
 *  the file; reading stops at the first other key. */
function ggufGeneral(file) {
  const out = {};
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const buf = Buffer.alloc(64 * 1024);
    const n = fs.readSync(fd, buf, 0, buf.length, 0);
    if (n < 24 || buf.toString('latin1', 0, 4) !== 'GGUF') return out;
    let o = 16;
    const count = Number(buf.readBigUInt64LE(o));
    o += 8;
    const SIZES = { 0: 1, 1: 1, 2: 2, 3: 2, 4: 4, 5: 4, 6: 4, 7: 1, 10: 8, 11: 8, 12: 8 };
    const str = () => {
      const len = Number(buf.readBigUInt64LE(o));
      o += 8;
      if (o + len > n) throw new Error('past the buffer');
      const s = buf.toString('utf8', o, o + len);
      o += len;
      return s;
    };
    for (let i = 0; i < count; i++) {
      const key = str();
      if (!key.startsWith('general.')) break;
      const type = buf.readUInt32LE(o);
      o += 4;
      if (type === 8) out[key] = str();
      else if (type === 4) out[key] = buf.readUInt32LE(o);
      else if (type === 9) {
        const elem = buf.readUInt32LE(o);
        const len = Number(buf.readBigUInt64LE(o + 4));
        o += 12;
        if (elem === 8) for (let j = 0; j < len; j++) str();
        else o += len * (SIZES[elem] || 0);
        continue;
      }
      if (type !== 8) o += SIZES[type] || 0;
    }
  } catch {
    // a short or unusual file: what was read is enough
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
  return out;
}

// general.file_type of llama.cpp
const FILE_TYPES = { 0: 'F32', 1: 'F16', 2: 'Q4_0', 3: 'Q4_1', 7: 'Q8_0', 8: 'Q5_0', 9: 'Q5_1', 10: 'Q2_K', 11: 'Q3_K_S', 12: 'Q3_K_M', 13: 'Q3_K_L', 14: 'Q4_K_S', 15: 'Q4_K_M', 16: 'Q5_K_S', 17: 'Q5_K_M', 18: 'Q6_K', 32: 'BF16' };

const BRANDS = { qwen: 'Qwen', smollm: 'SmolLM', llama: 'Llama', gemma: 'Gemma', phi: 'Phi', mistral: 'Mistral', deepseek: 'DeepSeek', ornith: 'Ornith', coder: 'Coder' };

/** "qwen2.5-coder" -> "Qwen 2.5 Coder" */
function pretty(family) {
  return family
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => {
      const m = /^([a-z]+)(\d[\d.]*)?$/i.exec(part);
      if (!m) return part;
      const word = BRANDS[m[1].toLowerCase()] || m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase();
      return m[2] ? `${word} ${m[2]}` : word;
    })
    .join(' ');
}

const SIZE = /(?:^|[-_\s])(\d+(?:\.\d+)?)([bm])(?=$|[-_\s.])/i;

/** A short name for a model, its parameters (billions), and its bits a weight. */
function describe(file, general = ggufGeneral(file)) {
  const stem = path.basename(file).replace(/\.gguf$/i, '');
  // the quantization: the metadata, else the file name
  let quant = FILE_TYPES[general['general.file_type']];
  const q = /(?:^|[-_.])(q\d(?:_k)?(?:_[a-z0-9]+)?|iq\d\w*|bf16|f16|f32)(?=$|[-_.])/i.exec(stem);
  if (!quant && q) quant = q[1].toUpperCase();
  const bits = quant ? Number((/\d+/.exec(quant) || [16])[0]) : undefined;
  // the size: written in the name ("0.5b"), else the metadata's label
  const name = String(general['general.name'] || '');
  const inName = SIZE.exec(name) || SIZE.exec(stem);
  let size = inName ? inName[1] + inName[2].toUpperCase() : String(general['general.size_label'] || '').toUpperCase();
  // the family: the metadata's base name, else the name without size and kind
  const KIND = /(^|[-_\s])(instruct|gguf|chat|it)(?=$|[-_\s])/gi;
  let family = general['general.basename'] || name.replace(SIZE, ' ').replace(KIND, ' ').trim();
  if (!family) family = stem.replace(q ? q[0] : '', '').replace(SIZE, ' ').replace(KIND, ' ');
  family = pretty(family);
  if (/coder/i.test(name + stem) && !/coder/i.test(family)) family += ' Coder';
  const m = /^(\d+(?:\.\d+)?)([BM])$/.exec(size);
  const params = m ? Number(m[1]) / (m[2] === 'M' ? 1000 : 1) : undefined;
  if (!m) size = '';
  return { name: size ? `${family} ${size}` : family, params, quant, bits };
}

/** modeleval scores (of 50) of the models measured with suraes: better at suraes code. */
const MEASURED = { 'qwen 3 8b': 40, 'ornith 1.5 9b': 37 };

/** The model to use when none was chosen: of the models that fit in memory, the best
 *  measured one, else the largest; of the files of one model, the one with 4 to 6 bits. */
function recommend(models, memory) {
  let best;
  let bestScore = -Infinity;
  for (const m of models) {
    if (m.size > memory * 0.6) continue;
    const measured = MEASURED[m.name.toLowerCase()];
    let score = measured !== undefined ? measured : Math.min(m.params || 0, 9) * 3;
    if (m.bits >= 4 && m.bits <= 6) score += 0.5;
    if (score > bestScore || (score === bestScore && m.size < best.size)) {
      best = m;
      bestScore = score;
    }
  }
  return best;
}

module.exports = { modelsIn, ggufGeneral, describe, recommend };
