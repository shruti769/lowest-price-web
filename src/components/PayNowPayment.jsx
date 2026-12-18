import { useCallback, useEffect, useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { supabase } from '../lib/supabase';

// Same flow as the app: the store's QR (managed in the Admin App), saved to the phone for
// "scan from gallery" in a banking app, then "I've made payment" for the store to verify.
export default function PayNowPayment({ orderId, onReported }) {
  const [qr, setQr] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    const { data, error: e } = await supabase.rpc('get_paynow_qr', { p_order: orderId });
    if (e || !data) { setError(e?.message || 'Could not load the PayNow QR.'); return; }
    setError('');
    setQr({ ...data, expired: new Date(data.expires).getTime() <= Date.now() });
  }, [orderId]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  async function save() {
    if (!qr?.image || busy) return;
    setBusy('save');
    try {
      const type = /^data:image\/jpeg/.test(qr.image) ? 'jpeg' : 'png';
      const name = `lpmart-paynow-qr.${type === 'jpeg' ? 'jpg' : 'png'}`;
      const blob = await (await fetch(qr.image)).blob();
      const file = new File([blob], name, { type: `image/${type}` });
      // Phones: the share sheet offers "Save Image" / "Save to Photos".
      if (navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], title: 'PayNow QR' }); setSaved(true); return; }
        catch (e) { if (e?.name === 'AbortError') return; }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setSaved(true);
    } catch {
      window.alert('Could not save the QR. Take a screenshot of it instead, then scan it from your banking app.');
    } finally { setBusy(''); }
  }

  async function report() {
    if (!qr || busy) return;
    const ok = window.confirm(`Confirm you transferred ${'S$' + Number(qr.total).toFixed(2)} by PayNow${qr.reference ? ` with reference ${qr.reference}` : ''}. The store will check its bank before confirming your order.`);
    if (!ok) return;
    setBusy('report');
    try {
      const { error: e } = await supabase.rpc('report_paynow_payment', { p_order: orderId, p_amount: Number(qr.total) });
      if (e) throw new Error(e.message);
      await load();
      onReported?.();
    } catch (e) {
      window.alert(e?.message || 'Could not send. Try again or chat with the store.');
    } finally { setBusy(''); }
  }

  const box = 'mt-6 rounded-2xl bg-[#eef6ff] p-5 text-left';
  if (error) return <button onClick={() => void load()} className={`${box} w-full text-sm font-semibold text-[#b91c1c]`}>{error} · Retry</button>;
  if (!qr) return <div className="mt-6 flex justify-center"><Loader2 className="animate-spin text-brand" /></div>;
  if (qr.status !== 'PENDING') return null;
  if (qr.reported) return (
    <div className={`${box} bg-[#fff4db]`}>
      <p className="font-bold text-[#8a5a00]">PayNow payment sent for checking</p>
      <p className="mt-1 text-sm text-muted">The store is verifying your transfer. Your order is confirmed once they see it in their bank. Don’t pay again.</p>
    </div>
  );
  if (qr.expired) return <div className={box}><p className="text-sm text-muted">This PayNow reservation has expired. Chat with the store if you already paid.</p></div>;
  if (!qr.available || !qr.image) return (
    <div className={box}>
      <p className="font-bold">PayNow QR not available</p>
      <p className="mt-1 text-sm text-muted">Chat with the store for PayNow details before paying.</p>
    </div>
  );

  const total = 'S$' + Number(qr.total).toFixed(2);
  return (
    <div className={box}>
      <p className="text-lg font-extrabold">Pay with PayNow</p>
      <p className="mt-1 text-3xl font-extrabold text-brand">{total}</p>
      {qr.reference && <p className="mt-1 text-sm">Reference: <span className="font-bold">{qr.reference}</span></p>}
      <div className="mt-4 flex justify-center rounded-xl bg-white p-3">
        <img src={qr.image} alt="Store PayNow QR code" className="h-60 w-60 object-contain" />
      </div>
      <button disabled={!!busy} onClick={() => void save()} className="btn-ghost mt-4 w-full">
        {busy === 'save' ? <Loader2 className="animate-spin" size={18} /> : <Download size={18} />} {saved ? 'Saved · Save again' : 'Save QR Code'}
      </button>
      <ol className="mt-4 list-decimal space-y-1 pl-5 text-sm text-muted">
        <li>Save the QR to your phone (or scan it from this screen with another device).</li>
        <li>Open your banking app → Scan &amp; Pay → upload the QR from your gallery.</li>
        <li>Enter {total}{qr.reference ? ` and reference ${qr.reference}` : ''}, then pay.</li>
        <li>Come back and tap “I’ve Made Payment”.</li>
      </ol>
      <button disabled={!!busy} onClick={() => void report()} className="btn-primary mt-4 w-full">
        {busy === 'report' ? <Loader2 className="animate-spin" size={18} /> : 'I’ve Made Payment'}
      </button>
      <p className="mt-3 text-xs text-muted">Pay before {new Date(qr.expires).toLocaleTimeString('en-SG', { timeZone: 'Asia/Singapore', hour: 'numeric', minute: '2-digit' })} SGT or the reservation is released.</p>
    </div>
  );
}
