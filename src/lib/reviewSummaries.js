// Star ratings for product cards. Cards ask for their product's rating; ids asked for within ~50 ms are
// loaded together with one product_review_summaries call (migration 20261212600000_storefront_sync.sql),
// instead of one call per card. Results are kept for a few minutes and dropped as soon as a review
// changes (product_review_updates, the same live signal the app listens to).
import { supabase } from './supabase';

const TTL_MS = 3 * 60 * 1000;
const BATCH_MS = 50;
const MAX_IDS = 200; // server limit per call
const EMPTY = { average: 0, count: 0 };

const cache = new Map(); // id -> { value, at }
const listeners = new Map(); // id -> Set(fn)
const queue = new Set();
const inFlight = new Set();
// Bumped when a product's reviews change, so a load that started before the change is not cached as fresh.
const versions = new Map(); // id -> number
let timer = null;
let channel = null;

const emit = (id) => { for (const fn of listeners.get(id) ?? []) fn(); };

/** The cached rating ({ average, count }) or null when not loaded or out of date. */
export function cachedRating(id) {
  const hit = cache.get(id);
  return hit && Date.now() - hit.at < TTL_MS ? hit.value : null;
}

/** The last loaded rating, even if out of date (shown while a fresh one loads), or null. */
export const peekRating = (id) => cache.get(id)?.value ?? null;

async function flush() {
  timer = null;
  const ids = [...queue];
  queue.clear();
  for (let i = 0; i < ids.length; i += MAX_IDS) {
    const chunk = ids.slice(i, i + MAX_IDS);
    chunk.forEach((id) => inFlight.add(id));
    const started = new Map(chunk.map((id) => [id, versions.get(id) ?? 0]));
    const { data, error } = await supabase.rpc('product_review_summaries', { p_ids: chunk });
    chunk.forEach((id) => inFlight.delete(id));
    if (error) continue; // cards just show no stars; the next request tries again
    const found = new Map((data ?? []).map((r) => [r.product_id, { average: Number(r.average_rating ?? 0), count: Number(r.review_count ?? 0) }]));
    const at = Date.now();
    for (const id of chunk) {
      // A review changed while this was loading: the result may be from before the change, so it is dropped
      // and the rating is asked for again.
      if ((versions.get(id) ?? 0) !== started.get(id)) { if (listeners.get(id)?.size) requestRating(id); continue; }
      cache.set(id, { value: found.get(id) ?? EMPTY, at });
      emit(id);
    }
  }
}

function ensureLive() {
  if (channel) return;
  channel = supabase.channel(`web-review-updates:${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'product_review_updates' }, (payload) => {
      const id = payload.new?.product_id ?? payload.old?.product_id;
      if (!id) return;
      versions.set(id, (versions.get(id) ?? 0) + 1);
      const hit = cache.get(id);
      if (hit) hit.at = 0; // out of date; still shown until the new rating arrives
      if (listeners.get(id)?.size) requestRating(id);
    })
    .subscribe();
}

/** Asks for a product's rating; it is loaded in the next batch unless a fresh one is cached. */
export function requestRating(id) {
  if (!id || cachedRating(id) || queue.has(id) || inFlight.has(id)) return;
  queue.add(id);
  if (!timer) timer = setTimeout(flush, BATCH_MS);
}

/** Calls `fn` whenever this product's rating is loaded or changes. Returns the unsubscribe function. */
export function subscribeRating(id, fn) {
  ensureLive();
  if (!listeners.has(id)) listeners.set(id, new Set());
  listeners.get(id).add(fn);
  return () => {
    const set = listeners.get(id);
    set?.delete(fn);
    if (set && !set.size) listeners.delete(id);
  };
}
