import test from 'node:test';
import assert from 'node:assert/strict';
import { previewBundleDiscount } from '../src/lib/cartTotals.js';

const sprite = quantity => ({ id: 'sprite', cents: 260, quantity });
const offer = { id: 'a', ids: ['sprite'], kind: 'same', qty: 2, method: 'percentage', amount: 5 };

test('Buy 2, 5% off excludes deposits and applies only to complete pairs', () => {
  for (const [qty, discount] of [[1,0],[2,.26],[3,.26],[4,.52]]) {
    assert.equal(previewBundleDiscount([sprite(qty)], [offer]), discount);
  }
  assert.equal((2 * 2.60 - previewBundleDiscount([sprite(2)], [offer]) + .20).toFixed(2), '5.14');
  assert.equal(previewBundleDiscount([sprite(2)], []), 0);
});

test('mixed bundle requires both products and consumes units before competing offers', () => {
  const mixed = { ...offer, id: 'b', kind: 'different', ids: ['sprite','tea'], method: 'bundle-price', amount: 3 };
  const fixed = { ...offer, method: 'fixed', amount: .5 };
  const offers = [offer, mixed, fixed];
  assert.equal(previewBundleDiscount([sprite(3)], offers), .5);
  assert.equal(previewBundleDiscount([sprite(3), { id: 'tea', cents: 200, quantity: 1 }], offers), 2.1);
});

test('Vanilla Coke checkout applies the pair price once and keeps fees and deposits', () => {
  const deal = { ...offer, ids: ['coke'], method: 'bundle-price', amount: 4.90 };
  const saving = quantity => previewBundleDiscount([{ id: 'coke', cents: 285, quantity }], [deal]);
  assert.equal(saving(1), 0);
  assert.equal(saving(2), .80);
  assert.equal(saving(3), .80);
  assert.equal(saving(4), 1.60);
  assert.equal((5.70 - saving(2) + 4.50 + 3 + .20 + 1).toFixed(2), '13.60');
});

import { cartTotals } from '../src/lib/cartTotals.js';
test('basket after discounts drives the minimum, while fees and deposits remain separate', () => {
  const settings = { minimumOrder: 5, smallOrderFeeEnabled: true, smallOrderFee: 3, deliveryFee: 4.5, platformFee: 1 };
  const lines = [{ id: 'coke', price: 2.85, quantity: 2, bcrsContainerCount: 1 }];
  const deals = [{ ...offer, ids: ['coke'], method: 'bundle-price', amount: 4.9 }];
  const delivery = cartTotals(lines, false, settings, deals);
  assert.equal(delivery.afterBundles, 4.9);
  assert.equal(delivery.smallOrderFee, 3);
  assert.equal(delivery.total.toFixed(2), '13.60');
  assert.equal(cartTotals(lines, true, settings, deals).total.toFixed(2), '5.10');
  assert.equal(cartTotals(lines, false, settings).smallOrderFee, 0);
});
