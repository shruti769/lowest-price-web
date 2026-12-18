// Custom rider tip rules (no browser or Supabase dependencies, so they can be tested with node).

// The store's limit for a tip on the website.
export const MAX_TIP = 100;
export const MAX_TIP_MESSAGE = 'The most you can tip is S$100.';

/** What was typed, cleaned to digits, one dot and 2 decimals. `tooHigh`: above the limit. */
export function parseTipInput(value) {
  const [whole = '', ...decimals] = String(value).replace(/,/g, '.').replace(/[^0-9.]/g, '').split('.'); // "4,50" is 4.50, never 450
  const clean = whole.replace(/^0+(?=\d)/, '');
  const input = decimals.length ? `${clean}.${decimals.join('').slice(0, 2)}` : clean;
  return { input, tooHigh: Number(input) > MAX_TIP };
}
