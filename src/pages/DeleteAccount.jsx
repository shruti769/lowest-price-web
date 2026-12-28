import { useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useShop } from '../store/ShopContext';
import { supabase } from '../lib/supabase';
import { useDocumentTitle } from '../lib/useDocumentTitle';

function DeleteForm({ userId }) {
  const { signOut } = useShop();
  const navigate = useNavigate();
  const [status, setStatus] = useState('');
  const pending = useRef(false);
  async function submit(event) {
    event.preventDefault();
    if (pending.current || !window.confirm('Permanently delete your account and order history? This cannot be undone.')) return;
    pending.current = true;
    setStatus('sending');
    try {
      const { error } = await supabase.rpc('delete_my_customer_account', { expected_user: userId });
      if (error) {
        setStatus(error.message === 'Active orders' ? 'active' : 'error');
        pending.current = false;
        return;
      }
    } catch {
      pending.current = false;
      setStatus('error');
      return;
    }
    try { await signOut(); } finally { navigate('/login', { replace: true }); }
  }
  return (
    <form onSubmit={submit} className="space-y-5">
      <label className="flex items-start gap-3">
        <input type="checkbox" required className="mt-1.5" />
        I want to permanently delete my account and associated personal data.
      </label>
      <button disabled={status === 'sending'} className="rounded-xl bg-red-700 px-5 py-3 font-bold text-white disabled:opacity-50">
        {status === 'sending' ? 'Deleting…' : 'Delete permanently'}
      </button>
      {status === 'error' && <p role="alert">Could not verify deletion. Check your connection and sign-in status before retrying.</p>}
      {status === 'active' && <p role="alert">Complete or cancel active orders and resolve pending payments before deleting your account. <Link to="/orders" className="underline">View orders</Link></p>}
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
      <p>This permanently removes your login, profile, addresses, loyalty points, saved items, support chats and order history across the app and website.</p>
      <p>Deletion is immediate once confirmed. Active orders and pending payments must be resolved first.</p>
      {user && !user.is_anonymous ? <DeleteForm key={user.id} userId={user.id} /> : <Link className="font-bold underline" to="/login" state={{ background: location }}>Sign in to delete your account</Link>}
      <section className="space-y-2">
        <h2 className="text-xl font-extrabold">Delete your rider account</h2>
        <p>In the Lowest Price SG MART Driver app, open Profile, then tap Delete Account. Finish active deliveries and cash out your wallet first.</p>
        <p>This permanently removes your rider profile, documents, bank details, ratings and support chats. Delivery and payout amounts are kept without your name for the store’s records.</p>
      </section>
      <p>Unable to sign in? Email <a className="underline" href="mailto:lowestpricesgmart@gmail.com?subject=Account%20deletion">lowestpricesgmart@gmail.com</a> with your registered phone number to request deletion. Never send passwords or OTPs.</p>
    </article>
  );
}
