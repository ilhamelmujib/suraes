// The chat's webview: it serves the page (editors/chat-ui, bundled into dist/) and
// relays messages between the page and the controller. Nothing else.

import crypto from 'node:crypto';
import * as vscode from 'vscode';
import {isViewMessage} from '../../../chat-core/src/index.ts';
import type {HostMessage, ViewMessage} from '../../../chat-core/src/index.ts';
import type {ChatView} from './ports.ts';

export class ChatViewProvider implements vscode.WebviewViewProvider, ChatView {
  private view: vscode.WebviewView | undefined;
  private readonly extensionUri: vscode.Uri;
  /** Where the page's messages go: the controller, once it is made. */
  onMessage: (m: ViewMessage) => void = () => {};

  constructor(extensionUri: vscode.Uri) {
    this.extensionUri = extensionUri;
  }

  get shown(): boolean {
    return this.view !== undefined;
  }

  post(message: HostMessage): void {
    void this.view?.webview.postMessage(message);
  }

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    const media = vscode.Uri.joinPath(this.extensionUri, 'media');
    // dist/chat-ui.js and .css: the view (editors/chat-ui) bundled for the page
    const dist = vscode.Uri.joinPath(this.extensionUri, 'dist');
    view.webview.options = {
      enableScripts: true,
      localResourceRoots: [media, dist],
    };
    view.webview.html = this.html(view.webview, media, dist);
    // the page's messages are data from a less trusted side: only known ones are read
    view.webview.onDidReceiveMessage((m: unknown) => {
      if (isViewMessage(m)) this.onMessage(m);
    });
    view.onDidDispose(() => {
      this.view = undefined;
    });
  }

  private html(
    webview: vscode.Webview,
    media: vscode.Uri,
    dist: vscode.Uri,
  ): string {
    const n = crypto.randomBytes(18).toString('base64url');
    const uri = (base: vscode.Uri, f: string) =>
      webview.asWebviewUri(vscode.Uri.joinPath(base, f)).toString();
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${webview.cspSource} data:; style-src ${webview.cspSource}; script-src 'nonce-${n}';">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<link href="${uri(media, 'theme.css')}" rel="stylesheet">
<link href="${uri(dist, 'chat-ui.css')}" rel="stylesheet">
<title>suraes chat</title>
</head>
<body>
<sx-chat mark="${uri(media, 'mark.svg')}"></sx-chat>
<script nonce="${n}" src="${uri(dist, 'chat-ui.js')}"></script>
</body>
</html>`;
  }
}
