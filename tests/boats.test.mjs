import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

registerHooks({
  resolve: (spec, context, next) => {
    try { return next(spec, context); } catch (error) {
      if (spec.startsWith('.')) return next(`${spec}.ts`, context);
      throw error;
    }
  },
});
const { atRest, CRAFT, move, sail } = await import('../src/game/transport/boats/handling.ts');
const { Boats } = await import('../src/game/transport/boats/Boats.ts');
const { Waters } = await import('../src/game/transport/boats/Waters.ts');
const { BERTHS } = await import('../src/data/moorings.ts');
const { overlap } = await import('../src/game/vehicles/footprint.ts');
const { FERRY_PATH } = await import('../src/game/transport/TransportManager.ts');
const { isOnLand } = await import('../src/game/world/land.ts');
const { SEA_LEVEL, Sea, swellAt, WAVES } = await import('../src/game/world/look/Sea.ts');

const DT = 1 / 60;
const helm = (throttle = 0, steer = 0, stop = false) => ({ throttle, steer, stop });
const open = () => 0;
/** Sails for `seconds` in open water, calling `see` after each step. */
function run(spec, hull, seconds, at, see) {
  for (let t = DT; t <= seconds + 1e-9; t += DT) {
    sail(hull, spec, at, DT);
    move(hull, spec, DT, open);
    see?.(t);
  }
  return hull;
}
const secondsTo = (spec, part) => {
  let found = null;
  const hull = atRest(0, 0, 0);
  run(spec, hull, 90, helm(1), (t) => { if (found === null && hull.ahead >= spec.top * part) found = t; });
  return found;
};
const away = { x: 1e4, z: 1e4, yaw: 0, halfWidth: 3, halfLength: 9 };
const flat = () => SEA_LEVEL;
const stands = (x, z) => isOnLand(x, z, 0.4);
/** A set of boats with the player at the helm of one, and a way to sail it. */
function aboard(id, where) {
  const boats = new Boats(flat);
  const craft = boats.crafts.find((c) => c.berth.id === id);
  if (where) Object.assign(craft.hull, atRest(...where));
  boats.board(craft, { x: 1, y: 0.16, z: 2 });
  let time = 0;
  const go = (seconds, at, ferry = away, see) => { for (let t = 0; t < seconds; t += DT) { boats.update(DT, time += DT, at, ferry, 1); see?.(); } };
  return { boats, craft, hull: craft.hull, go };
}

test('both craft reach their top speed, ahead and astern, and the ship takes far longer', () => {
  for (const spec of Object.values(CRAFT)) {
    assert.ok(Math.abs(run(spec, atRest(0, 0, 0), 120, helm(1)).ahead - spec.top) < 0.1, `${spec.name} ahead`);
    assert.ok(Math.abs(run(spec, atRest(0, 0, 0), 120, helm(-1)).ahead + spec.astern) < 0.35, `${spec.name} astern`);
  }
  const [boat, ship] = [secondsTo(CRAFT.motorboat, 0.9), secondsTo(CRAFT.ship, 0.9)];
  assert.ok(boat < 9 && ship > boat * 1.8, `${boat} s and ${ship} s`);
});

test('drag brings them to rest, and the stop control much sooner', () => {
  for (const spec of Object.values(CRAFT)) {
    const way = (stop) => {
      const hull = run(spec, atRest(0, 0, 0), 60, helm(1));
      const from = hull.z;
      run(spec, hull, 25, helm(0, 0, stop));
      return { far: hull.z - from, left: Math.abs(hull.ahead) };
    };
    const [coast, stopped] = [way(false), way(true)];
    assert.ok(stopped.left < 0.05 && stopped.far < coast.far * 0.8, `${spec.name}: ${stopped.far} m, ${coast.far} m`);
    assert.ok(coast.left < spec.top * 0.35, `${spec.name} still makes ${coast.left}`);
  }
});

test('turning needs way on, goes the way the wheel is put, and is reversed astern', () => {
  for (const spec of Object.values(CRAFT)) {
    const still = run(spec, atRest(0, 0, 0), 5, helm(0, 1));
    assert.ok(Math.abs(still.yaw) < 1e-9, 'no turning at rest with the engine idle');
    const turn = (throttle, steer) => run(spec, run(spec, atRest(0, 0, 0), 15, helm(throttle)), 4, helm(throttle, steer)).yaw;
    // Right is towards -x for a hull that points along +z.
    assert.ok(turn(1, 1) < -0.3 && turn(1, -1) > 0.3 && turn(-1, 1) > 0.02, spec.name);
    const slow = run(spec, run(spec, atRest(0, 0, 0), 30, helm(0.15)), 4, helm(0.15, -1)).yaw;
    assert.ok(slow < turn(1, -1) * 0.9, `${spec.name} turns slower when slow: ${slow}`);
  }
});

test('the berths are clear water beside a pier, and the ferry passes them all', () => {
  const waters = new Waters();
  for (const berth of BERTHS) {
    const { boats, craft, hull, go } = aboard(berth.id);
    const { spec } = craft;
    for (const [l, a] of craft.edge) assert.ok(!waters.blocks(hull.x + a * Math.sin(hull.yaw) + l * Math.cos(hull.yaw), hull.z + a * Math.cos(hull.yaw) - l * Math.sin(hull.yaw), spec.height), berth.id);
    go(1, helm());
    const spot = boats.leave(stands);
    assert.ok(typeof spot === 'object' && stands(spot.x, spot.z), `${berth.id} can be left at its berth`);
    assert.ok(boats.near({ ...spot, y: 0.16 }) === craft, `${berth.id} can be boarded again from there`);
    for (let i = 1; i < FERRY_PATH.length; i++) for (let t = 0; t <= 1; t += 0.02) {
      const [[ax, az], [bx, bz]] = [FERRY_PATH[i - 1], FERRY_PATH[i]];
      const [dx, dz] = [Math.abs(ax + (bx - ax) * t - hull.x), Math.abs(az + (bz - az) * t - hull.z)];
      const [halfX, halfZ] = Math.abs(Math.sin(hull.yaw)) > 0.5 ? [spec.halfLength, spec.halfWidth] : [spec.halfWidth, spec.halfLength];
      assert.ok(dx > halfX + 3.8 || dz > halfZ + 3.8, `the ferry clears ${berth.id}`);
    }
  }
});

test('every craft can leave its berth for open water', () => {
  for (const berth of BERTHS) {
    let best = 0;
    for (const throttle of [1, -1]) for (const steer of [-1, 0, 1]) {
      const { hull, go } = aboard(berth.id);
      go(4, helm(throttle, steer));
      go(26, helm(1, 0));
      best = Math.max(best, Math.hypot(hull.x - berth.x, hull.z - berth.z));
    }
    assert.ok(best > 60, `${berth.id} got ${best} m away`);
  }
});

test('nothing solid is ever entered, however it is driven', () => {
  const waters = new Waters();
  let seed = 7;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const starts = [['harbour-boat'], ['harbour-ship'], ['marina-boat'], ['marina-ship'], ['harbour-boat', [245, -10, Math.PI]], ['harbour-ship', [262, 0, 0]], ['harbour-boat', [240, -90, 1]], ['marina-boat', [-300, -140, 3]]];
  for (const [id, where] of starts) {
    const { craft, hull, go } = aboard(id, where);
    for (let leg = 0; leg < 14; leg++) {
      go(3, helm(next() < 0.75 ? 1 : -1, Math.round(next() * 2 - 1)), away, () => {
        for (const [l, a] of craft.edge) {
          const [x, z] = [hull.x + a * Math.sin(hull.yaw) + l * Math.cos(hull.yaw), hull.z + a * Math.cos(hull.yaw) - l * Math.sin(hull.yaw)];
          if (waters.blocks(x, z, craft.spec.height)) assert.fail(`${id} is in something at ${x.toFixed(1)}, ${z.toFixed(1)}`);
        }
      });
    }
  }
});

test('land, piers, bridges, the causeway and moored boats stop a hull; the ferry lane is open', () => {
  const waters = new Waters();
  const blocked = (x, z, height = 2.3) => waters.blocks(x, z, height);
  for (const [x, z, what] of [[0, 0, 'town'], [87, 0, 'a pier'], [250, -43, 'the road bridge'], [109, 8, 'a moored boat'], [-258, -312, 'a yacht'], [450, -434, 'the container ship'], [-300, -119, 'the causeway'], [368, 103, 'the jetty']]) assert.ok(blocked(x, z), what);
  assert.ok(!blocked(90, 40) && !blocked(-300, -300) && !blocked(0, 120), 'open sea');
  // Under the railway viaduct where it is high, not where it is low; and between the metro's piers.
  const under = Array.from({ length: 30 }, (_, i) => blocked(325, -80 + i, 5.2));
  assert.ok(under.includes(true) && under.filter((b) => !b).length > 20, 'pillars, and room between them');
  assert.ok(blocked(260, -119, 5.2), 'the ramp up to it');
  for (let i = 1; i < FERRY_PATH.length - 1; i++) for (let t = 0; t <= 1; t += 0.02) {
    const [[ax, az], [bx, bz]] = [FERRY_PATH[i - 1], FERRY_PATH[i]];
    // The whole width of the ferry, among the piers of the metro as well.
    const long = Math.hypot(bx - ax, bz - az);
    for (const off of [-3.6, 0, 3.6]) assert.ok(!blocked(ax + (bx - ax) * t + (off * (bz - az)) / long, az + (bz - az) * t - (off * (bx - ax)) / long, 5.2), `ferry lane, leg ${i} at ${t}`);
  }
});

test('the ferry stops a boat, and one it runs into can still get away', () => {
  const ferry = { x: 0, z: 140, yaw: Math.PI / 2, halfWidth: 3.6, halfLength: 9 };
  const { hull, go } = aboard('harbour-boat', [0, 110, 0]);
  go(6, helm(1), ferry);
  assert.ok(hull.z < 133.5, `stopped at ${hull.z}`);
  go(6, helm(-1), { ...ferry, z: ferry.z - 3 });
  assert.ok(hull.z < 124, `backed off to ${hull.z}`);
});

test('stepping off needs land at hand and little way on; a save at sea goes back to where the trip began', () => {
  const { boats, hull, go } = aboard('harbour-boat', [0, 150, 0]);
  assert.equal(boats.leave(stands), 'at sea');
  assert.deepEqual(boats.safeSpot, { x: 1, y: 0.16, z: 2 });
  go(4, helm(1));
  assert.equal(boats.leave(stands), 'moving');
  // Run gently onto the town beach.
  Object.assign(hull, atRest(-20, 95, Math.PI));
  go(20, helm(0.25));
  go(3, helm());
  const spot = boats.leave(stands);
  assert.ok(typeof spot === 'object' && stands(spot.x, spot.z), `at ${hull.z}: ${spot}`);
  assert.equal(boats.riding, false);
  assert.equal(boats.safeSpot, null);
});

test('boats ride the waves that are drawn, the ship less than the motorboat', () => {
  const sum = WAVES.slice(0, 4).reduce((all, [, , height]) => all + height, 0);
  let most = 0;
  for (let i = 0; i < 4000; i++) most = Math.max(most, Math.abs(swellAt(i * 1.7, i * 0.9, i * 0.31)));
  assert.ok(most > sum * 0.6 && most <= sum + 1e-9, `${most} of ${sum}`);
  const sea = new Sea();
  assert.ok(Math.abs(sea.heightAt(250, 60, 3) - SEA_LEVEL - swellAt(250, 60, 3)) < 1e-9);
  const boats = new Boats((x, z, t) => sea.heightAt(x, z, t));
  const spread = (id) => {
    const craft = boats.crafts.find((c) => c.berth.id === id);
    Object.assign(craft.hull, atRest(250, 60, 0.4));
    let [low, high] = [Infinity, -Infinity];
    for (let t = 0; t < 60; t += DT) {
      boats.update(DT, t, helm(), away, 1);
      if (t > 5) [low, high] = [Math.min(low, craft.y), Math.max(high, craft.y)];
    }
    return high - low;
  };
  const [boat, ship] = [spread('harbour-boat'), spread('harbour-ship')];
  assert.ok(boat > 0.12 && ship > 0.02 && ship < boat * 0.85, `${boat} and ${ship}`);
});

test('the ship at the marina can go straight ahead from its berth', () => {
  const { hull, go } = aboard('marina-ship');
  go(30, helm(1));
  assert.ok(Math.abs(hull.z + 350) > 100, `${hull.z}`);
});

/** The ferry's hull at either end of its route, as the engine hands it to the boats. */
const ferryAt = ([x, z], [nx, nz]) => ({ x, z, yaw: Math.atan2(nx - x, nz - z), halfWidth: 3.6, halfLength: 9 });
const FERRY_BERTHS = [['harbour', ferryAt(FERRY_PATH[0], FERRY_PATH[1])], ['island jetty', ferryAt(FERRY_PATH.at(-1), FERRY_PATH.at(-2))]];
/** A boat left at a spot with nobody aboard, and one frame with the ferry at a pose. */
function leftWith(id, where, ferry) {
  const boats = new Boats(flat);
  const craft = boats.crafts.find((c) => c.berth.id === id);
  Object.assign(craft.hull, atRest(...where));
  boats.update(DT, DT, helm(), ferry, 1);
  return craft;
}
const home = ({ hull, berth }) => hull.x === berth.x && hull.z === berth.z && hull.yaw === berth.yaw && hull.ahead === 0;

test('a boat left in either ferry berth goes home when the ferry comes, and stays there', () => {
  for (const [name, ferry] of FERRY_BERTHS) for (const berth of BERTHS) {
    const craft = leftWith(berth.id, [ferry.x, ferry.z, ferry.yaw], ferry);
    assert.ok(home(craft), `${berth.id} left at the ${name}`);
  }
  // Every home berth is clear of both of the ferry's, so nothing is sent back and forth.
  for (const [name, ferry] of FERRY_BERTHS) for (const berth of BERTHS) {
    const craft = leftWith(berth.id, [berth.x, berth.z, berth.yaw], ferry);
    assert.ok(home(craft), `${berth.id} with the ferry at the ${name}`);
  }
});

test('a boat left clear of the ferry stays put, and the one being driven is never sent home', () => {
  for (const [, ferry] of FERRY_BERTHS) {
    const parked = leftWith('harbour-boat', [ferry.x, ferry.z + 15, ferry.yaw], ferry);
    assert.deepEqual([parked.hull.x, parked.hull.z], [ferry.x, ferry.z + 15]);
    const { hull, go } = aboard('harbour-boat', [ferry.x, ferry.z, ferry.yaw]);
    go(0.1, helm(), ferry);
    assert.ok(Math.hypot(hull.x - ferry.x, hull.z - ferry.z) < 1, 'the driven boat was moved');
  }
});

test('a boat left on the ferry\'s way is gone before the ferry is in it, arriving or departing', () => {
  for (const path of [FERRY_PATH, [...FERRY_PATH].reverse()]) {
    const boats = new Boats(flat);
    const craft = boats.crafts.find((c) => c.berth.id === 'harbour-boat');
    Object.assign(craft.hull, atRest(322, 105, 0));
    for (let i = 1; i < path.length; i++) for (let t = 0; t <= 1; t += 0.02) {
      const [[ax, az], [bx, bz]] = [path[i - 1], path[i]];
      const ferry = ferryAt([ax + (bx - ax) * t, az + (bz - az) * t], [ax + (bx - ax) * (t + 1), az + (bz - az) * (t + 1)]);
      boats.update(DT, t, helm(), ferry, 1);
      assert.ok(overlap(ferry, { ...craft.hull, halfWidth: craft.spec.halfWidth * 0.9, halfLength: craft.spec.halfLength * 0.95 }) <= 0);
    }
    assert.ok(home(craft));
  }
});
