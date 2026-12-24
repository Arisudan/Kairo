import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const shared = resolve('blender/characters/shared');

const put = (root, path, text = '') => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
};

/** Builds the skin material with stand-ins for Blender and MPFB installed under a temporary folder. */
function skin({ installed = true, override } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'rig-tex-'));
  const mpfb = 'somewhere/else/bl_ext/user_default/mpfb';
  put(root, 'bpy.py', 'from unittest.mock import MagicMock\ndata = MagicMock()\n');
  put(root, 'bmesh.py');
  put(root, `${mpfb}/__init__.py`);
  put(root, `${mpfb}/services/humanservice.py`, 'HumanService = None\n');
  put(root, `${mpfb}/services/rigservice.py`, 'RigService = None\n');
  put(root, `${mpfb}/entities/objectproperties.py`, 'HumanObjectProperties = None\n');
  if (installed) put(root, `${mpfb}/data/textures/sss.png`);
  if (override === 'present') put(root, 'mine/sss.png');

  const env = { ...process.env, PYTHONDONTWRITEBYTECODE: '1' };
  env.PYTHONPATH = [shared, root, join(root, 'somewhere/else')].join(':');
  delete env.MPFB_TEX_DIR;
  if (override) env.MPFB_TEX_DIR = join(root, 'mine');

  const code = 'import bpy, rig_common\nrig_common.make_skin_mat("skin", (1, 1, 1))\nprint("LOADED", [c.args[0] for c in bpy.data.images.load.call_args_list])';
  const result = spawnSync('python3', ['-c', code], { encoding: 'utf8', env });
  assert.equal(result.status, 0, result.stderr);
  return { root, mpfb: join(root, mpfb), out: result.stdout };
}

test('the roughness map comes from wherever MPFB is installed', () => {
  const r = skin();
  assert.ok(r.out.includes(`LOADED ['${join(r.mpfb, 'data/textures/sss.png')}']`), r.out);
  assert.doesNotMatch(r.out, /Warning/);
});

test('MPFB_TEX_DIR overrides the installed location', () => {
  const r = skin({ override: 'present' });
  assert.ok(r.out.includes(`LOADED ['${join(r.root, 'mine/sss.png')}']`), r.out);
});

test('a missing map is reported and the skin keeps a flat roughness', () => {
  for (const options of [{ installed: false }, { override: 'absent' }]) {
    const r = skin(options);
    assert.match(r.out, /Warning: .*sss\.png.*MPFB_TEX_DIR/);
    assert.match(r.out, /LOADED \[\]/);
  }
});
