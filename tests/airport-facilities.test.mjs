import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

registerHooks({
  resolve: (spec, context, next) => {
    try {
      return next(spec, context);
    } catch (error) {
      if (spec.startsWith('.')) return next(`${spec}.ts`, context);
      throw error;
    }
  },
});
const { deckStep, onDecks, DECK, FLOOR } = await import('../src/game/airport/decks.ts');
const { Carriage } = await import('../src/game/airport/carriage.ts');
const { buy } = await import('../src/game/economy/Shops.ts');
const { shopAt, RANGES, WEST_SHOPS, EAST_SHOPS, ITEMS } = await import('../src/data/airportShops.ts');
const { AtcRadio, callsign } = await import('../src/game/transport/AtcRadio.ts');
const { AirportLife, marshal, MARSHALLED, papiWhites, PAPIS } = await import('../src/game/transport/AirportLife.ts');
const { QuickRide, CAB_FARE } = await import('../src/game/transport/QuickRide.ts');
const { PARK_HILL, BEACH_DUNES, terrainHeight, isAboveGround } = await import('../src/game/world/terrain.ts');
const plan = await import('../src/data/airportPlan.ts');

/** Walks by `dx`, `dz` a second until off the decks or `seconds` have passed. */
function walk(from, dx, dz, seconds) {
  let p = from;
  for (let t = 0; t < seconds; t += 0.05) {
    const next = deckStep(p, dx * 0.05, dz * 0.05, 0.05);
    if (!next) return { ...p, left: true };
    p = next;
  }
  return p;
}

const lanes = plan.escalatorLanes();

test('every up escalator carries someone to the floor above, and the down one brings them back', () => {
  for (let i = 0; i < lanes.length; i += 2) {
    const [up, down] = [lanes[i], lanes[i + 1]];
    const foot = { x: up.x0 - 0.5, y: FLOOR, z: up.z };
    assert.ok(onDecks(foot), 'the comb plate takes a walker on');
    // A couple of steps on to it, then stand still.
    const on = walk(foot, 1, 0, 0.9);
    const top = walk(on, 0, 0, 30);
    assert.equal(top.y, DECK);
    const back = walk({ x: down.x1 - 0.1, y: DECK - 0.05, z: down.z }, 0, 0, 30);
    assert.ok(Math.abs(back.y - FLOOR) < 0.2 && back.x < down.x0 + 0.1, `ended at ${back.x}, ${back.y}`);
    assert.ok(walk(back, -2, 0, 3).left, 'and they walk off at the bottom');
  }
});

test('the upper floors are reached from the escalator tops and cannot be walked off', () => {
  const [mezz, gallery] = [lanes[0], lanes[2]];
  const offMezz = walk({ x: mezz.x1 + 0.7, y: DECK, z: mezz.z }, 0, 3, 1.6);
  assert.ok(offMezz.z > plan.mezzanineEdge(offMezz.x) + 1 && offMezz.y === DECK);
  const offGallery = walk({ x: gallery.x1 + 0.7, y: DECK, z: gallery.z }, 0, -3, 2);
  assert.ok(offGallery.z < plan.galleryEdge(offGallery.x) - 1 && offGallery.y === DECK);
  for (const [dx, dz] of [[6, 0], [-6, 0], [0, 6], [0, -6]]) {
    const end = walk(offMezz, dx, dz, 60);
    assert.ok(!end.left && end.y === DECK);
    assert.ok(end.x > plan.TERMINAL.minX && end.x < plan.TERMINAL.maxX && end.z < plan.MEZZANINE_BACK);
  }
});

test('the rooms upstairs are walked up to, not through', () => {
  for (const x of [-80, 135]) {
    const end = walk({ x, y: DECK, z: -620 }, 0, 3, 5);
    assert.ok(end.z < -617.6 && shopAt(end), `${end.z}`);
  }
  // Along the back of the mezzanine, a room's side wall stops the walker.
  assert.ok(walk({ x: 75, y: DECK, z: -615 }, 3, 0, 8).x < 84);
});

test('the footbridge leads from the mezzanine to the departures deck, short of the traffic', () => {
  const x = (plan.FOOTBRIDGE.minX + plan.FOOTBRIDGE.maxX) / 2;
  const end = walk({ x, y: DECK, z: -618 }, 0, 3, 20);
  assert.equal(end.y, DECK);
  assert.ok(end.z > plan.KERB_DECK.minZ && end.z <= plan.KERB_DECK.footway);
  const along = walk(end, 3, 0, 30);
  assert.ok(along.x > plan.KERB_DECK.maxX - 1 && along.y === DECK);
});

test('nothing on the ground floor counts as upstairs', () => {
  for (const [x, z] of [[30, -640], [8, -600], [54, -658], [72, -619]]) assert.ok(!onDecks({ x, y: FLOOR, z }), `${x}, ${z}`);
  // A jump under the mezzanine does not put anyone on it.
  assert.ok(!onDecks({ x: -60, y: 1.4, z: -616 }));
});

test('a carriage comes when called and then carries its passenger across once', () => {
  const lift = new Carriage([{ x: 0, y: 0, z: 0 }, { x: 0, y: 5, z: 0 }], 2);
  assert.equal(lift.press(1), 'called');
  assert.equal(lift.press(0), 'busy');
  for (let i = 0; i < 100; i++) assert.equal(lift.update(0.05), null);
  assert.equal(lift.position.y, 5);
  assert.equal(lift.press(1), 'boarded');
  const arrived = [];
  for (let i = 0; i < 100; i++) arrived.push(lift.update(0.05));
  assert.deepEqual(arrived.filter((a) => a !== null), [0]);
  assert.ok(!lift.riding && lift.position.y === 0);
});

const till = (currency, ok = true) => {
  const data = { currency, reputation: 1 };
  return { data, commit: (patch) => ok && Boolean(Object.assign(data, patch)) };
};
const bus = { emit: () => {} };

test('every shop front sells something, on both floors', () => {
  for (const name of [...WEST_SHOPS, ...EAST_SHOPS, 'FOOD HALL', 'SKY LOUNGE']) assert.ok(RANGES[name]?.length, name);
  for (const shop of plan.SHOPS) {
    for (let x = shop.minX + 1; x < shop.maxX; x += 4) assert.ok(shopAt({ x, y: FLOOR, z: shop.minZ - 0.8 })?.items.length);
  }
  assert.equal(shopAt({ x: -80, y: DECK, z: -618.5 })?.name, 'FOOD HALL');
  assert.equal(shopAt({ x: -80, y: FLOOR, z: -640 }), null);
});

test('a purchase takes the coins and keeps the goods, or does neither', () => {
  const save = till(20);
  assert.ok(buy(save, bus, 'coffee'));
  assert.ok(buy(save, bus, 'coffee'));
  assert.deepEqual([save.data.currency, save.data.shopping], [8, { coffee: 2 }]);
  assert.ok(!buy(save, bus, 'watch') && !buy(save, bus, 'nothing'));
  assert.equal(save.data.currency, 8);
  const broken = till(500, false);
  assert.ok(!buy(broken, bus, 'watch'));
  assert.deepEqual([broken.data.currency, broken.data.shopping], [500, undefined]);
  assert.ok(ITEMS.size > 20);
});

test('the tower speaks when an aircraft changes state, one call at a time', () => {
  assert.equal(callsign('KA 204'), 'Kairo two zero four');
  const radio = new AtcRadio();
  const at = (phase) => [{ id: 'a', name: 'Kairo one', phase }];
  assert.equal(radio.update(1, at('gate')), null);
  assert.match(radio.update(1, at('pushback')), /request push/);
  assert.equal(radio.update(1, at('pushback')), null);
  assert.match(radio.update(5, at('pushback')), /approved/);
  radio.on = false;
  assert.equal(radio.update(5, at('takeoff')), null);
});

test('the approach-slope lights show two white and two red on a three-degree path', () => {
  for (const papi of PAPIS) {
    const at = (degrees) => ({ x: papi.x + papi.from * 500, y: 500 * Math.tan((degrees * Math.PI) / 180), z: papi.z });
    assert.equal(papiWhites(papi, at(3)), 2);
    assert.equal(papiWhites(papi, at(1)), 0);
    assert.equal(papiWhites(papi, at(6)), 4);
  }
});

test('a marshaller waves an aircraft in, crosses wands as it stops, then leaves', () => {
  const stand = plan.STANDS[0];
  assert.equal(marshal(stand, { x: stand + 40, z: -792, atGate: null }, 0), 'away');
  assert.equal(marshal(stand, { x: stand, z: -720, atGate: null }, 0), 'wave');
  assert.equal(marshal(stand, { x: stand, z: plan.STAND_Z, atGate: 'A' }, 1), 'stop');
  assert.equal(marshal(stand, { x: stand, z: plan.STAND_Z, atGate: 'A' }, 30), 'away');
});

test('every gate and remote stand has a marshaller of its own, clear of the nose', () => {
  assert.deepEqual(MARSHALLED.map((m) => m.x), [...plan.STANDS.slice(0, 3), 155, -94, 95, 282, 322]);
  const life = new AirportLife();
  const eye = { x: 0, y: 5, z: -640 };
  const away = MARSHALLED.map(() => null);
  const shown = (arrivals, dt = 0.1) => {
    life.update(dt, eye, true, arrivals);
    return MARSHALLED.map((m) => life.group.children.some((o) => o.visible && o.position.x === m.x + m.side && o.position.z === m.post));
  };
  MARSHALLED.forEach((m, i) => {
    assert.ok(m.post > m.z + 13 && m.post < plan.TERMINAL.minZ, `${m.x}: stands at ${m.post}`);
    for (const v of plan.PARKED_VEHICLES) assert.ok(Math.abs(v.x - m.x - m.side) > v.half[0] + 0.3 || Math.abs(v.z - m.post) > v.half[1] + 0.3, `${m.x}: stands in the ${v.kind} unit`);
    const only = MARSHALLED.map((_, k) => k === i);
    const arrivals = (atGate) => away.map((_, k) => (k === i ? { x: m.x, z: m.z - (atGate ? 0 : 30), atGate } : null));
    assert.deepEqual(shown(arrivals(null)), only);
    assert.deepEqual(shown(arrivals('here')), only);
    assert.ok(!shown(arrivals('here'), 30).includes(true), 'it leaves once the aircraft is parked');
    shown(away);
  });
});

test('a kiosk gives a boarding pass without a bag, and the desk still takes one', async () => {
  const { Airfield, airSpotAt } = await import('../src/game/transport/Airfield.ts');
  const { buildDistricts } = await import('../src/game/world/Districts.ts');
  const { Group } = await import('three');
  const { solids } = buildDistricts(new Group());
  for (const x of plan.KIOSKS.xs) {
    const before = { x, z: plan.KIOSKS.z + 1 };
    assert.equal(airSpotAt(before), 'kiosk');
    const inside = solids.find((s) => before.x > s.minX - 0.35 && before.x < s.maxX + 0.35 && before.z > s.minZ - 0.35 && before.z < s.maxZ + 0.35);
    assert.equal(inside, undefined, `${inside?.name} is where the traveller stands`);
  }
  assert.equal(airSpotAt(plan.CHECK_IN), 'check-in');
  const airfield = new Airfield(true);
  const there = () => { airfield.depart('contributor_island'); airfield.moor('contributor_island'); };
  const back = () => { airfield.depart('main_city'); airfield.moor('main_city'); };
  assert.match(airfield.checkIn('kiosk'), /printed/);
  assert.match(airfield.checkIn('kiosk'), /already/);
  there();
  assert.equal(airfield.checkedIn, false, 'a pass is for one flight');
  back();
  assert.equal(airfield.bagWaiting, false);
  airfield.checkIn('kiosk');
  assert.match(airfield.checkIn('desk'), /bag dropped/);
  there();
  back();
  assert.equal(airfield.bagWaiting, true);
});

test('what was bought survives a reload, and a tampered save cannot invent goods', async () => {
  const store = new Map([['kairo_save_v1', JSON.stringify({ version: 6, shopping: { coffee: 3, watch: 1e9, gold: 5, bun: -1 } })]]);
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  const { SaveManager } = await import('../src/game/save/SaveManager.ts');
  assert.deepEqual(new SaveManager().data.shopping, { coffee: 3, watch: 99 });
  store.set('kairo_save_v1', JSON.stringify({ version: 6 }));
  assert.equal(new SaveManager().data.shopping, undefined);
});

test('standing on a hill is being on the ground, and upstairs is not', () => {
  for (const { x, z } of [PARK_HILL, ...BEACH_DUNES]) {
    assert.ok(!isAboveGround({ x, y: FLOOR + terrainHeight(x, z), z }), `${x}, ${z}`);
  }
  assert.ok(terrainHeight(PARK_HILL.x, PARK_HILL.z) > 1.5, 'the hill is higher than the limit on flat ground');
  assert.ok(isAboveGround({ x: 30, y: DECK, z: -619 }));
  assert.ok(!isAboveGround({ x: 30, y: FLOOR, z: -619 }));
});

test('a cab is paid for once however often the key is pressed, and can be taken again', () => {
  const waiting = [];
  const ride = new QuickRide((then) => waiting.push(then));
  const save = till(60);
  let arrivals = 0;
  const press = () => ride.cab(save, bus, () => arrivals++);
  assert.deepEqual([press(), press(), press()], [true, false, false]);
  assert.ok(!ride.go(() => arrivals++), 'nor does the shuttle leave meanwhile');
  assert.equal(save.data.currency, 60 - CAB_FARE);
  assert.equal(waiting.length, 1);
  waiting.pop()();
  assert.equal(arrivals, 1);
  assert.ok(press());
  waiting.pop()();
  assert.ok(!press(), 'ten coins do not buy a cab');
  assert.deepEqual([save.data.currency, arrivals, ride.due], [10, 2, false]);
  const broken = till(100, false);
  assert.ok(!ride.cab(broken, bus, () => arrivals++));
  assert.deepEqual([broken.data.currency, waiting.length, ride.due], [100, 0, false]);
});
