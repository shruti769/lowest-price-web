import { supabase } from './supabase';
const storage = localStorage;
export const fingerprint = (items) =>
  JSON.stringify(items.map((i) => [i.id, i.quantity, !!i.wholesale]).sort());
const storageKey = (user, wholesale) =>
  'test-checkout-v1:' + user + ':' + (wholesale ? 'packs' : 'retail');
async function request(body) {
  const { data, error } = await supabase.functions.invoke('razorpay-test', {
    body,
  });
  if (error || !data?.id)
    throw Error(data?.error || 'Cannot verify payment. Retry this checkout.');
  return data;
}
export async function startTest(cart, receipt) {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw Error('Sign in again.');
  const user = session.user.id;
  const name = storageKey(user, !!cart.wholesale);
  const old = JSON.parse((await storage.getItem(name)) || 'null');
  const same = old && JSON.stringify(old.cart) === JSON.stringify(cart);
  const pending = same
    ? old
    : {
        key:
          Date.now().toString(36) + '-' + Math.random().toString(36).slice(2),
        user,
        cart,
        receipt,
      };
  await storage.setItem(name, JSON.stringify(pending));
  const row = await request(
    pending.id
      ? { action: 'status', id: pending.id }
      : {
          action: 'create',
          cart: { ...cart, requestKey: pending.key, receipt: pending.receipt },
        },
  );
  if (['failed', 'expired', 'cancelled'].includes(row.state)) {
    await storage.removeItem(name);
    throw Error('The test link closed. Start a new checkout.');
  }
  await storage.setItem(name, JSON.stringify({ ...pending, id: row.id }));
  return row;
}
// Keep watching when the payment browser closes or a cart sync unmounts checkout.
export function monitorTests(onPaid) {
  let active = true,
    busy = false;
  async function check() {
    if (!active || busy) return;
    busy = true;
    try {
      const user = (await supabase.auth.getSession()).data.session?.user.id;
      if (!user) return;
      for (const wholesale of [false, true]) {
        const name = storageKey(user, wholesale);
        const saved = await storage.getItem(name);
        if (!saved) continue;
        const p = JSON.parse(saved);
        if (!p.id || p.user !== user) continue;
        const row = await request({ action: 'status', id: p.id });
        if (
          !row.order_number &&
          !['cancelled', 'expired', 'failed'].includes(row.state)
        )
          continue;
        if (
          !active ||
          saved !== (await storage.getItem(name)) ||
          (await supabase.auth.getSession()).data.session?.user.id !== user
        )
          continue;
        await storage.removeItem(name);
        if (active && row.order_number) onPaid(row, p.cart);
      }
    } catch {
      /* Temporary connection errors are retried on the next check. */
    } finally {
      busy = false;
    }
  }
  const timer = setInterval(check, 7000);
  void check();
  return {
    check,
    stop: () => {
      active = false;
      clearInterval(timer);
    },
  };
}
