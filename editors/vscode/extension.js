// The suraes extension for Visual Studio Code: starts the language server
// (`suraes lsp`), adds commands to run and test the current file, and the chat panel
// with a local model (chat.js).

'use strict';

const vscode = require('vscode');
const { findSuraes } = require('./suraesBin');
const { LanguageClient, TransportKind } = require('vscode-languageclient/node');
const { activateChat } = require('./chat');

/** @type {LanguageClient | undefined} */
let client;

/** The `suraes` command from the settings. */
function suraesPath() {
  // a build in the open folder only when the folder is trusted (else it runs the folder's program)
  const folders = vscode.workspace.isTrusted ? (vscode.workspace.workspaceFolders || []).filter((f) => f.uri.scheme === 'file').map((f) => f.uri.fsPath) : [];
  return findSuraes(vscode.workspace.getConfiguration('suraes').get('path') || '', { folders });
}

/** Quotes an argument for the integrated terminal's shell.
 *  @param {string} arg */
function quote(arg) {
  if (/^[\w@%+=:,./-]+$/.test(arg)) return arg;
  return process.platform === 'win32' ? `"${arg.replace(/"/g, '""')}"` : `'${arg.replace(/'/g, "'\\''")}'`;
}

/** @param {vscode.ExtensionContext} context */
async function startClient(context) {
  if (!vscode.workspace.getConfiguration('suraes').get('server.enable')) return;
  const run = { command: suraesPath(), args: ['lsp'], transport: TransportKind.stdio };
  client = new LanguageClient(
    'suraes',
    'suraes Language Server',
    { run, debug: run },
    {
      documentSelector: [{ language: 'suraes' }],
      synchronize: { fileEvents: vscode.workspace.createFileSystemWatcher('**/{*.sur,suraes.toml}') },
    },
  );
  try {
    await client.start();
  } catch (err) {
    client = undefined;
    const choice = await vscode.window.showErrorMessage(
      `Could not start the suraes language server (\`${suraesPath()} lsp\`): ${err.message}. ` +
        'Install suraes, or set "suraes.path" to the `suraes` command.',
      'Open Settings',
    );
    if (choice === 'Open Settings') {
      vscode.commands.executeCommand('workbench.action.openSettings', 'suraes.path');
    }
  }
  context.subscriptions.push({ dispose: () => client?.stop() });
}

async function stopClient() {
  if (client) {
    const c = client;
    client = undefined;
    await c.stop();
  }
}

/** Saves the active suraes file and runs `suraes <command> <file>` in a terminal.
 *  @param {string} command */
async function runInTerminal(command) {
  const editor = vscode.window.activeTextEditor;
  if (!editor || editor.document.languageId !== 'suraes') {
    vscode.window.showWarningMessage('Open a suraes (.sur) file first.');
    return;
  }
  const doc = editor.document;
  if (doc.isUntitled) {
    vscode.window.showWarningMessage('Save the file before running it.');
    return;
  }
  await doc.save();
  let terminal = vscode.window.terminals.find((t) => t.name === 'suraes');
  if (!terminal) terminal = vscode.window.createTerminal({ name: 'suraes' });
  terminal.show(true);
  const folder = vscode.workspace.getWorkspaceFolder(doc.uri);
  const cwd = folder ? folder.uri.fsPath : require('path').dirname(doc.uri.fsPath);
  terminal.sendText(`cd ${quote(cwd)} && ${quote(suraesPath())} ${command} ${quote(doc.uri.fsPath)}`);
}

/** @param {vscode.ExtensionContext} context */
async function activate(context) {
  context.subscriptions.push(
    vscode.commands.registerCommand('suraes.run', () => runInTerminal('run')),
    vscode.commands.registerCommand('suraes.test', () => runInTerminal('test')),
    vscode.commands.registerCommand('suraes.restartServer', async () => {
      await stopClient();
      await startClient(context);
    }),
    vscode.workspace.onDidChangeConfiguration(async (e) => {
      if (e.affectsConfiguration('suraes.path') || e.affectsConfiguration('suraes.server.enable')) {
        await stopClient();
        await startClient(context);
      }
    }),
  );
  activateChat(context);
  await startClient(context);
}

function deactivate() {
  return stopClient();
}

module.exports = { activate, deactivate };
