// Image files dropped on the chat from VS Code's Explorer (or another place that gives
// their addresses, not their bytes): read here, as the view cannot. No VS Code API.

'use strict';

const fs = require('fs');
const path = require('path');
const { fileURLToPath } = require('url');

/** @type {Record<string, string>} */
const TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' };
/** A bigger file is not read (the view makes images at most 1568 pixels on a side anyway). */
const MAX_BYTES = 20 * 1024 * 1024;

/** The paths of the `file:` addresses of a text/uri-list (a line each; # starts a comment).
 *  @param {unknown} text
 *  @returns {string[]} */
function pathsOfUriList(text) {
  const out = [];
  for (const line of String(text || '').split(/\r?\n/)) {
    const s = line.trim();
    if (!s || s.startsWith('#')) continue;
    try {
      if (s.startsWith('file:')) out.push(fileURLToPath(s));
      else if (path.isAbsolute(s)) out.push(s);
    } catch {
      // (not a file's address)
    }
  }
  return out;
}

/** An image file as {mime, data (base64), name}; an Error says why it is not one.
 *  @param {string} file
 *  @returns {import('../chat-core/src/index.ts').Image | Error} */
function readImageFile(file) {
  const mime = TYPES[path.extname(file).toLowerCase()];
  if (!mime) return new Error(`${path.basename(file)} is not an image (PNG, JPEG, GIF or WebP)`);
  try {
    const st = fs.statSync(file);
    if (!st.isFile()) return new Error(`${path.basename(file)} is not a file`);
    if (st.size > MAX_BYTES) return new Error(`${path.basename(file)} is too big (at most 20 MB)`);
    return { mime, data: fs.readFileSync(file).toString('base64'), name: path.basename(file) };
  } catch (err) {
    return new Error(`cannot read ${path.basename(file)}: ${err.code || err.message}`);
  }
}

module.exports = { pathsOfUriList, readImageFile };
