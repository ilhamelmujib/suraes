// The models the chat can run: GGUF files in the model folders (the settings' folders,
// ~/models, and the "models" folder of each disk), the Whisper model for the
// microphone, and their short names.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {describe, modelsIn, speechModelsIn} from './models.ts';
import type {ModelInfo} from './models.ts';
import {expandHome} from './suraes-bin.ts';

/** The "model" that is Hermes Agent rather than a GGUF file. */
export const HERMES = 'hermes';

/** The folders searched for models: `extra` (the setting), the folders of the chosen
 *  model and of $SURAES_AI_MODEL, ~/models, and the "models" folder of each disk.
 *  Folders that are not there (a disk that is not connected) are left out. */
export function modelFolders(
  extra: readonly string[],
  model: string,
): string[] {
  const folders = extra.map(expandHome);
  for (const m of [model, process.env.SURAES_AI_MODEL]) {
    if (m && m !== HERMES) folders.push(path.dirname(expandHome(m)));
  }
  folders.push(path.join(os.homedir(), 'models'));
  if (process.platform === 'darwin') {
    try {
      for (const disk of fs.readdirSync('/Volumes')) {
        folders.push(path.join('/Volumes', disk, 'models'));
      }
    } catch {
      // no /Volumes
    }
  }
  return [...new Set(folders.map(f => path.resolve(f)))].filter(f => {
    try {
      return fs.statSync(f).isDirectory();
    } catch {
      return false;
    }
  });
}

/** The Whisper model for the microphone: `set` (the setting, else
 *  $SURAES_WHISPER_MODEL), or the first `ggml-*.bin` in `folders`: a multilingual one
 *  unless the language is English. */
export function speechModel(
  set: string,
  language: string,
  folders: readonly string[],
): string {
  const chosen = expandHome(set || process.env.SURAES_WHISPER_MODEL || '');
  if (chosen) return chosen;
  const all = folders.flatMap(f => speechModelsIn(f));
  const english = all.find(m => /\.en\.bin$/i.test(m.file));
  const multilingual = all.find(m => !/\.en\.bin$/i.test(m.file));
  const pick =
    language === 'en' ? english || multilingual : multilingual || english;
  return pick?.file || '';
}

/** A model file with its folder, size, and short name. */
export interface CatalogModel extends ModelInfo {
  readonly folder: string;
  readonly file: string;
  readonly size: number;
}

/** The short names of model files, kept while the file stays the same. */
const described = new Map<string, ModelInfo>();

function info(file: string, size: number): ModelInfo {
  const key = `${file}:${size}`;
  let d = described.get(key);
  if (!d) {
    d = describe(file);
    described.set(key, d);
  }
  return d;
}

/** The models of `folders`, each with its folder, short name, and bits. */
export function allModels(folders: readonly string[]): CatalogModel[] {
  const models: CatalogModel[] = [];
  for (const folder of folders) {
    for (const m of modelsIn(folder)) {
      models.push({
        folder,
        file: m.file,
        size: m.size,
        ...info(m.file, m.size),
      });
    }
  }
  return models;
}

/** The name the chat shows for a model: "Qwen 3 8B · 4-bit", "Hermes". */
export function nameOf(file: string): string {
  if (file === HERMES) return 'Hermes';
  try {
    const d = info(file, fs.statSync(file).size);
    return d.name + (d.bits ? ` · ${d.bits}-bit` : '');
  } catch {
    return path.basename(file);
  }
}

/** Why no model was found: the folders that were searched, and disks that macOS does
 *  not let VS Code read. */
export function whereModelsAre(): string {
  const blocked: string[] = [];
  if (process.platform === 'darwin') {
    let disks: string[] = [];
    try {
      disks = fs.readdirSync('/Volumes');
    } catch {
      // no /Volumes
    }
    for (const disk of disks) {
      try {
        fs.readdirSync(path.join('/Volumes', disk));
      } catch (e) {
        const code = (e as NodeJS.ErrnoException).code;
        if (code === 'EPERM' || code === 'EACCES') blocked.push(disk);
      }
    }
  }
  if (blocked.length > 0) {
    return `macOS does not let VS Code read the disk ${blocked.join(', ')}: allow it in System Settings › Privacy & Security › Files and Folders › Visual Studio Code › Removable Volumes, then reload the window`;
  }
  return 'No models (GGUF files) in ~/models or in a "models" folder of a connected disk';
}
