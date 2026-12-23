import { test } from 'node:test';
import assert from 'node:assert/strict';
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
const { buildPlaces, filterPlaces, planRoute, project, describeRoute, islandNameAt } =
  await import('../src/game/map/mapModel.ts');
const { NavigationManager } = await import('../src/game/navigation/NavigationManager.ts');
const { ISLAND_REGISTRY } = await import('../src/game/islands/IslandRegistry.ts');
const { pins } = await import('../src/data/world.ts');
const { Vector3, Mesh, BoxGeometry, Group } = await import('three');

const marker = (id, x, z) => ({ pin: pins.find((p) => p.id === id), anchor: { position: { x, z } } });
const point = (x, z) => new Vector3(x, 0.16, z);
const wall = (w, d, x, z) => {
  const mesh = new Mesh(new BoxGeometry(w, 1, d));
  mesh.position.set(x, 0.6, z);
  return mesh;
};
const navWith = (...meshes) => {
  const root = new Group();
  root.add(...meshes);
  const nav = new NavigationManager();
  nav.buildFromRoots([root]);
  return nav;
};
const places = buildPlaces([marker('drone15', 8, 1), marker('slam', 10, 1)], ISLAND_REGISTRY);
const place = (id) => places.find((p) => p.id === id);

test('projects world coordinates from the scene bounds', () => {
  const bounds = navWith().getBounds();
  assert.deepEqual(project({ x: bounds.minX, z: bounds.minZ }, bounds), { x: 0, y: 0 });
  assert.deepEqual(project({ x: 0, z: 0 }, bounds), { x: -bounds.minX, y: -bounds.minZ });
});

test('places take their status from the district registry, and filter by name or district', () => {
  assert.equal(place('drone15').status, 'implemented');
  assert.equal(place('slam').status, 'planned');
  assert.equal(place('island:contributor_island').status, 'implemented');
  assert.deepEqual(filterPlaces(places, 'QUADROTOR').map((p) => p.id), ['drone15']);
  assert.deepEqual(filterPlaces(places, 'research').map((p) => p.id), ['slam', 'district:research']);
  assert.equal(place('district:research').located, false);
  assert.equal(filterPlaces(places, '  ').length, places.length);
  assert.deepEqual(filterPlaces(places, 'submarine'), []);
});

test('routes across the footbridge to Contributor Island without entering water', () => {
  const nav = navWith();
  const route = planRoute(nav, point(-1.2, 2.2), place('island:contributor_island'), point);
  assert.equal(route.state, 'ok');
  assert.ok(route.distance >= 27, `distance ${route.distance}`);
  assert.ok(route.waypoints.every((p) => !nav.isPointBlocked(p.x, p.z, 0.2)));
  assert.match(describeRoute(route), /Walking route/);
});

test('planned places never get a route', () => {
  assert.deepEqual(planRoute(navWith(), point(-1.2, 2.2), place('slam'), point), { state: 'planned' });
});

test('a destination cut off by obstacles is blocked, and standing on it is "here"', () => {
  const fence = navWith(wall(0.5, 9.9, 3, -0.55), wall(0.5, 9.9, 3, 4));
  assert.equal(planRoute(fence, point(-1.2, 2.2), place('drone15'), point).state, 'blocked');
  assert.equal(planRoute(navWith(), point(8, 1), place('drone15'), point).state, 'here');
  assert.equal(islandNameAt(0), 'KAIRO Central');
  assert.equal(islandNameAt(30), 'Contributor Island');
});
