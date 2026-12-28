import test from 'node:test';
import assert from 'node:assert/strict';
import { discountLabel } from '../src/lib/format.js';
import { availability } from '../src/lib/storeAvailability.js';

test('fixed and percentage offers use the correct badge', () => {
  assert.equal(discountLabel({ oldPrice: 21.15, price: 16.95, discountType: 'fixed' }), 'S$4.20');
  assert.equal(discountLabel({ oldPrice: 10, price: 8, discountType: 'percentage' }), '20%');
  assert.equal(discountLabel({ price: 10 }), '');
});
test('delivery hours and manual pauses are independent', () => {
  const status = {mode:'PAUSED',deliveryUntil:null,pausedUntil:'2026-12-24T16:00:00Z',checkedAt:Date.parse('2026-12-21T00:00:00Z')};
  assert.match(availability(status).message,/25 Dec.*SGT/);
  const expired=availability({...status,checkedAt:Date.parse(status.pausedUntil)});
  assert.equal(expired.paused,false);
  assert.equal(expired.closed,true);
  assert.equal(availability({mode:'BUSY',deliveryUntil:'23:59'}).message,'');
  assert.equal(availability({mode:'PAUSED',pausedUntil:null}).paused,true);
});
