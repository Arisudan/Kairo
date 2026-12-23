import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const script = resolve('blender/scripts/export_glb.py');

// Stands in for Blender's bpy module, so the command line can be checked without Blender.
const dir = mkdtempSync(join(tmpdir(), 'export-glb-'));
writeFileSync(join(dir, 'bpy.py'), `
import types
def _open(filepath):
    print("OPEN", filepath)
def _gltf(filepath, **options):
    if "broken" in filepath:
        raise RuntimeError("export failed")
    open(filepath, "w").write("glb")
ops = types.SimpleNamespace(wm=types.SimpleNamespace(open_mainfile=_open),
                            export_scene=types.SimpleNamespace(gltf=_gltf))
data = types.SimpleNamespace(objects=[])
`);
writeFileSync(join(dir, 'in.blend'), '');

/** Runs the script with the argv Blender would give it. */
const run = (...args) =>
  spawnSync(
    'python3',
    ['-c', 'import runpy, sys; s = sys.argv[1]; sys.argv = ["blender", "-P", s, "--", *sys.argv[2:]]; runpy.run_path(s, run_name="__main__")', script, ...args],
    { cwd: dir, encoding: 'utf8', env: { ...process.env, PYTHONPATH: dir, PYTHONDONTWRITEBYTECODE: '1' } },
  );

test('the documented form, one output path, exports the open scene', () => {
  const r = run('out/one.glb');
  assert.equal(r.status, 0, r.stderr);
  assert.ok(existsSync(join(dir, 'out/one.glb')));
  assert.doesNotMatch(r.stdout, /OPEN/);
});

test('an input and an output path opens the input first', () => {
  const r = run('in.blend', 'two.glb');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /OPEN .*in\.blend/);
  assert.ok(existsSync(join(dir, 'two.glb')));
});

test('no paths, or too many, prints the usage and exports nothing', () => {
  for (const args of [[], ['in.blend', 'extra.glb', 'three.glb']]) {
    const r = run(...args);
    assert.equal(r.status, 1, `${args}`);
    assert.match(r.stdout, /Usage:/);
  }
  assert.ok(!existsSync(join(dir, 'three.glb')));
});

test('a missing input file is named and fails', () => {
  const r = run('nope.blend', 'four.glb');
  assert.equal(r.status, 1);
  assert.match(r.stdout, /input file not found: .*nope\.blend/);
});

test('a failed export exits non-zero', () => {
  assert.equal(run('broken.glb').status, 1);
});
