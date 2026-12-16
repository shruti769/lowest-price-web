// Wholesale packs: the same live data and server checks the app's "Wholesale Promo" uses.
// Packs keep their delivery / pickup switches: checkout refuses a pack that can't be ordered the chosen way.
// The pack cart (see wholesaleCart.js) is kept apart from the normal cart, so retail checkout is unchanged.
import { supabase } from './supabase.js';

/** Page settings (title, deals, benefits) and the packs on sale. */
export async function fetchWholesale() {
  const [page, packs] = await Promise.all([supabase.rpc('get_wholesale_page'), supabase.rpc('wholesale_catalogue')]);
  if (page.error || packs.error) throw new Error('Could not load wholesale deals. Please try again.');
  return {
    page: page.data ?? null,
    packs: (packs.data ?? []).map((p) => ({
      id: p.product_id,
      name: p.name,
      categoryId: p.category_id,
      image: p.image_url ?? '',
      stock: Number(p.stock_quantity) || 0,
      minimum: Math.max(1, Number(p.minimum_quantity) || 1),
      packSize: `${Number(p.pack_quantity)} ${p.pack_unit} / pack`,
      price: Number(p.price),
      regularPrice: Number(p.regular_price),
      delivery: p.delivery !== false,
      pickup: p.pickup !== false,
    })),
  };
}
