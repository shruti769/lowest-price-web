import { useCallback, useEffect, useState } from 'react';
import { Loader2, Star } from 'lucide-react';
import { supabase } from '../lib/supabase';

// "Rate your rider" on the order page, shown once the rider has delivered the order.
// One rating per delivery; it can be changed for 14 days (rate_order_rider). Same as the app.

const LABELS = ['', 'Poor', 'Not great', 'Okay', 'Good', 'Excellent'];

export default function RateRider({ orderId }) {
  const [review, setReview] = useState(null);
  const [stars, setStars] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState('');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const { data, error: e } = await supabase.rpc('get_order_rider_review', { p_order_id: orderId });
    if (e) return;
    setReview(data ?? null);
    if (data?.rating) { setStars(data.rating); setComment(data.comment ?? ''); }
  }, [orderId]);
  useEffect(() => { const first = setTimeout(load, 0); return () => clearTimeout(first); }, [load]);

  if (!review || (!review.canRate && review.rating == null)) return null;
  const saved = review.rating != null && !editing;
  const shown = saved ? stars : hover || stars;

  const submit = async (e) => {
    e.preventDefault();
    if (!stars || busy) return;
    setBusy(true); setError('');
    const { error: err } = await supabase.rpc('rate_order_rider', { p_order_id: orderId, p_rating: stars, p_comment: comment.trim() || null });
    setBusy(false);
    if (err) { setError(err.message || 'Could not save your rating. Please try again.'); return; }
    setEditing(false);
    await load();
  };

  return (
    <form onSubmit={submit} className="mt-6 rounded-xl border border-[#f1e3c4] bg-[#fffaf0] p-4">
      <p className="font-bold">{saved ? `You rated ${review.riderName}` : `Rate your rider, ${review.riderName}`}</p>
      <div className="mt-2 flex items-center gap-1" role="radiogroup" aria-label="Rider rating" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} disabled={saved}
            onMouseEnter={() => !saved && setHover(n)} onClick={() => { setStars(n); setError(''); }}
            className="p-0.5 transition enabled:hover:scale-110">
            <Star size={28} className={n <= shown ? 'fill-[#f5a623] text-[#f5a623]' : 'text-[#c4c4c4]'} />
          </button>
        ))}
        {!!shown && <span className="ml-2 text-sm font-bold text-[#8a5a00]">{LABELS[shown]}</span>}
      </div>
      {saved ? (
        <>
          {review.comment && <p className="mt-2 text-sm italic text-[#444]">“{review.comment}”</p>}
          {review.canRate && <button type="button" onClick={() => setEditing(true)} className="mt-2 text-sm font-bold text-brand">Change rating</button>}
        </>
      ) : (
        <>
          <textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={500} rows={2} placeholder="Add a comment (optional)" className="input mt-3 resize-none bg-white text-sm" />
          {error && <p className="mt-2 text-sm font-semibold text-[#b91c1c]">{error}</p>}
          <button type="submit" disabled={!stars || busy} className="btn-primary mt-3 py-2.5">{busy ? <><Loader2 size={16} className="animate-spin" /> Saving…</> : 'Submit rating'}</button>
        </>
      )}
    </form>
  );
}
