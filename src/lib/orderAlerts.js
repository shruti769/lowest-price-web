// Order alert rules (no browser or Supabase dependencies, so they can be tested with node).
// Same wording as the app's push messages (push_retail_order / push_wholesale_order / push_pickup_order).

const refOf = (row) => row.orderNumber || String(row.id).slice(0, 8).toUpperCase();

function retail(prev, row) {
  const ref = refOf(row);
  const to = `/orders/${row.id}`;
  const pickup = row.fulfillmentMode === 'STORE_PICKUP';
  const out = [];
  // Cash is marked paid when it is collected: no "preparing" alert then.
  const cashPaid = row.status === 'PAID' && /cash/i.test(row.paidWith || row.payment_method || '');
  if (row.status !== prev.status && !cashPaid) {
    const text = {
      PAID: ['Payment confirmed', `We are preparing your order ${ref}.`],
      COMPLETED: [pickup ? 'Order collected' : 'Order completed', `Thank you for shopping with us. Order ${ref}.`],
      CANCELLED: ['Order cancelled', `Order ${ref} was cancelled.`],
      REFUNDED: ['Order refunded', `Your refund for order ${ref} is on the way.`],
    }[row.status];
    if (text) out.push({ id: `RETAIL:${row.id}:${row.status}`, title: text[0], body: text[1], to });
  }
  if (row.deliveryStatus !== prev.deliveryStatus) {
    const text = {
      RIDER_ASSIGNED: ['Rider assigned', `${row.riderName || 'A rider'} is heading to the store for order ${ref}.`],
      OUT_FOR_DELIVERY: ['Your order is on the way', `Order ${ref} has left the store.`],
      RIDER_ARRIVED: ['Your rider has arrived', `Please meet your rider for order ${ref}.`],
      DELIVERED: ['Order delivered', `Order ${ref} was delivered. Enjoy!`],
    }[row.deliveryStatus];
    // The time keeps a second rider's "Rider assigned" apart from the first one's, and is the same in every tab.
    const alert = text && { id: `RETAIL:${row.id}:${row.deliveryStatus}:${row.deliveryUpdatedAt ?? ''}`, title: text[0], body: text[1], to };
    // Both changed since the last look: payment comes before the delivery, completion after it.
    if (alert && row.status === 'PAID') out.push(alert); else if (alert) out.unshift(alert);
  }
  const edits = row.edits?.length ?? 0;
  if (!out.length && edits > (prev.edits?.length ?? 0))
    out.push({ id: `RETAIL:${row.id}:EDIT:${edits}`, title: 'The store updated your order', body: `Open it to see the changes to order ${ref}.`, to });
  return out;
}

function wholesale(prev, row) {
  const title = row.status !== prev.status && {
    CONFIRMED: 'Wholesale order accepted',
    PREPARING: 'Wholesale order being prepared',
    READY: 'Wholesale order ready',
    OUT_FOR_DELIVERY: 'Wholesale order on the way',
    DELIVERED: 'Wholesale order delivered',
    COLLECTED: 'Wholesale order collected',
    REJECTED: 'Wholesale order not accepted',
    CANCELLED: 'Wholesale order cancelled',
  }[row.status];
  return title ? [{ id: `WHOLESALE:${row.id}:${row.status}`, title, body: `Order ${refOf(row)}.`, to: `/orders/wholesale/${row.id}` }] : [];
}

function pickup(prev, row, { retailRows = [] }) {
  const key = row.request_key ?? '';
  // A wholesale order's own alert already says it is ready.
  if (row.status === prev.status || key.startsWith('wholesale:')) return [];
  const ref = refOf(row);
  const ofRetail = key.startsWith('retail:');
  const text = {
    READY: ['Ready for collection', `Order ${ref} is ready at the store.`],
    // A checkout order has its own alerts for these two.
    ...(ofRetail ? {} : { COLLECTED: ['Order collected', `Thank you for shopping with us. Order ${ref}.`], CANCELLED: ['Order cancelled', `Order ${ref} was cancelled.`] }),
  }[row.status];
  if (!text) return [];
  const order = ofRetail && retailRows.find((r) => r.pickup_order_id === row.id);
  return [{ id: `PICKUP:${row.id}:${row.status}`, title: text[0], body: text[1], to: ofRetail ? (order ? `/orders/${order.id}` : '/orders') : `/orders/pickup/${row.id}` }];
}

const RULES = { retail, wholesale, pickup };

/**
 * Alerts for what changed between two looks at the customer's orders ({ retail, pickup, wholesale }: rows or null).
 * A list that was not loaded before (first look) or failed to load now gives no alerts, and neither do new orders.
 */
export function orderAlerts(before, after) {
  const out = [];
  for (const kind of ['retail', 'pickup', 'wholesale']) {
    if (!before[kind] || !after[kind]) continue;
    const known = new Map(before[kind].map((r) => [r.id, r]));
    for (const row of after[kind]) if (known.has(row.id)) out.push(...RULES[kind](known.get(row.id), row, { retailRows: after.retail ?? [] }));
  }
  return out;
}

/** Adds alerts to the saved list (newest first, at most 30), skipping the ones another tab already added. */
export function addAlerts(list, alerts, createdAt) {
  const fresh = alerts.filter((a, i) => !list.some((x) => x.id === a.id) && alerts.findIndex((x) => x.id === a.id) === i);
  return fresh.length ? [...fresh.map((a) => ({ ...a, createdAt })).reverse(), ...list].slice(0, 30) : list;
}
