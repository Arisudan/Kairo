import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { registerHooks } from 'node:module';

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
const { SaveManager } = await import('../src/game/save/SaveManager.ts');
const { GameState } = await import('../src/game/core/GameState.ts');
const { EventBus } = await import('../src/game/core/EventBus.ts');
const { TOWN_PLOTS, TownshipManager } = await import('../src/game/economy/TownshipManager.ts');
const { NavigationManager } = await import('../src/game/navigation/NavigationManager.ts');
const { isOnLand } = await import('../src/game/world/land.ts');
const { BoxGeometry, Group, Mesh } = await import('three');

const storage = new Map();
let full = false;
beforeEach(() => {
  storage.clear();
  full = false;
  globalThis.localStorage = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => {
      if (full) throw new Error('QuotaExceededError');
      storage.set(key, String(value));
    },
    removeItem: (key) => storage.delete(key),
  };
});

const buildable = TOWN_PLOTS.filter((plot) => !plot.waterBlocked);

function setup() {
  const save = new SaveManager();
  save.update({ currency: 9999, inventory: { ...save.data.inventory, planks: 99 } });
  const bus = new EventBus();
  const changed = [];
  bus.on('township:changed', (event) => changed.push(event));
  return { town: new TownshipManager(new GameState(save, bus), save, bus), changed };
}

test('building announces the change for the live scene and is kept after a reload', () => {
  const { town, changed } = setup();
  assert.equal(town.buildOnPlot(buildable[0].id, 'town_workshop').ok, true);
  assert.deepEqual(changed, [{ plotId: buildable[0].id, buildingId: 'town_workshop' }]);
  assert.equal(new SaveManager().data.plots[buildable[0].id].buildingId, 'town_workshop');
});

test('a build that cannot be saved announces nothing', () => {
  const { town, changed } = setup();
  full = true;
  assert.equal(town.buildOnPlot(buildable[0].id, 'town_workshop').ok, false);
  assert.deepEqual(changed, []);
});

test('town plots are on land, outside the built-up central platform', () => {
  for (const { id, position: [x, , z] } of buildable) {
    // Half the footprint of the larger town building, in metres.
    for (const dx of [-3, 3]) {
      for (const dz of [-2.6, 2.6]) {
        assert.ok(isOnLand(x + dx, z + dz), `${id} reaches past the land`);
        assert.ok(Math.abs(x + dx) > 19.5 || Math.abs(z + dz) > 18, `${id} is inside the central platform`);
      }
    }
  }
});

test('a building under a scaled parent blocks the player before the first frame is drawn', () => {
  const parent = new Group();
  parent.scale.setScalar(3);
  const holder = new Group();
  const house = new Mesh(new BoxGeometry(2, 2, 2));
  house.position.set(-9, 0.8, 0);
  holder.add(house);
  parent.add(holder);

  const nav = new NavigationManager();
  nav.setBuildingRoots([holder]);
  assert.equal(nav.isPointBlocked(-27, 0), true);
  assert.equal(nav.isPointBlocked(-9, 0), false, 'collision was taken from the unscaled position');
});
