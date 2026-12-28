// Run with: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCartSyncer, isEcho, normalizeLines, resolveCart, retryDelay } from '../src/lib/cartSyncCore.js';

const line = (id, quantity) => ({ id, quantity });
const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

test('lines are normalized', () => {
  assert.deepEqual(normalizeLines([line('a', 1), line('a', 2), line('b', 0), line('c', 2.9), null]), [line('a', 3), line('c', 2)]);
});

test('resolveCart takes the account cart when nothing changed here, otherwise merges by the larger quantity', () => {
  assert.deepEqual(resolveCart([line('a', 1)], null, null), [line('a', 1)]);
  assert.deepEqual(resolveCart([line('a', 5)], [line('a', 1)], [line('a', 5)]), [line('a', 1)]);
  assert.deepEqual(resolveCart([line('a', 5), line('b', 1)], [line('a', 1), line('c', 2)], null), [line('a', 5), line('c', 2), line('b', 1)]);
});

test('echoes and retry waits', () => {
  assert.equal(isEcho([line('a', 1)], [line('a', 1)], null), true);
  assert.equal(isEcho([line('a', 1)], null, [line('a', 2)]), false);
  assert.equal(isEcho(null, null, null), false);
  assert.deepEqual([1, 2, 3, 20].map(retryDelay), [2000, 4000, 8000, 60000]);
});

// A pretend account and browser around the syncer.
function setup(t, { local = [], remote = null } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const env = { local, remote, stored: null, saves: [], loads: 0, saveFails: false, loadFails: false, signedIn: true, hold: null };
  const syncer = createCartSyncer({
    load: async () => { env.loads += 1; if (env.loadFails) throw new Error('offline'); return env.remote; },
    save: async (lines) => {
      if (env.hold) await env.hold;
      if (env.saveFails) throw new Error('offline');
      env.saves.push(lines); env.remote = lines;
    },
    isSignedIn: async () => env.signedIn,
    readSynced: () => env.stored,
    writeSynced: (lines) => { env.stored = lines; },
    getCart: () => env.local,
    setCart: (lines) => { env.local = lines; },
    isKnown: (id) => id !== 'gone',
  });
  t.after(() => syncer.stop());
  const tick = async (ms) => { t.mock.timers.tick(ms); await settle(); };
  const change = (lines) => { env.local = lines; syncer.cartChanged(); };
  return { env, syncer, tick, change };
}

test('a failed save is retried with a growing wait until it works', async (t) => {
  const { env, syncer, tick, change } = setup(t, { remote: [line('a', 2)] });
  await syncer.pull();
  env.saveFails = true;
  change([line('a', 1)]);
  await tick(900); // fails
  await tick(2000); // fails again
  assert.equal(env.saves.length, 0);
  env.saveFails = false;
  await tick(3999);
  assert.equal(env.saves.length, 0);
  await tick(1);
  assert.deepEqual(env.saves, [[line('a', 1)]]);
  await tick(120000);
  assert.equal(env.saves.length, 1);
});

test('back online retries at once; focus only after a failure', async (t) => {
  const { env, syncer, tick, change } = setup(t, { remote: [line('a', 2)] });
  await syncer.pull();
  await syncer.retry();
  assert.equal(env.loads, 1);
  env.saveFails = true;
  change([]);
  await tick(900);
  env.saveFails = false;
  await syncer.retry();
  assert.deepEqual(env.remote, []);
});

test('a failed first pull is retried', async (t) => {
  const { env, syncer, tick } = setup(t, { local: [line('b', 1)], remote: [line('a', 2)] });
  env.loadFails = true;
  await syncer.pull();
  env.loadFails = false;
  await tick(2000);
  assert.deepEqual(env.local, [line('a', 2), line('b', 1)]);
  assert.deepEqual(env.remote, env.local);
});

test('a later failed pull is retried too', async (t) => {
  const { env, syncer, tick } = setup(t, { remote: [line('a', 2)] });
  await syncer.pull();
  await tick(900);
  env.loadFails = true; env.remote = [line('a', 7)];
  await syncer.wake();
  env.loadFails = false;
  await tick(2000);
  assert.deepEqual(env.local, [line('a', 7)]);
});

test('a remote change never undoes an unsaved decrease', async (t) => {
  const { env, syncer, tick, change } = setup(t, { remote: [line('a', 5)] });
  await syncer.pull();
  change([line('a', 1)]);
  syncer.remoteChanged([line('a', 5), line('b', 1)]);
  await tick(300);
  assert.deepEqual(env.local, [line('a', 1)]);
  await tick(600);
  assert.deepEqual(env.remote, [line('a', 1)]);
  assert.deepEqual(env.local, [line('a', 1)]);
});

test('own echoes do not pull; another device does, even when it removed items', async (t) => {
  const { env, syncer, tick } = setup(t, { remote: [line('a', 5)] });
  await syncer.pull();
  syncer.remoteChanged([line('a', 5)]);
  await tick(300);
  assert.equal(env.loads, 1);
  env.remote = [];
  env.stored = []; // another tab already stored the new copy
  syncer.remoteChanged([]);
  await tick(300);
  assert.deepEqual(env.local, []);
});

test('a change made while saving is saved afterwards, one save at a time', async (t) => {
  const { env, syncer, tick, change } = setup(t, { remote: [line('a', 1)] });
  await syncer.pull();
  let release;
  env.hold = new Promise((r) => { release = r; });
  change([line('a', 2)]);
  await tick(900);
  change([line('a', 3)]);
  await tick(900);
  assert.equal(env.saves.length, 0);
  env.hold = null; release(); await settle();
  await tick(900);
  assert.deepEqual(env.saves, [[line('a', 2)], [line('a', 3)]]);
});

test('signing out never empties the account cart', async (t) => {
  const { env, syncer, tick, change } = setup(t, { remote: [line('a', 1)] });
  await syncer.pull();
  env.signedIn = false;
  change([]);
  await tick(100000);
  assert.deepEqual(env.remote, [line('a', 1)]);
});

test('products no longer sold are dropped from both sides', async (t) => {
  const { env, syncer } = setup(t, { remote: [line('gone', 1), line('a', 1)] });
  await syncer.pull();
  assert.deepEqual(env.local, [line('a', 1)]);
  assert.deepEqual(env.remote, [line('a', 1)]);
});

test('an update during the first account read is picked up without leaving the page', async t => {
  const { env, syncer, tick } = setup(t, { remote: [line('a', 1)] });
  const first = syncer.pull();
  syncer.remoteChanged([line('a', 3)]);
  await first;
  env.remote = [line('a', 3)];
  await tick(900);
  assert.deepEqual(env.local, env.remote);
  syncer.stop();
});
