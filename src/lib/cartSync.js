import { useEffect, useRef } from 'react';
import { createCartSyncer, normalizeLines } from './cartSyncCore';
import { supabase } from './supabase';

// The signed-in customer's cart, shared with the mobile app (table customer_carts,
// migration 20261212420000_customer_carts.sql in the admin repo). Only ids and quantities are stored;
// prices always come from the live catalogue and checkout. Same rules as the app's src/lib/cartSync.ts;
// the rules themselves are in cartSyncCore.js.

async function fetchRemoteCart(userId) {
  const { data, error } = await supabase.from('customer_carts').select('items').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return data ? normalizeLines(Array.isArray(data.items) ? data.items : []) : null;
}

async function pushRemoteCart(userId, items) {
  const { error } = await supabase.from('customer_carts').upsert({ user_id: userId, items, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  if (error) throw error;
}

// Throws when the session could not be checked (e.g. offline), so the save is tried again later.
async function isSignedInAs(userId) {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session?.user.id === userId;
}

const syncedKey = (userId) => `lpsg:cart-synced:${userId}`;
const readSynced = (userId) => {
  try { const v = JSON.parse(localStorage.getItem(syncedKey(userId)) ?? 'null'); return v ? normalizeLines(v) : null; } catch { return null; }
};
const writeSynced = (userId, lines) => { try { localStorage.setItem(syncedKey(userId), JSON.stringify(lines)); } catch { /* storage unavailable */ } };

/**
 * Keeps a signed-in customer's cart the same here and in the app: pulls the account's cart on sign-in,
 * when the tab becomes visible again and live when another device changes it (realtime on customer_carts),
 * and saves every change about a second later. A failed save is retried (also when back online or focused).
 * Guests are not affected.
 */
export function useCartSync(userId, cart, setCart, productById) {
  const cartRef = useRef(cart);
  const productsRef = useRef(productById);
  const syncer = useRef(null);
  useEffect(() => { cartRef.current = cart; productsRef.current = productById; });

  const hasProducts = !!productById?.size;
  useEffect(() => {
    if (!userId || !hasProducts) return;
    const s = createCartSyncer({
      load: () => fetchRemoteCart(userId),
      save: (lines) => pushRemoteCart(userId, lines),
      isSignedIn: () => isSignedInAs(userId),
      readSynced: () => readSynced(userId),
      writeSynced: (lines) => writeSynced(userId, lines),
      getCart: () => normalizeLines(cartRef.current),
      setCart: (lines) => {
        const next = lines.map((l) => ({ ...productsRef.current.get(l.id), quantity: l.quantity }));
        cartRef.current = next; // right away, so a check before the next render doesn't see the old cart
        setCart(next);
      },
      isKnown: (id) => productsRef.current.has(id),
      onError: (e) => console.warn('cart sync', e),
    });
    syncer.current = s;
    const first = setTimeout(() => s.pull(), 0);
    const onVis = () => { if (document.visibilityState === 'visible') s.wake(); };
    const onOnline = () => s.wake();
    const onFocus = () => s.retry();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('online', onOnline);
    window.addEventListener('focus', onFocus);
    // Another device (the app, another tab) changed the account's cart: pull it. Our own saves come back
    // through realtime too and are ignored, so there is no loop.
    const channel = supabase.channel(`web-cart:${userId}:${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'customer_carts', filter: `user_id=eq.${userId}` },
        (payload) => s.remoteChanged(Array.isArray(payload.new?.items) ? normalizeLines(payload.new.items) : null))
      .subscribe(status => { if (status === 'SUBSCRIBED') void s.wake(); });
    return () => {
      s.stop();
      syncer.current = null;
      clearTimeout(first);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('focus', onFocus);
      supabase.removeChannel(channel);
    };
  }, [userId, hasProducts, setCart]);

  useEffect(() => { syncer.current?.cartChanged(); }, [cart]);
}
