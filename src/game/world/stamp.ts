import { BufferAttribute, BufferGeometry } from 'three';

/**
 * A copy of `shape`, scaled, turned by `yaw` and set down at a point. Thousands of small parts are
 * built while the player waits to start; this makes each in one pass over the numbers. `shape` must
 * have no index. Its texture coordinates are shared, not copied.
 */
export function stamp(shape: BufferGeometry, x: number, y: number, z: number, [sx, sy, sz] = [1, 1, 1], yaw = 0): BufferGeometry {
  const from = shape.getAttribute('position').array;
  const facing = shape.getAttribute('normal').array;
  const at = new Float32Array(from.length);
  const normal = new Float32Array(from.length);
  const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
  for (let i = 0; i < from.length; i += 3) {
    const [px, pz] = [from[i]! * sx, from[i + 2]! * sz];
    at[i] = x + px * cos + pz * sin;
    at[i + 1] = y + from[i + 1]! * sy;
    at[i + 2] = z + pz * cos - px * sin;
    const [nx, ny, nz] = [facing[i]! / sx, facing[i + 1]! / sy, facing[i + 2]! / sz];
    const long = Math.hypot(nx, ny, nz);
    normal[i] = (nx * cos + nz * sin) / long;
    normal[i + 1] = ny / long;
    normal[i + 2] = (nz * cos - nx * sin) / long;
  }
  return new BufferGeometry()
    .setAttribute('position', new BufferAttribute(at, 3))
    .setAttribute('normal', new BufferAttribute(normal, 3))
    .setAttribute('uv', shape.getAttribute('uv'));
}
