// Run with: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { addAlerts, orderAlerts } from '../src/lib/orderAlerts.js';

const base = { retail: [], pickup: [], wholesale: [] };
const r = (over) => ({ id: 'abcdef12-0000', status: 'PENDING', orderNumber: 'LP-1', paidWith: 'PayNow', ...over });
const titles = (before, after) => orderAlerts({ ...base, ...before }, { ...base, ...after }).map((a) => a.title);

test('first look, failed loads, new orders and unchanged orders give no alerts', () => {
  assert.deepEqual(titles({ retail: null }, { retail: [r({ status: 'PAID' })] }), []);
  assert.deepEqual(titles({ retail: [r()] }, { retail: null }), []);
  assert.deepEqual(titles({}, { retail: [r({ status: 'PAID' })] }), []);
  assert.deepEqual(titles({ retail: [r()] }, { retail: [r()] }), []);
});

test('retail status and delivery changes', () => {
  assert.deepEqual(titles({ retail: [r()] }, { retail: [r({ status: 'PAID' })] }), ['Payment confirmed']);
  assert.deepEqual(titles({ retail: [r({ paidWith: 'Cash at pickup' })] }, { retail: [r({ status: 'PAID', paidWith: 'Cash at pickup' })] }), []);
  assert.deepEqual(titles({ retail: [r()] }, { retail: [r({ status: 'PAID', deliveryStatus: 'RIDER_ASSIGNED' })] }), ['Payment confirmed', 'Rider assigned']);
  assert.deepEqual(titles({ retail: [r()] }, { retail: [r({ status: 'COMPLETED', deliveryStatus: 'DELIVERED' })] }), ['Order delivered', 'Order completed']);
  assert.deepEqual(titles({ retail: [r()] }, { retail: [r({ edits: [{}] })] }), ['The store updated your order']);
  assert.deepEqual(titles({ retail: [r()] }, { retail: [r({ deliveryStatus: 'FINDING_RIDER' })] }), []);
});

test('a second rider gives a new alert', () => {
  const at = (t) => orderAlerts({ ...base, retail: [r()] }, { ...base, retail: [r({ deliveryStatus: 'RIDER_ASSIGNED', deliveryUpdatedAt: t })] })[0].id;
  assert.notEqual(at('1'), at('2'));
});

test('pickup bookings link to the right order', () => {
  const go = (request_key, status) => orderAlerts(
    { ...base, pickup: [{ id: 'p1', status: 'CONFIRMED', request_key }] },
    { ...base, retail: [r({ pickup_order_id: 'p1' })], pickup: [{ id: 'p1', status, request_key }] },
  ).map((a) => [a.title, a.to]);
  assert.deepEqual(go('x', 'READY'), [['Ready for collection', '/orders/pickup/p1']]);
  assert.deepEqual(go('x', 'CANCELLED'), [['Order cancelled', '/orders/pickup/p1']]);
  assert.deepEqual(go('retail:x', 'READY'), [['Ready for collection', '/orders/abcdef12-0000']]);
  assert.deepEqual(go('retail:x', 'COLLECTED'), []);
  assert.deepEqual(go('wholesale:x', 'READY'), []);
});

test('wholesale', () => {
  const w = (status) => ({ id: 'abcdef12-0000', status });
  const [a] = orderAlerts({ ...base, wholesale: [w('PENDING')] }, { ...base, wholesale: [w('REJECTED')] });
  assert.deepEqual([a.title, a.body, a.to], ['Wholesale order not accepted', 'Order ABCDEF12.', '/orders/wholesale/abcdef12-0000']);
});

test('the same alert is kept once, newest first, 30 at most', () => {
  const list = addAlerts([], [{ id: 'a' }, { id: 'b' }, { id: 'a' }], 't');
  assert.deepEqual(list.map((x) => x.id), ['b', 'a']);
  assert.equal(addAlerts(list, [{ id: 'a' }], 't2'), list);
  assert.equal(addAlerts(Array.from({ length: 30 }, (_, i) => ({ id: i })), [{ id: 'n' }], 't').length, 30);
});
