import assert from 'node:assert/strict';
import {test} from 'node:test';
import {compact, titleOf, transcript, validId} from '../src/index.ts';
import type {Session} from '../src/index.ts';

void test('ids, titles, compact events, the transcript', () => {
  assert.equal(validId('0f8a1c2e-aaaa'), true);
  assert.equal(validId('../etc/passwd'), false);
  assert.equal(titleOf('  hello\n  world '), 'hello world');
  assert.equal(titleOf(''), 'Images');
  assert.equal(titleOf('x'.repeat(80)).length, 60);
  assert.deepEqual(
    compact([
      {type: 'piece', text: 'a'},
      {type: 'piece', text: 'b'},
      {type: 'thinking', text: 'c'},
      {type: 'piece', text: 'd'},
    ]),
    [
      {type: 'piece', text: 'ab'},
      {type: 'thinking', text: 'c'},
      {type: 'piece', text: 'd'},
    ],
  );
  const s: Session = {
    id: 'abcdefgh',
    title: '',
    created: '',
    updated: '',
    model: '',
    turns: [
      {text: 'first', images: [], events: [{type: 'piece', text: 'one'}]},
      {text: '', images: [], events: []},
    ],
  };
  assert.equal(
    transcript(s, 1000),
    'User: first\nAssistant: one\n\nUser: (images)\nAssistant: (no answer)',
  );
  assert.equal(transcript(s, 40), 'User: (images)\nAssistant: (no answer)');
});
