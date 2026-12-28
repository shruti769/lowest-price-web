import { useEffect, useState } from 'react';
import { supabase } from './supabase';

export function useDeliveryArea(enabled, address, pin) {
  const postal = [...new Set(address.match(/\b\d{6}\b/g) ?? [])];
  const code = enabled && postal.length === 1 ? postal[0] : '';
  const key = JSON.stringify([code, pin ?? null]);
  const [result, setResult] = useState({ key: '', issue: '' });
  useEffect(() => {
    if (!code) return;
    let current = true;
    const timer = setTimeout(async () => {
      const [, location] = JSON.parse(key);
      const { data, error } = await supabase.rpc('delivery_area_issue', { address_text: code, pin: location });
      if (current) setResult({ key, issue: error || typeof data !== 'string'
        ? 'Could not check delivery. Reselect your address or choose pickup.' : data });
    }, 250);
    return () => { current = false; clearTimeout(timer); };
  }, [key, code]);
  if (!enabled) return '';
  if (!code) return 'Delivery within 2 km only. Enter one 6-digit postal code.';
  return result.key === key ? result.issue : 'Checking delivery area…';
}
