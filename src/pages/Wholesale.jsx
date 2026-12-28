import { useDeliveryArea } from '../lib/useDeliveryArea';
import TestCheckout from '../components/TestCheckout';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, Check, CheckCircle2, Home as HomeIcon, Loader2, Minus, Package, Plus, Store, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { SIGNED_OUT_EVENT, useShop } from '../store/ShopContext';
import { DeliverySlotPicker, PickupPicker } from '../components/Fulfillment';
import DeliveryAddress from '../components/DeliveryAddress';
import { DETAILS_KEY, deliveryAddressText, readDeliveryDetails } from '../lib/deliveryDetails';
import { isInSingapore } from '../lib/deliveryLocation';
import { pollWhileVisible } from '../lib/pollWhileVisible';
import { dropPassedPickup } from '../lib/pickupTimes';
import { fetchWholesale } from '../lib/wholesale';
import { changePacks, fulfilmentFor, quoteItems, reconcile, withSlotFee } from '../lib/wholesaleCart';
import { readJSON, sgd, writeJSON } from '../lib/format';
import { useDocumentTitle } from '../lib/useDocumentTitle';

// Wholesale packs, like "Wholesale Promo" in the app: packs at bulk prices with a minimum
// quantity, delivered or collected from a store / pickup hub. Prices, stock and the total are checked by
// the server (quote_wholesale_order, book_wholesale_order / book_delivery_order), and the order appears in
// My orders and the admin app.

const CART_KEY = 'lpsg:wholesale-cart';

function PackCard({ pack, quantity, onChange }) {
  const off = pack.regularPrice > pack.price;
  const soldOut = pack.stock < pack.minimum;
  return (
    <div className="card flex flex-col overflow-hidden">
      <div className="relative aspect-square bg-[#f7f7f7]">
        {pack.image ? <img src={pack.image} alt="" loading="lazy" className="h-full w-full object-cover" /> : <Package className="m-auto h-full text-[#ccc]" size={48} />}
        {off && <span className="absolute left-2 top-2 rounded bg-[#ed0870] px-2 py-0.5 text-[11px] font-extrabold text-white">{Math.round((1 - pack.price / pack.regularPrice) * 100)}% OFF</span>}
      </div>
      <div className="flex flex-1 flex-col p-3">
        <p className="line-clamp-2 text-sm font-semibold">{pack.name}</p>
        <p className="mt-0.5 text-xs text-muted">{pack.packSize}</p>
        {pack.delivery !== pack.pickup && <p className="mt-0.5 text-xs font-bold text-[#b54708]">{pack.delivery ? 'Delivery only' : 'Pickup only'}</p>}
        <p className="mt-2"><span className="font-extrabold">{sgd(pack.price)}</span>{off && <span className="ml-1.5 text-xs text-muted line-through">{sgd(pack.regularPrice)}</span>}<span className="text-xs text-muted"> / pack</span></p>
        <p className="text-xs font-semibold text-[#b54708]">Min {pack.minimum} {pack.minimum === 1 ? 'pack' : 'packs'}</p>
        <div className="mt-auto pt-3">
          {soldOut ? <p className="rounded-lg bg-[#f2f4f7] py-2 text-center text-sm font-bold text-muted">Out of stock</p>
            : quantity ? (
              <div className="flex items-center justify-between rounded-lg bg-brand text-white">
                <button aria-label="Fewer packs" onClick={() => onChange(pack, -1)} className="p-2"><Minus size={16} /></button>
                <span className="text-sm font-bold">{quantity} packs</span>
                <button aria-label="More packs" onClick={() => onChange(pack, 1)} className="p-2"><Plus size={16} /></button>
              </div>
            ) : <button onClick={() => onChange(pack, pack.minimum)} className="w-full rounded-lg border border-brand py-2 text-sm font-bold text-brand hover:bg-brand-soft">Add {pack.minimum} {pack.minimum === 1 ? 'pack' : 'packs'}</button>}
        </div>
      </div>
    </div>
  );
}

function Grid({ title, packs, cart, onChange }) {
  if (!packs.length) return null;
  return (
    <section className="mt-8">
      <h2 className="mb-4 text-xl font-extrabold">{title}</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        {packs.map((p) => <PackCard key={p.id} pack={p} quantity={cart.find((l) => l.id === p.id)?.quantity ?? 0} onChange={onChange} />)}
      </div>
    </section>
  );
}

function Checkout({ cart, packsById, onChange, onRemove, onPlaced }) {
  const { deliveryOff, user, storeAccepting, storePaused, storeClosedMessage, pickupSelection, setPickupSelection } = useShop();
  const location = useLocation();
  const [choice, setChoice] = useState('');
  const cartPacks = useMemo(() => cart.map((l) => packsById.get(l.id)).filter(Boolean), [cart, packsById]);
  const { method, pickup: isPickup, problem: blocked } = fulfilmentFor(cartPacks, deliveryOff ? 'PICKUP' : choice);
  // Store and time chosen in the pickup picker (shared with store pickup checkout).
  const pickup = pickupSelection && (pickupSelection.asap || pickupSelection.pickupAt) ? pickupSelection : null;
  // Delivery address and slot (shared with the regular checkout).
  const [details, setDetails] = useState(readDeliveryDetails);
  useEffect(() => { writeJSON(DETAILS_KEY, details); }, [details]);
  const [pickedSlot, setSlot] = useState(null);
  const slot = !isPickup && pickedSlot?.id === details.deliverySlot ? pickedSlot : null;
  const setSlotId = useCallback((id) => setDetails((d) => (d.deliverySlot === id ? d : { ...d, deliverySlot: id })), [setDetails]);
  const [quote, setQuote] = useState(null); // { key, data?, error? }
  const [placing, setPlacing] = useState(false);
  const [placeError, setPlaceError] = useState('');
  const [attempt, setAttempt] = useState(0); // re-checks the total after a failed order, and every 30s
  const placingRef = useRef(false);

  const items = useMemo(() => quoteItems(cart), [cart]);
  const key = JSON.stringify([method, items]);
  const canQuote = !!user && items.length > 0 && !blocked;
  useEffect(() => (canQuote ? pollWhileVisible(() => setAttempt((n) => n + 1), 30000) : undefined), [canQuote]);
  useEffect(() => {
    if (!canQuote) return;
    let alive = true;
    const t = setTimeout(async () => {
      const { data, error } = await supabase.rpc('quote_wholesale_order', { p_items: items, p_pickup: isPickup });
      if (alive) setQuote({ key, data: error ? null : data, error: error ? (error.message || 'Could not check the total.') : '' });
    }, 300);
    return () => { alive = false; clearTimeout(t); };
  }, [key, items, isPickup, canQuote, attempt]);
  const verified = quote?.key === key ? quote : null;
  // The server charges the chosen slot's fee instead of the standard delivery fee.
  const priced = verified?.data ? withSlotFee(verified.data, slot) : null;

  const address = deliveryAddressText(details).trim();
  const missing = isPickup
    ? (!pickup ? 'Choose a store and pickup time.' : '')
    : address.length < 5 ? 'Enter your delivery address.'
      : !/(^|\D)\d{6}(\D|$)/.test(address) ? 'Add your 6-digit postal code to the delivery address.'
        : !slot ? 'Select a delivery slot.' : '';
  const areaIssue = useDeliveryArea(!!user && !isPickup, address, details.pin);
  const problem = !user ? '' : blocked || areaIssue || verified?.error || missing;
  // Like the app: a closed or paused store stops delivery; pickup can still be booked for a later time,
  // only ASAP pickup waits until the pause ends.
  const storeBlocked = isPickup ? !!(storePaused && pickup?.asap) : !storeAccepting;
  const storeMessage = isPickup ? 'The store is not taking ASAP pickups right now. Choose a later pickup time.' : storeClosedMessage;

  const place = async () => {
    if (placingRef.current || problem || !priced || storeBlocked) return;
    if (isPickup && !pickup.asap && new Date(pickup.pickupAt).getTime() <= Date.now()) {
      setPickupSelection(dropPassedPickup(pickup));
      setPlaceError('Your pickup time has passed. Choose a new pickup time.');
      return;
    }
    placingRef.current = true; setPlacing(true); setPlaceError('');
    try {
      const signature = JSON.stringify({ items, selection: isPickup ? pickup : details, total: priced.total });
      const pendingKey = `lpsg:wholesale-pending:${user.id}`;
      const pending = readJSON(pendingKey, null);
      const requestKey = pending?.signature === signature ? pending.key : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      // A retry of an order that did go through must reach the server, which returns that same order.
      if (pending?.signature !== signature) {
        const { data: store } = await supabase.rpc('get_store_status');
        const paused = store?.mode === 'PAUSED' && (!store.pausedUntil || new Date(store.pausedUntil).getTime() > Date.now());
        if (!isPickup && store?.deliveryUntil === null) throw new Error('Delivery is closed outside business hours.');
        if (paused && (!isPickup || pickup.asap)) throw new Error('The store is not taking new orders right now. Please try again later.');
      }
      writeJSON(pendingKey, { signature, key: requestKey });
      const { data, error } = isPickup
        ? await supabase.rpc('book_wholesale_order', {
          p_request_key: requestKey,
          p_order: { items, total: priced.total, fulfillmentMode: 'STORE_PICKUP', source: 'web' },
          p_hub_id: pickup.hubId,
          p_pickup_at: pickup.asap ? null : pickup.pickupAt,
          p_asap: pickup.asap,
        })
        // Refuses the order if the slot is full or its fee changed.
        : await supabase.rpc('book_delivery_order', {
          p_request_key: requestKey,
          p_order: {
            items, total: priced.total, source: 'web',
            deliveryAddress: address, deliverySlot: slot.id, deliveryInstructions: details.deliveryInstructions,
            deliveryLocation: isInSingapore(details.pin) ? details.pin : null,
          },
          p_wholesale: true,
        });
      if (error) throw error;
      localStorage.removeItem(pendingKey);
      onPlaced({ id: data?.id, total: priced.total, delivery: !isPickup, hubName: isPickup ? pickup.hubName : '', slot: slot?.label });
    } catch (e) {
      setPlaceError(e?.message || 'Could not place the order. Please try again.');
      setAttempt((n) => n + 1);
    } finally { placingRef.current = false; setPlacing(false); }
  };

  const rows = priced ? [
    ['Packs', priced.subtotal],
    ...(Number(priced.bundleDiscount) ? [['Bundle savings', -priced.bundleDiscount]] : []),
    ...(Number(priced.deposit) ? [['BCRS deposit', priced.deposit]] : []),
    ...(!isPickup ? [[slot ? 'Delivery' : 'Delivery (estimated)', priced.deliveryFee]] : []),
    ...(Number(priced.platformFee) ? [['Platform fee', priced.platformFee]] : []),
  ] : [];

  return (
    <aside id="wholesale-cart" className="card scroll-mt-40 p-5 lg:sticky lg:top-44 lg:self-start">
      <h2 className="text-lg font-extrabold">Wholesale cart</h2>
      <p className="text-xs text-muted">Separate from your regular cart. Delivery or store pickup.</p>
      {!cart.length ? <p className="mt-5 text-sm text-muted">No packs yet. Add packs to order in bulk.</p> : (
        <>
          <div className="mt-4 max-h-72 space-y-3 overflow-y-auto pr-1">
            {cart.map((l) => {
              const p = packsById.get(l.id);
              if (!p) return null;
              return (
                <div key={l.id} className="flex items-center gap-3">
                  {p.image ? <img src={p.image} alt="" className="h-12 w-12 rounded-lg border border-line object-cover" /> : <Package className="text-muted" />}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{p.name}</p>
                    <p className="text-xs text-muted">{sgd(p.price)} / pack · min {p.minimum}</p>
                    <div className="mt-1 flex items-center gap-2">
                      <button aria-label="Fewer packs" disabled={l.quantity <= p.minimum} onClick={() => onChange(p, -1)} className="rounded border border-line p-1 disabled:opacity-40"><Minus size={13} /></button>
                      <span className="w-6 text-center text-sm font-bold">{l.quantity}</span>
                      <button aria-label="More packs" onClick={() => onChange(p, 1)} className="rounded border border-line p-1"><Plus size={13} /></button>
                      <button aria-label="Remove" onClick={() => onRemove(l.id)} className="ml-auto p-1 text-muted hover:text-[#b91c1c]"><Trash2 size={15} /></button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {!user ? (
            <Link to="/login?next=/wholesale" state={{ background: location }} className="btn-primary mt-5 w-full py-3">Sign in to check out</Link>
          ) : (
            <div className="mt-5 space-y-4 border-t border-line pt-4">
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Delivery or store pickup">
                {[['PICKUP', 'Store pickup', Store], ['DELIVERY', 'Delivery', HomeIcon]].map(([value, label, Icon]) => (
                  <button key={value} type="button" role="radio" aria-checked={method === value} disabled={placing || (deliveryOff && value === "DELIVERY")} onClick={() => setChoice(value)}
                    className={`disabled:opacity-40 flex items-center justify-center gap-2 rounded-xl border p-3 text-sm font-bold transition ${method === value ? 'border-brand bg-brand-soft/60 text-brand' : 'border-line hover:border-brand'}`}><Icon size={16} /> {label}</button>
                ))}
              </div>
              {isPickup ? (
                <div>
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">Pick up from</p>
                  <PickupPicker />
                </div>
              ) : (
                <>
                  <DeliveryAddress details={details} setDetails={setDetails} />
                  <DeliverySlotPicker value={details.deliverySlot} onChange={setSlotId} onSelectionChange={setSlot} />
                </>
              )}
              {priced && !blocked && (
                <div className="space-y-1.5 border-t border-line pt-3 text-sm">
                  {rows.map(([label, v]) => <div key={label} className="flex justify-between"><span className="text-muted">{label}</span><span>{Number(v) < 0 ? `−${sgd(-v)}` : sgd(Number(v))}</span></div>)}
                  <div className="flex justify-between pt-1 text-lg font-extrabold"><span>Total</span><span>{sgd(Number(priced.total))}</span></div>
                  <p className="text-xs text-muted">The store confirms the order. Placing it does not take payment: {isPickup ? 'pay at the store when you collect' : 'pay when your order is delivered'} (cash or PayNow).</p>
                </div>
              )}
              {!verified && !blocked && <p className="flex items-center gap-2 text-xs text-muted"><Loader2 size={13} className="animate-spin" /> Checking the total with the store…</p>}
              {problem && <p className="text-sm font-semibold text-[#b54708]">{problem}</p>}
              {placeError && <p className="rounded-xl border border-[#fecaca] bg-[#fef2f2] p-3 text-sm font-semibold text-[#991b1b]">{placeError}</p>}
              {storeBlocked && <p className="rounded-xl border border-[#fecaca] bg-[#fef2f2] p-3 text-sm font-semibold text-[#991b1b]">{storeMessage}</p>}
              <TestCheckout key={JSON.stringify({items,pickup:isPickup,wholesale:true,slot:slot?.id})} cart={{total:problem||storeBlocked?0:priced?.total,hub:pickup?.hubName,items,pickup:isPickup,wholesale:true,slot:slot?.id}} />
              <button disabled={placing || !!problem || !priced || storeBlocked} onClick={place} className="btn-primary w-full py-3.5">
                {placing ? <><Loader2 size={18} className="animate-spin" /> Placing order…</> : <>Place wholesale order{priced && !blocked ? ` · ${sgd(Number(priced.total))}` : ''}</>}
              </button>
            </div>
          )}
        </>
      )}
    </aside>
  );
}

export default function WholesalePage() {
  useDocumentTitle('Wholesale packs');
  const { catalogue, notify } = useShop();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [category, setCategory] = useState('');
  const [cart, setCart] = useState(() => readJSON(CART_KEY, []));
  const [placed, setPlaced] = useState(null);
  const packsRef = useRef(null);

  const load = useCallback(async () => {
    try { setData(await fetchWholesale()); setError(''); }
    catch (e) { setError(e.message); }
  }, []);
  useEffect(() => {
    const first = setTimeout(load, 0);
    const timer = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 30000);
    return () => { clearTimeout(first); clearInterval(timer); };
  }, [load]);

  // Keep the saved pack cart in line with live stock and minimums.
  const packs = useMemo(() => data?.packs ?? [], [data]);
  const liveCart = useMemo(() => (data ? reconcile(cart, packs) : cart), [cart, packs, data]);
  useEffect(() => { writeJSON(CART_KEY, liveCart); }, [liveCart]);
  // Signing out empties the pack cart (shared computers), like the regular cart.
  useEffect(() => {
    const clear = () => setCart([]);
    window.addEventListener(SIGNED_OUT_EVENT, clear);
    window.addEventListener('test-packs-cleared',clear);
    return () => { window.removeEventListener(SIGNED_OUT_EVENT, clear); window.removeEventListener('test-packs-cleared',clear); };
  }, []);
  const packsById = useMemo(() => new Map(packs.map((p) => [p.id, p])), [packs]);

  const change = (pack, delta) => {
    const result = changePacks(liveCart, pack, delta);
    if (result.error) notify(result.error);
    else { if (!liveCart.some((l) => l.id === pack.id)) notify(`${pack.name} added to wholesale cart`); setCart(result.cart); }
  };
  const remove = (id) => setCart(liveCart.filter((l) => l.id !== id));

  if (placed) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-[#effaf3]"><CheckCircle2 size={56} className="text-price" /></div>
        <h1 className="mt-6 text-3xl font-extrabold">Wholesale order placed!</h1>
        <p className="mt-2 text-muted">Total {sgd(placed.total)}. {placed.delivery ? `We’ll deliver it to your address${placed.slot ? ` (${placed.slot} SGT)` : ''}.` : `Collect it from ${placed.hubName || 'the store'} at your pickup time.`} The store will confirm your order and payment.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link to="/orders" className="btn-primary">My orders <ArrowRight size={18} /></Link>
          <button onClick={() => setPlaced(null)} className="btn-ghost">Back to wholesale</button>
        </div>
      </div>
    );
  }

  const page = data?.page;
  const categoryName = new Map(catalogue.categories.map((c) => [c.id, c.name]));
  const categoryIds = [...new Set(packs.map((p) => p.categoryId))].filter((id) => categoryName.has(id));
  const pick = (ids) => (ids ?? []).map((id) => packsById.get(id)).filter(Boolean);
  const best = pick(page?.bestDeals);
  const popular = pick(page?.popularPacks);
  const itemCount = liveCart.reduce((n, l) => n + l.quantity, 0);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-[#0c831f] via-[#1aa035] to-[#5cc45a] text-white md:flex">
        <div className="flex-1 p-7 md:p-10">
          {page?.badge && <span className="rounded bg-white/20 px-2 py-1 text-xs font-extrabold uppercase">{page.badge}</span>}
          <h1 className="mt-3 text-3xl font-extrabold md:text-4xl">{page?.title || 'Wholesale packs'}</h1>
          <p className="mt-2 max-w-lg text-white/85">{page?.subtitle || 'Buy in bulk at lower prices per pack. Minimum pack quantities apply.'}</p>
          <button onClick={() => packsRef.current?.scrollIntoView({ behavior: 'smooth' })} className="mt-5 rounded-xl bg-white px-5 py-3 font-bold text-brand">{page?.button || 'Shop bulk deals'}</button>
        </div>
        {page?.image && <img src={page.image} alt="" className="h-48 w-full object-cover md:h-auto md:w-2/5" />}
      </div>

      {itemCount > 0 && (
        <a href="#wholesale-cart" className="mt-4 flex items-center justify-between rounded-xl bg-brand-soft p-3 text-sm font-bold text-brand lg:hidden">
          <span>{itemCount} packs in wholesale cart</span><span>Check out ↓</span>
        </a>
      )}

      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_380px]">
        <div ref={packsRef} className="scroll-mt-40">
          {error && !data && <p className="py-10 text-center text-muted">{error} <button onClick={load} className="font-bold text-brand">Retry</button></p>}
          {!data && !error && <Loader2 className="mx-auto my-16 animate-spin text-muted" />}
          {data && !page && <p className="py-10 text-center text-muted">Wholesale shopping is currently unavailable.</p>}
          {data && page && (
            <>
              {categoryIds.length > 1 && (
                <div className="flex flex-wrap gap-2">
                  {[['', 'All packs'], ...categoryIds.map((id) => [id, categoryName.get(id)])].map(([id, name]) => (
                    <button key={id || 'all'} onClick={() => setCategory(id)} className={`rounded-full border px-4 py-2 text-sm font-bold ${category === id ? 'border-brand bg-brand text-white' : 'border-line hover:border-brand'}`}>{name}</button>
                  ))}
                </div>
              )}
              {!packs.length && <p className="py-10 text-center text-muted">No wholesale packs right now. Check back soon!</p>}
              {category ? <Grid title={categoryName.get(category)} packs={packs.filter((p) => p.categoryId === category)} cart={liveCart} onChange={change} /> : (
                <>
                  <Grid title="Best deals" packs={best} cart={liveCart} onChange={change} />
                  <Grid title="Popular packs" packs={popular} cart={liveCart} onChange={change} />
                  <Grid title={best.length || popular.length ? 'All packs' : 'Wholesale packs'} packs={packs} cart={liveCart} onChange={change} />
                </>
              )}
              {page.benefits?.filter(Boolean).length > 0 && (
                <div className="card mt-10 p-6">
                  <h2 className="text-lg font-extrabold">{page.benefitsTitle}</h2>
                  <ul className="mt-3 space-y-2 text-sm text-[#555]">{page.benefits.filter(Boolean).map((b, i) => <li key={i} className="flex gap-2"><Check size={16} className="mt-0.5 shrink-0 text-price" />{b}</li>)}</ul>
                </div>
              )}
            </>
          )}
        </div>
        <Checkout cart={liveCart} packsById={packsById} onChange={change} onRemove={remove} onPlaced={(order) => { setCart([]); setPlaced(order); window.scrollTo(0, 0); }} />
      </div>
    </div>
  );
}
