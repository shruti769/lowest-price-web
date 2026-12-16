import { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { supabase } from '../lib/supabase';

async function signPhoto(orderId) {
  const { data: path, error } = await supabase.rpc('get_order_delivery_proof', { p_order: orderId });
  if (error || !path) return '';
  const { data, error: e } = await supabase.storage.from('delivery-proofs').createSignedUrl(String(path), 3600);
  return e ? '' : data?.signedUrl ?? '';
}

/**
 * Rider's delivery photo for the customer's own order, same as the app (src/DeliveryPhoto.tsx). Hidden when there
 * is none. The link is valid for an hour: if the picture fails later, a new link is asked for. Use with key={orderId}.
 */
export default function DeliveryPhoto({ orderId }) {
  const [url, setUrl] = useState('');
  const [open, setOpen] = useState(false);
  const signedAt = useRef(0);
  const alive = useRef(true);
  const sign = useCallback(() => {
    signedAt.current = Date.now();
    return signPhoto(orderId).catch(() => '').then((next) => { if (alive.current) setUrl(next); });
  }, [orderId]);
  useEffect(() => { alive.current = true; sign(); return () => { alive.current = false; }; }, [sign]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  // A link that fails right after signing won't work a second time either: hide the photo instead of looping.
  const onError = () => { if (Date.now() - signedAt.current > 60000) sign(); else setUrl(''); };

  if (!url) return null;
  return (
    <div className="mt-6">
      <p className="text-sm font-bold">Delivery photo</p>
      <button type="button" onClick={() => setOpen(true)} aria-label="View delivery photo" className="mt-2 block overflow-hidden rounded-xl border border-line">
        <img src={url} alt="Delivery photo" onError={onError} className="h-24 w-24 bg-[#f3f4f6] object-cover" />
      </button>
      {open && (
        <div role="dialog" aria-modal="true" aria-label="Delivery photo" onClick={() => setOpen(false)} className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4">
          <button type="button" autoFocus aria-label="Close photo" className="absolute right-4 top-4 rounded-full bg-white/20 p-2 text-white"><X size={22} /></button>
          <img src={url} alt="Delivery photo" onError={onError} className="max-h-[85vh] max-w-full rounded-xl object-contain" />
        </div>
      )}
    </div>
  );
}
