// Run with: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTipInput } from '../src/lib/riderTip.js';

test('tip input keeps digits, one dot and two decimals', () => {
  assert.deepEqual(parseTipInput('S$5.256'), { input: '5.25', tooHigh: false });
  assert.deepEqual(parseTipInput('1.2.3'), { input: '1.23', tooHigh: false });
  assert.deepEqual(parseTipInput('007'), { input: '7', tooHigh: false });
  assert.deepEqual(parseTipInput(''), { input: '', tooHigh: false });
});

test('the limit is S$100', () => {
  assert.equal(parseTipInput('100.00').tooHigh, false);
  assert.equal(parseTipInput('100.01').tooHigh, true);
});
