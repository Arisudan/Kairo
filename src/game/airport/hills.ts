/**
 * The wooded headland across the water, north of the runway: scenery only, out of reach on foot
 * and clear of the flight paths, with open sea left on both sides of it. One mesh of ground and
 * one of trees, fading into the haze before the camera's limit so that they never appear at once.
 */
import {
  BufferGeometry, Color, Float32BufferAttribute, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, Quaternion,
  Vector3,
} from 'three';
import { HEADLAND } from '../../data/airportPlan.ts';
import { random } from './build.ts';
import { colourMap, worldUvs } from '../world/PbrSurface.ts';

/** Metres from the eye over which the last of the hills goes into the haze; the camera draws to 900. */
const FADE = [700, 880] as const;
/** Summits: where, how high, and how far they spread along and across. */
const SUMMITS = [
  [-310, -1190, 27, 80, 58], [-175, -1230, 50, 88, 72], [-45, -1200, 26, 70, 56], [85, -1240, 62, 92, 74], [215, -1200, 28, 75, 54],
] as const;

/** Slow bumps, the same everywhere they are asked for. */
const bumps = (x: number, z: number) =>
  Math.sin(x * 0.043 + z * 0.021) * 3.2 + Math.sin(x * 0.019 - z * 0.057 + 1.7) * 3.6 + Math.sin(x * 0.11 + 0.6) * Math.sin(z * 0.093) * 1.9;

/** Height of the headland above the sea; below nothing where it is water. */
export function hillHeight(x: number, z: number) {
  const { minX, maxX, minZ, maxZ } = HEADLAND;
  const [u, v] = [(x - (minX + maxX) / 2) / ((maxX - minX) / 2), (z - (minZ + maxZ) / 2) / ((maxZ - minZ) / 2)];
  // A ragged oval: its shore wanders in and out by a tenth of its breadth.
  const edge = 0.86 - Math.hypot(u, v) + 0.09 * Math.sin(u * 9 + v * 4) + 0.05 * Math.sin(u * 23 + 2);
  if (edge <= 0) return -3;
  let height = 0;
  for (const [sx, sz, high, along, across] of SUMMITS) height += high * Math.exp(-(((x - sx) / along) ** 2) - ((z - sz) / across) ** 2);
  const shore = Math.min(1, edge / 0.24);
  return -3 + shore * (6 + (height + bumps(x, z)) * shore);
}

/** Fades to the haze's own colour by `FADE`, whatever the weather. */
function hazy(material: MeshLambertMaterial) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', `#ifdef USE_FOG
  float haze = max( 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth ), smoothstep( ${FADE[0]}.0, ${FADE[1]}.0, vFogDepth ) );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, haze );
#endif`);
  };
  return material;
}

/** `low` is for phones: a coarser ground and a third of the trees. */
export function hills(to: Group, low: boolean) {
  const { minX, maxX, minZ, maxZ } = HEADLAND;
  const [nx, nz] = low ? [56, 22] : [104, 38];
  const at = (i: number, j: number): [number, number] => [minX + ((maxX - minX) * i) / nx, minZ + ((maxZ - minZ) * j) / nz];
  const position: number[] = [];
  const colour: number[] = [];
  const index: number[] = [];
  // Steep ground takes the second rock scan: one flag per vertex, and a square is steep when all four corners are.
  const steepAt: boolean[] = [];
  const steepIndex: number[] = [];
  const next = random(4111);
  const [rock, sand, grass, wood] = [new Color(0x8d8674), new Color(0xcbb88d), new Color(0x7f9a4e), new Color(0x3d5c2a)];
  const shade = new Color();
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const [x, z] = at(i, j);
    const y = hillHeight(x, z);
    position.push(x, y, z);
    const slope = Math.hypot(hillHeight(x + 4, z) - y, hillHeight(x, z + 4) - y) / 4;
    shade.copy(y < 1.6 ? sand : grass).lerp(wood, y < 1.6 ? 0 : Math.min(1, y / 12));
    if (slope > 1.05) shade.lerp(rock, Math.min(0.7, (slope - 1.05) * 2));
    shade.multiplyScalar(0.9 + next() * 0.2);
    colour.push(shade.r, shade.g, shade.b);
    steepAt.push(slope > 1.05);
    if (i < nx && j < nz) {
      const a = j * (nx + 1) + i;
      // Squares wholly under water are left out.
      const deep = [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]].every(([p, q]) => hillHeight(...at(p!, q!)) < -2.5);
      const steep = steepAt[a]! && steepAt[a + 1]! && steepAt[a + nx + 1]! && steepAt[a + nx + 2]!;
      if (!deep) (steep ? steepIndex : index).push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
    }
  }
  const ground = new BufferGeometry();
  ground.setAttribute('position', new Float32BufferAttribute(position, 3));
  ground.setAttribute('color', new Float32BufferAttribute(colour, 3));
  ground.setIndex(index);
  ground.computeVertexNormals();
  // The rock scan is laid over the slopes; the vertex colours still tint grass, sand and rock.
  const rockMap = colourMap('rock_025');
  worldUvs(ground, 6);
  const land = new Mesh(ground, hazy(new MeshLambertMaterial({ vertexColors: true, map: rockMap })));
  land.name = 'Hills_Ground';
  const cliffs = new BufferGeometry();
  cliffs.setAttribute('position', new Float32BufferAttribute(position, 3));
  cliffs.setAttribute('color', new Float32BufferAttribute(colour, 3));
  cliffs.setIndex(steepIndex);
  cliffs.computeVertexNormals();
  worldUvs(cliffs, 5);
  const cliffMesh = new Mesh(cliffs, hazy(new MeshLambertMaterial({ vertexColors: true, map: colourMap('rock_006') })));
  cliffMesh.name = 'Hills_Cliffs';

  // Each instance is the crown of a clump, not one tree: from across the water that is what is seen.
  const crown = new IcosahedronGeometry(1, 0);
  const p = crown.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const k = 1 + 0.17 * Math.sin(x * 5.1 + y * 3.3) + 0.12 * Math.sin(z * 6.7 + 1.1);
    p.setXYZ(i, x * k, y * k, z * k);
  }
  // Rounded by its shading, since it has few faces.
  const n = crown.getAttribute('normal');
  for (let i = 0; i < p.count; i++) {
    const l = Math.hypot(p.getX(i), p.getY(i), p.getZ(i));
    n.setXYZ(i, p.getX(i) / l, p.getY(i) / l, p.getZ(i) / l);
  }
  const spots: [number, number, number][] = [];
  const wanted = low ? 900 : 1700;
  for (let tries = 0; spots.length < wanted && tries < wanted * 12; tries++) {
    const [x, z] = [minX + next() * (maxX - minX), minZ + next() * (maxZ - minZ)];
    const y = hillHeight(x, z);
    // Thick on the slopes that face the airport, thin by the shore and out of sight behind the ridge.
    if (y < 3 || next() > Math.min(1, y / 14) * (z < -1290 ? 0.25 : 1)) continue;
    spots.push([x, y, z]);
  }
  const woods = new InstancedMesh(crown, hazy(new MeshLambertMaterial({ color: 0xffffff })), spots.length);
  woods.name = 'Hills_Woods';
  const [m, q, up] = [new Matrix4(), new Quaternion(), new Vector3(0, 1, 0)];
  const greens = [0x3f6a2d, 0x4d7a35, 0x35592b, 0x5f8a3e, 0x6b8f45, 0x2f5230];
  spots.forEach(([x, y, z], i) => {
    const wide = (low ? 5.6 : 4.6) * (0.75 + next() * 0.6);
    woods.setMatrixAt(i, m.compose(new Vector3(x, y + wide * 0.35, z), q.setFromAxisAngle(up, next() * 6.28), new Vector3(wide, wide * (0.75 + next() * 0.4), wide)));
    woods.setColorAt(i, shade.setHex(greens[(next() * greens.length) | 0]!).multiplyScalar(0.85 + next() * 0.3));
  });
  woods.computeBoundingSphere();
  to.add(land, cliffMesh, woods);
}
