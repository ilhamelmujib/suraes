// The suraes extension for Visual Studio Code: the composition root. It makes the
// adapters (VS Code's settings, workspace, pickers; the agents; the history on disk),
// wires them to the chat's controller, and registers the commands. Nothing else.

import path from 'node:path';
import * as vscode from 'vscode';
import {ChatController} from './chat/controller.ts';
import type {Agents, HostUi, KeyValue} from './chat/ports.ts';
import {ChatViewProvider} from './chat/view-provider.ts';
import {HermesAgent} from './agents/hermes-agent.ts';
import {SuraesAgent} from './agents/suraes-agent.ts';
import {runInTerminal, startClient, stopClient} from './language/client.ts';
import {HermesSetupFlow} from './platform/hermes-setup-flow.ts';
import {chooseModel, showHistory} from './platform/pickers.ts';
import {RESTARTING, readChatSettings} from './platform/settings.ts';
import {PROPOSED, VsWorkspace, proposedId} from './platform/workspace.ts';
import {
  freeHermes,
  hermesCommand,
  hermesReady,
} from './services/hermes-setup.ts';
import {combos, hermesRouter} from './services/router-models.ts';
import {SessionStore} from './services/sessions.ts';

const agents: Agents = {
  suraes: (command, args, head) =>
    new SuraesAgent(command, args, process.env, head),
  hermes: (launcher, project) => {
    const {args, env} = hermesCommand(launcher, project);
    return new HermesAgent(launcher, project, env, args, () =>
      freeHermes(launcher, project),
    );
  },
  hermesReady: launcher => hermesReady({launcher}),
  router: () => hermesRouter(),
  combos: router => combos(router),
};

function memento(m: vscode.Memento): KeyValue {
  return {
    get: <T>(key: string) => m.get<T>(key),
    update: (key, value) => void m.update(key, value),
  };
}

/** The history: in the workspace's storage, else the extension's (a window with no
 *  folder). None when VS Code gives neither. */
function sessionStore(
  context: vscode.ExtensionContext,
): SessionStore | undefined {
  try {
    const base = context.storageUri?.fsPath || context.globalStorageUri?.fsPath;
    return new SessionStore(base && path.join(base, 'chat-sessions'));
  } catch (err) {
    console.warn(`suraes chat: no chat history: ${(err as Error).message}`);
    return undefined;
  }
}

function activateChat(context: vscode.ExtensionContext): void {
  const view = new ChatViewProvider(context.extensionUri);
  const workspace = new VsWorkspace();
  const store = sessionStore(context);
  const openSettings = () =>
    void vscode.commands.executeCommand(
      'workbench.action.openSettings',
      'suraes.chat',
    );
  // the set-up and the pickers call the controller, made below, when they run
  const setup = new HermesSetupFlow(
    context.extensionPath,
    m => view.post(m),
    () => controller.restart(),
  );
  const ui: HostUi = {
    warn: (message, ...actions) =>
      Promise.resolve(vscode.window.showWarningMessage(message, ...actions)),
    error: message => void vscode.window.showErrorMessage(message),
    openSettings,
    chooseModel: () => chooseModel(controller, () => setup.run()),
    setupHermes: () => setup.run(),
  };
  const controller = new ChatController({
    view,
    settings: readChatSettings,
    workspace,
    ui,
    workspaceState: memento(context.workspaceState),
    globalState: memento(context.globalState),
    store,
    agents,
  });
  view.onMessage = m => void controller.onMessage(m);
  const onEditor = (e: vscode.TextEditor | undefined) => {
    workspace.onEditor(e);
    controller.sendContext();
  };
  context.subscriptions.push(
    vscode.workspace.registerTextDocumentContentProvider(PROPOSED, {
      provideTextDocumentContent: uri =>
        controller.proposedText(proposedId(uri)),
    }),
    vscode.window.registerWebviewViewProvider('suraes.chat', view, {
      webviewOptions: {retainContextWhenHidden: true},
    }),
    vscode.commands.registerCommand('suraes.chat.open', () =>
      vscode.commands.executeCommand('suraes.chat.focus'),
    ),
    vscode.commands.registerCommand('suraes.chat.new', () =>
      controller.newConversation(),
    ),
    vscode.commands.registerCommand('suraes.chat.history', () =>
      showHistory(controller, store),
    ),
    vscode.commands.registerCommand('suraes.hermes.setup', () =>
      ui.setupHermes(),
    ),
    vscode.commands.registerCommand('suraes.chat.askSelection', async () => {
      await vscode.commands.executeCommand('suraes.chat.focus');
      controller.askAboutSelection();
    }),
    vscode.commands.registerCommand('suraes.chat.chooseModel', () =>
      ui.chooseModel(),
    ),
    vscode.commands.registerCommand('suraes.chat.settings', openSettings),
    vscode.workspace.onDidChangeWorkspaceFolders(() =>
      controller.settingsChanged(),
    ),
    vscode.window.onDidChangeActiveTextEditor(onEditor),
    vscode.window.onDidChangeTextEditorSelection(e => onEditor(e.textEditor)),
    // a folder trusted while Hermes runs: its edits are made at once from now on
    vscode.workspace.onDidGrantWorkspaceTrust(() => controller.editsChanged()),
    vscode.workspace.onDidChangeConfiguration(e => {
      // Hermes's approval of edits changes in its session, without a restart
      if (e.affectsConfiguration('suraes.chat.hermesEdits'))
        controller.editsChanged();
      // the router of Hermes's answers changes in its session, without a restart
      if (e.affectsConfiguration('suraes.chat.hermesModel'))
        controller.hermesModelChanged();
      if (
        RESTARTING.some(k => e.affectsConfiguration(k)) ||
        e.affectsConfiguration('suraes.path')
      ) {
        controller.settingsChanged();
      }
    }),
    {dispose: () => controller.dispose()},
  );
}

export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand('suraes.run', () => runInTerminal('run')),
    vscode.commands.registerCommand('suraes.test', () => runInTerminal('test')),
    vscode.commands.registerCommand('suraes.restartServer', async () => {
      await stopClient();
      await startClient(context);
    }),
    vscode.workspace.onDidChangeConfiguration(async e => {
      if (
        e.affectsConfiguration('suraes.path') ||
        e.affectsConfiguration('suraes.server.enable')
      ) {
        await stopClient();
        await startClient(context);
      }
    }),
  );
  activateChat(context);
  // not awaited: it may wait for the answer to "Install suraes"
  void startClient(context);
}

export function deactivate(): Promise<void> {
  return stopClient();
}
