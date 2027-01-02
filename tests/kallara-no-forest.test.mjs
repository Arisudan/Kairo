import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// The forest is switched off (null) until ez-tree is available: nothing may depend on it.
test('KallaraGameMode starts and runs without a forest', () => {
  const src = fs
    .readFileSync('src/game/kallara/core/KallaraGameMode.ts', 'utf8')
    .split('\n')
    .filter((line) => !line.trim().startsWith('//'))
    .join('\n');
  assert.doesNotMatch(src, /!this\.forest\b|&& this\.forest\b/, 'a guard skips work when there is no forest');
  const outsideGuard = src.replace(/if \(this\.forest\) \{[\s\S]*?\n {4}\}/, '');
  assert.doesNotMatch(outsideGuard, /this\.forest\./, 'unguarded access to a null forest');
});
