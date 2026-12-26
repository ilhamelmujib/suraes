// Puts the newest release of suraes in ~/.suraes: the archive of this machine from the
// project's GitHub releases, checked against the release's SHA256SUMS. The JetBrains
// plugin installs to the same place in the same way (SuraesInstaller.java).

import {execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {promisify} from 'node:util';

const run = promisify(execFile);
export const REPOSITORY = 'https://github.com/ilhamelmujib/suraes';

/** The release's name of a machine; undefined when there is no release for it. */
export function releaseTarget(
  platform: string = process.platform,
  arch: string = process.arch,
): string | undefined {
  // (Windows on ARM runs programs for x86-64)
  if (platform === 'win32') return 'x86_64-windows';
  const system = {darwin: 'macos', linux: 'linux'}[platform];
  const cpu = {arm64: 'aarch64', x64: 'x86_64'}[arch];
  return system && cpu ? `${cpu}-${system}` : undefined;
}

async function get(url: string): Promise<Response> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response;
}

export interface InstallOptions {
  readonly target: string;
  readonly repository?: string;
  readonly home?: string;
  readonly progress?: (message: string) => void;
}

/** Installs into `home`/.suraes and gives the command. */
export async function installSuraes({
  target,
  repository = REPOSITORY,
  home = os.homedir(),
  progress = () => {},
}: InstallOptions): Promise<string> {
  // the page of the latest release redirects to its tag
  const latest = await get(`${repository}/releases/latest`);
  await latest.body?.cancel();
  const tag = latest.url.slice(latest.url.lastIndexOf('/') + 1);
  if (!/^v\d+\.\d+\.\d+$/.test(tag))
    throw new Error(`No release found at ${repository}`);
  const version = tag.slice(1);
  const name = `suraes-${version}-${target}`;
  const windows = target.endsWith('-windows');
  const file = `${name}.${windows ? 'zip' : 'tar.gz'}`;
  const program = windows ? 'suraes.exe' : 'suraes';
  const files = `${repository}/releases/download/${tag}`;
  const sums = await (await get(`${files}/SHA256SUMS`)).text();
  const expected = sums
    .split('\n')
    .map(line => line.trim().split(/\s+/))
    .find(([, listed]) => listed === file)?.[0];
  if (!expected)
    throw new Error(`suraes ${version} has no download for ${target} yet`);

  const root = path.join(home, '.suraes');
  await fs.mkdir(root, {recursive: true});
  const work = await fs.mkdtemp(path.join(root, 'install-'));
  try {
    progress(`downloading ${version}`);
    const response = await get(`${files}/${file}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (createHash('sha256').update(bytes).digest('hex') !== expected) {
      throw new Error(
        'The download is damaged: its checksum is not the one of the release',
      );
    }
    progress(`installing ${version}`);
    const archive = path.join(work, file);
    await fs.writeFile(archive, bytes);
    // Windows's own tar reads .zip; the one of Git, first on many PATHs, does not
    const tar = windows
      ? path.join(process.env.SystemRoot || '', 'System32', 'tar.exe')
      : 'tar';
    await run(tar, ['-xf', archive, '-C', work], {timeout: 60_000});
    const command = path.join(work, name, 'bin', program);
    // a command that does not run here is not installed
    await run(command, ['version'], {timeout: 60_000});
    const installed = path.join(root, 'bin', program);
    await fs.mkdir(path.dirname(installed), {recursive: true});
    await fs.rename(command, installed);
    return installed;
  } finally {
    await fs.rm(work, {recursive: true, force: true});
  }
}
