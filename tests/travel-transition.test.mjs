import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moveToSpawn } from '../src/game/core/travelTransition.ts';

function world(driving) {
  const log = [];
  const state = { driving, position: 'road' };
  return {
    log,
    state,
    character: {
      teleport: (p) => { log.push('teleport'); state.position = p; },
      setDriving: (d) => { log.push(`setDriving:${d}`); },
    },
    vehicle: { exit: () => { log.push('exit'); state.driving = false; } },
    // mirrors the frame loop: a driven car drags the character back
    frame: () => { if (state.driving) state.position = 'road'; },
  };
}

for (const driving of [true, false]) {
  test(`island travel while ${driving ? 'driving' : 'walking'} stays at the spawn`, () => {
    const w = world(driving);
    moveToSpawn(w.character, w.vehicle, 'spawn');
    w.frame();
    assert.equal(w.state.position, 'spawn');
    assert.deepEqual(w.log, ['exit', 'setDriving:false', 'teleport']);
  });
}
