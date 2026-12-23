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

# FAIL_PUBLISH makes moving a new model onto that file name fail; FAIL_RESTORE, putting an old one back.
_replace = os.replace
def _failing_replace(src, dst):
    restoring = os.path.basename(os.path.dirname(src)) == "backup"
    name = os.environ.get("FAIL_RESTORE" if restoring else "FAIL_PUBLISH")
    if name and os.path.basename(dst) == name:
        raise (KeyboardInterrupt if os.environ.get("INTERRUPT") else OSError)("cannot replace " + name)
    _replace(src, dst)
os.replace = _failing_replace
`;

const put = (root, path, text) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
};

const OLD = OUTPUTS.map((path) => `old ${path}`);

/** A throwaway project with old models already published, then one run of the script in it. */
function run({ sources = SOURCES, failOn = '', published: existing = OUTPUTS, env = {} } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'export-chars-'));
  mkdirSync(join(root, 'blender/scripts'), { recursive: true });
  copyFileSync(script, join(root, 'blender/scripts/export_characters.py'));
  put(root, 'bpy.py', FAKE_BPY);
  for (const path of sources) put(root, path, '');
  for (const path of existing) put(root, path, `old ${path}`);
  const result = spawnSync('python3', [join(root, 'blender/scripts/export_characters.py')], {
    encoding: 'utf8',
    env: { ...process.env, PYTHONPATH: root, PYTHONDONTWRITEBYTECODE: '1', CALLS: join(root, 'calls'), FAIL_ON: failOn, ...env },
  });
  const calls = existsSync(join(root, 'calls')) ? readFileSync(join(root, 'calls'), 'utf8').trim().split('\n') : [];
  const published = OUTPUTS.map((path) => (existsSync(join(root, path)) ? readFileSync(join(root, path), 'utf8') : null));
  const leftovers = existsSync(join(root, 'blender/out')) ? readdirSync(join(root, 'blender/out')) : [];
  return { ...result, calls, published, leftovers };
}

test('a missing source is named before anything is exported', () => {
  const r = run({ sources: SOURCES.filter((p) => !p.endsWith('npc_male_senior.blend')) });
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stdout, /npc_male_senior\.blend/);
  assert.deepEqual(r.calls, []);
  assert.deepEqual(r.published, OLD);
});

test('a failure part way through leaves every published model as it was', () => {
  const r = run({ failOn: 'npc_female_res.blend' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /export failed/);
  assert.equal(r.calls.length, 4);
  assert.deepEqual(r.published, OLD);
  assert.deepEqual(r.leftovers, []);
});

test('a successful batch publishes all six models', () => {
  const r = run();
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.published, SOURCES.map((p) => `new ${p.split('/').pop()}`));
  assert.deepEqual(r.leftovers, []);
});

test('a rename that fails late puts every previous model back', () => {
  for (const env of [{}, { INTERRUPT: '1' }]) {
    const r = run({ env: { FAIL_PUBLISH: 'npc_male_senior.glb', ...env } });
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /cannot replace npc_male_senior\.glb/);
    assert.deepEqual(r.published, OLD);
    assert.deepEqual(r.leftovers, []);
  }
});

test('rolling back removes models that were not there before', () => {
  const r = run({ published: OUTPUTS.slice(1), env: { FAIL_PUBLISH: 'npc_female_casual.glb' } });
  assert.equal(r.status, 1);
  assert.deepEqual(r.published, [null, ...OLD.slice(1)]);
  assert.deepEqual(r.leftovers, []);
});

test('if a model cannot be put back, its backup is kept and named', () => {
  const r = run({ env: { FAIL_PUBLISH: 'npc_male_senior.glb', FAIL_RESTORE: 'male.glb' } });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /Could not restore .*male\.glb.*backup/);
  assert.deepEqual(r.published.slice(1), OLD.slice(1));
  assert.equal(r.leftovers.length, 1);
});
