import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { startTest } from '../lib/testOrders';

export default function TestCheckout({ cart }) {
  const [allowed, setAllowed] = useState(false);
  const [payment, setPayment] = useState(null);
  const [receipt, setReceipt] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    let active = true;
    supabase.rpc('razorpay_test_role').then(({ data }) => {
      if (active) setAllowed(!!data);
    });
    return () => {
      active = false;
    };
  }, []);
  async function run() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setMessage('');
    try {
      setPayment(await startTest(cart, receipt));
    } catch (e) {
      setMessage(e.message);
      setPayment(null);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  if (!allowed) return null;
  return (
    <div className="my-3 grid gap-3 rounded-xl bg-amber-50 p-4 text-sm">
      <strong>Razorpay · Test order</strong>
      <p>
        Payment clears the matching cart. No real charge, delivery or pickup.
      </p>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={receipt}
          disabled={busy || !!payment}
          onChange={(e) => setReceipt(e.target.checked)}
        />
        Email me a test receipt
      </label>
      {message && <span role="alert">{message}</span>}
      {payment?.state === 'pending' && (
        <a
          href={payment.url}
          className="btn-primary"
          target="_blank"
          rel="noopener noreferrer"
        >
          Pay S${(payment.amount / 100).toFixed(2)} in test mode ↗
        </a>
      )}
      {payment && (
        <p>
          Return here after payment. We’ll open your test order automatically.
        </p>
      )}
      <button
        type="button"
        className="btn-ghost"
        disabled={busy || !cart.total}
        onClick={run}
      >
        {busy
          ? 'Checking…'
          : !payment
            ? 'Start test checkout'
            : 'Refresh test status'}
      </button>
    </div>
  );
}
