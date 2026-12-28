import { BCRS_DEPOSIT } from './format.js';

// Mirror public.bundle_quote for guests and while a signed-in quote is pending.
// Prices are merchandise only, in cents. Each unit can contribute to just one deal.
export function previewBundleDiscount(lines, campaigns) {
  const prices = new Map(lines.map(line => [line.id, line.cents]));
  const remaining = new Map(lines.map(line => [line.id, line.quantity]));
  const candidates = campaigns.map(deal => {
    const needed = deal.kind === 'same' ? deal.qty : 1;
    const available = () => Math.floor(Math.min(...deal.ids.map(id => remaining.get(id) ?? 0)) / needed);
    const regular = needed * deal.ids.reduce((sum, id) => sum + (prices.get(id) ?? 0), 0);
    const amount = Math.round(deal.amount * 100);
    const saving = Math.min(regular, deal.method === 'percentage'
      ? Math.round(regular * amount / 10000)
      : deal.method === 'fixed' ? amount : regular - amount);
    return { deal, needed, available, saving, potential: saving * available() };
  }).filter(candidate => candidate.potential > 0)
    .sort((a, b) => b.potential - a.potential || b.saving - a.saving || a.deal.id.localeCompare(b.deal.id));

  let discount = 0;
  for (const { deal, needed, available, saving } of candidates) {
    const sets = available();
    if (!sets) continue;
    for (const id of deal.ids) remaining.set(id, (remaining.get(id) ?? 0) - sets * needed);
    discount += sets * saving;
  }
  return discount / 100;
}

export function cartTotals(items, pickup, settings, campaigns = []) {
  const itemCount = items.reduce((n, i) => n + i.quantity, 0);
  const subtotal = items.reduce((n, i) => n + i.price * i.quantity, 0);
  const bundleDiscount = previewBundleDiscount(items.map(i => ({
    id: i.id, quantity: i.quantity, cents: Math.round(i.price * 100),
  })), campaigns);
  const afterBundles = Math.max(0, Math.round((subtotal - bundleDiscount) * 100) / 100);
  const bcrsDeposit = items.reduce((n, i) => n + (i.bcrsContainerCount ?? 0) * BCRS_DEPOSIT * i.quantity, 0);
  const free = pickup || subtotal <= 0;
  const deliveryFee = free ? 0 : settings.deliveryFee;
  const platformFee = free ? 0 : settings.platformFee;
  const smallOrderFee = !free && settings.smallOrderFeeEnabled && afterBundles < settings.minimumOrder ? settings.smallOrderFee : 0;
  return { itemCount, subtotal, bundleDiscount, afterBundles, bcrsDeposit, deliveryFee, platformFee, smallOrderFee, total: afterBundles + bcrsDeposit + deliveryFee + platformFee + smallOrderFee };
}
