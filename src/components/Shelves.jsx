import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import ProductCard from './ProductCard';

export function SectionHeader({ eyebrow, title, subtitle, to, linkLabel = 'see all' }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-4">
      <div>
        <h2 className="text-xl font-extrabold text-[#1f1f1f] md:text-2xl">{title}</h2>
        {(subtitle || eyebrow) && <p className="mt-0.5 text-xs text-muted md:text-sm">{subtitle || eyebrow}</p>}
      </div>
      {to && <Link to={to} className="group inline-flex shrink-0 items-center gap-0.5 text-sm font-bold text-brand md:text-base">{linkLabel}<ChevronRight size={18} className="transition group-hover:translate-x-0.5" /></Link>}
    </div>
  );
}

export function ProductShelf({ products, bannerUrl, bannerTo, ...header }) {
  const ref = useRef(null);
  const scroll = (dir) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.8, behavior: 'smooth' });
  if (!products.length) return null;
  return (
    <section>
      <SectionHeader {...header} />
      {bannerUrl && <Link to={bannerTo} className="block" aria-label={`View products for ${header.title}`}><img key={bannerUrl} src={bannerUrl} alt={header.title} loading="lazy"
        className="mb-4 max-h-[430px] w-full rounded-2xl object-contain"
        onError={event => { event.currentTarget.hidden = true; }} /></Link>}
      <div className="group/shelf relative">
        <div ref={ref} className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 py-1 md:mx-0 md:px-0">
          {products.map((p) => <ProductCard key={p.id} product={p} className="w-[150px] shrink-0 snap-start md:w-[180px]" />)}
        </div>
        <button aria-label="Scroll left" onClick={() => scroll(-1)} className="absolute -left-5 top-1/3 hidden h-10 w-10 items-center justify-center rounded-full border border-line bg-white shadow-lg transition hover:scale-105 md:group-hover/shelf:flex"><ChevronLeft size={20} /></button>
        <button aria-label="Scroll right" onClick={() => scroll(1)} className="absolute -right-5 top-1/3 hidden h-10 w-10 items-center justify-center rounded-full border border-line bg-white shadow-lg transition hover:scale-105 md:group-hover/shelf:flex"><ChevronRight size={20} /></button>
      </div>
    </section>
  );
}

export function ProductGrid({ products, dense }) {
  return (
    <div className={`grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:gap-3 ${dense ? 'lg:grid-cols-4 xl:grid-cols-5' : 'md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6'}`}>
      {products.map((p) => <ProductCard key={p.id} product={p} />)}
    </div>
  );
}

// Transparent cut-outs (PNG/WebP/SVG) stand on the tile like product packs; regular photos fill the tile.
const isCutout = (url) => /\.(png|webp|svg)(\?|#|$)/i.test(url || '');

export function CategoryTiles({ categories, limit }) {
  const list = limit ? categories.slice(0, limit) : categories;
  return (
    <div className="grid grid-cols-4 gap-x-3 gap-y-5 sm:grid-cols-6 md:grid-cols-8 md:gap-x-5 lg:grid-cols-10">
      {list.map((c) => {
        const cutout = isCutout(c.imageUrl);
        return (
          <Link key={c.id} to={`/category/${c.id}`} className="group text-center">
            <div className={`relative flex aspect-square justify-center overflow-hidden rounded-[18px] bg-gradient-to-b from-[#f4f9fe] to-[#e2eefb] transition duration-200 group-hover:shadow-[0_12px_24px_-14px_rgba(26,115,232,0.55)] ${cutout ? 'items-end px-2 pt-3' : 'items-center p-1.5'}`}>
              {c.imageUrl ? (
                <img src={c.imageUrl} alt="" loading="lazy" className={`transition duration-300 group-hover:-translate-y-1 group-hover:scale-105 ${cutout ? 'h-[92%] w-full object-contain object-bottom drop-shadow-[0_6px_6px_rgba(15,23,42,0.18)]' : 'h-full w-full rounded-[14px] object-cover'}`} />
              ) : (
                <span className="self-center text-3xl font-extrabold text-[#1a73e8]">{c.name.slice(0, 1)}</span>
              )}
            </div>
            <p className="mt-2.5 line-clamp-2 px-0.5 text-[12px] font-medium leading-snug text-[#1f1f1f] md:text-[15px]">{c.name}</p>
          </Link>
        );
      })}
    </div>
  );
}

export function Skeleton({ count = 6 }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="animate-pulse rounded-xl border border-line p-3">
          <div className="aspect-square rounded-lg bg-[#f1f1f1]" />
          <div className="mt-3 h-3 w-full rounded bg-[#f1f1f1]" />
          <div className="mt-2 h-3 w-2/3 rounded bg-[#f4f4f4]" />
          <div className="mt-4 flex justify-between"><div className="h-4 w-12 rounded bg-[#f1f1f1]" /><div className="h-8 w-16 rounded-lg bg-[#f1f1f1]" /></div>
        </div>
      ))}
    </div>
  );
}
