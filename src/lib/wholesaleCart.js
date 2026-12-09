// Wholesale pack cart rules (no browser or Supabase dependencies, so they can be tested with node).

/** Lines the server prices: [{ id, quantity, wholesale: true }]. Quantity is in packs. */
export const quoteItems = (cart) => cart.map(({ id, quantity }) => ({ id, quantity, wholesale: true }));

/**
 * Adds packs to the cart within the pack's minimum and stock.
 * Returns { cart, error } — error is a message when the change is refused.
 */
export function changePacks(cart, pack, delta) {
  const line = cart.find((l) => l.id === pack.id);
  const have = line?.quantity ?? 0;
  const next = have === 0 && delta > 0 ? Math.max(pack.minimum, delta) : have + delta;
  if (delta > 0 && next > pack.stock) return { cart, error: 'Not enough packs in stock.' };
  if (delta < 0 && next < pack.minimum) return { cart, error: 'Minimum pack quantity reached. Use Remove to delete this item.' };
  return { cart: line ? cart.map((l) => (l.id === pack.id ? { ...l, quantity: next } : l)) : [...cart, { id: pack.id, quantity: next }], error: '' };
}

/** Drops lines for packs no longer on sale and keeps quantities within minimum and stock. */
export function reconcile(cart, packs) {
  const byId = new Map(packs.map((p) => [p.id, p]));
  return cart.flatMap((l) => {
    const p = byId.get(l.id);
    if (!p || p.stock < p.minimum) return [];
    return [{ id: l.id, quantity: Math.min(p.stock, Math.max(p.minimum, Math.floor(Number(l.quantity) || 0))) }];
  });
}
