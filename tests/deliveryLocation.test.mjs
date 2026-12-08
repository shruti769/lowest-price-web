// Run with: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { addressFromGoogle, isInSingapore, postalCodeIn, withPostalCode } from '../src/lib/deliveryLocation.js';

const component = (long_name, ...types) => ({ long_name, types });

test('only Singapore pins are sent', () => {
  assert.equal(isInSingapore({ latitude: 1.3521, longitude: 103.8198 }), true);
  assert.equal(isInSingapore({ latitude: 0, longitude: 0 }), false);
  assert.equal(isInSingapore({ latitude: 3.139, longitude: 101.6869 }), false);
  assert.equal(isInSingapore(null), false);
});

test('reads and writes the postal code in the unit line', () => {
  assert.equal(postalCodeIn('#04-12, Singapore 520123'), '520123');
  assert.equal(postalCodeIn('#04-12'), '');
  assert.equal(withPostalCode('#04-12', '520123'), '#04-12, Singapore 520123');
  assert.equal(withPostalCode('#04-12, Singapore 111111', '520123'), '#04-12, Singapore 520123');
  assert.equal(withPostalCode('', '520123'), 'Singapore 520123');
  assert.equal(withPostalCode('#04-12 520999', ''), '#04-12');
});

test('turns a Google geocoder result into a street and postal code', () => {
  assert.deepEqual(addressFromGoogle({ address_components: [component('123', 'street_number'), component('Tampines Street 11', 'route'), component('520123', 'postal_code')] }), { street: '123 Tampines Street 11', postalCode: '520123' });
  assert.deepEqual(addressFromGoogle({ address_components: [component('Marina Bay Sands', 'premise'), component('Bayfront Avenue', 'route'), component('018956', 'postal_code')] }), { street: 'Marina Bay Sands', postalCode: '018956' });
  assert.equal(addressFromGoogle({ address_components: [component('Singapore', 'country')] }), null);
  assert.equal(addressFromGoogle(undefined), null);
});
