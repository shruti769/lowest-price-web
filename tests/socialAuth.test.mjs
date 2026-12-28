import assert from 'node:assert/strict';
import test from 'node:test';
import { enabledProviders, readAuthReturn } from '../src/lib/socialAuthCore.js';

test('only providers switched on in Supabase are offered', () => {
  assert.deepEqual(enabledProviders({ external: { google: false, apple: false, phone: true } }), []);
  assert.deepEqual(enabledProviders({ external: { apple: true, google: true, github: true } }), ['google', 'apple']);
  assert.deepEqual(enabledProviders(null), []);
});

test('return link gives a code, a cancel, or a failure', () => {
  assert.deepEqual(readAuthReturn({ code: 'abc' }), { code: 'abc' });
  assert.deepEqual(readAuthReturn({ error: 'access_denied' }), { cancelled: true });
  assert.deepEqual(readAuthReturn({ error: 'server_error' }), { cancelled: false });
  assert.deepEqual(readAuthReturn({}), { cancelled: false });
});
