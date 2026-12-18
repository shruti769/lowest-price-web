/* eslint-disable react-refresh/only-export-components -- context file exports its hook + helpers */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { fetchActiveVouchers, fetchHomepageSections, fetchSharedCatalogue, fetchStorefrontContent, voucherEligibility } from '../lib/catalogue';
import { fetchLoyaltyWallet, fetchWishlistIds, profileFromUser, saveProfileDetails, setWishlisted, contactPhone } from '../lib/account';
import { BCRS_DEPOSIT, readJSON, writeJSON } from '../lib/format';
import { sanitizeAddresses } from '../lib/addressBook';
import { useCartSync } from '../lib/cartSync';
import { useCartQuote } from '../lib/useCartQuote';
import { useStoreChat } from '../lib/useStoreChat';
import { pollWhileVisible } from '../lib/pollWhileVisible';

const ShopContext = createContext(null);
export const useShop = () => useContext(ShopContext);

const KEYS = { cart: 'lpsg:cart', mode: 'lpsg:fulfillment', pickup: 'lpsg:pickup', voucher: 'lpsg:voucher', wishlist: 'lpsg:wishlist', profile: 'lpsg:profile', wholesaleCart: 'lpsg:wholesale-cart', checkout: 'lpsg:checkout-details' };
// Sent on sign-out so pages that keep their own copy (the wholesale cart) can clear it too.
export const SIGNED_OUT_EVENT = 'lpsg:signed-out';
const removeKey = (key) => { try { localStorage.removeItem(key); } catch { /* storage unavailable */ } };
// Default values are removed instead of stored, so nothing is left behind after sign-out.
const store = (key, value, empty) => (value === empty ? removeKey(key) : writeJSON(key, value));
const DEFAULT_SETTINGS = { deliveryFee: 3.99, platformFee: 1, minimumOrder: 15, smallOrderFee: 3.51, smallOrderFeeEnabled: true, storeIsOpen: true, searchSuggestions: [], termsText: '', privacyText: '' };

export function cartTotals(items, pickup, settings) {
  const itemCount = items.reduce((n, i) => n + i.quantity, 0);
  const subtotal = items.reduce((n, i) => n + i.price * i.quantity, 0);
  const bcrsDeposit = items.reduce((n, i) => n + (i.bcrsContainerCount ? BCRS_DEPOSIT : 0) * i.quantity, 0);
  const free = pickup || subtotal <= 0;
  const deliveryFee = free ? 0 : settings.deliveryFee;
  const platformFee = free ? 0 : settings.platformFee;
  const smallOrderFee = !free && settings.smallOrderFeeEnabled && subtotal < settings.minimumOrder ? settings.smallOrderFee : 0;
  return { itemCount, subtotal, bcrsDeposit, deliveryFee, platformFee, smallOrderFee, total: subtotal + bcrsDeposit + deliveryFee + platformFee + smallOrderFee };
}

export function ShopProvider({ children }) {
  // ---- auth ----
  const [session, setSession] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  // Set below: clears this browser's cart, voucher, pickup and checkout details once the account is gone.
  const signedOutCleanup = useRef(() => {});
  const lastUserId = useRef(null);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { lastUserId.current = data.session?.user?.id ?? lastUserId.current; setSession(data.session); setAuthReady(true); });
    // Any sign-out (button, another tab, an expired session) gets the same cleanup as the Sign out button.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, s) => {
      const had = lastUserId.current;
      lastUserId.current = s?.user?.id ?? null;
      setSession(s);
      if (event === 'SIGNED_OUT' || (had && !s?.user)) signedOutCleanup.current();
    });
    return () => subscription.unsubscribe();
  }, []);
  const user = session?.user ?? null;

  // Addresses, profile and photo can change in the app: when this tab is shown again, read the account fresh
  // from the server (the session copy is only renewed with the token) and use it if anything changed.
  const sessionUserId = user?.id ?? null;
  const lastUserCheck = useRef(0);
  useEffect(() => {
    if (!sessionUserId) return;
    let alive = true;
    const check = () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastUserCheck.current < 30000) return;
      lastUserCheck.current = Date.now();
      supabase.auth.getUser().then(({ data, error: e }) => {
        const fresh = data?.user;
        if (!alive || e || !fresh) return;
        setSession((cur) => {
          if (!cur?.user || cur.user.id !== fresh.id) return cur;
          const same = JSON.stringify(cur.user.user_metadata ?? {}) === JSON.stringify(fresh.user_metadata ?? {})
            && cur.user.phone === fresh.phone && cur.user.email === fresh.email;
          return same ? cur : { ...cur, user: fresh };
        });
      }).catch(() => undefined);
    };
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => { alive = false; document.removeEventListener('visibilitychange', check); window.removeEventListener('focus', check); };
  }, [sessionUserId]);

  // ---- catalogue + storefront (live: polling + realtime like the app) ----
  const [catalogue, setCatalogue] = useState({ categories: [], products: [] });
  const [sections, setSections] = useState([]);
  const [storefront, setStorefront] = useState({ settings: DEFAULT_SETTINGS, banners: [], announcements: [] });
  const [vouchers, setVouchers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      const [cat, secs] = await Promise.all([fetchSharedCatalogue(), fetchHomepageSections()]);
      setCatalogue(cat);
      const byId = new Map(cat.products.map((p) => [p.id, p]));
      setSections(secs.map((s) => ({ ...s, products: s.product_ids.map((id) => byId.get(id)).filter(Boolean) })).filter((s) => s.products.length));
      setError('');
    } catch (e) {
      setError(e?.message || 'Could not load products. Please try again.');
    } finally {
      setLoading(false);
    }
    fetchStorefrontContent().then(setStorefront).catch((e) => console.warn('storefront', e));
    fetchActiveVouchers().then(setVouchers).catch((e) => console.warn('vouchers', e));
  }, []);

  // Notifications, fees and terms change in the admin app: reload them live, like the app does.
  useEffect(() => {
    let t;
    const reload = () => { clearTimeout(t); t = setTimeout(() => fetchStorefrontContent().then(setStorefront).catch((e) => console.warn('storefront', e)), 250); };
    const channel = supabase.channel(`web-storefront-live:${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'customer_announcements' }, reload)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'storefront_settings' }, reload)
      .subscribe();
    return () => { clearTimeout(t); supabase.removeChannel(channel); };
  }, []);

  useEffect(() => {
    const first = setTimeout(refresh, 0);
    const timer = setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, 30000);
    let t;
    const channel = supabase.channel(`web-catalogue-live:${Math.random().toString(36).slice(2)}`);
    for (const table of ['products', 'categories', 'product_images', 'promotions', 'promotion_products', 'flash_sales', 'flash_sale_products'])
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => { clearTimeout(t); t = setTimeout(refresh, 300); });
    channel.subscribe();
    const onVis = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', onVis);
    return () => { clearTimeout(first); clearInterval(timer); clearTimeout(t); supabase.removeChannel(channel); document.removeEventListener('visibilitychange', onVis); };
  }, [refresh]);

  const productById = useMemo(() => new Map(catalogue.products.map((p) => [p.id, p])), [catalogue.products]);

  // ---- store status (Open / Busy / Paused, set in the admin app's Orders tab; see get_store_status) ----
  // While paused the database refuses new orders, so checkout is disabled up front.
  const [storeStatus, setStoreStatus] = useState(null);
  const loadStoreStatus = useCallback(async () => {
    const { data, error: e } = await supabase.rpc('get_store_status');
    if (!e && data) setStoreStatus({ ...data, checkedAt: Date.now() });
  }, []);
  useEffect(() => {
    const first = setTimeout(loadStoreStatus, 0);
    const timer = setInterval(() => { if (document.visibilityState === 'visible') loadStoreStatus(); }, 60000);
    const onVis = () => document.visibilityState === 'visible' && loadStoreStatus();
    document.addEventListener('visibilitychange', onVis);
    const channel = supabase.channel(`web-store-status:${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'store_status' }, () => { loadStoreStatus(); })
      .subscribe();
    return () => { clearTimeout(first); clearInterval(timer); document.removeEventListener('visibilitychange', onVis); supabase.removeChannel(channel); };
  }, [loadStoreStatus]);
  // A timed pause ends by itself: check again right when it runs out.
  const pausedUntilMs = storeStatus?.mode === 'PAUSED' && storeStatus.pausedUntil ? new Date(storeStatus.pausedUntil).getTime() : 0;
  useEffect(() => {
    if (!pausedUntilMs || !storeStatus) return;
    const t = setTimeout(loadStoreStatus, Math.max(0, pausedUntilMs - storeStatus.checkedAt) + 1000);
    return () => clearTimeout(t);
  }, [pausedUntilMs, storeStatus, loadStoreStatus]);
  const storePaused = storeStatus?.mode === 'PAUSED' && (!pausedUntilMs || pausedUntilMs > storeStatus.checkedAt);

  // ---- toast ----
  const [toast, setToast] = useState('');
  const toastTimer = useRef();
  const notify = useCallback((msg, ms = 2200) => { setToast(msg); clearTimeout(toastTimer.current); toastTimer.current = setTimeout(() => setToast(''), ms); }, []);

  // ---- cart ----
  const [cart, setCart] = useState(() => readJSON(KEYS.cart, []));
  const [mode, setMode] = useState(() => readJSON(KEYS.mode, 'ONLINE_DELIVERY'));
  // A saved pickup time that has already passed is dropped, so checkout asks for a new one up front.
  const [pickupSelection, setPickupSelection] = useState(() => {
    const saved = readJSON(KEYS.pickup, null);
    return saved && !saved.asap && saved.pickupAt && new Date(saved.pickupAt).getTime() <= Date.now() ? { ...saved, pickupAt: null } : saved;
  });
  useEffect(() => { writeJSON(KEYS.cart, cart); }, [cart]);
  useEffect(() => { store(KEYS.mode, mode, 'ONLINE_DELIVERY'); }, [mode]);
  useEffect(() => { store(KEYS.pickup, pickupSelection, null); }, [pickupSelection]);
  const [voucherCode, setVoucherCode] = useState(() => readJSON(KEYS.voucher, ''));
  useEffect(() => { store(KEYS.voucher, voucherCode, ''); }, [voucherCode]);

  // Cart lines always show live catalogue price/stock (same product row the app reads).
  const liveCart = useMemo(() => cart.map((line) => {
    const p = productById.get(line.id);
    return p ? { ...p, quantity: line.quantity } : line;
  }), [cart, productById]);

  const quantityOf = useCallback((id) => cart.find((l) => l.id === id)?.quantity ?? 0, [cart]);

  // Returns true when the product was added. `silent` skips the toast (callers adding many items report once).
  const addToCart = useCallback((product, qty = 1, { silent = false } = {}) => {
    const refuse = (msg) => { if (!silent) notify(msg); return false; };
    const current = productById.get(product.id);
    if (!current) return refuse('This product is no longer available');
    if (mode === 'STORE_PICKUP' && current.pickup === false) return refuse(`${current.name} is available for delivery only`);
    if (mode !== 'STORE_PICKUP' && current.delivery === false) return refuse(`${current.name} is available for store pickup only`);
    const have = cart.find((l) => l.id === current.id)?.quantity ?? 0;
    if (current.stockQuantity !== undefined && have + qty > current.stockQuantity) return refuse('No more stock available');
    setCart((c) => (c.some((l) => l.id === current.id) ? c.map((l) => (l.id === current.id ? { ...current, quantity: l.quantity + qty } : l)) : [...c, { ...current, quantity: qty }]));
    if (!have && !silent) notify(`${current.name} added to cart`);
    return true;
  }, [cart, productById, notify, mode]);

  const updateQuantity = useCallback((id, delta) => {
    const line = cart.find((l) => l.id === id);
    if (!line) return;
    if (delta > 0) {
      const p = productById.get(id);
      if (!p) return notify('This product is no longer available');
      if (p.stockQuantity !== undefined && line.quantity + delta > p.stockQuantity) return notify('No more stock available');
    }
    setCart((c) => c.map((l) => (l.id === id ? { ...l, quantity: l.quantity + delta } : l)).filter((l) => l.quantity > 0));
  }, [cart, productById, notify]);

  const removeFromCart = useCallback((id) => setCart((c) => c.filter((l) => l.id !== id)), []);
  // Items the chosen fulfilment can't take (the server refuses delivery orders with delivery-off products and
  // pickup orders with pickup-off products), e.g. after switching between delivery and pickup.
  const unavailableForMode = useCallback((m, lines) => lines.filter((l) => (m === 'STORE_PICKUP' ? l.pickup === false : l.delivery === false)), []);
  const modeConflicts = useMemo(() => unavailableForMode(mode, liveCart), [unavailableForMode, mode, liveCart]);
  const removeModeConflicts = useCallback(() => {
    const ids = new Set(modeConflicts.map((l) => l.id));
    setCart((c) => c.filter((l) => !ids.has(l.id)));
    if (ids.size) notify(`${ids.size} item${ids.size === 1 ? '' : 's'} removed from your cart`);
  }, [modeConflicts, notify]);
  // Switching delivery/pickup warns straight away when items in the cart can't come along.
  const changeMode = useCallback((next) => {
    setMode(next);
    if (next === mode) return;
    const bad = unavailableForMode(next, liveCart);
    if (bad.length) notify(`${bad.length} item${bad.length === 1 ? '' : 's'} in your cart ${bad.length === 1 ? 'is' : 'are'} not available for ${next === 'STORE_PICKUP' ? 'store pickup' : 'delivery'}`);
  }, [mode, liveCart, unavailableForMode, notify]);
  const clearCart = useCallback(() => setCart([]), []);
  // Signed in: the cart follows the account, so it is the same in the mobile app.
  useCartSync(user?.id ?? null, cart, setCart, productById);

  // ---- wishlist (Supabase when signed in, local otherwise) ----
  const [wishlist, setWishlist] = useState(() => readJSON(KEYS.wishlist, []));
  // Kept in this browser only while signed out (the guest list); signed in, the account list is used.
  useEffect(() => { if (authReady && !user) writeJSON(KEYS.wishlist, wishlist); }, [wishlist, user, authReady]);
  const userId = user?.id ?? null;
  const prevUserId = useRef(null);
  // Hearts being saved right now, and how many were tapped so far: a list read before or during a tap is out of
  // date, so it is dropped and read again once the tap is saved.
  const wishlistSaves = useRef({ pending: 0, taps: 0, reload: null });
  useEffect(() => {
    const before = prevUserId.current;
    prevUserId.current = userId;
    if (!userId) {
      // Signed out: start an empty guest list instead of keeping the account's items in this browser.
      if (before) { const t = setTimeout(() => setWishlist([]), 0); return () => clearTimeout(t); }
      return;
    }
    let alive = true;
    const saves = wishlistSaves.current;
    const load = async () => {
      if (saves.pending) { saves.reload = load; return; }
      const { taps } = saves;
      const ids = await fetchWishlistIds(userId);
      if (!alive) return;
      if (saves.taps !== taps) { if (saves.pending) saves.reload = load; else await load(); return; }
      setWishlist((cur) => (cur.length === ids.length && cur.every((id, i) => id === ids[i]) ? cur : ids));
    };
    const refreshList = () => { load().catch((e) => console.warn('wishlist', e)); };
    let stop;
    // Items saved as a guest join the account's wishlist (shared with the app), then the guest list is cleared.
    const guest = readJSON(KEYS.wishlist, []).filter((id) => typeof id === 'string');
    (async () => {
      for (const id of guest) await setWishlisted(userId, id, true).catch(() => undefined);
      if (guest.length) writeJSON(KEYS.wishlist, []);
      if (!alive) return;
      // Changes made in the app show up here: every 30s while the tab is visible and when it is shown or focused.
      stop = pollWhileVisible(refreshList, 30000, { focus: true });
      refreshList();
    })();
    return () => { alive = false; stop?.(); saves.reload = null; };
  }, [userId]);
  const isWishlisted = useCallback((id) => wishlist.includes(id), [wishlist]);
  const toggleWishlist = useCallback((product) => {
    const on = !wishlist.includes(product.id);
    setWishlist((w) => (on ? [product.id, ...w] : w.filter((x) => x !== product.id)));
    notify(on ? 'Item added to wishlist' : 'Item removed from wishlist');
    if (user) {
      const saves = wishlistSaves.current;
      saves.pending += 1; saves.taps += 1;
      setWishlisted(user.id, product.id, on).catch(() => {
        setWishlist((w) => (on ? w.filter((x) => x !== product.id) : [product.id, ...w]));
        notify('Could not update wishlist. Please try again.');
      }).finally(() => {
        saves.pending -= 1;
        if (saves.pending || !saves.reload) return;
        const { reload } = saves;
        saves.reload = null;
        reload().catch((e) => console.warn('wishlist', e));
      });
    }
  }, [wishlist, user, notify]);

  // ---- loyalty ----
  const [walletState, setWallet] = useState(null);
  const refreshWallet = useCallback(() => {
    if (!user) return;
    fetchLoyaltyWallet().then(setWallet).catch(() => setWallet(null));
  }, [user]);
  // Live like the app (useLoyalty): points ledger and loyalty settings changes, plus a refresh when the tab is shown again.
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    let t;
    const load = () => fetchLoyaltyWallet().then((w) => alive && setWallet(w)).catch(() => alive && setWallet(null));
    const reload = () => { clearTimeout(t); t = setTimeout(load, 300); };
    load();
    const channel = supabase.channel(`web-loyalty:${userId}:${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'loyalty_ledger', filter: `user_id=eq.${userId}` }, reload)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'loyalty_settings' }, reload)
      .subscribe();
    const onVis = () => document.visibilityState === 'visible' && reload();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', onVis);
    return () => { alive = false; clearTimeout(t); supabase.removeChannel(channel); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('focus', onVis); };
  }, [userId]);
  const wallet = user ? walletState : null;

  // ---- profile: stored on the signed-in account, so it follows the customer across devices ----
  const profile = useMemo(() => {
    const p = profileFromUser(user);
    return p ? { ...p, phoneNumber: contactPhone(user), joinedAt: user.created_at } : null;
  }, [user]);
  // updateUser fires USER_UPDATED, which refreshes `session` (and so `profile`) via onAuthStateChange.
  const saveProfile = useCallback((details) => saveProfileDetails(details), []);
  useEffect(() => { try { localStorage.removeItem(KEYS.profile); } catch { /* storage unavailable */ } }, []);

  // ---- saved addresses: same `saved_addresses` list the mobile app keeps on the account ----
  const addresses = useMemo(() => sanitizeAddresses(user?.user_metadata?.saved_addresses), [user]);
  // `change(latestList)` returns the new list. The latest list is read from the account first, so an address
  // added or edited meanwhile in the app (or another tab) is kept and only this one change is applied.
  const saveAddresses = useCallback(async (change) => {
    const failed = 'Could not save your addresses. Check your connection and try again.';
    const { data, error: readError } = await supabase.auth.getUser();
    if (readError || !data?.user) throw new Error(failed);
    const latest = sanitizeAddresses(data.user.user_metadata?.saved_addresses);
    const list = typeof change === 'function' ? change(latest) : change;
    const { error: e } = await supabase.auth.updateUser({ data: { saved_addresses: list } });
    if (e) throw new Error(failed);
  }, []);

  // Runs on every sign-out (the button, another tab, an expired session), not only from the button.
  const clearAccountState = useCallback(() => {
    setWishlist([]); setWallet(null);
    // Shared computers: the next person must not see this account's cart or delivery address.
    // The cart is kept on the account (cart sync) and comes back on the next sign-in.
    setCart([]);
    // Voucher, pickup store/time, delivery-or-pickup choice and the wholesale pack cart are cleared too.
    setVoucherCode(''); setPickupSelection(null); setMode('ONLINE_DELIVERY');
    for (const key of [KEYS.checkout, KEYS.voucher, KEYS.pickup, KEYS.mode, KEYS.wholesaleCart]) removeKey(key);
    window.dispatchEvent(new Event(SIGNED_OUT_EVENT));
  }, []);
  useEffect(() => { signedOutCleanup.current = clearAccountState; }, [clearAccountState]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut({ scope: 'local' });
    // SIGNED_OUT normally runs the cleanup already; running it again is harmless.
    clearAccountState();
    notify('Signed out');
  }, [notify, clearAccountState]);

  const settings = storefront.settings;
  // Orders are taken only while the store is open (storefront switch) and not paused (store status).
  const storeAccepting = settings.storeIsOpen && !storePaused;
  const storeClosedMessage = !settings.storeIsOpen ? 'Store is currently closed. Orders are paused, please try again later.'
    : storePaused ? `The store is not taking new orders right now. ${storeStatus?.pausedUntil ? `You can order again after ${new Date(storeStatus.pausedUntil).toLocaleTimeString('en-SG', { timeZone: 'Asia/Singapore', hour: 'numeric', minute: '2-digit' }).toLowerCase()}.` : 'Please try again a little later.'}`
      : '';
  const totals = useMemo(() => cartTotals(liveCart, mode === 'STORE_PICKUP', settings), [liveCart, mode, settings]);

  // Signed in: the store's total for this cart, including bundle offers (only the server knows those).
  const eligibleVoucher = vouchers.find((v) => v.code === voucherCode && voucherEligibility(v, totals.subtotal).eligible);
  const cartQuote = useCartQuote(userId, liveCart, mode === 'STORE_PICKUP', eligibleVoucher?.code ?? '', (settings.storeIsOpen || mode === 'STORE_PICKUP') && !modeConflicts.length);
  // Items after bundle offers (cart button).
  const basketTotal = cartQuote ? Number(cartQuote.subtotal) - Number(cartQuote.bundleDiscount ?? 0) : totals.subtotal;
  const storeChat = useStoreChat(userId);

  const value = {
    session, user, authReady, signOut,
    catalogue, sections, productById, loading, error, refresh,
    settings, storeStatus, storePaused, storeAccepting, storeClosedMessage, banners: storefront.banners, announcements: storefront.announcements, vouchers, setVouchers,
    cart: liveCart, totals, cartQuote, basketTotal, addToCart, updateQuantity, removeFromCart, clearCart, quantityOf,
    mode, setMode: changeMode, modeConflicts, removeModeConflicts, pickupSelection, setPickupSelection, voucherCode, setVoucherCode,
    wishlist, isWishlisted, toggleWishlist,
    wallet, refreshWallet, storeChat,
    profile, saveProfile,
    addresses, saveAddresses,
    toast, notify,
  };
  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
}
