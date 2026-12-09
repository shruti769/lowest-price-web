// Run with: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { changePacks, quoteItems, reconcile } from '../src/lib/wholesaleCart.js';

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
