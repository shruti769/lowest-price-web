/* eslint-disable react-refresh/only-export-components -- context file exports its hook + helpers */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { fetchActiveVouchers, fetchHomepageSections, fetchSharedCatalogue, fetchStorefrontContent } from '../lib/catalogue';
import { fetchLoyaltyWallet, fetchWishlistIds, profileFromUser, saveProfileDetails, setWishlisted } from '../lib/account';
import { BCRS_DEPOSIT, readJSON, writeJSON } from '../lib/format';
import { sanitizeAddresses } from '../lib/addressBook';
import { useCartSync } from '../lib/cartSync';

const ShopContext = createContext(null);
export const useShop = () => useContext(ShopContext);

const KEYS = { cart: 'lpsg:cart', mode: 'lpsg:fulfillment', pickup: 'lpsg:pickup', wishlist: 'lpsg:wishlist', profile: 'lpsg:profile' };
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
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setAuthReady(true); });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => subscription.unsubscribe();
  }, []);
  const user = session?.user ?? null;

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

  // ---- toast ----
  const [toast, setToast] = useState('');
  const toastTimer = useRef();
  const notify = useCallback((msg) => { setToast(msg); clearTimeout(toastTimer.current); toastTimer.current = setTimeout(() => setToast(''), 2200); }, []);

  // ---- cart ----
  const [cart, setCart] = useState(() => readJSON(KEYS.cart, []));
  const [mode, setMode] = useState(() => readJSON(KEYS.mode, 'ONLINE_DELIVERY'));
  // A saved pickup time that has already passed is dropped, so checkout asks for a new one up front.
  const [pickupSelection, setPickupSelection] = useState(() => {
    const saved = readJSON(KEYS.pickup, null);
    return saved && !saved.asap && saved.pickupAt && new Date(saved.pickupAt).getTime() <= Date.now() ? { ...saved, pickupAt: null } : saved;
  });
  useEffect(() => { writeJSON(KEYS.cart, cart); }, [cart]);
  useEffect(() => { writeJSON(KEYS.mode, mode); }, [mode]);
  useEffect(() => { writeJSON(KEYS.pickup, pickupSelection); }, [pickupSelection]);
  const [voucherCode, setVoucherCode] = useState(() => readJSON('lpsg:voucher', ''));
  useEffect(() => { writeJSON('lpsg:voucher', voucherCode); }, [voucherCode]);

  // Cart lines always show live catalogue price/stock (same product row the app reads).
  const liveCart = useMemo(() => cart.map((line) => {
    const p = productById.get(line.id);
    return p ? { ...p, quantity: line.quantity } : line;
  }), [cart, productById]);

  const quantityOf = useCallback((id) => cart.find((l) => l.id === id)?.quantity ?? 0, [cart]);

  const addToCart = useCallback((product, qty = 1) => {
    const current = productById.get(product.id);
    if (!current) return notify('This product is no longer available');
    const have = cart.find((l) => l.id === current.id)?.quantity ?? 0;
    if (current.stockQuantity !== undefined && have + qty > current.stockQuantity) return notify('No more stock available');
    setCart((c) => (c.some((l) => l.id === current.id) ? c.map((l) => (l.id === current.id ? { ...current, quantity: l.quantity + qty } : l)) : [...c, { ...current, quantity: qty }]));
    if (!have) notify(`${current.name} added to cart`);
  }, [cart, productById, notify]);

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
  const clearCart = useCallback(() => setCart([]), []);
  // Signed in: the cart follows the account, so it is the same in the mobile app.
  useCartSync(user?.id ?? null, cart, setCart, productById);

  // ---- wishlist (Supabase when signed in, local otherwise) ----
  const [wishlist, setWishlist] = useState(() => readJSON(KEYS.wishlist, []));
  // Kept in this browser only while signed out (the guest list); signed in, the account list is used.
  useEffect(() => { if (authReady && !user) writeJSON(KEYS.wishlist, wishlist); }, [wishlist, user, authReady]);
  const userId = user?.id ?? null;
  const prevUserId = useRef(null);
  useEffect(() => {
    const before = prevUserId.current;
    prevUserId.current = userId;
    if (!userId) {
      // Signed out: start an empty guest list instead of keeping the account's items in this browser.
      if (before) { const t = setTimeout(() => setWishlist([]), 0); return () => clearTimeout(t); }
      return;
    }
    let alive = true;
    // Items saved as a guest join the account's wishlist (shared with the app), then the guest list is cleared.
    const guest = readJSON(KEYS.wishlist, []).filter((id) => typeof id === 'string');
    (async () => {
      for (const id of guest) await setWishlisted(userId, id, true).catch(() => undefined);
      if (guest.length) writeJSON(KEYS.wishlist, []);
      return fetchWishlistIds(userId);
    })().then((ids) => { if (alive) setWishlist(ids); }).catch((e) => console.warn('wishlist', e));
    return () => { alive = false; };
  }, [userId]);
  const isWishlisted = useCallback((id) => wishlist.includes(id), [wishlist]);
  const toggleWishlist = useCallback((product) => {
    const on = !wishlist.includes(product.id);
    setWishlist((w) => (on ? [product.id, ...w] : w.filter((x) => x !== product.id)));
    notify(on ? 'Item added to wishlist' : 'Item removed from wishlist');
    if (user)
      setWishlisted(user.id, product.id, on).catch(() => {
        setWishlist((w) => (on ? w.filter((x) => x !== product.id) : [product.id, ...w]));
        notify('Could not update wishlist. Please try again.');
      });
  }, [wishlist, user, notify]);

  // ---- loyalty ----
  const [walletState, setWallet] = useState(null);
  const refreshWallet = useCallback(() => {
    if (!user) return;
    fetchLoyaltyWallet().then(setWallet).catch(() => setWallet(null));
  }, [user]);
  useEffect(() => {
    if (!user) return;
    let alive = true;
    fetchLoyaltyWallet().then((w) => alive && setWallet(w)).catch(() => alive && setWallet(null));
    return () => { alive = false; };
  }, [user]);
  const wallet = user ? walletState : null;

  // ---- profile: stored on the signed-in account, so it follows the customer across devices ----
  const profile = useMemo(() => {
    const p = profileFromUser(user);
    return p ? { ...p, phoneNumber: user.phone ? `+${user.phone.replace(/^\+/, '')}` : '', joinedAt: user.created_at } : null;
  }, [user]);
  // updateUser fires USER_UPDATED, which refreshes `session` (and so `profile`) via onAuthStateChange.
  const saveProfile = useCallback((details) => saveProfileDetails(details), []);
  useEffect(() => { try { localStorage.removeItem(KEYS.profile); } catch { /* storage unavailable */ } }, []);

  // ---- saved addresses: same `saved_addresses` list the mobile app keeps on the account ----
  const addresses = useMemo(() => sanitizeAddresses(user?.user_metadata?.saved_addresses), [user]);
  const saveAddresses = useCallback(async (list) => {
    const { error: e } = await supabase.auth.updateUser({ data: { saved_addresses: list } });
    if (e) throw new Error('Could not save your addresses. Check your connection and try again.');
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut({ scope: 'local' });
    setWishlist([]); setWallet(null);
    // Shared computers: the next person must not see this account's cart or delivery address.
    // The cart is kept on the account (cart sync) and comes back on the next sign-in.
    setCart([]);
    try { localStorage.removeItem('lpsg:checkout-details'); } catch { /* storage unavailable */ }
    notify('Signed out');
  }, [notify]);

  const settings = storefront.settings;
  const totals = useMemo(() => cartTotals(liveCart, mode === 'STORE_PICKUP', settings), [liveCart, mode, settings]);

  const value = {
    session, user, authReady, signOut,
    catalogue, sections, productById, loading, error, refresh,
    settings, banners: storefront.banners, announcements: storefront.announcements, vouchers, setVouchers,
    cart: liveCart, totals, addToCart, updateQuantity, removeFromCart, clearCart, quantityOf,
    mode, setMode, pickupSelection, setPickupSelection, voucherCode, setVoucherCode,
    wishlist, isWishlisted, toggleWishlist,
    wallet, refreshWallet,
    profile, saveProfile,
    addresses, saveAddresses,
    toast, notify,
  };
  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
}
