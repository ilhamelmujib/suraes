// The chat's settings from VS Code: "suraes.*", Workspace Trust, and the open folder.

import * as vscode from 'vscode';
import type {ChatSettings} from '../chat/ports.ts';
import {defaultLauncher} from '../services/hermes-setup.ts';
import {expandHome, findSuraes} from '../services/suraes-bin.ts';

export function config(): vscode.WorkspaceConfiguration {
  return vscode.workspace.getConfiguration('suraes');
}

/** The `suraes` command: the setting, else one found; a build in the open folder only
 *  when the folder is trusted (else it runs the folder's program). */
export function suraesPath(): string {
  const folders = vscode.workspace.isTrusted
    ? (vscode.workspace.workspaceFolders || [])
        .filter(f => f.uri.scheme === 'file')
        .map(f => f.uri.fsPath)
    : [];
  return findSuraes(config().get<string>('path') || '', {folders});
}

/** The Hermes launcher (see "suraes.chat.hermesPath"): sandboxed, but on Windows. */
export function hermesPath(): string {
  const set = config().get<string>('chat.hermesPath');
  // the setting's default is the launcher of macOS and Linux
  return set && set !== '~/.local/bin/hermes-here'
    ? expandHome(set)
    : defaultLauncher();
}

/** The model that was chosen: the setting, else $SURAES_AI_MODEL; `~` expanded. */
export function chosenModel(): string {
  return expandHome(
    config().get<string>('chat.model') || process.env.SURAES_AI_MODEL || '',
  );
}

/** The open folder on disk (the first). */
export function openFolder(): string | undefined {
  const folder = vscode.workspace.workspaceFolders?.[0];
  return folder && folder.uri.scheme === 'file' ? folder.uri.fsPath : undefined;
}

/** All of the chat's settings, read now. */
export function readChatSettings(): ChatSettings {
  const c = config();
  const trusted = vscode.workspace.isTrusted;
  return {
    model: chosenModel(),
    suraesPath: suraesPath(),
    hermesPath: hermesPath(),
    folder: openFolder(),
    agent: Boolean(c.get('chat.agent')),
    agentContextLength: c.get<number>('chat.agentContextLength') || 16384,
    contextLength: c.get<number>('chat.contextLength') || 8192,
    languageReference: Boolean(c.get('chat.languageReference')),
    think: Boolean(c.get('chat.think')),
    systemMessage: c.get<string>('chat.systemMessage') || '',
    agentShowDiff: Boolean(c.get('chat.agentShowDiff')),
    trusted,
    // made at once in a trusted folder, unless set to ask; never without a sandbox
    hermesAutoEdits:
      trusted &&
      process.platform !== 'win32' &&
      c.get('chat.hermesEdits') !== 'ask',
    hermesModel: c.get<string>('chat.hermesModel') || '',
    modelFolders: c.get<string[]>('chat.modelFolders') || [],
    speech: {
      model: c.get<string>('speech.model') || '',
      language: c.get<string>('speech.language') || 'auto',
      prompt: (c.get<string>('speech.prompt') || '').trim(),
      autoSend: Boolean(c.get('speech.autoSend')),
    },
  };
}

/** The settings that make the agent start again when they change. */
export const RESTARTING = [
  'model',
  'languageReference',
  'think',
  'contextLength',
  'systemMessage',
  'agent',
  'agentContextLength',
  'hermesPath',
].map(k => `suraes.chat.${k}`);
