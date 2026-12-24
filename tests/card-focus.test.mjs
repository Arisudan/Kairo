import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCardFocus } from '../src/game/core/cardFocus.ts';

/** A card with a close button and one link, and a page with two controls that open it. */
function setup() {
  const doc = { activeElement: null, body: null };
  const make = (name) => ({
    name,
    isConnected: true,
    focus() {
      doc.activeElement = this;
    },
  });
  doc.body = make('body');
  doc.activeElement = doc.body;
  const close = make('close');
  const link = make('link');
  const classes = new Set();
  const attributes = {};
  const card = {
    classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c) },
    contains: (el) => el === close || el === link,
    querySelector: () => close,
    setAttribute: (k, v) => (attributes[k] = v),
    getAttribute: (k) => attributes[k] ?? null,
  };
  const frames = [];
  const focus = createCardFocus(card, doc, (fn) => frames.push(fn));
  const frame = () => frames.splice(0).forEach((fn) => fn());
  return { doc, card, attributes, close, link, pin: make('pin'), other: make('other'), focus, frame };
}

test('opening moves focus into the card once it is shown, and closing gives it back', () => {
  const t = setup();
  t.pin.focus();
  t.focus.open('Workshop');
  assert.equal(t.doc.activeElement, t.pin, 'not before the card is shown');
  assert.ok(t.card.classList.contains('on'));
  assert.equal(t.attributes['aria-label'], 'Workshop');
  t.frame();
  assert.equal(t.doc.activeElement, t.close);
  t.focus.close();
  assert.equal(t.doc.activeElement, t.pin);
  assert.ok(!t.card.classList.contains('on'));
});

test('a different card opened from another control returns to that control', () => {
  const t = setup();
  t.pin.focus();
  t.focus.open('Workshop');
  t.frame();
  t.other.focus();
  t.focus.open('Ada the guide');
  t.frame();
  assert.equal(t.doc.activeElement, t.close);
  t.focus.close();
  assert.equal(t.doc.activeElement, t.other);
});

test('showing the same card again does not move focus', () => {
  const t = setup();
  t.focus.open('Ada the guide');
  t.frame();
  t.link.focus();
  t.focus.open('Ada the guide');
  t.frame();
  assert.equal(t.doc.activeElement, t.link);
  t.doc.activeElement = t.doc.body; // the person clicked elsewhere
  t.focus.open('Ada the guide');
  t.frame();
  assert.equal(t.doc.activeElement, t.doc.body);
});

test('a link inside the card that opens another keeps the first opener', () => {
  const t = setup();
  t.pin.focus();
  t.focus.open('Ada the guide');
  t.frame();
  t.link.focus();
  t.doc.activeElement = t.doc.body; // its button was removed as the card was refilled
  t.focus.open('Workshop');
  t.frame();
  assert.equal(t.doc.activeElement, t.close);
  t.focus.close();
  assert.equal(t.doc.activeElement, t.pin);
});

test('closing does not take focus from a control outside the card, or use a removed opener', () => {
  const t = setup();
  t.pin.focus();
  t.focus.open('Workshop');
  t.frame();
  t.other.focus();
  t.focus.close();
  assert.equal(t.doc.activeElement, t.other);

  t.pin.focus();
  t.focus.open('Workshop');
  t.frame();
  t.pin.isConnected = false;
  t.focus.close();
  assert.equal(t.doc.activeElement, t.close);
});

test('a card closed before it was shown does not pull focus', () => {
  const t = setup();
  t.pin.focus();
  t.focus.open('Workshop');
  t.focus.close();
  t.frame();
  assert.equal(t.doc.activeElement, t.pin);
});
