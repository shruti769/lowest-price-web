import test from 'node:test';
import assert from 'node:assert/strict';
import { availability } from '../src/lib/storeAvailability.js';

test('delivery off keeps pickup available during open hours', () => {
  const status = { mode: 'OPEN', deliveryUntil: '23:00', deliveryEnabled: false };
  assert.deepEqual(availability(status), {
    paused: false, closed: true, message: 'Delivery is temporarily unavailable. Pickup only.',
  });
  assert.equal(availability({ ...status, mode: 'PAUSED' }).paused, true);
  assert.match(availability({ ...status, mode: 'PAUSED' }).message, /paused/);
  assert.equal(availability({ ...status, deliveryEnabled: true }).closed, false);
  assert.equal(availability({ ...status, deliveryEnabled: true, deliveryUntil: null }).closed, true);
});
