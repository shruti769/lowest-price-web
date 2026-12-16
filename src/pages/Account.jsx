import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Camera, ChevronRight, ClipboardList, Copy, Crown, FileText, Headphones, Heart, Loader2, LogOut, Pencil, Tag, Trash2, Wallet, Zap } from 'lucide-react';
import { useShop } from '../store/ShopContext';
import { voucherEligibility } from '../lib/catalogue';
import { ProductGrid, ProductShelf, SectionHeader } from '../components/Shelves';
import { sgd } from '../lib/format';
import ProfileForm from '../components/ProfileForm';
import AddressBook from '../components/AddressBook';
import { avatarUrlOf, fetchLpWallet, uploadProfilePhoto, WALLET_TITLES } from '../lib/account';
import { useDocumentTitle } from '../lib/useDocumentTitle';

export function AccountPage() {
  useDocumentTitle('My account');
  const { user, authReady, profile, saveProfile, wallet, signOut, wishlist, notify, storeChat } = useShop();
  const [editing, setEditing] = useState(false);
  if (!authReady) return null;
  if (!user) return <Navigate to="/login?next=/account" replace />;

  const name = profile?.fullName || user.user_metadata?.full_name || user.user_metadata?.fullName || 'Lowest Price shopper';
  const joined = profile?.joinedAt || user.created_at;
  const save = async (details) => { await saveProfile(details); setEditing(false); notify?.('Profile updated'); };
  const s = wallet?.settings;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-[#0c831f] via-[#1aa035] to-[#5cc45a] p-6 text-white md:p-8">
        <div className="flex flex-wrap items-center gap-5">
          <ProfilePhoto user={user} name={name} notify={notify} />
          <div className="flex-1">
            <h1 className="text-2xl font-extrabold">{name}</h1>
            <p className="text-sm text-white/80">{user.phone ? `+${user.phone.replace(/^\+/, '')}` : profile?.phoneNumber}</p>
            <p className="text-xs text-white/70">Member since {new Date(joined).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</p>
          </div>
          <button onClick={() => setEditing(true)} className="flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2 text-sm font-bold backdrop-blur hover:bg-white/25"><Pencil size={15} /> Edit profile</button>
        </div>
      </div>

      {editing && (
        <div className="card mt-4 p-5 md:p-6">
          <h2 className="text-lg font-extrabold">Edit profile</h2>
          <div className="max-w-lg"><ProfileForm initial={profile ?? { fullName: name === 'Lowest Price shopper' ? '' : name }} submitLabel="Save" onSubmit={save} onCancel={() => setEditing(false)} /></div>
        </div>
      )}

      <div className="mt-6 grid gap-6 md:grid-cols-[1fr_1.2fr]">
        <div className="card p-6">
          <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-muted"><Crown size={18} className="text-[#e6a000]" /> Loyalty points</p>
          <p className="mt-3 text-5xl font-extrabold">{wallet?.balance ?? 0}</p>
          <p className="text-sm text-muted">points available{wallet?.debt ? ` · ${wallet.debt} owed` : ''}</p>
          {s && (
            <ul className="mt-5 space-y-1.5 text-sm text-muted">
              {s.enabled ? <>
                <li>• Earn {s.earn_per_dollar} point{s.earn_per_dollar === 1 ? '' : 's'} per S$1 spent</li>
                <li>• {s.points_per_dollar} points = S$1 off</li>
                <li>• Redeem from {s.minimum_redeem} points, up to {s.max_redeem_percent}% of an order</li>
                {s.expiry_days > 0 && <li>• Points expire after {s.expiry_days} days</li>}
              </> : <li>Loyalty programme is paused.</li>}
            </ul>
          )}
          {wallet?.history?.length > 0 && (
            <div className="mt-5 max-h-60 divide-y divide-line overflow-y-auto border-t border-line">
              {wallet.history.slice(0, 20).map((h) => (
                <div key={h.id} className="flex justify-between py-2.5 text-sm">
                  <span className="capitalize text-muted">{h.kind.toLowerCase().replace(/_/g, ' ')} · {new Date(h.created_at).toLocaleDateString('en-SG')}</span>
                  <span className={`font-bold ${h.points >= 0 ? 'text-price' : 'text-[#b91c1c]'}`}>{h.points >= 0 ? '+' : ''}{h.points}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="card divide-y divide-line">
          {[
            ['/orders', ClipboardList, 'My orders', 'Track, reorder and view receipts'],
            ['/wishlist', Heart, 'Wishlist', `${wishlist.length} saved item${wishlist.length === 1 ? '' : 's'}`],
            ['/offers', Tag, 'Offers & vouchers', 'Codes and deals available now'],
            ['/help', Headphones, 'Help & support', storeChat.message ? 'The store sent you a message' : 'FAQs and chat with our team'],
            ['/terms', FileText, 'Terms & conditions', 'Delivery areas, fees and policies'],
            ['/delete-account', Trash2, 'Delete account', 'Request permanent deletion of your account and data'],
          ].map(([to, Icon, title, sub]) => (
            <Link key={to} to={to} className="flex items-center gap-4 p-5 transition hover:bg-[#fafafa]">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-soft"><Icon size={20} className="text-brand" /></span>
              <span className="flex-1"><span className="block font-bold">{title}</span><span className="text-sm text-muted">{sub}</span></span>
              <ChevronRight className="text-muted" size={18} />
            </Link>
          ))}
          <button onClick={signOut} className="flex w-full items-center gap-4 p-5 text-left text-[#b91c1c] hover:bg-[#fef2f2]">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#fef2f2]"><LogOut size={20} /></span>
            <span className="font-bold">Sign out</span>
          </button>
        </div>
      </div>

      <LpWalletCard userId={user.id} />
      <AddressBook />
    </div>
  );
}

// Profile photo: saved on the account (avatar_url), so the app shows the same photo.
function ProfilePhoto({ user, name, notify }) {
  const [busy, setBusy] = useState(false);
  const url = avatarUrlOf(user);
  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { notify?.('Choose a photo.'); return; }
    if (file.size > 5 * 1024 * 1024) { notify?.('Choose a photo smaller than 5 MB.'); return; }
    setBusy(true);
    try { await uploadProfilePhoto(user.id, file); notify?.('Profile photo updated'); }
    catch (err) { notify?.(err.message); }
    finally { setBusy(false); }
  };
  return (
    <label className="group relative h-16 w-16 cursor-pointer" aria-label="Change profile photo">
      {url
        ? <img src={url} alt="" className="h-16 w-16 rounded-full object-cover ring-2 ring-white/40" />
        : <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/20 text-2xl font-extrabold">{name.slice(0, 1).toUpperCase()}</span>}
      <span className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full bg-white text-brand shadow">
        {busy ? <Loader2 size={14} className="animate-spin" /> : <Camera size={14} />}
      </span>
      <input type="file" accept="image/*" disabled={busy} onChange={pick} className="hidden" />
    </label>
  );
}

// LP Wallet: store credit (refunds, credits from the store). Read-only, same as the app.
function LpWalletCard({ userId }) {
  const [state, setState] = useState({ wallet: null, error: '' });
  const [attempt, setAttempt] = useState(0);
  const [showAll, setShowAll] = useState(false);
  // Like the app (src/lib/wallet.ts: reload on focus / foreground): refreshed when the tab is shown again and
  // every minute while it is visible (the wallet has no live updates). A failed refresh keeps the balance shown.
  useEffect(() => {
    let alive = true;
    let first = true;
    const load = () => {
      const initial = first;
      first = false;
      fetchLpWallet()
        .then((wallet) => alive && setState({ wallet, error: '' }))
        .catch((e) => alive && setState((cur) => (initial || !cur.wallet ? { wallet: null, error: e.message } : cur)));
    };
    load();
    const timer = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 60000);
    let lastFocus = 0;
    const onShow = () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastFocus < 2000) return; // focus + visibilitychange fire together
      lastFocus = Date.now();
      load();
    };
    document.addEventListener('visibilitychange', onShow);
    window.addEventListener('focus', onShow);
    return () => { alive = false; clearInterval(timer); document.removeEventListener('visibilitychange', onShow); window.removeEventListener('focus', onShow); };
  }, [userId, attempt]);
  const { wallet, error } = state;
  const rows = wallet?.transactions ?? [];
  return (
    <div className="card mt-6 p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-muted"><Wallet size={18} className="text-brand" /> LP Wallet</p>
          <p className="mt-3 text-4xl font-extrabold">{wallet ? sgd(wallet.balance) : '–'}</p>
          <p className="text-sm text-muted">Wallet balance</p>
        </div>
        <span className="rounded-xl bg-[#f2f4f7] px-4 py-2 text-sm font-bold text-muted">Top up coming soon</span>
      </div>
      {error && <button onClick={() => setAttempt((n) => n + 1)} className="mt-4 text-sm text-[#b91c1c]">{error} · Retry</button>}
      {wallet && !rows.length && <p className="mt-5 text-sm text-muted">Refunds and credits from LP Mart will appear here.</p>}
      {rows.length > 0 && (
        <div className="mt-5 divide-y divide-line border-t border-line">
          {(showAll ? rows : rows.slice(0, 3)).map((t) => (
            <div key={t.id} className="flex items-center justify-between gap-3 py-3 text-sm">
              <span>
                <span className="block font-bold">{WALLET_TITLES[t.kind] ?? 'Wallet'}</span>
                <span className="text-xs text-muted">{t.note || new Date(t.created_at).toLocaleDateString('en-SG', { day: 'numeric', month: 'short', year: 'numeric' })}{t.status !== 'COMPLETED' ? ` · ${t.status.toLowerCase()}` : ''}</span>
              </span>
              <span className={`font-extrabold ${t.amount < 0 ? 'text-[#b91c1c]' : 'text-price'}`}>{t.amount < 0 ? '−' : '+'}{sgd(Math.abs(t.amount))}</span>
            </div>
          ))}
        </div>
      )}
      {rows.length > 3 && <button onClick={() => setShowAll((v) => !v)} className="mt-3 text-sm font-bold text-brand">{showAll ? 'Show less' : 'Transaction history'}</button>}
    </div>
  );
}

export function WishlistPage() {
  useDocumentTitle('Wishlist');
  const { wishlist, productById, addToCart, notify } = useShop();
  const items = wishlist.map((id) => productById.get(id)).filter(Boolean);
  // Says how many were really added; sold-out, unavailable or delivery-only (in pickup mode) items stay in the wishlist.
  const addAll = () => {
    const added = items.filter((p) => addToCart(p, 1, { silent: true })).length;
    const skipped = items.length - added;
    notify(!added ? 'None of these items can be added right now'
      : skipped ? `${added} of ${items.length} items added to your cart · ${skipped} unavailable`
        : `${added} item${added === 1 ? '' : 's'} added to your cart`);
  };
  const share = async () => {
    const text = items.length ? `My Lowest SG Mart wishlist:\n${items.map((i) => `• ${i.name} - ${sgd(i.price)}`).join('\n')}` : 'My Lowest SG Mart wishlist is empty.';
    try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); notify('Wishlist copied'); } } catch { /* cancelled */ }
  };
  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-2xl font-extrabold md:text-3xl">Wishlist</h1><p className="text-sm text-muted">{items.length} saved items</p></div>
        {items.length > 0 && (
          <div className="flex gap-2">
            <button onClick={share} className="btn-ghost py-2.5">Share</button>
            <button onClick={addAll} className="btn-primary py-2.5">Add all to cart</button>
          </div>
        )}
      </div>
      {items.length ? <ProductGrid products={items} /> : (
        <div className="py-20 text-center">
          <Heart className="mx-auto text-[#ddd]" size={56} />
          <p className="mt-4 text-lg font-bold">Your wishlist is empty</p>
          <p className="mt-1 text-muted">Tap the heart on any product to save it here.</p>
          <Link to="/" className="btn-primary mt-6">Discover products</Link>
        </div>
      )}
    </div>
  );
}

export function OffersPage() {
  useDocumentTitle('Offers & vouchers');
  const { vouchers, catalogue, totals, voucherCode, setVoucherCode, notify } = useShop();
  const flash = useMemo(() => catalogue.products.filter((p) => p.badge === 'FLASH'), [catalogue.products]);
  const sale = useMemo(() => catalogue.products.filter((p) => p.badge === 'SALE').sort((a, b) => (b.oldPrice - b.price) / b.oldPrice - (a.oldPrice - a.price) / a.oldPrice), [catalogue.products]);
  const copy = async (code) => { try { await navigator.clipboard.writeText(code); notify(`${code} copied`); } catch { notify(code); } };
  return (
    <div className="mx-auto max-w-7xl space-y-14 px-4 py-8">
      <div className="rounded-3xl bg-gradient-to-br from-[#ff3b30] via-[#ed0870] to-[#b5005a] p-8 text-white md:p-12">
        <p className="text-xs font-bold uppercase tracking-widest opacity-90">Save more every day</p>
        <h1 className="mt-2 text-3xl font-extrabold md:text-5xl">Offers & vouchers</h1>
        <p className="mt-3 max-w-lg text-white/85">Apply a voucher in your cart and stack it with loyalty points where allowed.</p>
      </div>

      <section>
        <SectionHeader eyebrow="Use at checkout" title="Vouchers" />
        {vouchers.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {vouchers.map((v) => {
              const state = voucherEligibility(v, totals.subtotal);
              const applied = voucherCode === v.code;
              return (
                <div key={v.code} className="relative flex overflow-hidden rounded-2xl border border-line">
                  <div className="flex w-28 shrink-0 flex-col items-center justify-center bg-brand p-3 text-center text-white">
                    <span className="text-2xl font-extrabold leading-none">{v.discountType === 'percentage' ? `${v.value}%` : sgd(v.value)}</span>
                    <span className="mt-1 text-xs font-bold">OFF</span>
                  </div>
                  <div className="flex-1 p-4">
                    <button onClick={() => copy(v.code)} className="flex items-center gap-1.5 font-extrabold tracking-wide hover:text-brand">{v.code} <Copy size={14} /></button>
                    <p className="mt-1 text-xs text-muted">Min order {sgd(v.minOrder)}{v.maxDiscount !== undefined ? ` · Max ${sgd(v.maxDiscount)} off` : ''}</p>
                    {v.expiresAt && <p className="text-xs text-muted">Valid until {new Date(v.expiresAt).toLocaleDateString('en-SG', { day: 'numeric', month: 'short' })}</p>}
                    <button onClick={() => { if (state.eligible) { setVoucherCode(v.code); notify(`${v.code} applied`); } else notify(state.label); }} className={`mt-3 rounded-lg px-3 py-1.5 text-xs font-bold ${applied ? 'bg-[#effaf3] text-price' : 'border border-brand text-brand'}`}>
                      {applied ? 'Applied ✓' : state.eligible ? 'Apply to cart' : state.label}
                    </button>
                  </div>
                  <span className="absolute left-[106px] top-0 h-3 w-3 -translate-y-1/2 rounded-full border border-line bg-white" />
                  <span className="absolute bottom-0 left-[106px] h-3 w-3 translate-y-1/2 rounded-full border border-line bg-white" />
                </div>
              );
            })}
          </div>
        ) : <p className="text-muted">No vouchers available right now. Check back soon!</p>}
      </section>

      {flash.length > 0 && <ProductShelf eyebrow={<span className="flex items-center gap-1"><Zap size={13} /> Limited time</span>} title="Flash sale" products={flash} />}
      {sale.length > 0 && (
        <section>
          <SectionHeader eyebrow="Biggest savings first" title="On sale now" />
          <ProductGrid products={sale} />
        </section>
      )}
    </div>
  );
}

export function NotFound() {
  useDocumentTitle('Page not found', { noindex: true });
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <p className="text-7xl font-extrabold text-brand">404</p>
      <h1 className="mt-4 text-2xl font-extrabold">Page not found</h1>
      <Link to="/" className="btn-primary mt-6">Back to home</Link>
    </div>
  );
}
