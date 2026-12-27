import assert from 'node:assert/strict';
import { test } from 'node:test';

const { contextAction } = await import('../src/game/core/contextAction.ts');
const none = { npc: false, ferry: false, marker: false, collect: false, terminal: false, passerby: false };

test('a passer-by never takes E from anything else in reach', () => {
  for (const action of ['npc', 'ferry', 'marker', 'collect', 'terminal']) {
    assert.equal(contextAction({ ...none, passerby: true, [action]: true }), action);
  }
  assert.equal(contextAction({ ...none, passerby: true }), 'passerby');
  assert.equal(contextAction(none), null);
});
