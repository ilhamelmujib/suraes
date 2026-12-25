// VS Code's quick picks of the chat: the model, and the history of conversations.

import fs from 'node:fs';
import os from 'node:os';
import * as vscode from 'vscode';
import type {ChatController} from '../chat/controller.ts';
import {
  HERMES,
  allModels,
  modelFolders,
  nameOf,
} from '../services/model-catalog.ts';
import {canSetUpHermes} from '../services/hermes-setup.ts';
import type {CatalogModel} from '../services/model-catalog.ts';
import type {SessionStore} from '../services/sessions.ts';
import {chosenModel, config, hermesPath} from './settings.ts';

function gigabytes(n: number): string {
  return n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.round(n / 1e6)} MB`;
}

/** How long ago an ISO time was, in a few words. */
function ago(iso: string): string {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (!(s >= 0)) return '';
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  if (s < 7 * 86400) return `${Math.round(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString();
}

type ModelItem = vscode.QuickPickItem & {
  action?: string;
  file?: string;
  /** A combo of this machine's 9router: Hermes's model id of it. */
  router?: string;
};

/** The models by short name, in their folders; also "Browse…" for a file elsewhere and
 *  "Add a folder…". Choosing one saves "suraes.chat.model", which restarts the model. */
export async function chooseModel(
  controller: ChatController,
  setupHermes: () => Promise<void>,
): Promise<void> {
  const current = controller.model || chosenModel();
  const memory = os.totalmem();
  const models = allModels(
    modelFolders(
      config().get<string[]>('chat.modelFolders') || [],
      chosenModel(),
    ),
  );
  const item = (m: CatalogModel): ModelItem => {
    const notes = [m.bits ? `${m.bits}-bit` : '', gigabytes(m.size)].filter(
      Boolean,
    );
    if (m.size > memory * 0.75)
      notes.push("too big for this computer's memory");
    else if (m.params !== undefined && m.params < 1.5) {
      notes.push('small: quick, simple answers');
    }
    return {
      label: (m.file === current ? '$(check) ' : '') + m.name,
      description: notes.join(' · '),
      file: m.file,
    };
  };
  const items: ModelItem[] = [];
  items.push({label: 'Agent', kind: vscode.QuickPickItemKind.Separator});
  if (fs.existsSync(hermesPath())) {
    items.push({
      label: (current === HERMES ? '$(check) ' : '') + 'Hermes',
      description:
        'agent with its own models (~/.hermes/config.yaml) · may write only in this folder',
      file: HERMES,
    });
    // while Hermes runs: the combos of this machine's 9router, as the page's routers
    const routers = controller.hermesRouters();
    if (routers.length > 0) {
      items.push({
        label: '9Router on this computer',
        kind: vscode.QuickPickItemKind.Separator,
      });
      const now = controller.status.hermesModelId;
      for (const r of routers) {
        items.push({
          label: (r.id === now ? '$(check) ' : '') + r.label,
          description: `${r.combo} · ${r.models} model${r.models === 1 ? '' : 's'}`,
          detail: r.description,
          router: r.id,
        });
      }
    }
  } else if (canSetUpHermes()) {
    items.push({
      label: '$(cloud-download) Set up Hermes…',
      description:
        'an agent with free models, no account: installs Hermes and 9router (a few minutes)',
      action: 'setupHermes',
    });
  }
  const folders = [...new Set(models.map(m => m.folder))];
  for (const folder of folders) {
    const here = models
      .filter(m => m.folder === folder)
      .sort(
        (x, y) =>
          (y.params || 0) - (x.params || 0) ||
          x.name.localeCompare(y.name) ||
          (x.bits || 0) - (y.bits || 0),
      );
    if (here.length === 0) continue;
    const external = folder.startsWith('/Volumes/')
      ? ' (external disk: the first load is slow)'
      : '';
    items.push({
      label: folder.replace(os.homedir(), '~') + external,
      kind: vscode.QuickPickItemKind.Separator,
    });
    for (const m of here) items.push(item(m));
  }
  if (models.length === 0) {
    items.push({
      label:
        'No models found: connect the disk, or add the folder of your GGUF files',
      kind: vscode.QuickPickItemKind.Separator,
    });
  }
  items.push({label: '', kind: vscode.QuickPickItemKind.Separator});
  items.push({
    label: '$(folder-opened) Browse for a model file…',
    action: 'browse',
  });
  items.push({
    label: '$(new-folder) Add a folder of models…',
    action: 'folder',
  });
  const picked = await vscode.window.showQuickPick(items, {
    title: 'Model',
    placeHolder: current
      ? `Now: ${nameOf(current)}`
      : 'Choose the model for the chat',
    matchOnDescription: true,
  });
  if (!picked) return;
  if (picked.router) {
    await config().update(
      'chat.hermesModel',
      picked.router,
      vscode.ConfigurationTarget.Global,
    );
    return;
  }
  if (picked.action === 'setupHermes') return setupHermes();
  if (picked.action === 'browse') return browseModel();
  if (picked.action === 'folder')
    return addModelFolder(controller, setupHermes);
  if (picked.file && picked.file !== current) {
    await config().update(
      'chat.model',
      picked.file,
      vscode.ConfigurationTarget.Global,
    );
  }
}

async function addModelFolder(
  controller: ChatController,
  setupHermes: () => Promise<void>,
): Promise<void> {
  const picked = await vscode.window.showOpenDialog({
    canSelectFiles: false,
    canSelectFolders: true,
    openLabel: 'Use this folder',
    title: 'A folder with GGUF models',
  });
  const folder = picked?.[0]?.fsPath;
  if (!folder) return;
  const folders = config().get<string[]>('chat.modelFolders') || [];
  if (!folders.includes(folder)) {
    await config().update(
      'chat.modelFolders',
      [...folders, folder],
      vscode.ConfigurationTarget.Global,
    );
  }
  return chooseModel(controller, setupHermes);
}

async function browseModel(): Promise<void> {
  const picked = await vscode.window.showOpenDialog({
    canSelectMany: false,
    openLabel: 'Use this model',
    filters: {'GGUF models': ['gguf']},
    title: 'Choose a model file (GGUF), such as Qwen3-8B Q4_K_M',
  });
  const file = picked?.[0]?.fsPath;
  if (!file) return;
  await config().update('chat.model', file, vscode.ConfigurationTarget.Global);
}

/** The conversations of the history, newest first; one is opened, or deleted. */
export function showHistory(
  controller: ChatController,
  store: SessionStore | undefined,
): void {
  if (!store) {
    void vscode.window.showWarningMessage(
      'The chat history is not available: VS Code gave no folder to keep it in.',
    );
    return;
  }
  const trash = {
    iconPath: new vscode.ThemeIcon('trash'),
    tooltip: 'Delete this conversation',
  };
  const pick = vscode.window.createQuickPick<
    vscode.QuickPickItem & {id?: string}
  >();
  pick.title = 'Chat history';
  pick.placeholder = 'Open a conversation';
  pick.matchOnDescription = true;
  const fill = () => {
    const all = store.list();
    pick.items = all.length
      ? all.map(x => ({
          label:
            (x.id === controller.session.id ? '$(comment-discussion) ' : '') +
            (x.title || '(untitled)'),
          description: [
            ago(x.updated),
            x.model ? nameOf(x.model) : '',
            `${x.turns} message${x.turns === 1 ? '' : 's'}`,
          ]
            .filter(Boolean)
            .join(' · '),
          id: x.id,
          buttons: [trash],
        }))
      : [{label: 'No conversations yet', id: undefined}];
  };
  fill();
  pick.onDidTriggerItemButton(ev => {
    if (!ev.item.id) return;
    controller.deleteSession(ev.item.id);
    fill();
  });
  pick.onDidAccept(() => {
    const item = pick.selectedItems[0];
    pick.hide();
    if (item?.id && item.id !== controller.session.id) {
      void controller.openSession(item.id);
    }
  });
  pick.onDidHide(() => pick.dispose());
  pick.show();
}
