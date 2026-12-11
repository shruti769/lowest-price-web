import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { sgd } from '../lib/format';

// "Report a problem" on the order status page, same as the app. The report goes to the store's
// admin app (report_order_issue) and the store's reply shows here once they answer.

const BUCKET = 'order-issues';
const MAX_PHOTOS = 3;
const CATEGORIES = [
  ['MISSING_ITEM', 'Missing item'], ['DAMAGED', 'Damaged item'], ['WRONG_ITEM', 'Wrong item'],
  ['QUALITY', 'Poor quality'], ['LATE', 'Late delivery'], ['OTHER', 'Something else'],
];
const label = (c) => CATEGORIES.find(([k]) => k === c)?.[1] ?? 'Problem';

const photoType = (file) => {
  if (file.type === 'image/png') return { ext: 'png', contentType: 'image/png' };
  if (file.type === 'image/webp') return { ext: 'webp', contentType: 'image/webp' };
  return { ext: 'jpg', contentType: 'image/jpeg' };
};

function outcome(i) {
  if (i.status === 'OPEN') return 'We received your report. The store will reply soon.';
  if (i.status === 'REJECTED') return 'The store reviewed your report.';
  if (i.resolution === 'REFUND' && i.refund_amount) return `Refund of ${sgd(i.refund_amount)} issued.`;
  if (i.resolution === 'POINTS' && i.points) return `${i.points} loyalty points added to your account.`;
  if (i.resolution === 'REPLACEMENT') return 'A replacement is being arranged.';
  return 'The store resolved your report.';
}

export default function ReportProblem({ kind, orderId, canReport, userId }) {
  const [issues, setIssues] = useState(null);
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState('');
  const [message, setMessage] = useState('');
  const [photos, setPhotos] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const { data, error: e } = await supabase.from('order_issues')
      .select('id,category,message,status,resolution,response,refund_amount,points,created_at')
      .eq('order_kind', kind).eq('order_id', orderId).order('created_at', { ascending: false });
    if (!e) setIssues(data ?? []);
  }, [kind, orderId]);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const channel = supabase.channel(`web-order-issue:${orderId}:${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'order_issues', filter: `order_id=eq.${orderId}` }, load)
      .subscribe();
    return () => { clearTimeout(first); supabase.removeChannel(channel); };
  }, [orderId, load]);

  // Preview URLs for the chosen photos; released when the list changes.
  const previews = useMemo(() => photos.map((f) => URL.createObjectURL(f)), [photos]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);

  if (!issues) return null;
  const hasOpen = issues.some((i) => i.status === 'OPEN');
  if (!issues.length && !canReport) return null;

  const pickPhoto = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { setError('Choose a photo.'); return; }
    setPhotos((p) => [...p, file].slice(0, MAX_PHOTOS));
    setError('');
  };

  const submit = async () => {
    if (busy) return;
    if (!category) { setError('Choose what went wrong.'); return; }
    if (message.trim().length < 5) { setError('Tell us a little more about the problem.'); return; }
    setBusy(true); setError('');
    const uploaded = [];
    try {
      for (const [n, file] of photos.entries()) {
        if (!userId) throw new Error('Sign in to report a problem.');
        const { ext, contentType } = photoType(file);
        const path = `${userId}/${Date.now()}-${n}.${ext}`;
        const { error: e } = await supabase.storage.from(BUCKET).upload(path, file, { contentType, upsert: false });
        if (e) throw new Error('Could not upload your photo. Check your connection and try again.');
        uploaded.push(path);
      }
      const { error: e } = await supabase.rpc('report_order_issue', {
        p_kind: kind, p_order: orderId, p_category: category, p_message: message.trim(), p_photos: uploaded,
      });
      if (e) throw new Error(e.message || 'Could not send your report. Please try again.');
      setOpen(false); setCategory(''); setMessage(''); setPhotos([]);
      await load();
    } catch (e) {
      if (uploaded.length) await supabase.storage.from(BUCKET).remove(uploaded).catch(() => undefined);
      setError(e instanceof Error ? e.message : 'Could not send your report. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card mt-4 space-y-3 p-5">
      {issues.map((i) => (
        <div key={i.id} className="border-b border-line pb-3">
          <div className="flex items-center justify-between gap-2">
            <p className="font-extrabold">{label(i.category)}</p>
            <span className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold ${i.status === 'OPEN' ? 'bg-[#fff4dc] text-[#8a5a00]' : 'bg-[#effaf3] text-price'}`}>
              {i.status === 'OPEN' ? 'Waiting for store' : 'Store replied'}
            </span>
          </div>
          <p className="mt-1.5 text-sm italic text-muted">“{i.message}”</p>
          <p className="mt-1.5 text-sm font-semibold">{outcome(i)}</p>
          {i.response && <p className="mt-1 text-sm text-muted">Store: {i.response}</p>}
        </div>
      ))}

      {canReport && !hasOpen && !open && (
        <button onClick={() => { setOpen(true); setError(''); }} className="text-sm font-bold text-brand">
          {issues.length ? 'Report another problem' : 'Report a problem with this order'}
        </button>
      )}

      {open && (
        <>
          <p className="font-extrabold">What went wrong?</p>
          <div role="radiogroup" className="flex flex-wrap gap-2">
            {CATEGORIES.map(([k, l]) => (
              <button key={k} role="radio" aria-checked={category === k} onClick={() => { setCategory(k); setError(''); }}
                className={`rounded-full border px-3 py-2 text-sm font-semibold ${category === k ? 'border-brand bg-brand text-white' : 'border-line'}`}>{l}</button>
            ))}
          </div>
          <textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={1000} rows={3}
            placeholder="Tell us what happened (which item, how many)" className="w-full rounded-lg border border-line p-3 text-sm" />
          <div className="flex flex-wrap gap-3">
            {previews.map((url, n) => (
              <button key={url} aria-label="Remove photo" onClick={() => setPhotos((p) => p.filter((_, k) => k !== n))} className="text-center">
                <img src={url} alt="" className="h-16 w-16 rounded-lg border border-line object-cover" />
                <span className="text-[11px] text-[#b42318]">Remove</span>
              </button>
            ))}
            {photos.length < MAX_PHOTOS && (
              <label className="flex h-16 w-16 cursor-pointer items-center justify-center rounded-lg border border-dashed border-[#bbb] text-xs font-bold text-brand">
                + Photo
                <input type="file" accept="image/*" onChange={pickPhoto} className="hidden" />
              </label>
            )}
          </div>
          {error && <p className="text-sm text-[#b42318]">{error}</p>}
          <button disabled={busy} onClick={submit} className="flex w-full items-center justify-center rounded-lg bg-brand py-3 font-extrabold text-white disabled:opacity-50">
            {busy ? <Loader2 className="animate-spin" size={18} /> : 'Send to store'}
          </button>
          <button disabled={busy} onClick={() => { setOpen(false); setError(''); }} className="text-sm font-bold text-muted">Cancel</button>
        </>
      )}
    </div>
  );
}
