// Setting up Hermes from VS Code: services/hermes-setup.ts with its progress in a
// notification and the commands' output in "suraes: Hermes set-up"; then the chat uses
// Hermes.

import fs from 'node:fs';
import path from 'node:path';
import * as vscode from 'vscode';
import type {HostMessage} from '../../../chat-core/src/index.ts';
import {HERMES} from '../services/model-catalog.ts';
import {SetupError, setupHermes} from '../services/hermes-setup.ts';
import {expandHome} from '../services/suraes-bin.ts';
import {chosenModel, config} from './settings.ts';

const FREE = 'Use the free models';

export class HermesSetupFlow {
  private running = false;
  private log: vscode.OutputChannel | undefined;
  private readonly extensionPath: string;
  private readonly post: (m: HostMessage) => void;
  private readonly restart: () => void;

  constructor(
    extensionPath: string,
    post: (m: HostMessage) => void,
    restart: () => void,
  ) {
    this.extensionPath = extensionPath;
    this.post = post;
    this.restart = restart;
  }

  async run(): Promise<void> {
    if (this.running) {
      this.log?.show(true);
      return;
    }
    this.running = true;
    const out = (this.log ||= vscode.window.createOutputChannel(
      'suraes: Hermes set-up',
    ));
    out.appendLine(`— set-up of Hermes, ${new Date().toLocaleString()}`);
    const ctl = new AbortController();
    try {
      const result = await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: 'Setting up Hermes',
          cancellable: true,
        },
        (progress, token) => {
          token.onCancellationRequested(() => ctl.abort());
          return setupHermes({
            bundle: path.join(this.extensionPath, 'hermes'),
            signal: ctl.signal,
            log: t => out.append(t),
            step: title => {
              progress.report({message: title});
              out.appendLine(`— ${title}`);
              this.post({type: 'setupStep', title});
            },
            confirm: async question =>
              (await vscode.window.showWarningMessage(
                question,
                {
                  modal: true,
                  detail:
                    'Its settings are kept in ~/.hermes/config.yaml; the free models need no account.',
                },
                FREE,
              )) === FREE,
          });
        },
      );
      for (const c of result.changed) out.appendLine(`  ${c}`);
      out.appendLine(
        result.routerOk
          ? '— done: the free models answer'
          : '— done, but the free models did not answer (see above)',
      );
      // a launcher set by hand that is not there gives way to the one just made
      const launcher = config().get('chat.hermesPath');
      if (
        typeof launcher === 'string' &&
        launcher &&
        !fs.existsSync(expandHome(launcher))
      ) {
        await config().update(
          'chat.hermesPath',
          undefined,
          vscode.ConfigurationTarget.Global,
        );
      }
      if (chosenModel() === HERMES) this.restart();
      else
        await config().update(
          'chat.model',
          HERMES,
          vscode.ConfigurationTarget.Global,
        );
      if (result.routerOk) {
        void vscode.window.showInformationMessage(
          'Hermes is ready, with free models through 9router.',
        );
      } else {
        const pick = await vscode.window.showWarningMessage(
          "Hermes is set up, but 9router's free models did not answer now.",
          'Show the output',
        );
        if (pick) out.show(true);
      }
    } catch (err) {
      const e = err as Error;
      out.appendLine(`— stopped: ${e.message}`);
      const actions =
        err instanceof SetupError && err.action === 'node'
          ? ['Get Node.js']
          : ['Show the output'];
      this.post({type: 'setupStep', title: undefined});
      const pick = await vscode.window.showErrorMessage(
        `Hermes set-up: ${e.message}`,
        ...actions,
      );
      if (pick === 'Get Node.js') {
        void vscode.env.openExternal(
          vscode.Uri.parse('https://nodejs.org/en/download'),
        );
      } else if (pick) out.show(true);
    } finally {
      this.running = false;
    }
  }
}
