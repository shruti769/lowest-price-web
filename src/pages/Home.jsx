import BannerCarousel from '../components/BannerCarousel';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Zap } from 'lucide-react';
import { useShop } from '../store/ShopContext';
import { fetchActiveFlashSales } from '../lib/catalogue';
import { CategoryTiles, ProductShelf, SectionHeader, Skeleton } from '../components/Shelves';
import { PickupPicker } from '../components/Fulfillment';
import { sgd } from '../lib/format';
import { useDocumentTitle } from '../lib/useDocumentTitle';

function useCountdown(endsAt) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const ms = Math.max(0, new Date(endsAt).getTime() - now);
  return [Math.floor(ms / 3600000), Math.floor((ms % 3600000) / 60000), Math.floor((ms % 60000) / 1000)].map((n) => String(n).padStart(2, '0')).join(':');
}

function Hero() {
  const { banners } = useShop();
  if (banners.length) return <BannerCarousel key={banners.map(b => b.id).join(',')} banners={banners} />;
  return (
    <Link to="/categories" className="group relative block overflow-hidden rounded-2xl bg-gradient-to-r from-[#0b4fb3] via-[#1a73e8] to-[#6fb3ff] px-6 py-8 text-white md:px-12 md:py-12">
      <div className="pointer-events-none absolute -right-10 -top-20 h-72 w-72 rounded-full bg-white/10" />
      <div className="pointer-events-none absolute bottom-[-60px] right-40 h-48 w-48 rounded-full bg-[#9fd3ff]/30" />
      <span className="pointer-events-none absolute bottom-1/2 right-14 hidden h-56 w-56 translate-y-1/2 items-center justify-center rounded-full bg-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_25px_50px_-12px_rgba(8,40,100,0.45)] ring-1 ring-white/30 backdrop-blur-sm md:flex">
        <img src="/img/hero-grocery-bag.svg" alt="" className="h-48 w-48 object-contain transition duration-500 group-hover:-translate-y-2 group-hover:rotate-2" />
      </span>
      <div className="relative max-w-xl">
        <span className="rounded-full bg-white/20 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider">Lowest Price SG Mart</span>
        <h1 className="mt-3 text-3xl font-extrabold leading-[1.1] md:text-5xl">Your everyday groceries, online</h1>
        <p className="mt-3 text-sm text-white/90 md:text-lg">Daily essentials and more, for home delivery or store pickup.</p>
        <span className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#1f1f1f] px-5 py-3 text-sm font-extrabold transition group-hover:gap-3">Shop Now <ArrowRight size={16} /></span>
      </div>
    </Link>
  );
}

// Same GrabMart store link as the app's home "GrabMart" shortcut.
const GRABMART_URL = 'https://r.grab.com/o/NRjmqiue';

function PromoCards() {
  const { deliveryOff, setMode, vouchers } = useShop();
  const top = vouchers[0];
  const cards = [
    deliveryOff ? null : { to: '/categories', art: '/img/card-delivery-van.svg', bg: 'from-[#0aa5a5] to-[#057a7a]', title: 'Home delivery', text: 'See the delivery times and fees available right now at checkout.', cta: 'Order Now' },
    { onClick: () => setMode('STORE_PICKUP'), art: '/img/card-store.svg', bg: 'from-[#f8c51c] to-[#f0a500]', dark: true, title: 'Store pickup', text: 'Skip delivery fees. Order online and collect from the store.', cta: 'Pick a hub' },
    { href: GRABMART_URL, art: '/img/grabmart-bag.svg', bg: 'from-[#e8f8ee] to-[#bfeccf]', dark: true, title: 'GrabMart', logo: true, text: 'Prefer Grab? Order Lowest Price SG Mart on GrabMart.', cta: 'Open GrabMart', label: 'Open Lowest Price SG Mart on GrabMart (opens in a new tab)' },
    { to: '/offers', art: '/img/card-voucher.svg', bg: 'from-[#8b5cf6] to-[#6d28d9]', title: top ? `${top.discountType === 'percentage' ? `${top.value}%` : sgd(top.value)} off with ${top.code}` : 'Vouchers & points', text: top ? `On orders above ${sgd(top.minOrder)}` : 'See the vouchers and loyalty points you can use at checkout.', cta: 'View offers' },
  ];
  return (
    <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 md:mx-0 md:grid md:grid-cols-2 md:gap-4 md:px-0 lg:grid-cols-4">
      {cards.filter(Boolean).map(({ to, href, onClick, art, bg, title, text, cta, dark, logo, label }) => {
        const inner = (
          <>
            <img src={art} alt="" className="pointer-events-none absolute bottom-1 right-1 w-24 object-contain transition duration-300 group-hover:-translate-y-1 group-hover:scale-105 md:w-28" />
            {logo ? (
              <p className="flex h-7 max-w-[70%] items-center gap-1"><img src="/img/grab-logo.png" alt="Grab" className="h-6 w-auto" /><span className="text-lg font-black leading-none text-[#009A48] md:text-xl">MART</span></p>
            ) : <p className="max-w-[70%] text-lg font-extrabold leading-tight md:text-xl">{title}</p>}
            <p className={`mt-1 max-w-[66%] text-xs leading-snug md:text-[13px] ${dark ? 'text-black/70' : 'text-white/90'}`}>{text}</p>
            <span className={`mt-4 inline-block rounded-lg px-3 py-1.5 text-xs font-extrabold ${dark ? 'bg-[#1f1f1f] text-white' : 'bg-white text-[#1f1f1f]'}`}>{cta}</span>
          </>
        );
        const cls = `group relative block w-[78%] shrink-0 overflow-hidden rounded-2xl bg-gradient-to-br ${bg} p-5 text-left md:w-auto ${dark ? 'text-[#1f1f1f]' : 'text-white'}`;
        if (href) return <a key={title} href={href} target="_blank" rel="noopener noreferrer" aria-label={label} className={cls}>{inner}</a>;
        return to ? <Link key={title} to={to} className={cls}>{inner}</Link> : <button key={title} onClick={onClick} className={cls}>{inner}</button>;
      })}
    </div>
  );
}

function FlashRail({ sale, products }) {
  const left = useCountdown(sale.ends_at);
  return (
    <div className="rounded-2xl bg-gradient-to-r from-[#fff1f1] to-[#fff8ef] p-4 md:p-5">
      <ProductShelf
        title={<span className="flex items-center gap-2"><Zap className="fill-[#ff3b30] text-[#ff3b30]" size={22} /> {sale.name}</span>}
        subtitle={<span>Up to {Number(sale.discount_percentage)}% off · ends in <b className="tabular-nums text-[#ff3b30]">{left}</b></span>}
        products={products}
        to="/offers"
      />
    </div>
  );
}

export default function Home() {
  useDocumentTitle('');
  const { catalogue, sections, loading, error, refresh, mode, productById } = useShop();
  const [flashSales, setFlashSales] = useState([]);
  useEffect(() => { fetchActiveFlashSales().then(setFlashSales).catch(() => {}); }, [catalogue]);
  const sale = flashSales[0];
  const saleProducts = sale ? sale.flash_sale_products.map((x) => productById.get(x.product_id)).filter(Boolean) : [];
  const byCategory = useMemo(() => catalogue.categories.map((c) => ({ ...c, products: catalogue.products.filter((p) => p.categoryId === c.id) })).filter((c) => c.products.length), [catalogue]);

  return (
    <div className="mx-auto max-w-[1280px] space-y-8 px-4 py-4 md:space-y-10 md:py-6">
      <Hero />
      <PromoCards />

      <section>
        <SectionHeader title="Shop by Category" to="/categories" linkLabel="See All" />
        {loading ? <Skeleton count={6} /> : <CategoryTiles categories={catalogue.categories.filter((c) => c.showOnHome)} limit={20} />}
      </section>

      {mode === 'STORE_PICKUP' && (
        <section>
          <SectionHeader title="Pickup from a hub near you" subtitle="Order online and collect from the store. No delivery fees." />
          <PickupPicker showProducts />
        </section>
      )}

      {error && <div className="rounded-xl bg-[#fef2f2] p-4 text-sm text-[#991b1b]">{error} <button onClick={refresh} className="ml-2 font-bold underline">Retry</button></div>}

      {sale && saleProducts.length > 0 && <FlashRail sale={sale} products={saleProducts} />}

      {loading ? <Skeleton count={6} /> : (
        <>
          {sections.map((s) => <ProductShelf key={s.id} bannerUrl={s.banner_url} bannerTo={`/collection/${s.id}`} title={s.title} subtitle={s.subtitle || s.top_text} products={s.products.slice(0, 20)} to={s.show_see_all ? `/collection/${s.id}` : undefined} />)}
          {byCategory.map((c) => <ProductShelf key={c.id} title={c.name} products={c.products.slice(0, 20)} to={`/category/${c.id}`} />)}
        </>
      )}
    </div>
  );
}
