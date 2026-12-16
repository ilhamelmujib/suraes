// The editor around the chat: the current file or selection, opening files, diffs of
// proposed changes, inserting code, the clipboard, links.

import path from 'node:path';
import fs from 'node:fs';
import * as vscode from 'vscode';
import type {QuestionId} from '../../../chat-core/src/index.ts';
import type {FileContext, ProposedEdit, Workspace} from '../chat/ports.ts';
import {projectPath} from '../services/project.ts';
import {openFolder} from './settings.ts';

/** Files longer than this go with a message as the lines around the cursor. */
const MAX_FILE_CHARS = 16000;
const AROUND_LINES = 120;

/** The scheme of the documents that show a change the agent proposes. */
export const PROPOSED = 'suraes-proposed';

export class VsWorkspace implements Workspace {
  /** The last text editor, which stays the target while the chat has focus. */
  private editor: vscode.TextEditor | undefined =
    vscode.window.activeTextEditor;

  /** Follows the editor; false when it is not one the chat uses (an output). */
  onEditor(editor: vscode.TextEditor | undefined): void {
    if (editor && editor.document.uri.scheme !== 'output') this.editor = editor;
  }

  context(): FileContext | undefined {
    const editor = this.editor;
    if (!editor || editor.document.uri.scheme === 'output') return undefined;
    const doc = editor.document;
    const rel = vscode.workspace.asRelativePath(doc.uri, false);
    const lang = doc.languageId === 'plaintext' ? '' : doc.languageId;
    const sel = editor.selection;
    let text: string;
    let range: [number, number] | undefined;
    if (!sel.isEmpty) {
      text = doc.getText(sel);
      const endsAtLineStart =
        sel.end.character === 0 && sel.end.line > sel.start.line;
      range = [sel.start.line + 1, sel.end.line + (endsAtLineStart ? 0 : 1)];
    } else if (doc.getText().length <= MAX_FILE_CHARS) {
      text = doc.getText();
    } else {
      const c = sel.active.line;
      const from = Math.max(0, c - AROUND_LINES);
      const to = Math.min(doc.lineCount - 1, c + AROUND_LINES);
      text = doc.getText(
        new vscode.Range(from, 0, to, doc.lineAt(to).text.length),
      );
      range = [from + 1, to + 1];
    }
    const one = range && range[0] === range[1];
    const where = range
      ? one
        ? ` (line ${range[0]})`
        : ` (lines ${range[0]}–${range[1]})`
      : '';
    const label =
      path.basename(doc.fileName) +
      (range ? (one ? `:${range[0]}` : `:${range[0]}–${range[1]}`) : '');
    const fence = text.includes('```') ? '````' : '```';
    return {
      label,
      file: rel,
      line: range ? range[0] : undefined,
      prompt: `\`${rel}\`${where}:\n${fence}${lang}\n${text.replace(/\s+$/, '')}\n${fence}`,
    };
  }

  /** The file of the project at `rel`; never one outside it. */
  private projectUri(rel: unknown): vscode.Uri | undefined {
    const file = projectPath(openFolder(), rel);
    return file ? vscode.Uri.file(file) : undefined;
  }

  async openFile(rel: string, line?: number): Promise<void> {
    const file = this.projectUri(rel);
    if (!file) {
      void vscode.window.showWarningMessage(
        `${rel} is not a file of this project.`,
      );
      return;
    }
    try {
      const doc = await vscode.workspace.openTextDocument(file);
      const shown = await vscode.window.showTextDocument(doc, {
        viewColumn: vscode.ViewColumn.One,
        preview: true,
      });
      if (line) {
        const pos = new vscode.Position(Math.max(0, line - 1), 0);
        shown.selection = new vscode.Selection(pos, pos);
        shown.revealRange(
          new vscode.Range(pos, pos),
          vscode.TextEditorRevealType.InCenter,
        );
      }
    } catch {
      void vscode.window.showWarningMessage(`Cannot open ${rel}`);
    }
  }

  /** VS Code's diff of the change `id`: the file now, and as it would be. */
  async showDiff(id: QuestionId, e: ProposedEdit): Promise<void> {
    const file = this.projectUri(e.path);
    if (!file) return;
    const right = vscode.Uri.from({
      scheme: PROPOSED,
      path: '/' + e.path,
      query: `id=${id}`,
    });
    const left = fs.existsSync(file.fsPath)
      ? file
      : vscode.Uri.from({
          scheme: PROPOSED,
          path: '/empty/' + e.path,
          query: 'id=-1',
        });
    await vscode.commands.executeCommand(
      'vscode.diff',
      left,
      right,
      `${path.basename(e.path)} (proposed change)`,
      {preview: true, viewColumn: vscode.ViewColumn.One},
    );
  }

  closeDiff(id: QuestionId): void {
    for (const group of vscode.window.tabGroups.all) {
      for (const tab of group.tabs) {
        const input = tab.input;
        if (
          input instanceof vscode.TabInputTextDiff &&
          input.modified.scheme === PROPOSED &&
          input.modified.query === `id=${id}`
        ) {
          void vscode.window.tabGroups.close(tab);
        }
      }
    }
  }

  async insert(code: string): Promise<void> {
    const editor = this.editor;
    if (!editor) {
      void vscode.window.showWarningMessage(
        'Open a file to insert the code into.',
      );
      return;
    }
    const shown = await vscode.window.showTextDocument(
      editor.document,
      editor.viewColumn,
    );
    await shown.edit(b => b.replace(shown.selection, code));
  }

  async newFile(code: string, lang: string): Promise<void> {
    const doc = await vscode.workspace.openTextDocument({
      content: code,
      language: lang || undefined,
    });
    await vscode.window.showTextDocument(doc, {
      viewColumn: vscode.ViewColumn.One,
    });
  }

  async copy(text: string): Promise<void> {
    await vscode.env.clipboard.writeText(text);
  }

  openLink(url: string): void {
    void vscode.env.openExternal(vscode.Uri.parse(url));
  }
}

/** The id of the change a proposed document shows. */
export function proposedId(uri: vscode.Uri): number {
  return Number(new URLSearchParams(uri.query).get('id'));
}
