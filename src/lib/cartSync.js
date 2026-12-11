import { useCallback, useEffect, useRef } from 'react';
import { supabase } from './supabase';

// The signed-in customer's cart, shared with the mobile app (table customer_carts,
// migration 20261212420000_customer_carts.sql in the admin repo). Only ids and quantities are stored;
// prices always come from the live catalogue and checkout. Same rules as the app's src/lib/cartSync.ts.

/** Stable form for comparing carts: positive whole quantities, one line per product, in cart order. */
export function normalizeLines(lines) {
  const out = [];
  for (const l of lines ?? []) {
    const q = Math.floor(Number(l?.quantity));
    if (!l?.id || !(q > 0)) continue;
    const have = out.find((x) => x.id === l.id);
    if (have) have.quantity += q; else out.push({ id: l.id, quantity: q });
  }
  return out.slice(0, 200);
}

export const sameLines = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Nothing changed in this browser since the last sync: take the account's cart (it may have changed in the app).
 * Otherwise (e.g. a cart filled before signing in): keep both, with the larger quantity of any product in both.
 */
export function resolveCart(local, remote, lastSynced) {
  if (remote === null) return local;
  if (lastSynced && sameLines(local, lastSynced)) return remote;
  const merged = remote.map((r) => ({ ...r }));
  for (const l of local) {
    const m = merged.find((x) => x.id === l.id);
    if (m) m.quantity = Math.max(m.quantity, l.quantity); else merged.push({ ...l });
  }
  return normalizeLines(merged);
}

async function fetchRemoteCart(userId) {
  const { data, error } = await supabase.from('customer_carts').select('items').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return data ? normalizeLines(Array.isArray(data.items) ? data.items : []) : null;
}

async function pushRemoteCart(userId, items) {
  const { error } = await supabase.from('customer_carts').upsert({ user_id: userId, items, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  if (error) throw error;
}

const syncedKey = (userId) => `lpsg:cart-synced:${userId}`;
const readSynced = (userId) => { try { return JSON.parse(localStorage.getItem(syncedKey(userId)) ?? 'null'); } catch { return null; } };
const writeSynced = (userId, lines) => { try { localStorage.setItem(syncedKey(userId), JSON.stringify(lines)); } catch { /* storage unavailable */ } };

/**
 * Keeps a signed-in customer's cart the same here and in the app: pulls the account's cart on sign-in and
 * when the tab becomes visible again, and saves every change about a second later. Guests are not affected.
 */
export function useCartSync(userId, cart, setCart, productById) {
  const cartRef = useRef(cart);
  const productsRef = useRef(productById);
  const synced = useRef(null);
  const pulledFor = useRef(null);
  const pulling = useRef(false);
  useEffect(() => { cartRef.current = cart; productsRef.current = productById; });

  const pull = useCallback(async (uid) => {
    const byId = productsRef.current;
    if (!byId?.size || pulling.current) return;
    pulling.current = true;
    try {
      const remote = await fetchRemoteCart(uid);
      const last = readSynced(uid);
      const local = normalizeLines(cartRef.current);
      const next = resolveCart(local, remote, last ? normalizeLines(last) : null).filter((l) => byId.has(l.id));
      if (!sameLines(local, next)) setCart(next.map((l) => ({ ...byId.get(l.id), quantity: l.quantity })));
      if (remote === null || !sameLines(remote, next)) await pushRemoteCart(uid, next);
      synced.current = next;
      pulledFor.current = uid;
      writeSynced(uid, next);
    } catch (e) {
      console.warn('cart sync', e);
    } finally {
      pulling.current = false;
    }
  }, [setCart]);

  const hasProducts = !!productById?.size;
  useEffect(() => {
    if (!userId) { pulledFor.current = null; synced.current = null; return; }
    if (!hasProducts || pulledFor.current === userId) return;
    const t = setTimeout(() => void pull(userId), 0);
    return () => clearTimeout(t);
  }, [userId, hasProducts, pull]);

  useEffect(() => {
    const onVis = () => { if (document.visibilityState === 'visible' && userId && pulledFor.current === userId) void pull(userId); };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [userId, pull]);

  useEffect(() => {
    if (!userId || pulledFor.current !== userId) return;
    const local = normalizeLines(cart);
    if (synced.current && sameLines(local, synced.current)) return;
    const t = setTimeout(() => {
      // Skip if the customer signed out meanwhile (sign-out empties the cart in this browser).
      supabase.auth.getSession()
        .then(({ data }) => (data.session?.user.id === userId ? pushRemoteCart(userId, local).then(() => { synced.current = local; writeSynced(userId, local); }) : undefined))
        .catch((e) => console.warn('cart save', e));
    }, 900);
    return () => clearTimeout(t);
  }, [cart, userId]);
}
