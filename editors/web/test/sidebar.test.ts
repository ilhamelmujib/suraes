// The sidebar's groups by day (src/sidebar.ts), without a DOM.

import assert from 'node:assert/strict';
import {test} from 'node:test';
import type {SessionSummary} from '../../chat-core/src/index.ts';
import {groupByDay} from '../src/sidebar.ts';

const row = (id: string, updated: string): SessionSummary => ({
  id,
  title: id,
  model: '',
  updated,
  turns: 1,
});

void test('conversations by day: today, yesterday, the week, older; order kept', () => {
  const now = new Date(2026, 11, 17, 15, 0);
  const at = (d: number, h = 9) => new Date(2026, 11, d, h).toISOString();
  const groups = groupByDay(
    [
      row('a', at(17, 14)),
      row('b', at(17, 0)),
      row('c', at(16, 23)),
      row('d', at(12)),
      row('e', at(1)),
      row('f', 'not a date'),
    ],
    now,
  );
  assert.deepEqual(
    groups.map(g => [g.label, g.rows.map(r => r.id)]),
    [
      ['Today', ['a', 'b']],
      ['Yesterday', ['c']],
      ['Previous 7 days', ['d']],
      ['Older', ['e', 'f']],
    ],
  );
  assert.deepEqual(groupByDay([], now), []);
});
