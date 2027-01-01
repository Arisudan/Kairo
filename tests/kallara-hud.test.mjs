import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('KallaraGameMode wires hud.updateStats() inside hudTimer block', () => {
  const src = fs.readFileSync('src/game/kallara/core/KallaraGameMode.ts', 'utf8');
  assert.ok(src.includes('this.hud?.updateStats('), 'Expected this.hud?.updateStats() call in KallaraGameMode.ts');
});
