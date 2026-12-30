import assert from 'node:assert/strict';
import { test } from 'node:test';

const { DoorSystem, door, DOOR_PRESETS } = await import('../src/game/doors/DoorSystem.ts');

const actor = (z, over = {}) => ({ id: 'p', x: 0, y: 0, z, radius: 0.35, ...over });
const staff = (z, over = {}) => actor(z, { credentials: ['staff'], ...over });
const make = (kind, over = {}) => {
  const doors = new DoorSystem([door(kind, { id: 'd', x: 0, z: 0, ...over })]);
  const events = [];
  doors.on((e) => events.push(e.type));
  return { doors, events };
};
const run = (doors, seconds, actors = []) => {
  for (let t = 0; t < seconds; t += 1 / 60) doors.update(1 / 60, actors);
};

test('an automatic door opens for anyone near, holds, and closes behind them', () => {
  const { doors, events } = make('automatic');
  run(doors, 1, [actor(10)]);
  assert.equal(doors.state('d'), 'closed');
  run(doors, 0.3, [actor(2)]);
  assert.equal(doors.state('d'), 'opening');
  run(doors, 1, [actor(2)]);
  assert.equal(doors.state('d'), 'open');
  run(doors, 1.5);
  assert.equal(doors.state('d'), 'open');
  run(doors, 2);
  assert.equal(doors.state('d'), 'closed');
  assert.deepEqual(events, ['opening', 'open', 'closing', 'closed']);
});

test('restricted and boarding doors open only for what they ask for', () => {
  const { doors, events } = make('restricted');
  assert.deepEqual(doors.request('d', actor(-1)), { ok: false, reason: 'denied' });
  assert.equal(doors.state('d'), 'closed');
  assert.deepEqual(doors.request('d', staff(-1)), { ok: true });
  assert.ok(events.includes('denied'));

  const gate = make('boarding');
  run(gate.doors, 2, [actor(1)]);
  assert.equal(gate.doors.state('d'), 'closed');
  assert.deepEqual(gate.events, ['denied'], 'turned away once, not every frame');
  run(gate.doors, 2, [actor(1, { credentials: ['boarding-pass'] })]);
  assert.equal(gate.doors.state('d'), 'open');
});

test('a manual door ignores people who only come near it', () => {
  const { doors } = make('restricted');
  run(doors, 2, [staff(-0.6)]);
  assert.equal(doors.state('d'), 'closed');
});

test('the access policy can be replaced', () => {
  const doors = new DoorSystem([door('automatic', { id: 'd', x: 0, z: 0 })], () => false);
  run(doors, 2, [actor(1)]);
  assert.equal(doors.state('d'), 'closed');
});

test('a locked door refuses, and locking an open one shuts it first', () => {
  const { doors, events } = make('automatic');
  assert.equal(doors.lock('d'), true);
  assert.equal(doors.state('d'), 'locked');
  run(doors, 2, [actor(1)]);
  assert.equal(doors.state('d'), 'locked');
  assert.deepEqual(doors.request('d', actor(1)), { ok: false, reason: 'locked' });
  assert.equal(doors.unlock('d'), true);
  run(doors, 2, [actor(1)]);
  doors.lock('d');
  assert.equal(doors.state('d'), 'closing');
  run(doors, 2);
  assert.equal(doors.state('d'), 'locked');
  assert.ok(events.includes('locked') && events.includes('unlocked'));
});

test('transitions that make no sense are refused', () => {
  const { doors } = make('automatic');
  assert.equal(doors.unlock('d'), false);
  doors.lock('d');
  assert.equal(doors.lock('d'), false);
  assert.equal(doors.lock('nowhere'), false);
  assert.equal(doors.state('nowhere'), null);
  assert.deepEqual(doors.request('nowhere', actor(0)), { ok: false, reason: 'unknown' });
  doors.update(-1);
  doors.update(NaN);
  assert.equal(doors.openness('d'), 0);
  const one = door('automatic', { id: 'd', x: 0, z: 0 });
  assert.throws(() => new DoorSystem([one, one]));
  assert.throws(() => new DoorSystem([{ ...one, travel: 0 }]));
});

for (const kind of Object.keys(DOOR_PRESETS)) {
  test(`${kind}: never closes on anyone in the doorway`, () => {
    const { doors, events } = make(kind);
    const caller = staff(-0.8, { credentials: ['staff', 'boarding-pass'] });
    const openUp = () => {
      doors.request('d', caller);
      for (let i = 0; i < 2000 && doors.state('d') !== 'open'; i++) doors.update(1 / 60);
      assert.equal(doors.state('d'), 'open');
    };
    openUp();
    const stuck = actor(0, { id: 'stuck' });
    run(doors, 20, [stuck]);
    assert.equal(doors.state('d'), 'open');
    run(doors, 20);
    assert.equal(doors.state('d'), 'closed');
    openUp();
    events.length = 0;
    // Someone steps in while it is on its way shut.
    for (let i = 0; i < 2000 && doors.state('d') !== 'closing'; i++) doors.update(1 / 60);
    doors.update(1 / 60, [stuck]);
    // A sensor that sees them simply reopens; otherwise the doorway check catches them.
    assert.ok(events.includes('blocked') || events.includes('opening'));
    run(doors, 8, [stuck]);
    assert.equal(doors.state('d'), 'open');
  });
}

test('a hinged leaf stops against somebody instead of swinging through them', () => {
  const { doors, events } = make('restricted');
  doors.request('d', staff(-0.8));
  const inTheSwing = actor(0.7, { id: 'other', x: -0.2 });
  run(doors, 3, [inTheSwing]);
  assert.equal(doors.state('d'), 'blocked');
  assert.ok(doors.openness('d') < 0.9);
  assert.equal(events.filter((e) => e === 'blocked').length, 1);
  run(doors, 1);
  assert.equal(doors.state('d'), 'open');
});

test('an emergency door always lets people out, never in, and raises the alarm', () => {
  const { doors, events } = make('emergency');
  doors.lock('d');
  assert.deepEqual(doors.request('d', actor(0.8)), { ok: false, reason: 'locked' });
  assert.deepEqual(doors.request('d', actor(-0.8)), { ok: true });
  assert.ok(events.includes('alarm'));
  run(doors, 1);
  assert.equal(doors.state('d'), 'open');
  run(doors, 6);
  assert.equal(doors.state('d'), 'locked');
});

test('collision boxes follow the leaves', () => {
  const { doors } = make('automatic');
  const covers = (x, z) => doors.boxes().some((b) => Math.abs(x - b.x) <= b.halfWidth && Math.abs(z - b.z) <= b.halfLength);
  assert.ok(covers(0, 0) && covers(1.4, 0));
  run(doors, 2, [actor(2)]);
  assert.ok(!covers(0, 0) && !covers(1.4, 0));
  assert.ok(covers(2.2, 0), 'the leaves are in the wall');
  assert.deepEqual(doors.leaves('d'), doors.boxes());
});

test('a turned door works in its own axes', () => {
  const { doors } = make('automatic', { yaw: Math.PI / 2, x: 10, z: 5 });
  const [left] = doors.boxes();
  assert.ok(Math.abs(left.x - 10) < 1e-9 && Math.abs(left.z - 5) > 0.5);
  run(doors, 2, [actor(5, { x: 12 })]);
  assert.equal(doors.state('d'), 'open');
});

test('people walk through once the gap fits them, and routes go round doors closed to them', () => {
  const { doors } = make('automatic');
  assert.equal(doors.passable('d', actor(1)), false);
  run(doors, 0.5, [actor(1)]);
  assert.equal(doors.passable('d', actor(1)), true);
  assert.equal(doors.barriers(actor(1)).length, 0);
  const staffOnly = make('restricted');
  assert.equal(staffOnly.doors.barriers(actor(-1)).length, 1);
  assert.equal(staffOnly.doors.barriers(staff(-1)).length, 0);
});

test('a slow frame gives the same result as many quick ones', () => {
  const a = make('automatic').doors;
  const b = make('automatic').doors;
  a.update(0.5, [actor(1)]);
  for (let i = 0; i < 15; i++) b.update(1 / 30, [actor(1)]);
  assert.ok(Math.abs(a.openness('d') - b.openness('d')) < 1e-6);
});

test('doors come back from a save, and damaged saves are passed over', () => {
  const first = make('automatic').doors;
  run(first, 0.45, [actor(1)]);
  const half = first.openness('d');
  const second = make('automatic').doors;
  second.restore(JSON.parse(JSON.stringify(first.serialize())));
  assert.equal(second.openness('d'), half);
  assert.equal(second.state('d'), 'opening');
  first.lock('d');
  run(first, 3);
  second.restore(first.serialize());
  assert.equal(second.state('d'), 'locked');
  for (const bad of [null, 7, 'x', {}, { d: null }, { d: { locked: 'yes', open: 1 } }, { d: { locked: false, open: NaN } }, { gone: { locked: true, open: 0 } }]) second.restore(bad);
  assert.equal(second.state('d'), 'locked');
});

test('someone restored inside a shut door is let out', () => {
  const { doors } = make('restricted');
  run(doors, 2, [actor(0)]);
  assert.ok(doors.openness('d') > 0 || doors.state('d') === 'blocked');
});

test('locking cancels an opening that has not started to move', () => {
  const { doors, events } = make('restricted');
  doors.request('d', staff(-0.8));
  doors.lock('d');
  run(doors, 2);
  assert.equal(doors.state('d'), 'locked');
  assert.equal(doors.openness('d'), 0);
  assert.ok(!events.includes('open'));
});

test('a hinged door locked while blocked at the jamb stays shut once the way clears', () => {
  const { doors } = make('restricted');
  doors.request('d', staff(-0.8));
  run(doors, 1, [actor(0.3, { id: 'other', x: 0.2 })]);
  assert.equal(doors.state('d'), 'blocked');
  assert.equal(doors.openness('d'), 0);
  doors.lock('d');
  run(doors, 3);
  assert.equal(doors.state('d'), 'locked');
  assert.equal(doors.openness('d'), 0);
});

test('a hinged door locked while blocked part way does not go on opening', () => {
  const { doors } = make('restricted');
  const inTheSwing = actor(0.7, { id: 'other', x: -0.2 });
  doors.request('d', staff(-0.8));
  run(doors, 3, [inTheSwing]);
  const stopped = doors.openness('d');
  assert.ok(stopped > 0 && stopped < 1);
  doors.lock('d');
  run(doors, 3, [inTheSwing]);
  assert.equal(doors.state('d'), 'blocked');
  assert.equal(doors.openness('d'), stopped, 'neither opening further nor shutting on them');
  run(doors, 3);
  assert.equal(doors.state('d'), 'locked');
});
