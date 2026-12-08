import { useEffect, useRef, useState } from 'react';
import { Crosshair, Loader2 } from 'lucide-react';
import { loadGoogleMaps, onMapsAuthFailure } from '../lib/googleMaps';
import { addressFromGoogle, isInSingapore, SINGAPORE_CENTER } from '../lib/deliveryLocation';

// Live Google map for the delivery address: click or drag the pin, or use the browser's location.
// Moving the pin looks up the address there; a typed postal code moves the pin to it.
// If the map can't load (no key, API not enabled), checkout still works with the typed address.

const round6 = (n) => Math.round(n * 1e6) / 1e6;

export default function AddressMap({ pin, postalCode, onPinChange, onAddressFound }) {
  const el = useRef(null);
  const api = useRef(null); // { geocoder, place } once the map is ready
  const callbacks = useRef({ onPinChange, onAddressFound });
  const initialPin = useRef(pin);
  const lastPostal = useRef((postalCode ?? '').trim()); // postal code the pin already matches
  const [state, setState] = useState('loading'); // loading | ready | unavailable
  const [status, setStatus] = useState('');
  const [locating, setLocating] = useState(false);

  useEffect(() => { callbacks.current = { onPinChange, onAddressFound }; });

  useEffect(() => {
    let alive = true;
    const stopAuthWatch = onMapsAuthFailure(() => { if (alive) setState('unavailable'); });
    loadGoogleMaps().then((maps) => {
      if (!alive || !el.current) return;
      const start = isInSingapore(initialPin.current) ? initialPin.current : null;
      const center = { lat: (start ?? SINGAPORE_CENTER).latitude, lng: (start ?? SINGAPORE_CENTER).longitude };
      const map = new maps.Map(el.current, { center, zoom: start ? 17 : 11, disableDefaultUI: true, zoomControl: true, clickableIcons: false, gestureHandling: 'cooperative' });
      const marker = new maps.Marker({ map, position: start ? center : null, draggable: true, title: 'Delivery location' });
      const geocoder = new maps.Geocoder();
      let lookupId = 0;

      const place = (p, move) => {
        if (!isInSingapore(p)) { setStatus('We only deliver within Singapore.'); return; }
        const ll = { lat: p.latitude, lng: p.longitude };
        marker.setPosition(ll);
        if (move) { map.panTo(ll); map.setZoom(17); }
        callbacks.current.onPinChange({ latitude: round6(p.latitude), longitude: round6(p.longitude) });
        const id = ++lookupId;
        geocoder.geocode({ location: ll })
          .then(({ results }) => {
            if (!alive || id !== lookupId) return;
            const found = (results ?? []).map(addressFromGoogle).find(Boolean) ?? null;
            if (found?.postalCode) lastPostal.current = found.postalCode;
            callbacks.current.onAddressFound(found);
            setStatus(found ? '' : 'No address found at this spot. Type it in below.');
          })
          .catch(() => {
            if (!alive || id !== lookupId) return;
            callbacks.current.onAddressFound(null);
            setStatus('Address lookup is unavailable right now. Type it in below.');
          });
      };
      const fromEvent = (e) => ({ latitude: e.latLng.lat(), longitude: e.latLng.lng() });
      map.addListener('click', (e) => place(fromEvent(e), false));
      marker.addListener('dragend', (e) => place(fromEvent(e), false));
      api.current = { geocoder, place };
      setState('ready');
    }).catch(() => { if (alive) setState('unavailable'); });
    return () => { alive = false; stopAuthWatch(); api.current = null; };
  }, []);

  // A complete postal code the pin doesn't already match moves the pin there.
  useEffect(() => {
    const code = (postalCode ?? '').trim();
    if (state !== 'ready' || !/^\d{6}$/.test(code) || code === lastPostal.current) return;
    lastPostal.current = code;
    let alive = true;
    api.current?.geocoder.geocode({ componentRestrictions: { country: 'SG', postalCode: code } })
      .then(({ results }) => {
        const loc = results?.[0]?.geometry?.location;
        if (alive && loc) api.current?.place({ latitude: loc.lat(), longitude: loc.lng() }, true);
      })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [postalCode, state]);

  const locate = () => {
    if (!navigator.geolocation) { setStatus('Location is not available in this browser. Click the map to drop the pin.'); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => { setLocating(false); api.current?.place({ latitude: p.coords.latitude, longitude: p.coords.longitude }, true); },
      () => { setLocating(false); setStatus('Allow location access in your browser, or click the map to drop the pin.'); },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  };

  if (state === 'unavailable') return <p className="text-xs text-muted">The map isn’t available right now. Type your address below.</p>;

  return (
    <div>
      <div className="relative">
        <div ref={el} role="application" aria-label="Delivery location map" className="h-60 w-full overflow-hidden rounded-xl border border-line bg-[#eef1f5]" />
        {state === 'loading' && <div className="absolute inset-0 flex items-center justify-center"><Loader2 className="animate-spin text-muted" /></div>}
        <button
          type="button"
          onClick={locate}
          disabled={state !== 'ready' || locating}
          className="absolute right-3 top-3 flex h-10 items-center gap-1.5 rounded-full bg-white px-3 text-sm font-bold text-brand shadow disabled:opacity-60">
          {locating ? <Loader2 size={16} className="animate-spin" /> : <Crosshair size={16} />} My location
        </button>
      </div>
      <p className="mt-2 text-xs text-muted">{status || (pin ? 'Drag the pin or click the map to adjust it.' : 'Click the map to drop a pin, or use your current location.')}</p>
    </div>
  );
}
