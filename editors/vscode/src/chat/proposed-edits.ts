// The changes an agent proposed, kept for their diffs: the file as it would be.

import fs from 'node:fs';
import type {QuestionId} from '../../../chat-core/src/index.ts';
import {projectPath} from '../services/project.ts';
import type {ProposedEdit} from './ports.ts';

export class ProposedEdits {
  private edits = new Map<QuestionId, ProposedEdit>();

  /** A new agent: the changes of the last one are gone. */
  clear(): void {
    this.edits = new Map();
  }

  set(id: QuestionId, edit: ProposedEdit): void {
    this.edits.set(id, edit);
  }

  /** The change `id` (the view may send a number as text). */
  get(id: QuestionId): ProposedEdit | undefined {
    return this.edits.get(id) ?? this.edits.get(Number(id));
  }

  /** The text of a file as the change `id` would make it. */
  text(id: QuestionId, folder: string | undefined): string {
    const e = this.get(id);
    if (!e) return '';
    if (e.whole) return e.new;
    const file = projectPath(folder, e.path);
    let text: string;
    try {
      if (!file) return e.new;
      text = fs.readFileSync(file, 'utf8');
    } catch {
      return e.new;
    }
    const at = text.indexOf(e.old);
    return at < 0
      ? text
      : text.slice(0, at) + e.new + text.slice(at + e.old.length);
  }
}
