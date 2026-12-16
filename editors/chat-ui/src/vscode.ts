// The view in VS Code's webview: the elements, and the channel over its postMessage.

import type {ViewMessage} from '../../chat-core/src/index.ts';
import {SxChat, defineElements, windowChannel} from './index.ts';

declare function acquireVsCodeApi(): {postMessage(message: ViewMessage): void};

defineElements();
const vscode = acquireVsCodeApi();
const chat = document.querySelector('sx-chat');
if (chat instanceof SxChat)
  chat.connect(windowChannel(m => vscode.postMessage(m)));
