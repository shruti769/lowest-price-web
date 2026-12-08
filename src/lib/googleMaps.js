// Loads the Google Maps JavaScript API once, with the key from VITE_GOOGLE_MAPS_API_KEY.
// The Google Cloud project behind the key needs "Maps JavaScript API" and "Geocoding API" enabled.

const KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim();
let loading = null;
const authFailureListeners = new Set();

/** Called when Google rejects the key after the script has loaded (API disabled, referrer not allowed…). */
export function onMapsAuthFailure(listener) {
  authFailureListeners.add(listener);
  return () => authFailureListeners.delete(listener);
}

export function loadGoogleMaps() {
  if (window.google?.maps?.Map) return Promise.resolve(window.google.maps);
  if (!KEY) return Promise.reject(new Error('Map is not configured.'));
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    window.gm_authFailure = () => authFailureListeners.forEach((l) => l());
    window.__lpsgMapsReady = () => resolve(window.google.maps);
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(KEY)}&v=weekly&loading=async&region=SG&callback=__lpsgMapsReady`;
    script.async = true;
    script.onerror = () => { loading = null; script.remove(); reject(new Error('Could not load the map.')); };
    document.head.appendChild(script);
  });
  return loading;
}
