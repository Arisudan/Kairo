import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

// The game sources import each other without file extensions.
registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (specifier.startsWith('.')) return next(`${specifier}.ts`, context);
      throw error;
    }
  },
});

const { GameHUD } = await import('../src/game/ui/GameHUD.ts');
const { GameClock } = await import('../src/game/core/GameClock.ts');

test('the HUD clock follows the game clock on update, rewriting it only when the minute changes (issue #35)', () => {
  const clock = new GameClock(10);
  let text = clock.formatted;
  let writes = 0;
  const clockEl = {
    get textContent() { return text; },
    set textContent(value) { text = value; writes += 1; },
  };
  // update() only needs these; the constructor would build a whole page.
  const hud = Object.assign(Object.create(GameHUD.prototype), {
    clock,
    bar: { querySelector: (selector) => (selector === '.w-hud-clock' ? clockEl : null) },
    toastTimer: 0,
  });

  hud.update(0);
  assert.equal(writes, 0, 'an unchanged time must not be written again');

  clock.update(1); // one real second is 2.4 game minutes; no economy event happens
  hud.update(1);
  assert.equal(text, '10:02');
  assert.equal(writes, 1);

  hud.update(0.016);
  assert.equal(writes, 1, 'the same minute must not be written again');

  clock.update(1);
  hud.update(1);
  assert.equal(text, '10:04');
  assert.equal(writes, 2);
});
