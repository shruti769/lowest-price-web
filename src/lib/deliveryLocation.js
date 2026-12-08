// Delivery map pin helpers (no browser or Google dependencies, so they can be tested with node).
// A pin is { latitude, longitude }, the same shape the app sends; the server passes it to the rider.

export const SINGAPORE_CENTER = { latitude: 1.3521, longitude: 103.8198 };

/** Roughly Singapore, so a stray pin (or 0,0) is never sent. Same bounds as the server. */
export function isInSingapore(pin) {
  return !!pin && typeof pin.latitude === 'number' && typeof pin.longitude === 'number'
    && pin.latitude > 1.15 && pin.latitude < 1.48 && pin.longitude > 103.59 && pin.longitude < 104.1;
}

/** The 6-digit postal code in a line of text, or ''. */
export function postalCodeIn(text) {
  return /\b(\d{6})\b/.exec(text ?? '')?.[1] ?? '';
}

/** Puts the postal code into the "unit and postal code" line, keeping the unit the customer typed. */
export function withPostalCode(line2, postalCode) {
  const unit = (line2 ?? '').replace(/,?\s*(singapore\s*)?\b\d{6}\b/gi, '').replace(/[\s,]+$/, '').trim();
  return [unit, postalCode && `Singapore ${postalCode}`].filter(Boolean).join(', ');
}

/** Street line and postal code from a Google geocoder result. */
export function addressFromGoogle(result) {
  const parts = result?.address_components ?? [];
  const get = (type) => parts.find((p) => p.types?.includes(type))?.long_name ?? '';
  const numbered = [get('street_number'), get('route')].filter(Boolean).join(' ');
  const place = get('premise') || get('establishment') || get('point_of_interest');
  // "123 Tampines Street 11" first; a building name when that's all there is.
  const street = (numbered && /\d/.test(numbered) ? numbered : place || numbered).trim();
  const postalCode = /^\d{6}$/.test(get('postal_code')) ? get('postal_code') : '';
  if (street.length < 3 && !postalCode) return null;
  return { street, postalCode };
}
