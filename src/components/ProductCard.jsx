import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, Plus, Star } from 'lucide-react';
import { useShop } from '../store/ShopContext';
import { peekRating, requestRating, subscribeRating } from '../lib/reviewSummaries';
import { discountLabel, sgd } from '../lib/format';

// Ratings are loaded in batches for all cards on screen (see lib/reviewSummaries.js).
function useRating(id) {
  const [, rerender] = useState(0);
  useEffect(() => {
    if (!id) return;
    const update = () => rerender((n) => n + 1);
    const unsubscribe = subscribeRating(id, update);
    // A batch may have finished between render and subscribing.
    if (peekRating(id)) Promise.resolve().then(update);
    requestRating(id);
    return unsubscribe;
  }, [id]);
  return peekRating(id);
}

// What the add control can do for this product in the current mode.
function cartState(product, qty, mode) {
  const soldOut = product.stockQuantity !== undefined && product.stockQuantity < 1;
  // Products the store does not offer for pickup (products.pickup = false) can't be added in pickup mode,
  // and products not offered for delivery (products.delivery = false) can't be added in delivery mode.
  const deliveryOnly = mode === 'STORE_PICKUP' && product.pickup === false;
  const pickupOnly = mode !== 'STORE_PICKUP' && product.delivery === false;
  const atLimit = deliveryOnly || pickupOnly || (product.stockQuantity !== undefined && qty >= product.stockQuantity);
  return { soldOut, deliveryOnly, pickupOnly, atLimit, canAdd: !qty && !soldOut && !deliveryOnly && !pickupOnly };
}

// Quick-commerce style ADD button that turns into a green stepper.
export function QuantityControl({ product, size = 'md' }) {
  const { quantityOf, addToCart, updateQuantity, mode } = useShop();
  const qty = quantityOf(product.id);
  const { soldOut, deliveryOnly, pickupOnly, atLimit } = cartState(product, qty, mode);
  const big = size === 'lg';
  const box = big ? 'h-11 w-36 shrink-0 text-base' : 'h-9 w-[72px] shrink-0 text-sm';
  const stop = (e) => { e.preventDefault(); e.stopPropagation(); };

  if (soldOut) return <span onClick={stop} className={`flex ${box} items-center justify-center rounded-lg border border-line bg-[#f5f5f5] text-[11px] font-bold text-muted`}>Out of stock</span>;
  if (deliveryOnly && !qty) return <span onClick={stop} title="Not available for store pickup" className={`flex ${box} items-center justify-center rounded-lg border border-line bg-[#f5f5f5] text-center text-[11px] font-bold leading-tight text-muted`}>Delivery only</span>;
  if (pickupOnly && !qty) return <span onClick={stop} title="Not available for delivery" className={`flex ${box} items-center justify-center rounded-lg border border-line bg-[#f5f5f5] text-center text-[11px] font-bold leading-tight text-muted`}>Pickup only</span>;
  if (!qty)
    return (
      <button aria-label={`Add ${product.name} to cart`} onClick={(e) => { stop(e); addToCart(product); }} className={`add-btn ${box}`}>
        ADD
      </button>
    );
  return (
    <div onClick={stop} className={`flex ${box} items-center justify-between rounded-lg bg-brand font-extrabold text-white`}>
      <button aria-label="Decrease quantity" onClick={() => updateQuantity(product.id, -1)} className="flex h-full flex-1 items-center justify-center text-lg leading-none">−</button>
      <span className="tabular-nums">{qty}</span>
      <button aria-label="Increase quantity" disabled={atLimit} onClick={() => updateQuantity(product.id, 1)} className="flex h-full flex-1 items-center justify-center text-lg leading-none disabled:opacity-40">+</button>
    </div>
  );
}

// Mirrors the app's SaleProductCard: a round "+" at the bottom-left of the photo adds the product (the bottom-right
// stays clear so a BCRS logo printed on the pack is not covered); once in the cart, or when it can't be added, the
// stepper / status sits next to the light-blue price. A bundle offer shows as a cyan strip under the photo.
export default function ProductCard({ product, className = '' }) {
  const { isWishlisted, toggleWishlist, quantityOf, addToCart, mode } = useShop();
  const rating = useRating(product.id);
  const discount = discountLabel(product);
  const saved = isWishlisted(product.id);
  const [imgFailed, setImgFailed] = useState(false);
  const { soldOut, canAdd } = cartState(product, quantityOf(product.id), mode);
  const bundle = product.wholesale ? undefined : product.bundleBadge;

  return (
    <Link to={`/product/${product.id}`} className={`group relative flex flex-col rounded-xl border border-[#e8e8e8] bg-white p-3 shadow-[0_0_10px_rgba(0,0,0,0.04)] transition hover:shadow-[0_4px_16px_rgba(0,0,0,0.1)] ${className}`}>
      {!!discount && (
        <span className="absolute left-3 top-0 z-10 rounded-b-md bg-blue px-1.5 pb-1 pt-0.5 text-center text-[9px] font-extrabold leading-tight text-white">
          {discount}<br />OFF
        </span>
      )}
      <button
        aria-label={saved ? 'Remove from wishlist' : 'Add to wishlist'}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleWishlist(product); }}
        className="absolute right-2 top-2 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-white/90 opacity-0 transition group-hover:opacity-100 data-[on=true]:opacity-100"
        data-on={saved}
      >
        <Heart size={15} className={saved ? 'fill-pink text-pink' : 'text-[#999]'} />
      </button>
      <div className="relative">
        <div className={`flex aspect-square flex-col overflow-hidden rounded-lg ${soldOut ? 'opacity-50 grayscale' : ''}`}>
          <div className="flex min-h-0 flex-1 items-center justify-center">
            <img
              src={imgFailed ? '/img/brand-logo.png' : product.image}
              onError={() => setImgFailed(true)}
              alt={product.name}
              loading="lazy"
              className="h-full w-full object-contain transition duration-300 group-hover:scale-[1.04]"
            />
          </div>
          {bundle && <p title={bundle} className="flex h-7 shrink-0 items-center justify-center truncate bg-[#99FFFF] px-1.5 text-center text-[12px] font-bold text-[#07364A]">{bundle}</p>}
        </div>
        {canAdd && (
          <button
            aria-label={`Add ${product.name} to cart`}
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); addToCart(product); }}
            className={`absolute left-1.5 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-[#d5d8dc] bg-white text-[#30343b] shadow-[0_2px_6px_rgba(0,0,0,0.14)] transition hover:border-brand hover:text-brand ${bundle ? 'bottom-[34px]' : 'bottom-1.5'}`}
          >
            <Plus size={20} />
          </button>
        )}
      </div>
      <h3 className="mt-2 line-clamp-2 min-h-[2.5em] text-[13px] font-semibold leading-tight text-[#1f1f1f]">{product.name}</h3>
      <p className="mt-1 h-4 truncate text-xs text-muted">{product.size ?? ''}</p>
      {rating?.count > 0 ? (
        <p className="mt-0.5 flex items-center gap-0.5 text-[10px] text-muted"><Star size={10} className="fill-[#e6a000] text-[#e6a000]" /> {rating.average.toFixed(1)} ({rating.count})</p>
      ) : <span className="mt-0.5 h-[15px]" />}
      <div className="mt-auto flex min-h-[44px] flex-wrap items-end justify-between gap-x-1 gap-y-2 pt-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 leading-tight">
          <span className="rounded-lg border border-[#91c9ef] bg-[#d9efff] px-1.5 py-0.5 text-[13px] font-extrabold text-[#104675] shadow-[2px_2px_0_#91c9ef]">{sgd(product.price)}</span>
          {!!discount && <span className="text-[11px] text-[#999] line-through">{sgd(product.oldPrice)}</span>}
        </div>
        {!canAdd && <QuantityControl product={product} />}
      </div>
    </Link>
  );
}
