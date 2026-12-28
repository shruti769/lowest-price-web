import { Info } from 'lucide-react';
import { sgd } from '../lib/format';
import { voucherDiscount } from '../lib/catalogue';

function Row({ label, value, green, total, hint }) {
  return (
    <div className={`flex items-center justify-between gap-4 ${total ? 'pt-1 text-lg font-extrabold' : 'text-sm'}`}>
      <span className={`flex items-center gap-1 ${total ? '' : 'text-muted'}`}>{label}{hint && <span title={hint}><Info size={13} /></span>}</span>
      <span className={green ? 'font-bold text-price' : total ? '' : 'font-semibold'}>{value}</span>
    </div>
  );
}

// Mirrors the app's OrderSummary. When a server quote is present every row comes from it, so the rows
// always add up to the total that is charged (e.g. bottle deposit per container, not per item).
// `totalLabel`: the cart shows an estimate ("Estimated total"); checkout shows the verified "Total to pay".
export default function Summary({ totals: local0, pickup, voucher, quote, tip = 0, deliveryFeeOverride, totalLabel = 'Total to pay' }) {
  const totals = quote ? {
    ...local0,
    subtotal: Number(quote.subtotal ?? local0.subtotal),
    bcrsDeposit: Number(quote.bcrsDeposit ?? local0.bcrsDeposit),
    smallOrderFee: Number(quote.smallOrderFee ?? local0.smallOrderFee),
    platformFee: Number(quote.platformFee ?? local0.platformFee),
  } : local0;
  const deliveryFee = pickup ? 0 : quote?.deliveryFee ?? deliveryFeeOverride ?? totals.deliveryFee;
  const vDiscount = quote ? quote.voucherDiscount : voucherDiscount(voucher, totals.afterBundles);
  const lDiscount = quote?.loyaltyDiscount ?? 0;
  const bDiscount = quote ? Number(quote.bundleDiscount ?? 0) : totals.bundleDiscount ?? 0;
  // Complimentary item the server adds when the order meets a free-gift promotion's minimum spend.
  const gift = quote?.freeItem;
  const local = Math.max(0, totals.subtotal + totals.smallOrderFee + totals.platformFee + deliveryFee - vDiscount - lDiscount - bDiscount) + totals.bcrsDeposit + (pickup ? 0 : tip);
  const total = quote?.total ?? local;
  return (
    <div className="space-y-2.5">
      <Row label={`Basket total (${totals.itemCount} ${totals.itemCount === 1 ? 'item' : 'items'})`} value={sgd(totals.subtotal)} />
      {gift && (
        <div className="flex items-center gap-2.5 rounded-xl bg-[#eaf8f1] p-3">
          {gift.image && <img src={gift.image} alt="" className="h-12 w-12 shrink-0 rounded-lg bg-white object-contain" />}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-[#12653c]">Free item · 1 × {gift.name}</p>
            <p className="mt-0.5 text-xs text-[#365b48]">Minimum spend of {sgd(gift.minimumSpend)} met</p>
          </div>
          <span className="text-sm font-bold text-[#12653c]">{sgd(0)}</span>
        </div>
      )}
      {/* One row per bundle the server applied; older quotes only carry the combined bundleDiscount. */}
      {quote?.bundles?.length
        ? quote.bundles.map((deal) => <Row key={deal.id} green label={`Bundle ×${deal.sets} · ${String(deal.name ?? '').split(' · ')[0]}`} value={`-${sgd(deal.savings)}`} />)
        : bDiscount > 0 && <Row green label="Bundle offer" value={`-${sgd(bDiscount)}`} />}
      {vDiscount > 0 && <Row green label="Voucher discount" value={`-${sgd(vDiscount)}`} />}
      {lDiscount > 0 && <Row green label="Loyalty discount" value={`-${sgd(lDiscount)}`} />}
      <Row green label={pickup ? 'Store pickup' : 'Delivery fee'} value={pickup || deliveryFee === 0 ? 'FREE' : sgd(deliveryFee)} />
      {!pickup && totals.smallOrderFee > 0 && <Row label="Small order fee" hint="Applies to delivery orders below the minimum order value" value={sgd(totals.smallOrderFee)} />}
      {totals.bcrsDeposit > 0 && <Row label="Total BCRS Deposit" hint="Refundable beverage container deposit" value={sgd(totals.bcrsDeposit)} />}
      {!pickup && totals.platformFee > 0 && <Row label="Platform fee" value={sgd(totals.platformFee)} />}
      {!pickup && tip > 0 && <Row label="Rider tip" value={sgd(tip)} />}
      <div className="border-t border-dashed border-line pt-2.5"><Row total label={totalLabel} value={sgd(total)} /></div>
      {quote?.pointsToEarn > 0 && <p className="text-right text-xs font-semibold text-price">You’ll earn {quote.pointsToEarn} loyalty points</p>}
    </div>
  );
}
