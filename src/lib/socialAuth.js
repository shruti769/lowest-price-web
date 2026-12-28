import { supabase } from './supabase';
import { enabledProviders, readAuthReturn } from './socialAuthCore';

const NEXT_KEY = 'lpsg:social-next';
const FAILED = 'Could not finish sign-in. Please try again.';

export async function loadSocialProviders() {
  const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY } });
  return response.ok ? enabledProviders(await response.json()) : [];
}

/** Leaves the site for Google / Apple; they return to /auth/callback. */
export async function signInWithProvider(provider, next) {
  try { sessionStorage.setItem(NEXT_KEY, next); } catch { /* storage unavailable: returns to the home page */ }
  const { error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: `${window.location.origin}/auth/callback`, ...(provider === 'google' ? { queryParams: { prompt: 'select_account' } } : {}) },
  });
  if (error) throw new Error('Could not open sign-in. Check your connection and try again.');
}

/** The page the shopper was on before signing in. */
export function socialNext() {
  try { return sessionStorage.getItem(NEXT_KEY) || '/'; } catch { return '/'; }
}

// The code works once. React may run the page's effect twice, so both runs share one exchange.
const exchanges = new Map();

export async function completeSocialSignIn(params) {
  const result = readAuthReturn(params);
  if (!result.code) {
    if (result.cancelled) return false;
    throw new Error(FAILED);
  }
  if (!exchanges.has(result.code)) {
    exchanges.set(result.code, supabase.auth.exchangeCodeForSession(result.code).then(({ data, error }) => {
      if (error || !data.session) throw new Error(FAILED);
    }));
  }
  await exchanges.get(result.code);
  return true;
}
