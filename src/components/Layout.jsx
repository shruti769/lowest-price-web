import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Loader2, Bell, BellOff, Check, ChevronDown, ChevronRight, Headphones, Heart, LogOut, Package, Search, ShoppingCart, Store, Tag, Trash2, Truck, User } from 'lucide-react';
import { useShop } from '../store/ShopContext';
import { searchProducts } from '../lib/catalogue';
import { supabase } from '../lib/supabase';
import { sgd } from '../lib/format';
import { useOrderAlerts } from '../lib/useOrderAlerts';
import CartPanel from './CartPanel';
import StoreStatusBanner from './StoreStatusBanner';

export function Logo({ className = 'h-10' }) {
  return <img src="/img/brand-logo.png" alt="Lowest Price SG Mart" className={`${className} w-auto object-contain`} />;
}

function useClickOutside(ref, onOut) {
  useEffect(() => {
    const h = (e) => ref.current && !ref.current.contains(e.target) && onOut();
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [ref, onOut]);
}

function DeliveryPicker() {
  const { deliveryOff, mode, setMode, settings, pickupSelection } = useShop();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useClickOutside(ref, () => setOpen(false));
  const pickup = mode === 'STORE_PICKUP';
  return (
    <div ref={ref} className="relative min-w-0">
      <button onClick={() => setOpen((v) => !v)} className="flex min-w-0 items-center text-left">
        <span className="min-w-0">
          <span className="block text-[15px] font-extrabold leading-tight text-[#1f1f1f] md:text-[17px]">{pickup ? 'Store pickup' : 'Home delivery'}</span>
          <span className="flex items-center gap-0.5 truncate text-xs text-[#666] md:text-[12.5px]">
            <span className="truncate">{pickup ? (pickupSelection?.hubName ?? 'Choose a pickup hub') : `${settings.deliveryFee === 0 ? 'Free delivery' : `Delivery ${sgd(settings.deliveryFee)}`} · Min S$${settings.minimumOrder}`}</span>
            <ChevronDown size={14} className={`shrink-0 transition ${open ? 'rotate-180' : ''}`} />
          </span>
        </span>
      </button>
      {open && (
        <div className="absolute left-0 top-full z-50 mt-3 w-80 rounded-2xl border border-line bg-white p-2 shadow-[0_12px_32px_rgba(0,0,0,0.12)]">
          <p className="px-3 pb-1.5 pt-2 text-[11px] font-bold uppercase tracking-wider text-muted">How do you want your order?</p>
          {[['ONLINE_DELIVERY', Truck, 'Online delivery', 'Choose an express or scheduled slot at checkout'], ['STORE_PICKUP', Store, 'Store pickup', 'No delivery fee · collect from the store']].map(([k, Icon, t, s]) => {
            const on = mode === k;
            return (
              <button key={k} disabled={deliveryOff && k === "ONLINE_DELIVERY"} onClick={() => { setMode(k); setOpen(false); }} className={`flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left transition ${on ? 'border-brand/40 bg-brand-soft' : 'border-transparent hover:bg-[#f7f7f7]'}`}>
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${on ? 'bg-brand text-white' : 'bg-[#f1f1f1] text-[#666]'}`}><Icon size={19} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-extrabold leading-tight text-ink">{t}</span>
                  <span className="mt-0.5 block text-xs leading-snug text-muted">{s}</span>
                </span>
                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${on ? 'border-brand bg-brand text-white' : 'border-[#d4d4d4]'}`}>{on && <Check size={12} strokeWidth={3.5} />}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function SearchBox({ autoFocus, onDone }) {
  const { catalogue, settings } = useShop();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [hint, setHint] = useState(0);
  const hints = useMemo(() => {
    const h = [...settings.searchSuggestions, ...catalogue.products.slice(0, 6).map((p) => p.name)].filter(Boolean);
    return h.length ? h : ['milk', 'bread', 'eggs', 'rice'];
  }, [settings.searchSuggestions, catalogue.products]);
  useEffect(() => { const t = setInterval(() => setHint((i) => i + 1), 2500); return () => clearInterval(t); }, []);
  const results = useMemo(() => (q.trim() ? searchProducts(catalogue.products, q).slice(0, 7) : []), [q, catalogue.products]);
  const go = (to) => { navigate(to); setQ(''); setOpen(false); onDone?.(); };

  return (
    <form onSubmit={(e) => { e.preventDefault(); if (q.trim()) go(`/search?q=${encodeURIComponent(q.trim())}`); }} className="relative w-full">
      <Search size={18} className="absolute left-5 top-1/2 -translate-y-1/2 text-[#777]" />
      <input
        value={q}
        autoFocus={autoFocus}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        aria-label="Search"
        className="peer h-12 w-full rounded-xl border border-[#efefef] bg-[#f8f8f8] pl-12 pr-5 text-sm outline-none transition focus:border-[#d6d6d6] focus:bg-white focus:shadow-[0_4px_16px_rgba(0,0,0,0.06)]"
      />
      {!q && (
        <span className="pointer-events-none absolute left-12 top-1/2 -translate-y-1/2 overflow-hidden text-sm text-[#828282]">
          Search “<span key={hint % hints.length} className="inline-block animate-rise">{hints[hint % hints.length]}</span>”
        </span>
      )}
      {open && q.trim() && (
        <div className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-xl border border-line bg-white shadow-xl">
          {results.length ? (
            <div className="max-h-[70vh] overflow-y-auto py-1">
              {results.map((p) => (
                <button type="button" key={p.id} onMouseDown={() => go(`/product/${p.id}`)} className="flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-[#f7f7f7]">
                  <img src={p.image} alt="" className="h-10 w-10 rounded-lg border border-line object-contain" />
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{p.name}</span><span className="text-xs text-muted">{p.size ?? p.category}</span></span>
                  <span className="text-sm font-extrabold">{sgd(p.price)}</span>
                </button>
              ))}
              <button type="submit" className="flex w-full items-center justify-between border-t border-line px-4 py-3 text-sm font-bold text-brand hover:bg-[#f7f7f7]">
                Show all results for “{q.trim()}” <ChevronRight size={16} />
              </button>
            </div>
          ) : (
            <p className="p-5 text-center text-sm text-muted">No products found for “{q.trim()}”</p>
          )}
        </div>
      )}
    </form>
  );
}

// "Read up to" time for notifications. Shared contract with the app: signed in, it is kept on the account
// (auth user metadata `notifications_read_at`, ISO string) so it follows the customer across devices, plus a copy
// in this browser; guests keep it in this browser only. The later of the two counts.
const readKey = (userId) => `lpsg:notifications-read:${userId ?? 'guest'}`;
const readStoredMs = (key) => {
  try { const v = localStorage.getItem(key); const ms = v ? new Date(v).getTime() : 0; return Number.isFinite(ms) ? ms : 0; } catch { return 0; }
};
const isoMs = (iso) => { const ms = iso ? new Date(iso).getTime() : 0; return Number.isFinite(ms) ? ms : 0; };

// Same grouping as the app's notifications screen: Today, Yesterday, then the date.
function notificationDayLabel(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Earlier';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  const daysAgo = Math.round((today.getTime() - day.getTime()) / 86400000);
  if (daysAgo === 0) return 'Today';
  if (daysAgo === 1) return 'Yesterday';
  return date.toLocaleDateString('en-SG', { day: 'numeric', month: 'short', ...(date.getFullYear() === today.getFullYear() ? {} : { year: 'numeric' }) });
}

function Notifications({ orderAlerts }) {
  const { announcements: fromStore, user } = useShop();
  const { orderAlertList, browserAlerts } = orderAlerts;
  // Updates of the customer's own orders (this browser only) together with the store's notifications.
  const announcements = useMemo(() => [...orderAlertList.map((a) => ({ ...a, category: 'ORDERS' })), ...fromStore].sort((a, b) => isoMs(b.createdAt) - isoMs(a.createdAt)), [orderAlertList, fromStore]);
  const [open, setOpen] = useState(false);
  const key = readKey(user?.id);
  const [marked, setMarked] = useState({}); // key -> ms, marked read in this tab
  const readAt = Math.max(marked[key] ?? readStoredMs(key), isoMs(user?.user_metadata?.notifications_read_at));
  const isUnread = (a) => isoMs(a.createdAt) > readAt;
  const unread = announcements.some(isUnread);
  const markAllRead = () => {
    const iso = new Date().toISOString();
    setMarked((m) => ({ ...m, [key]: new Date(iso).getTime() }));
    try { localStorage.setItem(key, iso); } catch { /* storage unavailable */ }
    if (user) supabase.auth.updateUser({ data: { notifications_read_at: iso } }).catch(() => undefined);
  };
  const [tab, setTab] = useState('ALL');
  // Admin sets each notification's category to ORDERS, OFFERS or ACCOUNT (customer_announcements check);
  // only tabs that have notifications are shown.
  const categoryOf = (a) => String(a.category ?? '').toUpperCase();
  const tabs = ['ALL', ...['ORDERS', 'OFFERS', 'ACCOUNT'].filter((t) => announcements.some((a) => categoryOf(a) === t))];
  const current = tabs.includes(tab) ? tab : 'ALL';
  const visible = current === 'ALL' ? announcements : announcements.filter((a) => categoryOf(a) === current);
  const ref = useRef(null);
  useClickOutside(ref, () => setOpen(false));
  return (
    <div ref={ref} className="relative">
      <button aria-label="Notifications" onClick={() => setOpen((v) => !v)} className="relative flex h-10 w-10 items-center justify-center rounded-full text-[#333] transition hover:bg-[#f4f4f4]">
        <Bell size={19} />
        {unread && <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full border-2 border-white bg-alert" />}
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-[min(340px,90vw)] rounded-2xl border border-line bg-white p-3 shadow-xl">
          <div className="flex items-center justify-between px-1 pb-2">
            <p className="font-extrabold">Notifications</p>
            {unread && <button onClick={markAllRead} className="text-xs font-extrabold text-brand">MARK ALL READ</button>}
          </div>
          <div className="mb-2 flex gap-1 border-b border-line">
            {tabs.map((t) => (
              <button key={t} onClick={() => setTab(t)} className={`-mb-px border-b-2 px-2.5 py-1.5 text-xs font-extrabold ${current === t ? 'border-brand text-brand' : 'border-transparent text-muted'}`}>{t}</button>
            ))}
          </div>
          <div className="max-h-96 space-y-2 overflow-y-auto">
            {visible.length ? groupByDay(visible).map((g) => (
              <div key={g.label} className="space-y-2">
                <p className="flex items-center gap-1.5 px-1 pt-1 text-[11px] font-extrabold uppercase tracking-wider text-muted">
                  {g.label}{g.items.some(isUnread) && <span className="h-1.5 w-1.5 rounded-full bg-alert" />}
                </p>
                {g.items.map((a) => {
                  const cls = `block rounded-xl p-3 ${isUnread(a) ? 'bg-brand-soft/60' : 'bg-[#f8f8f8]'}`;
                  const inner = (
                    <>
                      <p className="flex items-center gap-1.5 text-sm font-bold">{isUnread(a) && <span className="h-2 w-2 shrink-0 rounded-full bg-brand" aria-label="Unread" />}{a.title}</p>
                      <p className="mt-0.5 text-xs text-muted">{a.body}</p>
                    </>
                  );
                  return a.to ? <Link key={a.id} to={a.to} onClick={() => setOpen(false)} className={cls}>{inner}</Link> : <div key={a.id} className={cls}>{inner}</div>;
                })}
              </div>
            )) : <div className="py-8 text-center text-sm text-muted"><BellOff className="mx-auto mb-2 text-[#ccc]" />No notifications yet</div>}
          </div>
          {browserAlerts.supported && (
            <button onClick={browserAlerts.toggle} aria-pressed={browserAlerts.on} className="mt-2 flex w-full items-center gap-2 border-t border-line px-1 pt-2.5 text-left text-xs font-bold text-brand">
              {browserAlerts.on ? <BellOff size={14} /> : <Bell size={14} />}{browserAlerts.on ? 'Turn off browser alerts for my orders' : 'Turn on browser alerts for my orders'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function groupByDay(items) {
  const groups = [];
  for (const a of items) {
    const label = notificationDayLabel(a.createdAt);
    const g = groups.find((x) => x.label === label);
    if (g) g.items.push(a); else groups.push({ label, items: [a] });
  }
  return groups;
}

function AccountMenu() {
  const { user, signOut, profile, storeChat } = useShop();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useClickOutside(ref, () => setOpen(false));
  const location = useLocation();
  if (!user) return <Link to="/login" state={{ background: location }} className="hidden px-2 text-[16px] font-semibold text-[#333] transition hover:text-ink md:block">Login</Link>;
  const initial = (profile?.fullName || 'A').trim().charAt(0).toUpperCase();
  return (
    <div ref={ref} className="relative hidden md:block">
      <button onClick={() => setOpen((v) => !v)} className="flex items-center gap-2 px-2 text-[16px] font-semibold text-[#333] transition hover:text-ink">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-soft text-[13px] font-extrabold text-brand">{initial}</span>{storeChat.message && <span className="h-2 w-2 rounded-full bg-alert" aria-label="New message from the store" />}
        Account <ChevronDown size={15} className={`transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-3 w-60 rounded-2xl border border-line bg-white p-2 shadow-xl">
          <p className="px-3 pb-2 pt-1 text-sm font-extrabold">{profile?.fullName || 'My Account'}<span className="block text-xs font-normal text-muted">{user.phone ? `+${user.phone.replace(/^\+/, '')}` : ''}</span></p>
          {[['/orders', Package, 'My Orders'], ['/wishlist', Heart, 'Wishlist'], ['/offers', Tag, 'Offers & Vouchers'], ['/account', User, 'Account & Points'], ['/help', Headphones, 'Help & chat'], ['/delete-account', Trash2, 'Delete account']].map(([to, Icon, l]) => (
            <Link key={to} to={to} onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-[#f7f7f7]"><Icon size={16} className="text-muted" /> {l}{to === '/help' && storeChat.message && <span className="ml-auto h-2 w-2 rounded-full bg-alert" aria-label="New message from the store" />}</Link>
          ))}
          <button onClick={() => { signOut(); setOpen(false); }} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-[#b91c1c] hover:bg-[#fef2f2]"><LogOut size={16} /> Log out</button>
        </div>
      )}
    </div>
  );
}

function Header({ onOpenCart, orderAlerts }) {
  const { totals, basketTotal, user, storeChat } = useShop();
  const location = useLocation();
  const [mobileSearch, setMobileSearch] = useState(false);
  return (
    <header className="sticky top-0 z-40 border-b border-[#e3e3e3] bg-white shadow-[0_4px_16px_-6px_rgba(15,23,42,0.12)]">
      <div className="flex h-[72px] items-center gap-3 px-4 md:h-20 md:gap-0 md:px-0">
        <Link to="/" className="flex h-full shrink-0 items-center md:w-44 md:justify-center md:border-r md:border-[#eee]"><Logo className="h-9 md:h-12" /></Link>
        <div className="min-w-0 flex-1 md:shrink-0 md:flex-none md:px-8"><DeliveryPicker /></div>
        <div className="hidden flex-1 md:block md:max-w-3xl"><SearchBox /></div>
        <div className="flex items-center gap-1 md:ml-auto md:gap-4 md:pl-6 md:pr-6">
          <Notifications orderAlerts={orderAlerts} />
          <AccountMenu />
          <Link to={user ? '/account' : '/login'} state={user ? undefined : { background: location }} aria-label="Account" className="relative flex h-10 w-10 items-center justify-center rounded-full bg-[#f4f4f4] md:hidden"><User size={20} />{storeChat.message && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-alert" aria-label="New message from the store" />}</Link>
          <button onClick={onOpenCart} className={`hidden h-12 items-center gap-2.5 rounded-xl px-4 transition md:flex ${totals.itemCount ? 'bg-brand text-white hover:bg-brand-dark' : 'bg-[#f1f1f1] text-[#555] hover:bg-[#e8e8e8]'}`}>
            <ShoppingCart size={20} />
            {totals.itemCount ? (
              <span className="text-left leading-tight"><span className="block text-[12px] font-bold">{totals.itemCount} item{totals.itemCount > 1 ? 's' : ''}</span><span className="block text-[13px] font-extrabold">{sgd(basketTotal)}</span></span>
            ) : <span className="text-sm font-extrabold">My Cart</span>}
          </button>
        </div>
      </div>
      <div className="px-4 pb-3 md:hidden">
        <button onClick={() => setMobileSearch(true)} className="flex h-11 w-full items-center gap-3 rounded-xl border border-[#efefef] bg-[#f8f8f8] px-4 text-sm text-[#828282]"><Search size={18} className="text-[#444]" /> Search for products</button>
      </div>
      {mobileSearch && (
        <div className="fixed inset-0 z-50 bg-white p-3 md:hidden">
          <div className="flex items-center gap-2">
            <button aria-label="Back" onClick={() => setMobileSearch(false)} className="flex h-11 w-9 shrink-0 items-center justify-center"><ArrowLeft /></button>
            <SearchBox autoFocus onDone={() => setMobileSearch(false)} />
          </div>
        </div>
      )}
    </header>
  );
}

function Footer() {
  return (
    <footer className="mt-16 border-t border-line bg-white pb-28 pt-12 md:pb-5">
      <div className="mx-auto max-w-[1280px] px-4">
        <div className="max-w-md">
          <div>
            <h4 className="text-lg font-extrabold">Useful links</h4>
            <ul className="mt-4 grid grid-cols-2 gap-y-2.5 text-sm text-[#666]">
              {[['/offers', 'Offers'], ['/wholesale', 'Wholesale packs'], ['/orders', 'My orders'], ['/wishlist', 'Wishlist'], ['/account', 'Loyalty points'], ['/categories', 'All categories'], ['/help', 'Help & support']].map(([to, l]) => <li key={to}><Link to={to} className="hover:text-ink">{l}</Link></li>)}
            </ul>
          </div>
        </div>
        <div className="mt-10 flex flex-col gap-6 border-t border-line pt-8 md:flex-row md:items-end md:justify-between">
          <div className="flex flex-col gap-2.5">
            <Logo className="h-11 self-start" />
            <p className="text-xs text-[#888]">© {new Date().getFullYear()} Lowest Price SG Mart · All prices in SGD</p>
          </div>
          <div className="flex flex-col gap-1.5 md:items-end md:text-right">
            <span className="flex items-center gap-3 self-start text-sm font-semibold text-[#666] md:self-end">
              <Link to="/terms" className="transition hover:text-ink">Terms &amp; Conditions</Link>
              <span className="h-3.5 w-px bg-[#d4d4d4]" />
              <Link to="/privacy" className="transition hover:text-ink">Privacy Policy</Link>
            </span>
            <p className="text-xs text-[#888]">These Terms and Conditions are governed by the laws of Singapore</p>
          </div>
        </div>
      </div>
    </footer>
  );
}

function MobileCartBar({ onOpenCart }) {
  const { totals, basketTotal, cart } = useShop();
  const { pathname } = useLocation();
  if (!totals.itemCount || ['/cart', '/checkout'].some((p) => pathname.startsWith(p))) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 p-3 md:hidden">
      <button onClick={onOpenCart} className="flex w-full items-center gap-3 rounded-xl bg-brand px-3 py-2.5 text-white shadow-[0_6px_20px_rgba(12,131,31,0.35)]">
        <span className="flex -space-x-3">
          {cart.slice(0, 3).map((l) => <img key={l.id} src={l.image} alt="" className="h-9 w-9 rounded-lg border-2 border-white bg-white object-contain" />)}
        </span>
        <span className="flex-1 text-left leading-tight"><span className="block text-sm font-extrabold">View cart</span><span className="text-xs opacity-90">{totals.itemCount} item{totals.itemCount > 1 ? 's' : ''} · {sgd(basketTotal)}</span></span>
        <ChevronRight />
      </button>
    </div>
  );
}

function CartDrawer({ open, onClose }) {
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [open]);
  return (
    <div className={`fixed inset-0 z-50 ${open ? '' : 'pointer-events-none invisible'}`}>
      <div onClick={onClose} className={`absolute inset-0 bg-black/60 transition-opacity ${open ? 'opacity-100' : 'opacity-0'}`} />
      <aside className={`absolute right-0 top-0 h-full w-full max-w-[400px] shadow-2xl transition-transform duration-300 ${open ? 'translate-x-0' : 'translate-x-full'}`}>
        {open && <CartPanel onClose={onClose} />}
      </aside>
    </div>
  );
}

function Toast() {
  const { toast } = useShop();
  if (!toast) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex justify-center px-4 md:bottom-8">
      <div className="animate-rise rounded-xl bg-[#1f1f1f] px-5 py-3 text-sm font-semibold text-white shadow-2xl">{toast}</div>
    </div>
  );
}

export default function Layout() {
  const { pathname } = useLocation();
  const [cartOpen, setCartOpen] = useState(false);
  const navigate = useNavigate();
  const { settings, user, authReady, notify, mode } = useShop();
  const orderAlerts = useOrderAlerts({ userId: user?.id ?? null, authReady, notify, navigate });
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  const openCart = () => (window.innerWidth < 768 ? navigate('/cart') : setCartOpen(true));
  // Like the app: store closed / paused only stops delivery. Pickup can still be booked for a later time
  // (the pickup time picker says when the store is offline and offers no ASAP while paused).
  const pickup = mode === 'STORE_PICKUP';
  return (
    <div className="flex min-h-screen flex-col">
      <Header onOpenCart={openCart} orderAlerts={orderAlerts} />
      {pickup ? null : !settings.storeIsOpen ? (
        <div role="status" className="bg-[#fff0f0] px-4 py-2.5 text-center text-sm font-bold text-[#b42318]">Store is currently closed. You can browse, but orders are paused.</div>
      ) : <StoreStatusBanner />}
      <main className="flex-1"><Suspense fallback={<div className="flex justify-center py-20 text-muted"><Loader2 className="animate-spin" size={28} /></div>}><Outlet /></Suspense></main>
      {!pathname.startsWith('/checkout') && <Footer />}
      <MobileCartBar onOpenCart={openCart} />
      <CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} />
      <Toast />
    </div>
  );
}
