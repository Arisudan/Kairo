import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// kairoRegistry imports world.ts without an extension; mirror the test runner's
// resolver used by the other registry-adjacent tests.
registerHooks({
  resolve: (specifier, context, next) => {
    try {
      return next(specifier, context);
    } catch (error) {
      if (specifier.startsWith('.')) return next(`${specifier}.ts`, context);
      throw error;
    },
  },
});

const { pins } = await import('../src/data/world.ts');
const {
  KAIRO_DISTRICTS,
  KAIRO_EXHIBITS,
  TIER_LABELS,
} = await import('../src/data/kairoRegistry.ts');

const districtIds = new Set(KAIRO_DISTRICTS.map((district) => district.id));
const pinsById = new Map(pins.map((pin) => [pin.id, pin]));

test('every exhibit references a district that exists', () => {
  for (const exhibit of KAIRO_EXHIBITS) {
    assert.ok(districtIds.has(exhibit.districtId), `${exhibit.id}: unknown district ${exhibit.districtId}`);
  }
});

test('every exhibit resolves to a real world pin', () => {
  for (const exhibit of KAIRO_EXHIBITS) {
    const pin = pinsById.get(exhibit.pinId);
    assert.ok(pin, `${exhibit.id}: unknown pin ${exhibit.pinId}`);
    assert.ok(pin.title.trim().length > 0, `${exhibit.id}: pin title is empty`);
  }
});

test('every exhibit has a supported tier and its matching label', () => {
  for (const exhibit of KAIRO_EXHIBITS) {
    assert.ok(['A', 'B', 'C'].includes(exhibit.tier), `${exhibit.id}: invalid tier ${exhibit.tier}`);
    assert.equal(exhibit.tierLabel, TIER_LABELS[exhibit.tier], `${exhibit.id}: tier label does not match`);
  }
});

test('every registered pin link is a valid HTTPS URL', () => {
  for (const pin of pins) {
    assert.ok(Array.isArray(pin.links), `${pin.id}: links must be an array`);
    for (const link of pin.links) {
      assert.ok(link.label.trim().length > 0, `${pin.id}: link label is empty`);
      let url;
      try {
        url = new URL(link.href);
      } catch {
        assert.fail(`${pin.id}: invalid link URL ${link.href}`);
      }
      assert.equal(url.protocol, 'https:', `${pin.id}: link must use HTTPS (${link.href})`);
    }
  }
});
