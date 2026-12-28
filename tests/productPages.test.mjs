import test from 'node:test';
import assert from 'node:assert/strict';
import { productPages } from '../src/lib/productPages.js';

test('storefront loads every product beyond the default API limit in order', async () => {
  const products = Array.from({ length: 1205 }, (_, id) => ({ id }));
  const result = await productPages(async (from, to) => ({ data: products.slice(from, to + 1) }));
  assert.deepEqual(result.data, products);
});
test('failure on page two cannot turn a partial catalogue into removed cart items', async () => {
  const error = new Error('network');
  const result = await productPages(async from => from ? { error } : { data: Array(500).fill(1) });
  assert.deepEqual(result, { data: null, error });
});
