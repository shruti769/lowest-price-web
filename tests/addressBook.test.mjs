// Run with: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_SAVED_ADDRESSES, formatAddress, makePrimary, pinOf, removeAddress, sanitizeAddresses, upsertAddress, validateAddress } from '../src/lib/addressBook.js';

const a = (id, extra = {}) => ({ id, label: 'Home', street: `${id} Tampines St 11`, unit: '', postalCode: '520123', instructions: '', isPrimary: false, ...extra });

test('sanitizeAddresses reads the app data and drops bad rows', () => {
  const list = sanitizeAddresses([
    a('x1', { label: 'Weird', unit: '  #05-12 ', latitude: 1.35, longitude: 103.9 }),
    a('x2', { postalCode: '12' }),        // bad postal code
    a('x1'),                              // duplicate id
    null, 'junk',
    a('x3', { isPrimary: true, latitude: 0, longitude: 0 }), // pin outside Singapore
  ]);
  assert.deepEqual(list.map((x) => x.id), ['x1', 'x3']);
  assert.equal(list[0].label, 'Other');
  assert.equal(list[0].unit, '#05-12');
  assert.deepEqual(pinOf(list[0]), { latitude: 1.35, longitude: 103.9 });
  assert.equal(pinOf(list[1]), null);
  assert.deepEqual(list.map((x) => x.isPrimary), [false, true]);
  assert.deepEqual(sanitizeAddresses(undefined), []);
});

test('exactly one primary address', () => {
  let list = sanitizeAddresses([a('p1'), a('p2')]);
  assert.deepEqual(list.map((x) => x.isPrimary), [true, false]);
  list = makePrimary(list, 'p2');
  assert.deepEqual(list.map((x) => x.isPrimary), [false, true]);
  list = removeAddress(list, 'p2');
  assert.deepEqual(list.map((x) => [x.id, x.isPrimary]), [['p1', true]]);
  list = upsertAddress(list, a('p3', { isPrimary: true }));
  assert.deepEqual(list.map((x) => [x.id, x.isPrimary]), [['p3', true], ['p1', false]]);
});

test('upsert edits in place and enforces the limit', () => {
  const list = Array.from({ length: MAX_SAVED_ADDRESSES }, (_, i) => a(`m${i}`));
  const edited = upsertAddress(list, { ...list[3], unit: '#01-01' });
  assert.equal(edited.length, MAX_SAVED_ADDRESSES);
  assert.equal(edited[3].unit, '#01-01');
  assert.throws(() => upsertAddress(list, a('new')), /up to 10/);
});

test('validate and format', () => {
  assert.match(validateAddress({ street: 'ab', postalCode: '520123' }), /street/);
  assert.match(validateAddress({ street: 'Blk 1', postalCode: '5201' }), /postal/);
  assert.equal(validateAddress({ street: 'Blk 1', postalCode: '520123' }), null);
  assert.equal(formatAddress(a('1', { unit: '#05-12' })), '1 Tampines St 11, #05-12, Singapore 520123');
});
