import { useEffect, useState } from 'react';
import { quoteRetail } from './account';

/**
 * The store's own total for the cart (same RPC as checkout, without points, tip or a delivery slot), so the cart
 * includes bundle offers, verified by the server. Null while unknown (guest, checking, refused): the cart then
 * shows its own estimate.
 */
export function useCartQuote(userId, cart, pickup, voucherCode, enabled, campaigns) {
  const [quote, setQuote] = useState(null);
  // Prices are part of the key: a price change is checked again.
  const key = userId && enabled && cart.length ? JSON.stringify([userId, cart.map((l) => [l.id, l.quantity, l.price]), pickup, voucherCode, campaigns]) : '';
  useEffect(() => {
    if (!key) return;
    let alive = true;
    const t = setTimeout(() => {
      const [, lines, atPickup, voucher] = JSON.parse(key);
      quoteRetail(lines.map(([id, quantity]) => ({ id, quantity })), atPickup, voucher, 0, 0)
        .then((q) => { if (alive && q) setQuote({ ...q, pointsToEarn: 0, key }); })
        .catch(() => undefined);
    }, 500);
    return () => { alive = false; clearTimeout(t); };
  }, [key]);
  return key && quote?.key === key ? quote : null;
}
