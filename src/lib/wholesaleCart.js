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

/**
 * Delivery or pickup for the cart's packs. `choice` is what the customer picked ('' = nothing yet).
 * blocked: packs that can't be ordered that way; problem: the message for them.
 */
export function fulfilmentFor(packs, choice) {
  const pickupOnly = packs.filter((p) => !p.delivery);
  const deliveryOnly = packs.filter((p) => !p.pickup);
  const method = choice || (deliveryOnly.length && !pickupOnly.length ? 'DELIVERY' : 'PICKUP');
  const pickup = method === 'PICKUP';
  const blocked = pickup ? deliveryOnly : pickupOnly;
  const canSwitch = !(pickup ? pickupOnly : deliveryOnly).length;
  const problem = blocked.length
    ? `${blocked.map((p) => p.name).join(', ')} can’t be ordered for ${pickup ? 'store pickup' : 'delivery'}. Remove ${blocked.length === 1 ? 'it' : 'them'}${canSwitch ? ` or choose ${pickup ? 'delivery' : 'store pickup'}` : ''} to continue.`
    : '';
  return { method, pickup, blocked, problem };
}

/** The server's quote with the chosen slot's fee in place of the standard delivery fee. */
export function withSlotFee(quote, slot) {
  if (!slot) return quote;
  const deliveryFee = Number(slot.fee) || 0;
  return { ...quote, deliveryFee, total: Math.round((Number(quote.total) - Number(quote.deliveryFee || 0) + deliveryFee) * 100) / 100 };
}
