import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const script = resolve('blender/scripts/export_characters.py');
const NPCS = ['npc_male_eng', 'npc_female_res', 'npc_male_senior', 'npc_female_casual'];
const SOURCES = [
  ...['male', 'female'].map((g) => `blender/characters/${g}/${g}_source.blend`),
  ...NPCS.map((n) => `blender/characters/npcs/${n}.blend`),
];
const OUTPUTS = [
  ...['male', 'female'].map((g) => `public/models/characters/${g}.glb`),
  ...NPCS.map((n) => `public/models/npcs/${n}.glb`),
];

// Stands in for Blender's bpy. Every export is logged; FAIL_ON names a source that fails.
const FAKE_BPY = `
import os, types
def _open(filepath):
    global current
    current = os.path.basename(filepath)
def _gltf(filepath, **options):
    with open(os.environ["CALLS"], "a") as log:
        log.write(current + "\\n")
    with open(filepath, "w") as out:
        out.write("new " + current)
    if current == os.environ.get("FAIL_ON"):
        raise RuntimeError("export failed")
ops = types.SimpleNamespace(wm=types.SimpleNamespace(open_mainfile=_open),
                            object=types.SimpleNamespace(select_all=lambda action: None),
                            export_scene=types.SimpleNamespace(gltf=_gltf))
data = types.SimpleNamespace(collections=[])
context = types.SimpleNamespace(view_layer=types.SimpleNamespace(objects=[]))
`;

const put = (root, path, text) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
};

/** A throwaway project with old models already published, then one run of the script in it. */
function run({ sources = SOURCES, failOn = '' } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'export-chars-'));
  mkdirSync(join(root, 'blender/scripts'), { recursive: true });
  copyFileSync(script, join(root, 'blender/scripts/export_characters.py'));
  put(root, 'bpy.py', FAKE_BPY);
  for (const path of sources) put(root, path, '');
  for (const path of OUTPUTS) put(root, path, 'old');
  const result = spawnSync('python3', [join(root, 'blender/scripts/export_characters.py')], {
    encoding: 'utf8',
    env: { ...process.env, PYTHONPATH: root, PYTHONDONTWRITEBYTECODE: '1', CALLS: join(root, 'calls'), FAIL_ON: failOn },
  });
  const calls = existsSync(join(root, 'calls')) ? readFileSync(join(root, 'calls'), 'utf8').trim().split('\n') : [];
  const published = OUTPUTS.map((path) => readFileSync(join(root, path), 'utf8'));
  const leftovers = existsSync(join(root, 'blender/out')) ? readdirSync(join(root, 'blender/out')) : [];
  return { ...result, calls, published, leftovers };
}

test('a missing source is named before anything is exported', () => {
  const r = run({ sources: SOURCES.filter((p) => !p.endsWith('npc_male_senior.blend')) });
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stdout, /npc_male_senior\.blend/);
  assert.deepEqual(r.calls, []);
  assert.deepEqual(r.published, OUTPUTS.map(() => 'old'));
});

test('a failure part way through leaves every published model as it was', () => {
  const r = run({ failOn: 'npc_female_res.blend' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /export failed/);
  assert.equal(r.calls.length, 4);
  assert.deepEqual(r.published, OUTPUTS.map(() => 'old'));
  assert.deepEqual(r.leftovers, []);
});

test('a successful batch publishes all six models', () => {
  const r = run();
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.published, SOURCES.map((p) => `new ${p.split('/').pop()}`));
  assert.deepEqual(r.leftovers, []);
});
