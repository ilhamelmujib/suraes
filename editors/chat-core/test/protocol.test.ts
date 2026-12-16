import assert from 'node:assert/strict';
import {test} from 'node:test';
import {assertNever, isViewMessage, PROTOCOL_VERSION} from '../src/index.ts';

void test('the view messages the host reads', () => {
  assert.equal(isViewMessage({type: 'send', text: 'hi', images: []}), true);
  assert.equal(isViewMessage({type: 'mic'}), true);
  assert.equal(
    isViewMessage({type: 'sent'}),
    false,
    'a host message is not a view message',
  );
  assert.equal(
    isViewMessage({type: 'toString'}),
    false,
    'inherited names are not types',
  );
  assert.equal(isViewMessage({type: '__proto__'}), false);
  assert.equal(isViewMessage({}), false);
  assert.equal(isViewMessage(null), false);
  assert.equal(isViewMessage('send'), false);
});

void test('assertNever names what it did not know', () => {
  assert.throws(
    () => assertNever({type: 'x'} as never, 'message'),
    /unknown message: \{"type":"x"\}/,
  );
});

void test('the protocol has a version', () => {
  assert.equal(PROTOCOL_VERSION, 1);
});
