import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProfile, parseProfile } from '../src/game/entry/profile.ts';

test('creates a bounded profile and normalizes whitespace', () => {
  assert.deepEqual(createProfile('  KAIRO   Scout  ', 'female'), {
    version: 1, name: 'KAIRO Scout', gender: 'female',
  });
});

test('rejects invalid names and avatar values', () => {
  assert.equal(createProfile(' ', 'male'), null);
  assert.equal(createProfile('A', 'male'), null);
  assert.equal(createProfile('Name<script>', 'male'), null);
  assert.equal(createProfile('Valid Name', 'robot'), null);
});

test('parses valid local profiles and rejects malformed storage', () => {
  assert.deepEqual(parseProfile('{"version":1,"name":"Explorer","gender":"male"}'), {
    version: 1, name: 'Explorer', gender: 'male',
  });
  assert.equal(parseProfile(null), null);
  assert.equal(parseProfile('{not json'), null);
  assert.equal(parseProfile('{"version":2,"name":"Old","gender":"male"}'), null);
});
