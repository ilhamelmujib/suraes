// images: image files dropped from the Explorer, read by the extension.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { pathsOfUriList, readImageFile } = require('../images.js');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'images-'));
try {
  const png = path.join(dir, 'a picture.png');
  fs.writeFileSync(png, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  fs.writeFileSync(path.join(dir, 'notes.txt'), 'x');
  const list = `# a comment\r\n${pathToFileURL(png).href}\r\nhttps://example.com/x.png\r\n${path.join(dir, 'notes.txt')}\r\n`;
  assert.deepEqual(pathsOfUriList(list), [png, path.join(dir, 'notes.txt')], 'files only, spaces decoded');

  const img = readImageFile(png);
  assert.deepEqual(img, { mime: 'image/png', data: 'iVBORw==', name: 'a picture.png' });
  assert.match(readImageFile(path.join(dir, 'notes.txt')).message, /not an image/);
  assert.match(readImageFile(path.join(dir, 'gone.jpg')).message, /cannot read gone\.jpg/);
  fs.mkdirSync(path.join(dir, 'folder.png'));
  assert.match(readImageFile(path.join(dir, 'folder.png')).message, /not a file/);
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log('images: ok');
