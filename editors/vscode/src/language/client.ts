// The suraes language server (`suraes lsp`), and running or testing the current file in
// a terminal.

import path from 'node:path';
import * as vscode from 'vscode';
import {LanguageClient, TransportKind} from 'vscode-languageclient/node.js';
import {offerInstall} from '../platform/install-flow.ts';
import {suraesPath} from '../platform/settings.ts';

let client: LanguageClient | undefined;

/** Quotes an argument for the integrated terminal's shell. */
function quote(arg: string): string {
  if (/^[\w@%+=:,./-]+$/.test(arg)) return arg;
  return process.platform === 'win32'
    ? `"${arg.replace(/"/g, '""')}"`
    : `'${arg.replace(/'/g, "'\\''")}'`;
}

export async function startClient(
  context: vscode.ExtensionContext,
): Promise<void> {
  if (!vscode.workspace.getConfiguration('suraes').get('server.enable')) return;
  // the bare name: there is none on this machine
  if (suraesPath() === 'suraes') {
    const installed = await offerInstall(
      'Errors, documentation and formatting need suraes, which is not installed.',
    );
    if (!installed) return;
  }
  const run = {
    command: suraesPath(),
    args: ['lsp'],
    transport: TransportKind.stdio,
  };
  client = new LanguageClient(
    'suraes',
    'suraes Language Server',
    {run, debug: run},
    {
      documentSelector: [{language: 'suraes'}],
      synchronize: {
        fileEvents: vscode.workspace.createFileSystemWatcher(
          '**/{*.sur,suraes.toml}',
        ),
      },
    },
  );
  try {
    await client.start();
  } catch (err) {
    client = undefined;
    const choice = await vscode.window.showErrorMessage(
      `Could not start the suraes language server (\`${suraesPath()} lsp\`): ${(err as Error).message}. ` +
        'Install suraes, or set "suraes.path" to the `suraes` command.',
      'Open Settings',
    );
    if (choice === 'Open Settings') {
      void vscode.commands.executeCommand(
        'workbench.action.openSettings',
        'suraes.path',
      );
    }
  }
  context.subscriptions.push({dispose: () => void client?.stop()});
}

export async function stopClient(): Promise<void> {
  if (client) {
    const c = client;
    client = undefined;
    await c.stop();
  }
}

/** Saves the active suraes file and runs `suraes <command> <file>` in a terminal. */
export async function runInTerminal(command: string): Promise<void> {
  const editor = vscode.window.activeTextEditor;
  if (!editor || editor.document.languageId !== 'suraes') {
    void vscode.window.showWarningMessage('Open a suraes (.sur) file first.');
    return;
  }
  const doc = editor.document;
  if (doc.isUntitled) {
    void vscode.window.showWarningMessage('Save the file before running it.');
    return;
  }
  await doc.save();
  if (suraesPath() === 'suraes') {
    const installed = await offerInstall(
      `suraes is not installed: it is needed to ${command} the file.`,
    );
    if (!installed) return;
    void vscode.commands.executeCommand('suraes.restartServer');
  }
  let terminal = vscode.window.terminals.find(t => t.name === 'suraes');
  if (!terminal) terminal = vscode.window.createTerminal({name: 'suraes'});
  terminal.show(true);
  const folder = vscode.workspace.getWorkspaceFolder(doc.uri);
  const cwd = folder ? folder.uri.fsPath : path.dirname(doc.uri.fsPath);
  terminal.sendText(
    `cd ${quote(cwd)} && ${quote(suraesPath())} ${command} ${quote(doc.uri.fsPath)}`,
  );
}
