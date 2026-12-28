import { useEffect, useRef, useState } from 'react';
import { pollWhileVisible } from '../lib/pollWhileVisible';
import { supabase } from '../lib/supabase';
import { loadGoogleMaps, onMapsAuthFailure } from '../lib/googleMaps';

// Live rider position on the order page, shared by the rider app during the delivery
// (get_order_rider_location). Polls every 5 seconds while the tab is visible; keeps rider and delivery pin in view
// until the customer moves the map.

const RIDER_ICON = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><circle cx="20" cy="20" r="17" fill="#0c831f" stroke="#fff" stroke-width="4"/><text x="20" y="26" font-size="17" text-anchor="middle">🛵</text></svg>')}`;

function agoLabel(updatedAt) {
  if (!updatedAt) return '';
  const secs = Math.max(0, Math.round((Date.now() - Date.parse(updatedAt)) / 1000));
  return secs < 60 ? 'Updated just now' : `Updated ${Math.round(secs / 60)} min ago`;
}

export default function RiderLiveMap({ orderId, part }) {
  const [rider, setRider] = useState(null);
  const [mapState, setMapState] = useState('loading'); // loading | ready | unavailable
  const el = useRef(null);
  const api = useRef(null); // { maps, map, riderMarker, dropMarker }
  const touched = useRef(false);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const { data, error } = await (part
        ? supabase.rpc('get_split_rider_location', { p_order_id: orderId, leg: part })
        : supabase.rpc('get_order_rider_location', { p_order_id: orderId }));
      if (alive && !error) setRider(data ?? null);
    };
    load();
    const stop = pollWhileVisible(load, 5000);
    return () => { alive = false; stop(); };
  }, [orderId, part]);

  const hasRider = rider?.latitude != null && rider?.longitude != null;

  useEffect(() => {
    if (!hasRider) return;
    let alive = true;
    const stop = onMapsAuthFailure(() => { if (alive) setMapState('unavailable'); });
    loadGoogleMaps().then((maps) => {
      if (!alive || !el.current) return;
      const map = new maps.Map(el.current, { center: { lat: 1.3521, lng: 103.8198 }, zoom: 14, disableDefaultUI: true, zoomControl: true, clickableIcons: false, gestureHandling: 'cooperative' });
      map.addListener('dragstart', () => { touched.current = true; });
      api.current = {
        maps, map,
        riderMarker: new maps.Marker({ map, title: 'Your rider', icon: { url: RIDER_ICON, scaledSize: new maps.Size(40, 40), anchor: new maps.Point(20, 20) }, zIndex: 2 }),
        dropMarker: new maps.Marker({ map, title: 'Delivery address' }),
      };
      setMapState('ready');
    }).catch(() => { if (alive) setMapState('unavailable'); });
    // The map box goes away while the rider's position is stale; start a fresh map when it returns.
    return () => { alive = false; stop(); api.current = null; setMapState('loading'); };
  }, [hasRider]);

  // Move the markers (and the view) as new positions arrive.
  useEffect(() => {
    const a = api.current;
    if (mapState !== 'ready' || !a || !hasRider) return;
    const riderAt = { lat: rider.latitude, lng: rider.longitude };
    const dropAt = rider.dropoffLatitude != null && rider.dropoffLongitude != null ? { lat: rider.dropoffLatitude, lng: rider.dropoffLongitude } : null;
    a.riderMarker.setPosition(riderAt);
    a.dropMarker.setPosition(dropAt);
    if (touched.current) return;
    if (dropAt) {
      const bounds = new a.maps.LatLngBounds();
      bounds.extend(riderAt); bounds.extend(dropAt);
      a.map.fitBounds(bounds, 60);
    } else { a.map.panTo(riderAt); a.map.setZoom(16); }
  }, [mapState, hasRider, rider]);

  if (!rider) return null;
  if (!hasRider) return <p className="mt-3 text-xs text-muted">The rider’s live location will appear here when available.</p>;
  return (
    <div className="mt-3">
      {mapState !== 'unavailable' && <div ref={el} role="application" aria-label="Rider location map" className="h-64 w-full overflow-hidden rounded-xl border border-line bg-[#eef1f5]" />}
      <p className="mt-2 flex items-center gap-2 text-xs text-muted">
        <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#22c55e] opacity-75" /><span className="relative inline-flex h-2 w-2 rounded-full bg-[#22c55e]" /></span>
        Live location · {agoLabel(rider.updatedAt)}
      </p>
    </div>
  );
}
