// Same cases as the customer app's tests/pickupTimes.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dropPassedPickup, pickupTimes } from '../src/lib/pickupTimes.js';

const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const hub = {
  ready_minutes: 15, asap_enabled: true, temporarily_closed: false,
  opening_hours: days.map((day) => ({ day, open: '06:00', close: '23:59', closed: false, allDay: false })),
  slots: days.flatMap((day) => ['06:00', '06:15', '06:30', '23:45', '23:59'].map((time) => ({ day, time, capacity: 2 }))),
};
const at = (time) => Date.parse(`2026-12-18T${time}+08:00`);
const open = { mode: 'OPEN' };

test('Singapore opening and closing with preparation time', () => {
  assert.equal(pickupTimes(hub, at('05:45'), open, {}).dates[0].slots[0].time, '06:00');
  assert.equal(pickupTimes(hub, at('06:00'), open, {}).dates[0].asap, true);
  assert.equal(pickupTimes(hub, at('06:00:01'), open, {}).dates[0].slots[0].time, '06:30');
  assert.equal(pickupTimes(hub, at('23:44'), open, {}).dates[0].slots[0].time, '23:59');
  assert.equal(pickupTimes(hub, at('23:45'), open, {}).dates[0].label, 'Tomorrow');
});

test('indefinite pause and hub offline offer tomorrow without ASAP', () => {
  for (const result of [pickupTimes(hub, at('06:00'), { mode: 'PAUSED' }, {}), pickupTimes({ ...hub, temporarily_closed: true }, at('06:00'), open, {})]) {
    assert.equal(result.dates[0].label, 'Tomorrow');
    assert.ok(result.dates.every((d) => !d.asap));
    assert.equal(result.dates[0].slots[0].iso, '2026-12-18T22:00:00.000Z');
    assert.ok(result.dates.flatMap((d) => d.slots).every((x) => Date.parse(x.iso) <= at('06:00') + 7 * 86400000));
  }
});

test('timed pause permits same-day pickup at reopening, full slots are marked', () => {
  const iso = new Date(at('06:30')).toISOString();
  const today = pickupTimes(hub, at('06:00'), { mode: 'PAUSED', pausedUntil: iso }, { [iso]: 2 }).dates[0];
  assert.equal(today.asap, false);
  assert.equal(today.slots[0].time, '06:30');
  assert.equal(today.slots[0].full, true);
});

test('later days are labelled with weekday and date', () => {
  const labels = pickupTimes(hub, at('12:00'), open, {}).dates.map((d) => d.label);
  assert.deepEqual(labels.slice(0, 4), ['Today', 'Tomorrow', 'Sun 20/12', 'Mon 21/12']);
});

test('a saved pickup time that has passed is cleared', () => {
  const sel = { hubId: 'h', hubName: 'H', address: 'A', pickupAt: '2026-12-18T01:00:00.000Z', asap: false };
  assert.deepEqual(dropPassedPickup(sel, Date.parse('2026-12-18T02:00:00Z')), { ...sel, pickupAt: null });
  assert.equal(dropPassedPickup(sel, Date.parse('2026-12-18T00:00:00Z')), sel);
  const asap = { ...sel, asap: true, pickupAt: null };
  assert.equal(dropPassedPickup(asap, Date.parse('2026-12-18T02:00:00Z')), asap);
  assert.equal(dropPassedPickup(null), null);
});
