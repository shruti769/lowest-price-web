import {useState} from 'react';
import {supabase} from '../lib/supabase';
import {useLiveEnabled} from '../lib/useLiveEnabled';
export default function LivePayment({ id, kind = 'retail', onPaid }) {
  const enabled = useLiveEnabled();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [paid, setPaid] = useState(false);
  async function check(open) {
    if (busy) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('razorpay-live', {
        body: { id, kind, action: open ? 'open' : 'status' },
      });
      if (error || !data?.state)
        throw Error(
          data?.error || 'Check Orders for the latest payment status.',
        );
      if (open && data.url) {
        window.location.assign(data.url);
        return;
      }
      if (data.state === 'paid') {
        setPaid(true);
        onPaid?.();
        setMessage('Payment confirmed by Razorpay.');
      } else
        setMessage(
          data.state === 'review'
            ? 'Payment received. Contact the store and do not pay again.'
            : data.state === 'pending'
              ? 'Waiting for confirmation. Check status before retrying.'
              : 'Check order availability with the store.',
        );
    } catch (e) {
      setMessage(e.message);
    } finally {
      setBusy(false);
    }
  }
  if (!enabled) return null;
  return (
    <div className="my-4 grid gap-2 rounded-xl bg-blue-50 p-4">
      {message && <p role="status">{message}</p>}
      {!paid && (
        <>
          <button
            type="button"
            className="btn-primary"
            disabled={busy}
            onClick={() => check(true)}
          >
            Pay online with Razorpay
          </button>
          <button
            type="button"
            className="btn-ghost"
            disabled={busy}
            onClick={() => check(false)}
          >
            Check payment status
          </button>
          <p className="text-sm">
            After payment, return to My orders to see confirmation.
          </p>
        </>
      )}
    </div>
  );
}
