import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { Box3, Group, Mesh, Vector3 } from 'three';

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
const { TerminalBay, RETRACT } = await import('../src/game/transport/TerminalBay.ts');
const { buildDistricts } = await import('../src/game/world/Districts.ts');
const plan = await import('../src/data/airportPlan.ts');

/** The port forward door of the exported airliner, parked at gate C. */
function doorOfModel() {
  const file = readFileSync(new URL('../public/models/vehicles/airliner.glb', import.meta.url));
  const length = file.readUInt32LE(12);
  const json = JSON.parse(file.toString('utf8', 20, 20 + length));
  const bin = file.subarray(28 + length);
  const door = new Box3();
  for (const mesh of json.meshes) for (const { attributes } of mesh.primitives) {
    const accessor = json.accessors[attributes.POSITION];
    const view = json.bufferViews[accessor.bufferView];
    const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    for (let i = 0; i < accessor.count; i++) {
      const at = start + i * (view.byteStride ?? 12);
      const p = new Vector3(bin.readFloatLE(at), bin.readFloatLE(at + 4), bin.readFloatLE(at + 8));
      // Door panels are the only faces 1.758 m out on the left, ahead of the wing.
      if (Math.abs(p.x - 1.758) < 0.002 && p.z > 10 && p.z < 12) door.expandByPoint(p);
    }
  }
  return door.translate(new Vector3(plan.STANDS[2], 0.17, plan.STAND_Z));
}

const reachOf = (bay) => {
  bay.group.updateMatrixWorld(true);
  return new Box3().setFromObject(bay.head);
};

test('the bridge cab meets the model door and draws back when the aircraft is away', () => {
  const door = doorOfModel();
  assert.ok(!door.isEmpty(), 'no door found in airliner.glb');
  const bay = new TerminalBay();
  const head = reachOf(bay);
  const gap = head.min.x - door.max.x;
  assert.ok(gap > -0.05 && gap < 0.1, `bellows are ${gap} m off the fuselage`);
  assert.ok(head.min.z < door.min.z && head.max.z > door.max.z, 'bellows do not span the door');
  assert.ok(Math.abs(plan.BRIDGE_C.door.floor - door.min.y) < 0.1, 'cab floor is not at the sill');
  for (let i = 0; i < 80; i++) bay.update(0.05, false, 12);
  assert.ok(reachOf(bay).min.x > door.max.x + 0.4, 'did not retract');
  assert.ok(reachOf(bay).min.y > 2, 'a part that touches the ground moves away from its collision box');
  assert.ok(bay.head.position.length() <= RETRACT + 1e-6);
  for (let i = 0; i < 80; i++) bay.update(0.05, true, 12);
  assert.ok(bay.head.position.length() < 1e-6, 'did not dock again');
});

test('the bridge stays clear of the fuselage, and only its columns block the ground', () => {
  const bay = new TerminalBay();
  bay.group.updateMatrixWorld(true);
  const fuselage = new Box3(
    new Vector3(plan.STANDS[2] - 1.75, 1.7, plan.STAND_Z - 16),
    new Vector3(plan.STANDS[2] + 1.75, 5.2, plan.STAND_Z + 16),
  );
  const at = new Vector3();
  bay.group.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const position = o.geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      at.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld);
      assert.ok(!fuselage.containsPoint(at), `bridge enters the fuselage at ${at.toArray()}`);
    }
  });
  const { solids } = buildDistricts(new Group());
  assert.equal(solids.filter((s) => s.name === 'PROP_JetBridge' && s.minX > 50 && s.maxX < 62).length, 2);
  // The gate doorway inside the terminal stays open.
  const gate = plan.GATE;
  assert.ok(!solids.some((s) => gate.x > s.minX && gate.x < s.maxX && gate.z > s.minZ && gate.z < s.maxZ));
});

test('the roof curves over the glass, and its forked columns stand clear of the bridge and the road', () => {
  const bay = new TerminalBay();
  bay.upper.updateMatrixWorld(true);
  const at = new Vector3();
  const link = plan.BRIDGE_C.link.x;
  const tunnel = new Box3(new Vector3(link - 1.25, 3.5, -672), new Vector3(link + 1.25, 6, plan.TERMINAL.minZ - 0.5));
  const highest = { middle: -Infinity, ends: -Infinity };
  bay.upper.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const position = o.geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      at.fromBufferAttribute(position, i);
      assert.ok(at.toArray().every(Number.isFinite), 'broken geometry');
      assert.ok(!tunnel.containsPoint(at), `the bay enters the bridge at ${at.toArray()}`);
      const middle = (plan.BAY.minX + plan.BAY.maxX) / 2;
      if (Math.abs(at.x - middle) < 2) highest.middle = Math.max(highest.middle, at.y);
      if (at.x < plan.BAY.minX) highest.ends = Math.max(highest.ends, at.y);
    }
  });
  assert.ok(highest.middle > highest.ends + 3, JSON.stringify(highest));
  const { solids } = buildDistricts(new Group());
  const columns = solids.filter((s) => s.name === 'PROP_BayColumn');
  assert.equal(columns.length, plan.BAY_COLUMNS.length);
  const road = plan.BAY.apronZ + 7.2;
  for (const c of columns) assert.ok(c.minZ > road && c.maxZ < plan.TERMINAL.minZ, 'a column stands on the service road or in the wall');
});

test('the bay stays within its triangle, texture and draw budget', () => {
  const bay = new TerminalBay();
  let meshes = 0;
  let casters = 0;
  let triangles = 0;
  for (const root of [bay.group, bay.upper]) root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    meshes++;
    casters += Number(o.castShadow);
    triangles += (o.geometry.index?.count ?? o.geometry.getAttribute('position').count) / 3;
  });
  console.log(`terminal bay: ${meshes} meshes (${casters} cast shadows), ${triangles} triangles`);
  assert.ok(meshes + casters <= 20, `${meshes} draws and ${casters} shadow draws`);
  assert.ok(triangles <= 10_000, `${triangles} triangles`);
});
