import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// The game imports without file extensions; let Node follow them.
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
const map = await import('../src/game/map/mapModel.ts');
const { NavigationManager } = await import('../src/game/navigation/NavigationManager.ts');
const { pins } = await import('../src/data/world.ts');
const { PIN_DISTRICTS, KAIRO_DISTRICTS } = await import('../src/data/kairoRegistry.ts');
const { Group, Mesh, BoxGeometry, Vector3 } = await import('three');

function navWith(boxes = []) {
  const root = new Group();
  for (const [x, z, w, d] of boxes) {
    const mesh = new Mesh(new BoxGeometry(w, 1, d));
    mesh.position.set(x, 0.5, z);
    root.add(mesh);
  }
  const nav = new NavigationManager();
  nav.buildFromRoots([root]);
  return nav;
}

const routeOn = (nav, from, place) =>
  map.planRoute(nav, (a, b) => nav.findPath(new Vector3(a.x, 0.16, a.z), new Vector3(b.x, 0.16, b.z)), from, place);

const places = map.buildPlaces([
  { id: 'toolkit', name: 'Field Workbench', x: 24, z: 0 },
  { id: 'slam', name: 'Mapping Lab', x: 30, z: 6 },
  { id: 'plot_x', name: 'Plot X', x: 384, z: 102.9 },
]);
const [bench, lab, plot] = places;

test('every city pin names a district that exists', () => {
  for (const pin of pins) {
    assert.ok(KAIRO_DISTRICTS.some((d) => d.id === PIN_DISTRICTS[pin.id]), pin.id);
  }
});

test('places take district, island and status from the registries', () => {
  assert.equal(bench.district, 'Robotics Yard');
  assert.equal(bench.status, 'implemented');
  assert.equal(lab.status, 'planned');
  assert.deepEqual([plot.district, plot.islandId, plot.status], ['Contributor Island', 'contributor_island', 'implemented']);
});

test('search matches place and district names, ignoring case', () => {
  assert.deepEqual(map.filterPlaces(places, ' robotics yard ').map((p) => p.id), ['toolkit']);
  assert.deepEqual(map.filterPlaces(places, 'PLOT').map((p) => p.id), ['plot_x']);
  assert.equal(map.filterPlaces(places, '').length, 3);
  assert.equal(map.filterPlaces(places, 'harbourside').length, 0);
});

test('a reachable place gets a route with its walking distance', () => {
  const route = routeOn(navWith([[12, 0, 3, 12]]), { x: 0, z: 0 }, bench);
  assert.equal(route.status, 'ok');
  assert.ok(route.distance > 24, `the way round the wall is longer than 24, got ${route.distance}`);
});

test('the other island is only reached by ferry, and walking works once there', () => {
  for (const [from, place, pier, landing] of [
    [{ x: 36, z: 12.9 }, plot, [87, 14], [365, 101.8]],
    [{ x: 378, z: 102.9 }, bench, [365, 101.8], [87, 14]],
  ]) {
    const route = routeOn(navWith(), from, place);
    assert.equal(route.status, 'ferry');
    assert.equal(route.to, place.islandId);
    assert.deepEqual(route.legs.map((leg) => leg.kind), ['walk', 'ferry', 'walk']);
    const [toPier, sea, onward] = route.legs;
    const off = (point, [x, z]) => Math.hypot(point.x - x, point.z - z);
    assert.ok(off(toPier.points.at(-1), pier) <= 4, 'the first walk ends at the boarding pier');
    assert.ok(off(onward.points.at(-1), [place.x, place.z]) <= 10, 'the last walk ends at the place');
    assert.ok(onward.distance >= off({ x: landing[0], z: landing[1] }, [place.x, place.z]) - 10);
    assert.ok(sea.distance > 250);
    assert.ok(route.rideSeconds > 15 && route.rideSeconds < 45, `${route.rideSeconds}`);
  }
  assert.equal(routeOn(navWith(), { x: 376, z: 102.9 }, plot).status, 'ok');
  // A pier that cannot be reached is no route at all.
  assert.equal(routeOn(navWith([[87, 19, 24, 24]]), { x: 36, z: 12.9 }, plot).status, 'unreachable');
});

test('a walled-in place has no route', () => {
  const nav = navWith([[24, -12, 29, 3], [24, 12, 29, 3], [9, 0, 3, 27], [39, 0, 3, 27]]);
  assert.equal(routeOn(nav, { x: 0, z: 0 }, bench).status, 'unreachable');
});

test('planned places are never routed, and standing on a place needs no route', () => {
  assert.equal(routeOn(navWith(), { x: 0, z: 0 }, lab).status, 'planned');
  assert.equal(routeOn(navWith(), { x: 24, z: 1.5 }, bench).status, 'here');
});

test('the fitted view holds the whole world and screen points map back to it', () => {
  const bounds = new NavigationManager().getBounds();
  for (const size of [{ width: 780, height: 620 }, { width: 350, height: 320 }]) {
    const view = map.fitView(bounds, size);
    assert.ok(view.x <= bounds.minX && view.x + view.width >= bounds.maxX);
    assert.ok(view.z <= bounds.minZ && view.z + view.height >= bounds.maxZ);
    assert.ok(Math.abs(view.width / view.height - size.width / size.height) < 1e-9);
    const screen = map.toScreen(view, size, { x: 3, z: -2 });
    const back = map.toWorld(view, size, screen.x, screen.y);
    assert.ok(Math.abs(back.x - 3) < 1e-9 && Math.abs(back.z + 2) < 1e-9);
  }
});

test('zoom keeps the point under the cursor and stays within limits', () => {
  const size = { width: 400, height: 300 };
  const fitted = map.fitView(new NavigationManager().getBounds(), size);
  const about = { x: 5, z: 1 };
  const zoomed = map.zoomView(fitted, fitted, 2, about);
  const a = map.toScreen(fitted, size, about);
  const b = map.toScreen(zoomed, size, about);
  assert.ok(Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9);
  assert.equal(map.zoomView(fitted, fitted, 0.1, about).width, fitted.width);
  assert.equal(map.zoomView(fitted, fitted, 1000, about).width, fitted.width / 8);
});

test('replanning from the end of a route says you are there, even for a place inside a building', () => {
  const nav = navWith([[24, 0, 9, 9]]);
  const [place] = map.buildPlaces([{ id: 'toolkit', name: 'Field Workbench', x: 24, z: 0 }]);
  const first = routeOn(nav, { x: 0, z: 0 }, place);
  assert.equal(first.status, 'ok');
  const end = first.points.at(-1);
  // Precondition of the old bug: the route ends farther from the place than HERE_RADIUS.
  assert.ok(Math.hypot(end.x - place.x, end.z - place.z) > 2.5);
  assert.equal(routeOn(nav, { x: end.x, z: end.z }, place).status, 'here');
  // The walker stops a little short of the last waypoint.
  assert.equal(routeOn(nav, { x: end.x + 0.2, z: end.z }, place).status, 'here');
});

test('guidance to an island leads to where its ferry lands', () => {
  for (const id of ['main_city', 'contributor_island']) {
    const place = map.islandPlace(id);
    assert.equal(place.islandId, id);
    assert.equal(map.islandAt(place.x, place.z), id);
  }
});
