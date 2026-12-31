// Puts the near model's clips on the far male Explorer, so it can be played with before the near one arrives.
// Usage: node scripts/pack_hero_far.mjs <near.glb> <far.glb> <out.glb>
import { readFileSync, writeFileSync } from 'node:fs';

const [nearPath, farPath, outPath] = process.argv.slice(2);
const read = (path) => {
  const b = readFileSync(path);
  const length = b.readUInt32LE(12);
  return { json: JSON.parse(b.subarray(20, 20 + length)), bin: b.subarray(28 + length) };
};
const pad = (b, fill) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, fill)]);

const near = read(nearPath);
const far = read(farPath);
const json = far.json;
const farIndex = new Map(json.nodes.map((node, i) => [node.name, i]));
const chunks = [pad(far.bin, 0)];
let size = chunks[0].length;
const copied = new Map();
const copy = (index) => {
  if (copied.has(index)) return copied.get(index);
  const accessor = near.json.accessors[index];
  const view = near.json.bufferViews[accessor.bufferView];
  if (view.byteStride || accessor.sparse) throw new Error('interleaved or sparse animation data is not handled');
  const width = { SCALAR: 1, VEC3: 3, VEC4: 4 }[accessor.type] * { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5126: 4 }[accessor.componentType];
  const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const data = pad(near.bin.subarray(start, start + width * accessor.count), 0);
  json.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: width * accessor.count });
  chunks.push(data);
  size += data.length;
  json.accessors.push({ ...accessor, bufferView: json.bufferViews.length - 1, byteOffset: 0 });
  copied.set(index, json.accessors.length - 1);
  return json.accessors.length - 1;
};
json.animations = near.json.animations.map((animation) => ({
  name: animation.name,
  samplers: animation.samplers.map((s) => ({ ...s, input: copy(s.input), output: copy(s.output) })),
  channels: animation.channels.map((c) => {
    const name = near.json.nodes[c.target.node].name;
    if (!farIndex.has(name)) throw new Error(`the far model has no node ${name}`);
    return { sampler: c.sampler, target: { node: farIndex.get(name), path: c.target.path } };
  }),
}));
json.buffers[0].byteLength = size;

const chunk = (type, data) => {
  const head = Buffer.alloc(8);
  head.writeUInt32LE(data.length, 0);
  head.write(type, 4, 'latin1');
  return Buffer.concat([head, data]);
};
const body = Buffer.concat([chunk('JSON', pad(Buffer.from(JSON.stringify(json)), 0x20)), chunk('BIN\0', Buffer.concat(chunks))]);
const header = Buffer.alloc(12);
header.write('glTF', 0, 'latin1');
header.writeUInt32LE(2, 4);
header.writeUInt32LE(12 + body.length, 8);
writeFileSync(outPath, Buffer.concat([header, body]));
