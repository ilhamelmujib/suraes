// There is no `suraes` command: offers to install it.

import * as vscode from 'vscode';
import {installSuraes, releaseTarget} from '../services/suraes-install.ts';

const GUIDE = 'https://ilhamelmujib.github.io/suraes/install.html';
const INSTALL = 'Install suraes';
const OPEN_GUIDE = 'Installation Guide';
const HAVE_IT = 'I Have It Already…';

let asking = false;

/** Asks, and installs when the user agrees; whether suraes was installed. */
export async function offerInstall(message: string): Promise<boolean> {
  if (asking) return false;
  asking = true;
  try {
    const target = releaseTarget();
    const choice = await vscode.window.showWarningMessage(
      message,
      target ? INSTALL : OPEN_GUIDE,
      HAVE_IT,
    );
    if (choice === HAVE_IT) {
      void vscode.commands.executeCommand(
        'workbench.action.openSettings',
        'suraes.path',
      );
    } else if (choice === OPEN_GUIDE) {
      void vscode.env.openExternal(vscode.Uri.parse(GUIDE));
    } else if (choice === INSTALL && target) {
      return await install(target);
    }
    return false;
  } finally {
    asking = false;
  }
}

async function install(target: string): Promise<boolean> {
  for (;;) {
    try {
      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: 'suraes',
        },
        report =>
          installSuraes({
            target,
            progress: message => report.report({message}),
          }),
      );
      return true;
    } catch (err) {
      const choice = await vscode.window.showErrorMessage(
        `suraes was not installed: ${(err as Error).message}`,
        'Try Again',
        OPEN_GUIDE,
      );
      if (choice === OPEN_GUIDE)
        void vscode.env.openExternal(vscode.Uri.parse(GUIDE));
      if (choice !== 'Try Again') return false;
    }
  }
}
