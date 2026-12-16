// Image files dropped on the chat from VS Code's Explorer (or another place that gives
// their addresses, not their bytes): read here, as the view cannot.

import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import type {Image} from '../../../chat-core/src/index.ts';

const TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
};
/** A bigger file is not read (the view makes images at most 1568 pixels on a side anyway). */
const MAX_BYTES = 20 * 1024 * 1024;

/** The paths of the `file:` addresses of a text/uri-list (a line each; # starts a comment). */
export function pathsOfUriList(text: unknown): string[] {
  const out: string[] = [];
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

/** An image file as {mime, data (base64), name}; an Error says why it is not one. */
export function readImageFile(file: string): Image | Error {
  const name = path.basename(file);
  const mime = TYPES[path.extname(file).toLowerCase()];
  if (!mime)
    return new Error(`${name} is not an image (PNG, JPEG, GIF or WebP)`);
  try {
    const st = fs.statSync(file);
    if (!st.isFile()) return new Error(`${name} is not a file`);
    if (st.size > MAX_BYTES)
      return new Error(`${name} is too big (at most 20 MB)`);
    return {mime, data: fs.readFileSync(file).toString('base64'), name};
  } catch (err) {
    const e = err as NodeJS.ErrnoException;
    return new Error(`cannot read ${name}: ${e.code || e.message}`);
  }
}
