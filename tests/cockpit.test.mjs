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
const plan = await import('../src/data/metroPlan.ts');
const { RailSim } = await import('../src/game/transport/RailSim.ts');
const { CabDrive, NOTCHES } = await import('../src/game/transport/CabDrive.ts');
const { cockpitState, leverNotch } = await import('../src/game/ui/cockpit.ts');
const { stamina, SPRINT_SECONDS } = await import('../src/game/characters/locomotion.ts');
const { parseTouchPrefs, DEFAULT_TOUCH_PREFS } = await import('../src/game/ui/touchInput.ts');

const run = (sim, seconds) => { for (let t = 0; t < seconds; t += 0.05) sim.step(0.05); };
const lamp = (state, id) => state.lamps.find((l) => l.id === id).text;

function atTheDesk() {
  const sim = new RailSim(plan.M1_TRAINS);
  const train = sim.trains[0];
  return { sim, train, cab: new CabDrive(sim, train, true) };
}

test('the desk says what the train is really doing, from doors open to under way', () => {
  const { sim, cab } = atTheDesk();
  let state = cockpitState(cab);
  assert.equal(state.speed, 0);
  assert.equal(lamp(state, 'doors'), 'Doors OPEN');
  assert.match(state.objective, /Close the doors/);
  assert.equal(state.destination, cab.target.name);
  assert.equal(state.distance, `${Math.round(cab.distance)} m`);
  cab.handle(NOTCHES);
  assert.equal(cab.notch, 0, 'it took power with the doors open');
  cab.doors();
  run(sim, 8);
  assert.equal(lamp(cockpitState(cab), 'doors'), 'Doors CLOSED');
  cab.handle(2);
  run(sim, 8);
  state = cockpitState(cab);
  assert.ok(state.speed > 0 && cab.underWay, 'it did not set off');
  assert.equal(state.speed, Math.round(cab.train.speed * 3.6));
});

test('with the main switch off there is no traction, and the handle drops back', () => {
  const { sim, cab } = atTheDesk();
  cab.doors();
  run(sim, 8);
  cab.switchPower();
  assert.equal(lamp(cockpitState(cab), 'power'), 'Power OFF');
  cab.handle(3);
  assert.equal(cab.notch, 0);
  run(sim, 3);
  assert.equal(cab.train.speed, 0);
  cab.switchPower();
  cab.handle(3);
  assert.equal(cab.notch, 3);
});

test('a lever let go of coasts, and the emergency brake overrides it', () => {
  const { sim, cab } = atTheDesk();
  cab.doors();
  run(sim, 8);
  cab.handle(leverNotch(1));
  run(sim, 6);
  cab.handle(leverNotch(0));
  const coasting = cab.train.speed;
  run(sim, 2);
  assert.ok(cab.train.speed <= coasting, 'it went on gathering speed');
  cab.brakeHard();
  cab.handle(NOTCHES);
  assert.equal(cockpitState(cab).notch, -NOTCHES);
  run(sim, 30);
  assert.equal(cab.train.speed, 0);
});

test('lever travel, breath and stored preferences stay in range', () => {
  assert.deepEqual([-1, 0, 0.5, 1, 3].map(leverNotch), [0, 0, 2, 4, 4]);
  let breath = { level: 1, spent: false };
  for (let t = 0; t < SPRINT_SECONDS + 1; t += 0.1) breath = stamina(breath.level, breath.spent, true, 0.1);
  assert.ok(breath.spent && breath.level < 0.25);
  for (let t = 0; t < 2; t += 0.1) breath = stamina(breath.level, breath.spent, false, 0.1);
  assert.ok(!breath.spent && breath.level >= 0.25);
  assert.deepEqual(parseTouchPrefs('{"stick":9,"lift":-4,"sprintHold":"yes"}'), { ...DEFAULT_TOUCH_PREFS, stick: 1.5, lift: 0 });
});
