// What the provider sends back after Google / Apple sign-in. No imports, so it can be tested on its own.
const SOCIAL_PROVIDERS = ['google', 'apple'];

/** Providers switched on in Supabase. Buttons for anything else stay hidden, so none can be a dead end. */
export function enabledProviders(settings) {
  const external = settings?.external;
  return SOCIAL_PROVIDERS.filter((p) => external?.[p] === true);
}

/** The one-time code from the return link; `cancelled` when the person backed out. */
export function readAuthReturn(params) {
  const code = typeof params.code === 'string' ? params.code : '';
  if (code) return { code };
  return { cancelled: params.error === 'access_denied' || params.error === 'user_cancelled_authorize' };
}
