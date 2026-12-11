import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

// Same as the app: shows when the store has paused new orders or is busy (set from the admin
// app's Orders tab). The database itself refuses orders while paused; this only warns early.

const sgTime = (iso) =>
  new Date(iso).toLocaleTimeString('en-SG', { timeZone: 'Asia/Singapore', hour: 'numeric', minute: '2-digit' }).toLowerCase();

export default function StoreStatusBanner() {
  const [status, setStatus] = useState(null);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_store_status');
    if (!error && data) { setStatus(data); setNow(Date.now()); }
  }, []);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const refresh = setInterval(load, 60000);
    const channel = supabase
      .channel(`web-store-status-banner:${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'store_status' }, load)
      .subscribe();
    return () => { clearTimeout(first); clearInterval(refresh); supabase.removeChannel(channel); };
  }, [load]);

  if (!status || status.mode === 'OPEN') return null;
  if (status.mode === 'PAUSED' && status.pausedUntil && new Date(status.pausedUntil).getTime() <= now) return null;

  const paused = status.mode === 'PAUSED';
  const title = paused ? 'Store is not taking new orders right now' : 'Store is busy';
  const body = paused
    ? status.pausedUntil ? `You can order again after ${sgTime(status.pausedUntil)}.` : 'Please check back a little later.'
    : `Orders may take about ${status.busyMinutes ?? 15} minutes longer than usual.`;

  return (
    <div role="alert" className={`border-b px-4 py-2.5 text-center text-sm ${paused ? 'border-[#fbd0d0] bg-[#fff0f0]' : 'border-[#f5e1b8] bg-[#fff8e6]'}`}>
      <b className={paused ? 'text-[#b42318]' : 'text-[#8a5a00]'}>{title}.</b> <span className="text-ink">{body}</span>
    </div>
  );
}
