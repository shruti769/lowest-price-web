import LivePayment from '../components/LivePayment';
import PayNowPayment from '../components/PayNowPayment';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, ChevronRight, CircleDashed, ClipboardList, Loader2, PackageCheck, RotateCcw, Trash2, XCircle } from 'lucide-react';
import { useShop } from '../store/ShopContext';
import { supabase } from '../lib/supabase';
import { cancelMyOrder, cancelRetailOrder, fetchMyOrders, hideMyOrder, fetchPickupOrder, fetchRetailOrder, fetchWholesaleOrder, isCash, paymentLabel } from '../lib/account';
import { FALLBACK_IMAGE } from '../lib/catalogue';
import { pollWhileVisible } from '../lib/pollWhileVisible';
import RiderLiveMap from '../components/RiderLiveMap';
import RateRider from '../components/RateRider';
import ReportProblem from '../components/ReportProblem';
import DeliveryPhoto from '../components/DeliveryPhoto';
import StoreChatLink from '../components/StoreChatLink';
import { formatDate, sgd } from '../lib/format';
import { useDocumentTitle } from '../lib/useDocumentTitle';

const BADGE = {
  ACTIVE: 'bg-brand-soft text-brand',
  DELIVERED: 'bg-[#effaf3] text-price',
  CANCELLED: 'bg-[#fef2f2] text-[#b91c1c]',
};

export function OrdersPage() {
  useDocumentTitle('My orders');
  const { user, authReady, addToCart, productById, notify } = useShop();
  const [tests,setTests]=useState([]);
  const confirmed=useLocation().state?.testOrder;
  const [orders, setOrders] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0); // Retry
  const [tab, setTab] = useState('ALL');
  const userId = user?.id ?? null;
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    let soon;
    const load = () => {
      supabase.rpc('list_test_orders').then(({data,error})=>{if(alive&&!error)setTests(data??[])});
      return fetchMyOrders(userId)
      .then((o) => { if (alive) { setOrders(o); setLoadError(o.incomplete ? 'Some of your orders could not be loaded.' : ''); } })
      .catch(() => alive && setLoadError('Could not load your orders. Check your connection and try again.'));
    };
    const reload = () => { clearTimeout(soon); soon = setTimeout(load, 300); };
    load();
    const stop = pollWhileVisible(load, 15000);
    // New orders (e.g. placed in the app) and status changes from the store show up straight away
    // (polling stays as a fallback).
    const ch = supabase.channel(`web-orders:${userId}:${Math.random().toString(36).slice(2)}`);
    for (const table of ['retail_orders', 'pickup_orders', 'wholesale_orders'])
      for (const event of ['INSERT', 'UPDATE'])
        ch.on('postgres_changes', { event, schema: 'public', table, filter: `user_id=eq.${userId}` }, reload);
    ch.subscribe();
    return () => { alive = false; stop(); clearTimeout(soon); supabase.removeChannel(ch); };
  }, [userId, attempt]);

  if (!authReady) return null;
  if (!user) return <Navigate to="/login?next=/orders" replace />;

  // Reports what was really added: wholesale packs, products no longer sold, out of stock (or delivery-only
  // in pickup mode) are skipped.
  const reorder = (items) => {
    // Checkout re-checks gift eligibility: never re-buy a free item.
    const lines = (items ?? []).filter((i) => !i.freeItem);
    let added = 0;
    for (const i of lines) { const p = !i.wholesale && productById.get(i.id); if (p && addToCart(p, i.quantity, { silent: true })) added++; }
    const skipped = lines.length - added;
    notify(!added ? 'These items are no longer available'
      : skipped ? `${added} of ${lines.length} items added to your cart · ${skipped} unavailable`
        : `${added} item${added === 1 ? '' : 's'} added to your cart`);
  };
  const deleteOrder = async (o) => {
    if (!window.confirm('Delete this order? It will be removed from your order history on the website and app. The store keeps its record.')) return;
    try {
      await hideMyOrder(o);
      setOrders((list) => (list ?? []).filter((x) => x.key !== o.key));
      notify('Order deleted');
    } catch (e) {
      notify(e?.message || 'Could not delete the order. Please try again.');
    }
  };
  const visible = (orders ?? []).filter((o) => tab === 'ALL' || o.status === tab);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="text-2xl font-extrabold md:text-3xl">My orders</h1>
      <div className="mt-5 flex gap-2">
        {[['ALL', 'All'], ['ACTIVE', 'Active'], ['DELIVERED', 'Completed'], ['CANCELLED', 'Cancelled']].map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`rounded-full px-4 py-2 text-sm font-bold ${tab === k ? 'bg-ink text-white' : 'bg-[#f2f4f7] text-muted'}`}>{l}</button>
        ))}
      </div>
      <div className="mt-6 space-y-4">
        {loadError && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#fecaca] bg-[#fef2f2] p-4 text-sm font-semibold text-[#991b1b]">
            <span>{loadError}</span>
            <button onClick={() => setAttempt((n) => n + 1)} className="flex items-center gap-1.5 rounded-lg border border-[#fca5a5] bg-white px-3 py-1.5 font-bold"><RotateCcw size={14} /> Retry</button>
          </div>
        )}
        {tab==='ALL'&&tests.map(r=><article key={r.order_number} className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <h2 className="font-bold">{confirmed===r.order_number?'Test order confirmed · ':''}{r.order_number}</h2>
          <p className="my-2 text-sm">{r.kind} · {r.mode} · {r.slot} · {formatDate(r.placed_at)}</p>
          {r.items.map((item,i)=><p key={i}>{item.quantity} × {item.name}</p>)}
          <p className="mt-3 font-bold">Paid {sgd(r.amount/100)}{r.refunded?' · Refunded '+sgd(r.refunded/100):''}</p>
          <p className="text-sm">Test only · No real fulfilment</p>
        </article>)}
        {orders === null ? (loadError ? null : <p className="flex items-center gap-2 text-muted"><Loader2 className="animate-spin" size={18} /> Loading orders…</p>)
          : !visible.length ? (loadError || (tab==='ALL' && tests.length) ? null : (
            <div className="py-16 text-center">
              <ClipboardList className="mx-auto text-[#bbb]" size={48} />
              <p className="mt-4 text-lg font-bold">No orders yet</p>
              <Link to="/" className="btn-primary mt-6">Start shopping</Link>
            </div>
          )) : visible.map((o) => (
            <div key={o.key} className="card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-extrabold">{o.orderNumber ?? o.id ?? o.key}</p>
                  <p className="text-xs text-muted">{formatDate(o.placedAt)} · {o.fulfillmentMode === 'STORE_PICKUP' ? 'Store pickup' : o.kind === 'wholesale' ? 'Wholesale' : 'Delivery'}</p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${BADGE[o.status]}`}>{o.status === 'DELIVERED' ? 'COMPLETED' : o.status}</span>
              </div>
              <div className="mt-4 flex items-center gap-2">
                {(o.items ?? []).slice(0, 5).map((i, n) => <img key={n} src={i.image || FALLBACK_IMAGE} alt={i.name} title={i.name} className="h-12 w-12 rounded-lg border border-line object-cover" />)}
                {(o.items?.length ?? 0) > 5 && <span className="text-sm font-bold text-muted">+{o.items.length - 5}</span>}
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                <p className="text-sm text-muted">{o.itemCount ?? o.items?.length} items · <b className="text-ink">{sgd(o.total)}</b></p>
                <div className="flex gap-2">
                  {o.status !== 'ACTIVE' && (o.retailOrderId || o.wholesaleOrderId || o.bookingId) && <button onClick={() => void deleteOrder(o)} aria-label={`Delete order ${o.orderNumber ?? ''}`} className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-sm font-bold text-[#b91c1c] hover:border-[#b91c1c]"><Trash2 size={15} /> Delete</button>}
                  <button onClick={() => reorder(o.items)} className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-sm font-bold hover:border-brand hover:text-brand"><RotateCcw size={15} /> Reorder</button>
                  {(o.retailOrderId || o.wholesaleOrderId || o.bookingId) && <Link to={o.retailOrderId ? `/orders/${o.retailOrderId}` : o.wholesaleOrderId ? `/orders/wholesale/${o.wholesaleOrderId}` : `/orders/pickup/${o.bookingId}`} className="flex items-center gap-1 rounded-lg bg-brand px-3 py-2 text-sm font-bold text-white">Track <ChevronRight size={15} /></Link>}
                </div>
              </div>
            </div>
          ))}
      </div>
    </div>
  );
}

const STATUS_COPY = {
  PENDING: 'Awaiting payment confirmation',
  PAID: 'Payment confirmed · preparing order',
  COMPLETED: 'Order completed',
  CANCELLED: 'Order cancelled',
  REFUNDED: 'Order refunded',
};

const partStatus = { accepted: 'Assigned', picked_up: 'Out for delivery', arrived: 'Arrived', delivered: 'Delivered', cancelled: 'Cancelled' };

function SplitTracking({ orderId, parts }) {
  return (
    <section aria-label="Split delivery" className="my-4 space-y-3">
      <h3 className="font-bold">Two deliveries · one delivery fee</h3>
      {parts.map(part => (
        <article key={part.ref} className="rounded-xl border border-green-100 bg-green-50 p-4">
          <div className="flex flex-wrap justify-between gap-2 font-bold">
            <span>{part.ref} · {part.rider}</span>
            <span className="text-green-800">{partStatus[part.status] ?? part.status}</span>
          </div>
          <ul className="mt-2 text-sm">
            {part.items.map((item, index) => <li key={index}>{item.quantity} × {item.name}</li>)}
          </ul>
          {['accepted', 'picked_up', 'arrived'].includes(part.status) && <RiderLiveMap orderId={orderId} part={part.part} />}
        </article>
      ))}
    </section>
  );
}

// Rider progress, mirrored onto the order by the backend when a rider is dispatched.
const RIDER_COPY = {
  FINDING_RIDER: '🛵 Finding a rider for your order',
  RIDER_ASSIGNED: '🛵 Rider is on the way to the store',
  OUT_FOR_DELIVERY: '🛵 Your order is on the way',
  RIDER_ARRIVED: '📍 Your rider has arrived',
  DELIVERED: '✅ Delivered',
};

// Each order gets its own page state: opening another order (e.g. from the bell) starts fresh.
export function OrderDetail() {
  const { id } = useParams();
  return <RetailDetail key={id} id={id} />;
}

function RetailDetail({ id }) {
  useDocumentTitle('Order status');
  const { user, authReady, refreshWallet } = useShop();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // Results that arrive after leaving this order (or switching to another one) are dropped.
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, [id]);
  const refresh = useCallback(() => fetchRetailOrder(id)
    .then((o) => { if (alive.current) { setOrder(o); setError(''); } })
    .catch((e) => { if (alive.current) setError(e.message); }), [id]);
  const userId = user?.id ?? null;
  useEffect(() => {
    if (!userId) return;
    refresh();
    const stop = pollWhileVisible(refresh, 15000);
    const ch = supabase.channel(`web-retail:${id}:${Math.random().toString(36).slice(2)}`).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'retail_orders', filter: `id=eq.${id}` }, refresh).subscribe();
    return () => { stop(); supabase.removeChannel(ch); };
  }, [id, userId, refresh]);

  if (!authReady) return null;
  if (!user) return <Navigate to={`/login?next=/orders/${id}`} replace />;

  const cancel = async () => {
    if (!window.confirm('Cancel this order? Reserved points and voucher availability will be released.')) return;
    setBusy(true);
    try { await cancelRetailOrder(id); await refresh(); refreshWallet(); } catch (e) { if (alive.current) setError(e.message || 'Could not cancel'); } finally { if (alive.current) setBusy(false); }
  };

  const snap = order?.order_snapshot;
  const parts = snap?.splitDeliveries;
  const primary = parts?.find(part => part.part === 1);
  const steps = ['PENDING', 'PAID', 'COMPLETED'];
  const idx = order ? steps.indexOf(order.status) : -1;
  const cancelled = order && ['CANCELLED', 'REFUNDED'].includes(order.status);
  // Once a rider has the order the store refuses a cancel (cash on delivery), so the customer is sent to the chat.
  const riderHasOrder = ['RIDER_ASSIGNED', 'OUT_FOR_DELIVERY', 'RIDER_ARRIVED', 'DELIVERED'].includes(snap?.deliveryStatus);
  // Cash orders stay pending until the rider hands in the cash: there is no payment to wait for or reservation to lose.
  const cashMessage = primary?.status === 'delivered' ? 'Cash collected'
    : primary ? `Pay ${sgd(snap.total)} in cash only to ${primary.rider} (${primary.ref})`
      : `Please pay the rider ${sgd(snap?.total)} in cash`;
  const payRider = order?.status === 'PENDING' && riderHasOrder && isCash(snap?.paidWith ?? order.payment_method);
  const payment = paymentLabel(snap, ['PAID', 'COMPLETED', 'REFUNDED'].includes(order?.status));

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <Link to="/orders" className="flex items-center gap-1 text-sm font-bold text-brand"><ArrowLeft size={16} /> Orders</Link>
      <h1 className="mt-4 text-2xl font-extrabold md:text-3xl">Order status</h1>
      <p className="mt-1 select-all text-xs text-muted">{snap?.orderNumber ?? snap?.id ? `${snap?.orderNumber ?? snap?.id} · ` : ''}{id}</p>
      {error && <button onClick={refresh} className="mt-4 text-sm text-[#b91c1c]">{error} · Retry</button>}
      {!order ? <p className="mt-8 flex items-center gap-2 text-muted"><Loader2 className="animate-spin" size={18} /> Loading…</p> : (
        <>
          <div className="card mt-6 p-6">
            <p className={`text-xl font-extrabold ${cancelled ? 'text-[#b91c1c]' : ''}`}>{payRider ? cashMessage : STATUS_COPY[order.status] ?? order.status}</p>
            {!cancelled && (
              <div className="mt-6 flex items-center">
                {['Placed', 'Confirmed', 'Completed'].map((label, i) => (
                  <div key={label} className="flex flex-1 items-center last:flex-none">
                    <div className="flex flex-col items-center gap-1">
                      {i <= idx ? <CheckCircle2 className="text-price" size={28} /> : <CircleDashed className="text-[#ccc]" size={28} />}
                      <span className={`text-xs font-bold ${i <= idx ? 'text-ink' : 'text-muted'}`}>{label}</span>
                    </div>
                    {i < 2 && <span className={`mx-2 mb-5 h-0.5 flex-1 ${i < idx ? 'bg-price' : 'bg-line'}`} />}
                  </div>
                ))}
              </div>
            )}
            {cancelled && <XCircle className="mt-4 text-[#b91c1c]" size={32} />}
            {!cancelled && !!parts?.length && <SplitTracking orderId={id} parts={parts} />}
            {!parts?.length && !cancelled && RIDER_COPY[snap?.deliveryStatus] && (
              <p className="mt-6 rounded-xl bg-brand-soft px-4 py-3 text-sm font-bold text-brand-dark">
                {RIDER_COPY[snap.deliveryStatus]}{snap.riderName && snap.deliveryStatus !== 'FINDING_RIDER' ? ` · ${snap.riderName}` : ''}
              </p>
            )}
            {!parts?.length && !cancelled && ['RIDER_ASSIGNED', 'OUT_FOR_DELIVERY', 'RIDER_ARRIVED'].includes(snap?.deliveryStatus) && <RiderLiveMap orderId={id} />}
            {snap?.deliveryStatus === 'DELIVERED' && <DeliveryPhoto key={id} orderId={id} />}
            {snap?.deliveryStatus === 'DELIVERED' && <RateRider orderId={id} />}
            {snap?.deliverySlot && <p className="mt-6 text-sm"><b>Delivery:</b> {snap.deliverySlot} SGT</p>}
            {snap?.deliveryAddress && <p className="mt-1 text-sm"><b>Address:</b> {snap.deliveryAddress}</p>}
            {snap?.pickup?.hubName && <p className="mt-1 text-sm"><b>Pickup:</b> {snap.pickup.hubName}</p>}
            {order.status==='PENDING' && (snap?.paidWith??order.payment_method)==='Card'&&<LivePayment key={id} id={id} onPaid={refresh}/>}
            {order.status==='PENDING' && order.payment_method==='PayNow'&&<PayNowPayment key={id} orderId={id} onReported={refresh}/>}
            {payment && <p className="mt-1 text-sm"><b>Payment:</b> {payment}</p>}
          </div>
          {!!snap?.edits?.length && (
            <div className="mt-4 rounded-2xl bg-[#eef4ff] p-5 text-sm">
              <p className="text-base font-extrabold text-[#1d4ed8]">The store updated your order</p>
              {snap.edits.map((e, k) => (
                <div key={k} className="mt-3">
                  {(e.changes ?? []).map((c, j) => <p key={j}>• {c}</p>)}
                  <p className="mt-1 text-xs text-muted">Total {sgd(e.oldTotal)} → {sgd(e.newTotal)}{e.refund ? ` · ${sgd(e.refund)} refunded` : ''}</p>
                </div>
              ))}
              {Number(snap.balanceDue ?? 0) > 0 && <p className="mt-3 font-bold text-[#8a5a00]">Extra to pay: {sgd(snap.balanceDue)}. Please pay this when you receive your order.</p>}
              {Number(snap.balanceDue ?? 0) < 0 && <p className="mt-3 font-bold text-price">Refund of {sgd(-Number(snap.balanceDue))} is on the way to you.</p>}
            </div>
          )}
          <div className="card mt-4 divide-y divide-line">
            {(snap?.items ?? []).map((i, n) => (
              <div key={n} className="flex items-center gap-3 p-4">
                {i.image && <img src={i.image} alt="" className="h-12 w-12 rounded-lg border border-line object-cover" />}
                <div className="flex-1 text-sm">
                  <p>{i.quantity} × {i.name}</p>
                  <ItemBadge was={itemWas(snap?.originalItems, i.id)} quantity={i.quantity} />
                </div>
                {i.price != null && <p className="text-sm font-bold">{sgd(Number(String(i.price).replace(/[^0-9.]/g, '')) * i.quantity)}</p>}
              </div>
            ))}
            {(snap?.originalItems ?? []).filter((o) => !(snap?.items ?? []).some((i) => i.id === o.id)).map((o, n) => (
              <p key={`removed-${n}`} className="p-4 text-sm text-muted line-through">{o.quantity} × {o.name} · Removed</p>
            ))}
            <div className="flex justify-between p-4 text-lg font-extrabold"><span>Total</span><span>{sgd(snap?.total)}</span></div>
          </div>
          <div className="card mt-4 flex gap-6 p-5 text-sm">
            <p className="flex items-center gap-2"><PackageCheck size={18} className="text-brand" /> Points redeemed: <b>{order.redeemed_points}</b></p>
            <p>Points earned: <b>{order.earned_points}</b></p>
          </div>
          <StoreChatLink />
          <ReportProblem kind="RETAIL" orderId={id} userId={user.id} canReport={['PAID', 'COMPLETED', 'REFUNDED'].includes(order.status)} />
          {order.status === 'PENDING' && (
            <div className="mt-4 rounded-2xl bg-[#fffbeb] p-5 text-sm">
              <p className="text-muted">{payRider ? '' : `Reservation expires ${new Date(order.expires_at).toLocaleString('en-SG')}. `}Points are earned after payment and completion.</p>
              {riderHasOrder
                ? <Link to="/help?chat=1" className="mt-3 inline-block font-bold text-brand">{snap.deliveryStatus === 'DELIVERED' ? 'Your order was delivered — chat with the store if something is wrong' : 'Your rider is on the way — chat with the store to cancel'} →</Link>
                : <button disabled={busy} onClick={cancel} className="mt-3 font-bold text-[#b91c1c]">{busy ? 'Cancelling…' : 'Cancel order'}</button>}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// Quantity before the store's first change: undefined = no badge, null = added by the store.
const itemWas = (original, id) => {
  if (!Array.isArray(original) || !id) return undefined;
  const o = original.find((x) => x.id === id);
  return o ? Number(o.quantity) : null;
};

function ItemBadge({ was, quantity }) {
  if (was === null) return <span className="mt-1 inline-block rounded-md bg-[#e8f5e9] px-2 py-0.5 text-xs font-bold text-[#0c831f]">Added by the store</span>;
  if (was != null && was !== Number(quantity)) return <span className="mt-1 inline-block rounded-md bg-[#fff4e5] px-2 py-0.5 text-xs font-bold text-[#b45309]">Quantity updated · was {was}</span>;
  return null;
}

// Shared loader for the wholesale and store-pickup detail pages: live on status changes, polling as a fallback.
function usePolledRow(fetcher, table, id, userId) {
  const reload = useRef(() => undefined);
  const [row, setRow] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    const load = () => fetcher(id).then((r) => { if (alive) { setRow(r); setError(''); } }).catch(() => alive && setError('Could not refresh status. Retrying…'));
    reload.current = load;
    load();
    const stop = pollWhileVisible(load, 15000);
    const ch = supabase.channel(`web-${table}:${id}:${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table, filter: `id=eq.${id}` }, load)
      .subscribe();
    return () => { alive = false; stop(); supabase.removeChannel(ch); };
  }, [fetcher, table, id, userId]);
  return [row, error, useCallback(() => reload.current(), [])];
}

// Cancel with a confirm step. The server's own message is shown when it refuses (e.g. the store just accepted it).
function CancelMyOrder({ kind, id, onDone }) {
  const { notify } = useShop();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const cancel = async () => {
    if (busy || !window.confirm('Cancel this order? This cannot be undone.')) return;
    setBusy(true); setError('');
    // Also as a toast: after a refusal the refreshed order may no longer show this box.
    try { await cancelMyOrder(kind, id); } catch (e) { setError(e.message); notify(e.message, 5000); }
    await onDone();
    setBusy(false);
  };
  return (
    <div className="mt-4 rounded-2xl bg-[#fffbeb] p-5 text-sm">
      <p className="text-muted">You can cancel this order until the store starts on it.</p>
      {error && <p role="alert" className="mt-2 font-semibold text-[#b91c1c]">{error}</p>}
      <button disabled={busy} onClick={cancel} className="mt-3 font-bold text-[#b91c1c]">{busy ? 'Cancelling…' : 'Cancel order'}</button>
    </div>
  );
}

function ItemsCard({ items, unit = '' }) {
  return (
    <div className="card mt-4 divide-y divide-line">
      {(items ?? []).map((i, n) => (
        <div key={n} className="flex items-center gap-3 p-4">
          {i.image && <img src={i.image} alt="" className="h-12 w-12 rounded-lg border border-line object-cover" />}
          <p className="flex-1 text-sm">{i.quantity}{unit} × {i.name}</p>
        </div>
      ))}
    </div>
  );
}

const WHOLESALE_COPY = {
  PENDING: 'Awaiting store acceptance',
  CONFIRMED: 'Order accepted',
  PREPARING: 'Preparing your packs',
  OUT_FOR_DELIVERY: 'Out for delivery',
  COLLECTED: 'Collected',
  DELIVERED: 'Delivered',
  REJECTED: 'Order rejected',
  CANCELLED: 'Order cancelled',
};

export function WholesaleOrderDetail() {
  const { id } = useParams();
  return <WholesaleDetail key={id} id={id} />;
}

function WholesaleDetail({ id }) {
  useDocumentTitle('Wholesale order');
  const { user, authReady } = useShop();
  const [row, error, reload] = usePolledRow(fetchWholesaleOrder, 'wholesale_orders', id, user?.id ?? null);
  if (!authReady) return null;
  if (!user) return <Navigate to={`/login?next=/orders/wholesale/${id}`} replace />;
  const snap = row?.order_snapshot;
  const closed = row && ['REJECTED', 'CANCELLED'].includes(row.status);
  const label = row?.status === 'READY' ? (snap?.pickup ? 'Ready for pickup' : 'Ready for dispatch') : WHOLESALE_COPY[row?.status] ?? row?.status;
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <Link to="/orders" className="flex items-center gap-1 text-sm font-bold text-brand"><ArrowLeft size={16} /> Orders</Link>
      <h1 className="mt-4 text-2xl font-extrabold md:text-3xl">Wholesale order</h1>
      <p className="mt-1 select-all text-xs text-muted">{snap?.orderNumber ?? snap?.id ? `${snap?.orderNumber ?? snap?.id} · ` : ''}{id}</p>
      {error && <p className="mt-4 text-sm text-[#b91c1c]">{error}</p>}
      {!row ? <p className="mt-8 flex items-center gap-2 text-muted"><Loader2 className="animate-spin" size={18} /> Loading…</p> : (
        <>
          <div className="card mt-6 p-6">
            <p className={`text-xl font-extrabold ${closed ? 'text-[#b91c1c]' : ''}`}>{label}</p>
            {!closed && (
              <p className={`mt-2 text-sm font-bold ${snap?.paymentStatus === 'PAID' ? 'text-price' : 'text-muted'}`}>
                {snap?.paymentStatus === 'PAID' ? `Paid${snap.paidWith ? ` · ${paymentLabel(snap, true)}` : ''}` : row.fulfillment === 'DELIVERY' ? 'Pay when your order is delivered (cash or PayNow)' : 'Pay at the store when you collect (cash or PayNow)'}
              </p>
            )}
            {row.reason && <p className="mt-3 text-sm text-[#b91c1c]">{row.reason}</p>}
            {snap?.deliverySlot && <p className="mt-6 text-sm"><b>Slot:</b> {snap.deliverySlot} SGT</p>}
            {snap?.pickup?.hubName ? <p className="mt-1 text-sm"><b>Pickup:</b> {snap.pickup.hubName}</p>
              : snap?.deliveryAddress && <p className="mt-1 text-sm"><b>Address:</b> {snap.deliveryAddress}</p>}
          </div>
          <ItemsCard items={snap?.items} unit=" packs" />
          {snap?.total != null && <div className="card mt-4 flex justify-between p-4 text-lg font-extrabold"><span>Total</span><span>{sgd(snap.total)}</span></div>}
          <StoreChatLink />
          {snap?.paymentStatus!=='PAID'&&['CONFIRMED','PREPARING','READY'].includes(row.status)&&<LivePayment key={id} id={id} kind="wholesale" onPaid={reload}/>}
          <ReportProblem kind="WHOLESALE"  orderId={id} userId={user.id} canReport={!['PENDING', 'REJECTED', 'CANCELLED'].includes(row.status)} />
          {row.status === 'PENDING' && <CancelMyOrder kind="WHOLESALE" id={id} onDone={reload} />}
        </>
      )}
    </div>
  );
}

const PICKUP_COPY = { CONFIRMED: 'Order confirmed', READY: 'Ready for collection', COLLECTED: 'Collected', CANCELLED: 'Cancelled' };

export function PickupOrderDetail() {
  const { id } = useParams();
  return <PickupDetail key={id} id={id} />;
}

function PickupDetail({ id }) {
  useDocumentTitle('Store pickup order');
  const { user, authReady } = useShop();
  const [row, error, reload] = usePolledRow(fetchPickupOrder, 'pickup_orders', id, user?.id ?? null);
  if (!authReady) return null;
  if (!user) return <Navigate to={`/login?next=/orders/pickup/${id}`} replace />;
  const snap = row?.order_snapshot;
  // Bookings made by a checkout or wholesale order are cancelled through that order.
  const standalone = row && !snap?.wholesale && !/^(retail|wholesale):/.test(row.request_key ?? '');
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <Link to="/orders" className="flex items-center gap-1 text-sm font-bold text-brand"><ArrowLeft size={16} /> Orders</Link>
      <h1 className="mt-4 text-2xl font-extrabold md:text-3xl">Store pickup</h1>
      <p className="mt-1 select-all text-xs text-muted">{snap?.orderNumber ?? snap?.id ? `${snap?.orderNumber ?? snap?.id} · ` : ''}{id}</p>
      {error && <p className="mt-4 text-sm text-[#b91c1c]">{error}</p>}
      {!row ? <p className="mt-8 flex items-center gap-2 text-muted"><Loader2 className="animate-spin" size={18} /> Loading…</p> : (
        <>
          <div className="card mt-6 p-6">
            <p className={`text-xl font-extrabold ${row.status === 'CANCELLED' ? 'text-[#b91c1c]' : ''}`}>{PICKUP_COPY[row.status] ?? row.status}</p>
            {snap?.pickup?.hubName && <p className="mt-6 text-sm"><b>Pickup:</b> {snap.pickup.hubName}</p>}
            {snap?.pickup?.address && <p className="mt-1 text-sm">{snap.pickup.address}</p>}
            {snap?.pickup?.pickupAt && <p className="mt-1 text-sm"><b>Time:</b> {new Date(snap.pickup.pickupAt).toLocaleString('en-SG', { timeZone: 'Asia/Singapore' })} SGT</p>}
            {snap?.paidWith && <p className="mt-1 text-sm"><b>Payment:</b> {paymentLabel({ ...snap, fulfillmentMode: 'STORE_PICKUP' }, snap.paymentStatus === 'PAID')}</p>}
          </div>
          <ItemsCard items={snap?.items} />
          {snap?.total != null && <div className="card mt-4 flex justify-between p-4 text-lg font-extrabold"><span>Total</span><span>{sgd(snap.total)}</span></div>}
          {/* report_order_issue accepts RETAIL and WHOLESALE orders only, so pickup bookings get the store chat. */}
          <StoreChatLink />
          {standalone && row.status === 'CONFIRMED' && <CancelMyOrder kind="PICKUP" id={id} onDone={reload} />}
        </>
      )}
    </div>
  );
}
