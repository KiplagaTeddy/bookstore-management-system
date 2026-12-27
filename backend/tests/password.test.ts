import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hashPassword, verifyPassword } from '../src/utils/password.js';

test('accepts the right password and rejects a wrong one', async () => {
  const stored = await hashPassword('correct-password');

  assert.equal(await verifyPassword('correct-password', stored), true);
  assert.equal(await verifyPassword('wrong-password', stored), false);
});

test('gives the same password a different hash each time', async () => {
  assert.notEqual(await hashPassword('same'), await hashPassword('same'));
});