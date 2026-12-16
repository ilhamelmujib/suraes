// <sx-question>: a question of the agent: a change to a file (with its diff, Accept or
// Reject, and a reason) or another permission (a command, with the agent's options).
// Keys 1–9 answer the last open one (see sx-chat).

import {diffRows} from '../../chat-core/src/index.ts';
import type {
  AnswerState,
  EditPart,
  PermissionPart,
} from '../../chat-core/src/index.ts';
import {choice, el, fileLink} from './dom.ts';
import type {ChatEnv} from './env.ts';

const WORDS: Record<AnswerState | 'unanswered', string> = {
  accepted: 'Accepted: written to the file.',
  rejected: 'Rejected.',
  allowed: 'Allowed.',
  denied: 'Denied.',
  unanswered: 'Not answered.',
};

const OPTION_NAMES: Record<string, string> = {
  allow_once: 'Yes',
  allow_session: 'Yes, for this conversation',
  allow_always: 'Yes, always',
  deny: 'No',
  deny_always: 'No, never',
};

export class SxQuestion extends HTMLElement {
  private readonly card = el('div', 'edit-card pending');
  private readonly actions = el('div', 'edit-actions choices');

  /** Builds the card of `p`. `earlier`: of a conversation drawn again, whose question
   *  ids are not the agent's any more. */
  init(p: EditPart | PermissionPart, env: ChatEnv, earlier: boolean): this {
    const id = p.event.id;
    this.card.dataset['id'] = earlier ? `earlier-${id}` : String(id);
    if (p.kind === 'edit') this.edit(p, env);
    else this.permission(p, env);
    this.append(this.card);
    this.update(p);
    return this;
  }

  private edit(p: EditPart, env: ChatEnv): void {
    const e = p.event;
    const created = e.whole && !e.old;
    const head = el('div', 'edit-head');
    const title = el('span', 'edit-path');
    title.textContent = (created ? 'New file ' : '') + e.path;
    fileLink(title, env.channel, e.path);
    const diff = el('button', 'link-button');
    diff.type = 'button';
    diff.textContent = 'Open diff';
    diff.addEventListener('click', () =>
      env.channel.post({
        type: 'showDiff',
        id: this.card.dataset['id'] ?? '',
        path: e.path,
      }),
    );
    head.append(title, diff);
    const rows = el('div', 'diff');
    for (const r of diffRows(e.old, e.new)) {
      const d = el('div', r.kind);
      d.textContent = r.text;
      rows.append(d);
    }
    const reason = el('input', 'edit-reason');
    reason.placeholder = 'Tell it what to do instead (optional)';
    this.actions.append(
      choice(1, 'Yes', true, () =>
        env.channel.post({type: 'approve', id: e.id}),
      ),
      choice(2, 'No', false, () =>
        env.channel.post({
          type: 'reject',
          id: e.id,
          reason: reason.value.trim(),
        }),
      ),
      reason,
    );
    this.card.append(
      head,
      rows,
      el('div', 'ask', `Make this ${created ? 'new file' : 'edit'}?`),
      this.actions,
    );
  }

  private permission(p: PermissionPart, env: ChatEnv): void {
    const e = p.event;
    this.card.classList.add('permission');
    const head = el('div', 'edit-head');
    const title = el('span', 'edit-path');
    title.textContent = e.title;
    head.append(title);
    this.card.append(head, el('div', 'ask', 'Allow this?'));
    if (e.text) {
      const pre = el('pre', 'step-result');
      pre.textContent = e.text;
      this.card.append(pre);
    }
    e.options.forEach((o, i) => {
      const allow = o.kind.startsWith('allow');
      this.actions.append(
        choice(i + 1, OPTION_NAMES[o.id] || o.name, allow, () =>
          env.channel.post({type: 'permit', id: e.id, option: o.id, allow}),
        ),
      );
    });
    this.card.append(this.actions);
  }

  /** Shows the answer, once given (or that none will come). */
  update(p: EditPart | PermissionPart): void {
    const answer = p.answer;
    if (!answer) return;
    this.card.classList.remove('pending');
    if (answer !== 'unanswered') {
      this.card.classList.add(
        answer === 'allowed'
          ? 'accepted'
          : answer === 'denied'
            ? 'rejected'
            : answer,
      );
    }
    this.actions.textContent = WORDS[answer];
  }
}
