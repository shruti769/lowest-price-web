import { useMemo, useState } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { AlertTriangle, Bike, ChevronRight, FileText, ShoppingBag, Store, Timer, X } from 'lucide-react';
import { useShop } from '../store/ShopContext';
import { voucherDiscount, voucherEligibility } from '../lib/catalogue';
import { VoucherBox } from '../pages/Cart';
import { QuantityControl } from './ProductCard';
import Summary from './Summary';
import { sgd } from '../lib/format';
import { cartRecommendations, seededRandom, shuffledProducts } from '../lib/cartRecommendations';

// Items in the cart that the chosen delivery/pickup can't take: listed with a one-tap remove (the store
// refuses such orders). Also shown at checkout.
export function ModeConflictNotice({ className = '' }) {
  const { modeConflicts, removeModeConflicts, mode } = useShop();
  if (!modeConflicts.length) return null;
  const pickup = mode === 'STORE_PICKUP';
  return (
    <div role="alert" className={`rounded-xl border border-[#fde68a] bg-[#fffbeb] p-4 text-sm ${className}`}>
      <p className="flex items-center gap-2 font-extrabold text-[#8a5a00]"><AlertTriangle size={16} /> {modeConflicts.length === 1 ? 'This item is' : 'These items are'} not available for {pickup ? 'store pickup' : 'delivery'}</p>
      <ul className="mt-2 list-disc space-y-0.5 pl-5 text-ink">{modeConflicts.map((l) => <li key={l.id}>{l.name}</li>)}</ul>
      <p className="mt-2 text-xs text-muted">{pickup ? 'Switch to delivery to keep them, or remove them to continue.' : 'Switch to store pickup to keep them, or remove them to continue.'}</p>
      <button type="button" onClick={removeModeConflicts} className="mt-3 rounded-lg border border-[#b45309] bg-white px-3 py-1.5 text-xs font-bold text-[#b45309]">Remove {modeConflicts.length === 1 ? 'it' : 'them'}</button>
    </div>
  );
}

// Quick-commerce style cart: grey canvas, white cards, sticky green proceed bar.
export default function CartPanel({ onClose }) {
  const { deliveryOff, cart, totals, cartQuote, basketTotal, mode, setMode, settings, vouchers, voucherCode, user, pickupSelection, catalogue, storeAccepting, modeConflicts } = useShop();
  // One shuffle order per visit: catalogue refreshes (every 30s, live updates) don't reorder the row.
  const [seed] = useState(() => Math.floor(Math.random() * 2 ** 31));
  const shuffled = useMemo(() => shuffledProducts(catalogue.products, seededRandom(seed)), [catalogue.products, seed]);
  const recommendations = cartRecommendations(shuffled, cart);
  const navigate = useNavigate();
  const pickup = mode === 'STORE_PICKUP';
  const voucher = vouchers.find((v) => v.code === voucherCode);
  const eligibleVoucher = voucher && voucherEligibility(voucher, totals.afterBundles).eligible ? voucher : undefined;
  const saved = cart.reduce((n, l) => n + (l.oldPrice ? (l.oldPrice - l.price) * l.quantity : 0), 0);
  const location = useLocation();
  const go = (to, state) => { onClose?.(); navigate(to, { state }); };
  const toMin = settings.minimumOrder - basketTotal;
  // Like the app: a closed or paused store stops delivery only; pickup can be booked for a later time.
  const storeBlocked = !pickup && !storeAccepting;

  return (
    <div className="flex h-full flex-col bg-canvas">
      <div className="flex items-center justify-between bg-white px-5 py-4">
        <h2 className="text-lg font-extrabold">My Cart</h2>
        {onClose && <button onClick={onClose} aria-label="Close cart" className="rounded-full p-1 hover:bg-[#f2f2f2]"><X size={22} /></button>}
      </div>

      {!cart.length ? (
        <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
          <div className="flex h-28 w-28 items-center justify-center rounded-full bg-white"><ShoppingBag size={48} className="text-[#ccc]" /></div>
          <p className="mt-5 text-lg font-extrabold">You don’t have any items in your cart</p>
          <p className="mt-1 text-sm text-muted">Your favourite items are just a click away</p>
          <button onClick={() => go('/')} className="btn-primary mt-6 py-2.5">Start Shopping</button>
        </div>
      ) : (
        <>
          <div className="flex-1 space-y-3 overflow-y-auto p-3">
            {saved > 0 && (
              <div className="flex items-center justify-between rounded-xl bg-[#e5f3ff] px-4 py-2.5 text-sm font-bold text-blue">
                <span>Your total savings</span><span>{sgd(saved)}</span>
              </div>
            )}
            <ModeConflictNotice />
            <div className="rounded-xl bg-white p-4">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#f2f2f2]">{pickup ? <Store size={22} /> : <Timer size={22} />}</span>
                <div className="flex-1">
                  <p className="font-extrabold">{pickup ? (pickupSelection ? `Pickup at ${pickupSelection.hubName}` : 'Store pickup') : 'Home delivery'}</p>
                  <p className="text-xs text-muted">Shipment of {totals.itemCount} item{totals.itemCount === 1 ? '' : 's'}</p>
                </div>
                <button hidden={deliveryOff} onClick={() => setMode(pickup ? 'ONLINE_DELIVERY' : 'STORE_PICKUP')} className="text-xs font-bold text-brand">{pickup ? 'Get delivery' : 'Pick up instead'}</button>
              </div>
              <div className="mt-4 space-y-4">
                {cart.map((item) => (
                  <div key={item.id} className="flex items-center gap-3">
                    <Link to={`/product/${item.id}`} onClick={onClose} className="shrink-0 rounded-lg border border-line p-1"><img src={item.image} alt="" className="h-14 w-14 rounded object-contain" /></Link>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-[13px] leading-tight">{item.name}</p>
                      {item.size && <p className="text-xs text-muted">{item.size}</p>}
                      <p className="mt-0.5 text-[13px] font-extrabold">{sgd(item.price)} {item.oldPrice && <span className="font-normal text-[#999] line-through">{sgd(item.oldPrice)}</span>}</p>
                    </div>
                    <QuantityControl product={item} />
                  </div>
                ))}
              </div>
            </div>

            {recommendations.length > 0 && (
              <div className="rounded-xl bg-white p-4">
                <p className="font-extrabold">Recommended add-ons</p>
                <div className="-mx-1 mt-3 flex gap-3 overflow-x-auto px-1 pb-1">
                  {recommendations.map((p) => (
                    <div key={p.id} className="flex w-32 shrink-0 flex-col rounded-xl border border-line p-2">
                      <Link to={`/product/${p.id}`} onClick={onClose}><img src={p.image} alt="" className="h-20 w-full rounded object-contain" /></Link>
                      <p className="mt-1.5 line-clamp-2 min-h-[2.4em] text-xs leading-tight">{p.name}</p>
                      <p className="mt-1 text-[13px] font-extrabold">{sgd(p.price)} {p.oldPrice && <span className="text-[11px] font-normal text-[#999] line-through">{sgd(p.oldPrice)}</span>}</p>
                      <div className="mt-2"><QuantityControl product={p} /></div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {!pickup && toMin > 0 && settings.smallOrderFeeEnabled && (
              <div className="rounded-xl bg-white p-4 text-sm">
                <p>Add <b>{sgd(toMin)}</b> more to skip the {sgd(settings.smallOrderFee)} small order fee</p>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#eee]"><div className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, (basketTotal / settings.minimumOrder) * 100)}%` }} /></div>
              </div>
            )}

            <VoucherBox />

            <div className="rounded-xl bg-white p-4">
              <p className="mb-3 flex items-center gap-2 font-extrabold"><FileText size={16} /> Bill details</p>
              <Summary totals={totals} pickup={pickup} voucher={eligibleVoucher} quote={cartQuote} totalLabel="Estimated total" />
            </div>
            <div className="rounded-xl bg-white p-4">
              <p className="font-extrabold">Cancellation Policy</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">Orders can be cancelled while they are awaiting payment confirmation. An order can’t be cancelled once a rider is assigned. Reserved points and vouchers are released on cancellation.</p>
            </div>
          </div>
          <div className="bg-white p-3 shadow-[0_-4px_12px_rgba(0,0,0,0.06)]">
            {!user && pickup && <p className="mb-2 text-sm text-muted">Sign in to reserve your pickup and choose PayNow QR or payment at the store.</p>}
            <button disabled={storeBlocked || modeConflicts.length > 0} onClick={() => (user ? go('/checkout') : go('/login?next=/checkout', { background: location }))} className="flex w-full items-center justify-between rounded-xl bg-brand px-4 py-3 text-white transition hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-50">
              <span className="text-left leading-tight"><span className="block font-extrabold">{sgd(cartQuote?.total ?? totals.total - voucherDiscount(eligibleVoucher, totals.afterBundles))}</span><span className="text-[11px] font-semibold uppercase opacity-80">Estimated total</span></span>
              <span className="flex items-center gap-1 font-extrabold">{storeBlocked ? (!settings.storeIsOpen ? 'Store closed' : 'Orders paused') : modeConflicts.length ? 'Remove unavailable items' : user ? 'Proceed' : 'Login to Proceed'} <ChevronRight size={20} /></span>
            </button>
            <p className="mt-2 flex items-center justify-center gap-1 text-[11px] text-muted"><Bike size={12} /> Estimated total · final total at checkout</p>
          </div>
        </>
      )}
    </div>
  );
}
