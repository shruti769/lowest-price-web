import { useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useShop } from '../store/ShopContext';
import { supabase } from '../lib/supabase';
import { useDocumentTitle } from '../lib/useDocumentTitle';

function RequestForm() {
  const [status, setStatus] = useState('');
  const key = useRef('');
  async function submit(event) {
    event.preventDefault();
    setStatus('sending');
    try {
      key.current ||= 'delete-account-' + crypto.randomUUID();
      const { error } = await supabase.rpc('send_support_message', {
        p_body: 'ACCOUNT DELETION REQUEST — I confirm permanent deletion of my customer account and associated personal data. Please confirm completion.',
        p_request_key: key.current, p_thread_id: null,
      });
      if (error) throw error;
      setStatus('sent');
    } catch {
      setStatus('error');
    }
  }
  if (status === 'sent') return <p role="status">Request received. Your account remains active until deletion. Track your request in <Link className="underline" to="/help">Help Center</Link>.</p>;
  return (
    <form onSubmit={submit} className="space-y-5">
      <label className="flex items-start gap-3">
        <input type="checkbox" required className="mt-1.5" />
        I want to permanently delete my account and associated personal data.
      </label>
      <button disabled={status === 'sending'} className="rounded-xl bg-red-700 px-5 py-3 font-bold text-white disabled:opacity-50">
        {status === 'sending' ? 'Sending…' : 'Request account deletion'}
      </button>
      {status === 'error' && <p role="alert">Unable to confirm your request. Check Help Center before retrying.</p>}
    </form>
  );
}

export default function DeleteAccount() {
  useDocumentTitle('Delete account');
  const { user } = useShop();
  const location = useLocation();
  return (
    <article className="mx-auto max-w-2xl space-y-6 px-5 py-12 leading-relaxed">
      <p className="font-bold text-green-800">Lowest Price SG Mart</p>
      <h1 className="text-3xl font-extrabold">Delete your customer account</h1>
      <p>This permanently removes your login, profile, addresses and saved items across the app and website. Existing orders are not cancelled. We may retain required transaction records for as long as legally necessary.</p>
      <p>Our team reviews requests manually and aims to confirm completion within 30 days.</p>
      {user ? <RequestForm key={user.id} /> : <Link className="font-bold underline" to="/login" state={{ background: location }}>Sign in to request deletion</Link>}
      <p>Unable to sign in? Email <a className="underline" href="mailto:lowestpricesgmart@gmail.com?subject=Account%20deletion">lowestpricesgmart@gmail.com</a> with your registered phone number to request deletion. Never send passwords or OTPs.</p>
    </article>
  );
}
