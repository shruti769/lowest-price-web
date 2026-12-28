// Cart sync rules (no browser or Supabase dependencies, so they can be tested with node).
// cartSync.js connects this to the account's cart (customer_carts) and to React.

/** Stable form for comparing carts: positive whole quantities, one line per product, in cart order. */
export function normalizeLines(lines) {
  const out = [];
  for (const l of lines ?? []) {
    const q = Math.floor(Number(l?.quantity));
    if (!l?.id || !(q > 0)) continue;
    const have = out.find((x) => x.id === l.id);
    if (have) have.quantity += q; else out.push({ id: l.id, quantity: q });
  }
  return out.slice(0, 200);
}

export const sameLines = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Nothing changed in this browser since the last sync: take the account's cart (it may have changed in the app).
 * Otherwise (e.g. a cart filled before signing in): keep both, with the larger quantity of any product in both.
 */
export function resolveCart(local, remote, lastSynced) {
  if (remote === null) return local;
  if (lastSynced && sameLines(local, lastSynced)) return remote;
  const merged = remote.map((r) => ({ ...r }));
  for (const l of local) {
    const m = merged.find((x) => x.id === l.id);
    if (m) m.quantity = Math.max(m.quantity, l.quantity); else merged.push({ ...l });
  }
  return normalizeLines(merged);
}

/** Our own saves come back through realtime: they match what is being saved or was just saved. */
export const isEcho = (items, pushing, synced) =>
  !!items && ((!!pushing && sameLines(items, pushing)) || (!!synced && sameLines(items, synced)));

/** Wait before trying again after `failures` failed attempts in a row: 2s, 4s, 8s ... up to a minute. */
export const retryDelay = (failures) => Math.min(60000, 2000 * 2 ** Math.max(0, failures - 1));

/**
 * Keeps one signed-in customer's cart the same here and on the account.
 * - load() -> lines or null, save(lines): the account's cart; both throw on failure.
 * - isSignedIn(): false once the customer signed out (sign-out empties this browser's cart, never the account's).
 * - readSynced() / writeSynced(lines): the last synced copy kept in this browser.
 * - getCart() -> lines, setCart(lines): the cart on screen. isKnown(id): product is still sold.
 * One save runs at a time. While a local change is not saved yet, the account's cart is not pulled: merging by the
 * larger quantity would undo a decrease or removal. A failed save or first pull is tried again (with a growing
 * wait, and at once on wake()).
 */
export function createCartSyncer({ load, save, isSignedIn, readSynced, writeSynced, getCart, setCart, isKnown, delay = 900, onError = () => {} }) {
  let synced = null; // what this browser and the account last agreed on
  let pulled = false; // the first pull for this customer is done
  let pulling = false;
  let saving = false;
  let pushing = null; // lines being saved (their realtime echo is ignored)
  let missedPull = false; // a pull was skipped while a local change was waiting to be saved
  let failures = 0;
  let stopped = false;
  let timer;
  let remoteTimer;

  const changed = () => !synced || !sameLines(getCart(), synced);
  const schedule = (ms) => { clearTimeout(timer); timer = stopped ? undefined : setTimeout(tick, ms); };
  const scheduleIfIdle = () => { if (timer === undefined) schedule(delay); };
  const failed = (e) => { failures += 1; onError(e); schedule(retryDelay(failures)); };

  function tick() {
    timer = undefined;
    return pulled ? flush() : pull();
  }

  async function pull() {
    if (stopped || pulling) return;
    if (pulled && (saving || changed())) { missedPull = true; scheduleIfIdle(); return; }
    missedPull = false;
    pulling = true;
    try {
      const remote = await load();
      if (stopped) return;
      const local = getCart();
      // Changed here while the account's cart was loading: save that change first.
      if (pulled && synced && !sameLines(local, synced)) { missedPull = true; scheduleIfIdle(); return; }
      const next = resolveCart(local, remote, pulled ? synced : readSynced()).filter((l) => isKnown(l.id));
      if (!sameLines(local, next)) setCart(next);
      if (remote === null || !sameLines(remote, next)) { pushing = next; await save(next); }
      synced = next;
      pulled = true;
      failures = 0;
      writeSynced(next);
      // A change made here during the save above is picked up by this check (it does nothing otherwise).
      if (!stopped) scheduleIfIdle();
    } catch (e) {
      missedPull = true; // the retry must pull again, not only check for local changes
      if (!stopped) failed(e);
    } finally {
      pulling = false;
      pushing = null;
    }
  }

  async function flush() {
    if (stopped || !pulled || saving || pulling) return;
    if (!changed()) { if (missedPull) await pull(); return; }
    saving = true;
    let saved = false;
    try {
      if (!(await isSignedIn()) || stopped) return;
      const lines = getCart();
      pushing = lines;
      await save(lines);
      synced = lines;
      failures = 0;
      writeSynced(lines);
      saved = true;
    } catch (e) {
      if (!stopped) failed(e);
    } finally {
      saving = false;
      pushing = null;
    }
    if (!saved || stopped) return;
    if (changed()) scheduleIfIdle(); // changed again while saving
    else if (missedPull) await pull(); // the account's cart changed elsewhere meanwhile: fetch it now
  }

  return {
    pull,
    /** The cart on screen changed. */
    cartChanged() { if (!stopped && pulled && changed()) schedule(delay); },
    /** Realtime: the account's cart changed (items: normalized lines, or null when unknown). */
    remoteChanged(items) {
      if (stopped || isEcho(items, pushing, synced)) return;
      // A notification can arrive after a read started but before its response.
      if (pulling) { missedPull = true; return; }
      if (!pulled) return;
      clearTimeout(remoteTimer);
      remoteTimer = setTimeout(pull, 300);
    },
    /** Back online / tab shown: retry what is waiting now, otherwise look for changes made elsewhere. */
    wake() {
      if (stopped || pulling || saving) return undefined;
      if (pulled && changed()) { clearTimeout(timer); timer = undefined; return flush(); }
      return pull();
    },
    /** Window focused: only retries after a failure. */
    retry() { return failures ? this.wake() : undefined; },
    stop() { stopped = true; clearTimeout(timer); clearTimeout(remoteTimer); timer = undefined; },
  };
}
