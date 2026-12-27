import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

// A save made in Adventure Mode shows the look hint while the game is still starting.
test('the title card is declared before the look hint first reads it', async () => {
  const source = await readFile(new URL('../src/game/core/GameEngine.ts', import.meta.url), 'utf8');
  const declared = source.indexOf('const titleCard =');
  const firstRun = source.indexOf('\n  showLookHint();');
  assert.ok(declared > 0 && firstRun > 0, 'GameEngine.ts no longer has what this test looks for');
  assert.ok(declared < firstRun, 'loading an Adventure Mode save would throw');
});
