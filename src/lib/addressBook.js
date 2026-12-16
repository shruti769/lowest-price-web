// Saved delivery addresses, shared with the mobile app.
// The list lives on the signed-in account's metadata as `saved_addresses`, in the same shape the
// app uses ({ id, label, street, unit, postalCode, instructions, isPrimary, latitude?, longitude? }),
// so an address saved on the phone shows up here and the other way round.
// Pure helpers only, so they can be unit-tested with node.
import { isInSingapore } from './deliveryLocation.js';

export const MAX_SAVED_ADDRESSES = 10;
export const ADDRESS_LABELS = ['Home', 'Work', 'Other'];
const clip = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

export const newAddressId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** One line, as sent with the order and shown to the admin and rider. */
export function formatAddress(a) {
  return [a.street.trim(), a.unit.trim(), a.postalCode.trim() && `Singapore ${a.postalCode.trim()}`].filter(Boolean).join(', ');
}

/** Returns a message for the first problem, or null when the address can be saved. */
export function validateAddress(d) {
  if (String(d.street ?? '').trim().length < 3) return 'Enter the block or building and street.';
  if (!/^\d{6}$/.test(String(d.postalCode ?? '').trim())) return 'Enter a 6-digit Singapore postal code.';
  return null;
}

/** Keeps exactly one primary address (the first one if none or several are marked). */
export function withSinglePrimary(list) {
  const primaryIndex = Math.max(0, list.findIndex((a) => a.isPrimary));
  return list.map((a, i) => ({ ...a, isPrimary: i === primaryIndex }));
}

/** Cleans data read from the account; drops anything unusable. */
export function sanitizeAddresses(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const list = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const address = {
      id: clip(r.id, 40) || newAddressId(),
      label: ADDRESS_LABELS.includes(r.label) ? r.label : 'Other',
      street: clip(r.street, 120),
      unit: clip(r.unit, 40),
      postalCode: clip(r.postalCode, 6),
      instructions: clip(r.instructions, 200),
      isPrimary: r.isPrimary === true,
    };
    const pin = { latitude: Number(r.latitude), longitude: Number(r.longitude) };
    if (isInSingapore(pin)) { address.latitude = pin.latitude; address.longitude = pin.longitude; }
    if (validateAddress(address) || seen.has(address.id)) continue;
    seen.add(address.id);
    list.push(address);
  }
  return withSinglePrimary(list.slice(0, MAX_SAVED_ADDRESSES));
}

export function makePrimary(list, id) {
  return list.map((a) => ({ ...a, isPrimary: a.id === id }));
}

/** Adds or replaces (by id) an address; a new primary demotes the others. */
export function upsertAddress(list, address) {
  const exists = list.some((a) => a.id === address.id);
  if (!exists && list.length >= MAX_SAVED_ADDRESSES) throw new Error(`You can save up to ${MAX_SAVED_ADDRESSES} addresses.`);
  const next = exists ? list.map((a) => (a.id === address.id ? address : a)) : [address, ...list];
  return address.isPrimary ? makePrimary(next, address.id) : withSinglePrimary(next);
}

export function removeAddress(list, id) {
  return withSinglePrimary(list.filter((a) => a.id !== id));
}

/** The pin of a saved address, or null. */
export const pinOf = (a) => (a && isInSingapore({ latitude: a.latitude, longitude: a.longitude }) ? { latitude: a.latitude, longitude: a.longitude } : null);
