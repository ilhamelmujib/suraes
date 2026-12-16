import assert from 'node:assert/strict';
import {test} from 'node:test';
import {EMPTY_ANSWER, hasText, replay, update} from '../src/index.ts';
import type {Answer, Turn, TurnEvent} from '../src/index.ts';

const fold = (events: TurnEvent[], a: Answer = EMPTY_ANSWER) =>
  events.reduce(update, a);

void test('pieces make one text; a step starts the next text', () => {
  const a = fold([
    {type: 'piece', text: 'Let me '},
    {type: 'piece', text: 'look.'},
    {type: 'tool', name: 'readFile', args: '{"path":"src/a.sur","fromLine":3}'},
    {type: 'result', name: 'readFile', text: 'fun main() {}'},
    {type: 'piece', text: 'Done.'},
  ]);
  assert.deepEqual(a.parts, [
    {kind: 'text', text: 'Let me look.'},
    {
      kind: 'step',
      tool: 'readFile',
      verb: 'Read',
      target: 'src/a.sur:3',
      path: 'src/a.sur',
      line: 3,
      result: {text: 'fun main() {}', preview: 'fun main() {}', failed: false},
    },
    {kind: 'text', text: 'Done.'},
  ]);
  assert.equal(hasText(a), true);
});

void test("Hermes's steps name their file in the project", () => {
  const a = fold([
    {
      type: 'tool',
      name: 'hermes',
      id: 't1',
      verb: 'Read',
      title: 'app.css',
      path: 'src/app.css',
      line: 3,
    },
  ]);
  assert.deepEqual(a.parts[0], {
    kind: 'step',
    tool: 'hermes',
    verb: 'Read',
    target: 'src/app.css:3',
    path: 'src/app.css',
    line: 3,
  });
  const b = fold([
    {type: 'tool', name: 'hermes', id: 't2', verb: 'Run', title: '$ ls'},
  ]);
  assert.deepEqual(b.parts[0], {
    kind: 'step',
    tool: 'hermes',
    verb: 'Run',
    target: '$ ls',
  });
});

void test('a result goes to its step, even after a question', () => {
  const a = fold([
    {type: 'tool', name: 'hermes', id: 't1', verb: 'Edit', title: 'a.txt'},
    {type: 'edit', id: 1, path: 'a.txt', old: 'x', new: 'y'},
    {type: 'editState', id: 1, state: 'accepted'},
    {
      type: 'result',
      name: 'hermes',
      id: 't1',
      text: 'BUILD FAILED',
      failed: false,
    },
  ]);
  const step = a.parts[0];
  assert.equal(step?.kind, 'step');
  assert.equal(
    step?.kind === 'step' && step.result?.failed,
    true,
    'the words of a failure count',
  );
  assert.equal(a.parts[1]?.kind === 'edit' && a.parts[1].answer, 'accepted');
});

void test('a result without an open step changes nothing', () => {
  const a = fold([{type: 'piece', text: 'hi'}]);
  assert.equal(update(a, {type: 'result', name: 'x', text: 'y'}), a);
});

void test('Gradle says whether the build passed', () => {
  const ok = fold([
    {type: 'tool', name: 'gradle', args: '{"tasks":"build"}'},
    {type: 'result', name: 'gradle', text: 'BUILD SUCCESSFUL in 3s'},
  ]);
  assert.equal(ok.parts[0]?.kind === 'step' && ok.parts[0].verb, 'Gradle ✓');
  const bad = fold([
    {type: 'tool', name: 'gradle', args: '{"tasks":"build"}'},
    {type: 'result', name: 'gradle', text: 'BUILD FAILED'},
  ]);
  assert.equal(bad.parts[0]?.kind === 'step' && bad.parts[0].verb, 'Gradle ✗');
});

void test('the end closes questions still open, and takes no more events but answers', () => {
  const a = fold([
    {
      type: 'permission',
      id: 'p1',
      title: '$ rm x',
      text: '',
      options: [{id: 'allow_once', name: 'Allow', kind: 'allow_once'}],
    },
    {type: 'done', seconds: 2, used: 5000, size: 65536, stopped: true},
  ]);
  assert.equal(
    a.parts[0]?.kind === 'permission' && a.parts[0].answer,
    'unanswered',
  );
  assert.deepEqual(a.usage, {used: 5000, size: 65536});
  assert.deepEqual(a.end, {
    kind: 'done',
    event: {type: 'done', seconds: 2, used: 5000, size: 65536, stopped: true},
  });
  assert.equal(update(a, {type: 'piece', text: 'late'}), a);
  const answered = update(a, {type: 'editState', id: 'p1', state: 'denied'});
  assert.equal(
    answered.parts[0]?.kind === 'permission' && answered.parts[0].answer,
    'denied',
  );
});

void test('an error ends the answer', () => {
  const a = fold([
    {type: 'piece', text: 'x'},
    {type: 'error', message: 'boom'},
  ]);
  assert.deepEqual(a.end, {kind: 'error', message: 'boom'});
});

void test('thinking, usage, routed models, and a full context', () => {
  const a = fold([
    {type: 'thinking', text: 'Hmm'},
    {type: 'thinking', text: '…'},
    {type: 'usage', used: 1200, size: 8192},
    {
      type: 'routed',
      models: [{model: 'oc/big-pickle', count: 2}],
      latest: 'oc/big-pickle',
    },
    {type: 'reset', reason: 'full'},
    {type: 'reset'},
  ]);
  assert.equal(a.thinking, 'Hmm…');
  assert.deepEqual(a.usage, {used: 1200, size: 8192});
  assert.deepEqual(a.routed, [{model: 'oc/big-pickle', count: 2}]);
  assert.deepEqual(a.parts, [
    {
      kind: 'notice',
      text: "The conversation filled the model's context: a new one started.",
    },
  ]);
  assert.equal(hasText(a), false);
});

void test('events of the host do not change an answer', () => {
  const a = fold([{type: 'piece', text: 'x'}]);
  assert.equal(update(a, {type: 'model', name: 'm', id: 'i'}), a);
  assert.equal(update(a, {type: 'ready'}), a);
  assert.equal(update(a, {type: 'loading', stage: 'model'}), a);
});

void test('replay: the same answers as live, and an answer cut off by a closed window', () => {
  const events: TurnEvent[] = [
    {type: 'piece', text: 'Hi'},
    {type: 'edit', id: 3, path: 'a', old: '', new: 'b', whole: true},
  ];
  const turns: Turn[] = [
    {
      text: 'one',
      images: [],
      events: [
        ...events,
        {type: 'editState', id: 3, state: 'rejected'},
        {type: 'done', seconds: 1},
      ],
    },
    {text: 'two', images: [], events},
    {text: 'three', images: [], events: []},
  ];
  const [one, two, three] = replay(turns);
  assert.deepEqual(one?.answer, fold(turns[0]!.events));
  assert.equal(
    one?.answer.parts[1]?.kind === 'edit' && one.answer.parts[1].answer,
    'rejected',
  );
  assert.deepEqual(two?.answer.end, {kind: 'interrupted', wrote: true});
  assert.equal(
    two?.answer.parts[1]?.kind === 'edit' && two.answer.parts[1].answer,
    'unanswered',
  );
  assert.deepEqual(three?.answer.end, {kind: 'interrupted', wrote: false});
  assert.equal(three?.turn.text, 'three');
});
