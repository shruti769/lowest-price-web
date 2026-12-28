import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export function BannerArtwork({ banner, first, linked = false }) {
  const Wrapper = linked ? Link : 'div';
  const destination = banner.productIds?.length ? '/campaign/' + banner.id : '/categories';
  const [failed, setFailed] = useState(false);
  const image = banner.image && !failed;
  return (
    <Wrapper {...(linked ? { to: destination } : {})} aria-label={banner.title}
      className="relative flex aspect-[2.2] w-full shrink-0 snap-start snap-always items-center overflow-hidden rounded-2xl text-white"
      style={{ backgroundColor: banner.background || '#123B68' }}>
      {image && <img src={banner.image} alt="" loading={first ? 'eager' : 'lazy'}
        onError={() => setFailed(true)}
        className={`absolute inset-0 h-full w-full ${banner.overlay ? 'object-cover' : 'object-contain'}`} />}
      {(!image || banner.overlay) && (
        <div className={`relative flex h-full w-full flex-col justify-center gap-1 px-[6%] sm:gap-4 ${image ? 'bg-black/50' : ''}`}>
          <h2 className="line-clamp-2 text-xl font-extrabold leading-tight sm:text-4xl lg:text-6xl">{banner.title}</h2>
          {banner.subtitle && <p className="line-clamp-2 text-sm sm:text-xl">{banner.subtitle}</p>}
          {banner.cta && <span className="mt-1 max-w-full truncate self-start rounded-full bg-white px-4 py-1.5 text-xs font-bold text-slate-900 sm:px-6 sm:py-3 sm:text-base">{banner.cta}</span>}
        </div>
      )}
    </Wrapper>
  );
}

export default function BannerCarousel({ banners }) {
  const track = useRef(null);
  const [page, setPage] = useState(0);
  const go = index => track.current.scrollTo({
    left: index * track.current.clientWidth,
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  });
  return (
    <section aria-label="Store promotions" aria-roledescription="carousel">
      <div ref={track} className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto"
        onScroll={({ currentTarget: el }) => setPage(Math.max(0, Math.min(banners.length - 1, Math.round(el.scrollLeft / el.clientWidth))))}>
        {banners.map((banner, i) => <BannerArtwork linked key={banner.id + (banner.image || '')} banner={banner} first={i === 0} />)}
      </div>
      {banners.length > 1 && <div className="mt-2 flex items-center justify-center gap-1">
        <button aria-label="Previous promotion" disabled={!page} onClick={() => go(page - 1)} className="rounded-full p-2 hover:bg-brand-soft disabled:opacity-30"><ChevronLeft size={20} /></button>
        <div className="flex flex-wrap justify-center">
          {banners.map((banner, i) => <button key={banner.id} aria-label={`Show promotion ${i + 1}`} aria-current={page === i}
            onClick={() => go(i)} className="px-2 py-4">
            <span className={`block h-2 rounded-full ${page === i ? 'w-6 bg-brand' : 'w-2 bg-slate-300'}`} />
          </button>)}
        </div>
        <button aria-label="Next promotion" disabled={page === banners.length - 1} onClick={() => go(page + 1)} className="rounded-full p-2 hover:bg-brand-soft disabled:opacity-30"><ChevronRight size={20} /></button>
      </div>}
    </section>
  );
}
