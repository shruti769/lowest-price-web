// Run with: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { changePacks, quoteItems, reconcile, fulfilmentFor, withSlotFee } from '../src/lib/wholesaleCart.js';

const milk = { id: 'milk', minimum: 10, stock: 12 };

test('adding starts at the minimum and stops at stock', () => {
  let r = changePacks([], milk, 1);
  assert.deepEqual(r.cart, [{ id: 'milk', quantity: 10 }]);
  r = changePacks(r.cart, milk, 2);
  assert.deepEqual(r.cart, [{ id: 'milk', quantity: 12 }]);
  const over = changePacks(r.cart, milk, 1);
  assert.equal(over.cart, r.cart);
  assert.match(over.error, /stock/);
});

test('cannot go below the minimum', () => {
  const r = changePacks([{ id: 'milk', quantity: 10 }], milk, -1);
  assert.deepEqual(r.cart, [{ id: 'milk', quantity: 10 }]);
  assert.match(r.error, /Minimum/);
});

test('reconcile follows live packs', () => {
  const packs = [milk, { id: 'soap', minimum: 5, stock: 3 }];
  const cart = [{ id: 'milk', quantity: 50 }, { id: 'soap', quantity: 5 }, { id: 'gone', quantity: 2 }, { id: 'milk2', quantity: 1 }];
  assert.deepEqual(reconcile(cart, packs), [{ id: 'milk', quantity: 12 }]);
  assert.deepEqual(reconcile([{ id: 'milk', quantity: 3 }], packs), [{ id: 'milk', quantity: 10 }]);
});

test('quote lines are marked wholesale', () => {
  assert.deepEqual(quoteItems([{ id: 'milk', quantity: 10 }]), [{ id: 'milk', quantity: 10, wholesale: true }]);
});

test('delivery or pickup follows the packs, and says which packs block it', () => {
  const both = { name: 'Rice', delivery: true, pickup: true };
  const pickupOnly = { name: 'TV', delivery: false, pickup: true };
  const deliveryOnly = { name: 'Ice', delivery: true, pickup: false };
  assert.equal(fulfilmentFor([both], '').method, 'PICKUP');
  assert.equal(fulfilmentFor([both, deliveryOnly], '').method, 'DELIVERY');
  assert.equal(fulfilmentFor([both], 'DELIVERY').problem, '');
  assert.match(fulfilmentFor([both, pickupOnly], 'DELIVERY').problem, /^TV can’t be ordered for delivery\. Remove it or choose store pickup/);
  assert.doesNotMatch(fulfilmentFor([pickupOnly, deliveryOnly], 'DELIVERY').problem, /or choose/);
});

test('the slot fee replaces the standard delivery fee in the total', () => {
  const quote = { total: 104.99, deliveryFee: 3.99 };
  assert.equal(withSlotFee(quote, { fee: 5 }).total, 106);
  assert.equal(withSlotFee(quote, { fee: 0 }).total, 101);
  assert.equal(withSlotFee(quote, null), quote);
});
