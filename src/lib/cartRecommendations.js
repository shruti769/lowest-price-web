// Same rule as the app (src/lib/cartRecommendations.ts): in-stock retail products that are not
// already in the cart, in random order. The shuffle is kept stable here so the row does not jump
// every time the customer changes a quantity; items added to the cart simply drop out of it.

export function shuffledProducts(products, random = Math.random) {
  const seen = new Set();
  const list = products.filter((p) => {
    if (!p.id || p.wholesale || (p.stockQuantity ?? 0) <= 0 || seen.has(p.id)) return false;
    seen.add(p.id);
    return true;
  });
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** Repeatable random numbers from a seed (mulberry32), so the same seed always gives the same order. */
export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function cartRecommendations(shuffled, cart, limit = 6) {
  const inCart = new Set(cart.map((l) => l.id));
  return shuffled.filter((p) => !inCart.has(p.id)).slice(0, limit);
}
