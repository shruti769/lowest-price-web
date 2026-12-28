import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { BadgePercent, Loader2, MessageSquareText, Tag, Truck, X } from 'lucide-react';
import { isProfileComplete, PHONE_COUNTRIES, sendPhoneOtp, toAuthPhone, verifyPhoneOtp } from '../lib/account';
import { useShop } from '../store/ShopContext';
import { loadSocialProviders, signInWithProvider } from '../lib/socialAuth';
import ProfileForm from '../components/ProfileForm';
import { Logo } from '../components/Layout';

const RESEND_SECONDS = 30;

// "+6583138461" → "+65 8313 8461", "+919914512194" → "+91 99145 12194"
function prettyPhone(p) {
  const c = Object.values(PHONE_COUNTRIES).find((x) => p.startsWith(x.code));
  if (!c) return p;
  const d = p.slice(c.code.length);
  const cut = Math.ceil(d.length / 2);
  return `${c.code} ${d.slice(0, cut)} ${d.slice(cut)}`;
}

export default function Login() {
  const { user, authReady, profile, saveProfile } = useShop();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const background = useLocation().state?.background;
  // After sign-in go to ?next=, else back to the page the popup was opened over.
  const next = params.get('next') || (background ? `${background.pathname}${background.search}` : '/');
  const close = () => (background ? navigate(-1) : navigate('/', { replace: true }));
  const [country, setCountry] = useState('SG');
  const [phone, setPhone] = useState('');
  const [authPhone, setAuthPhone] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sentAt, setSentAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [codeFocus, setCodeFocus] = useState(false);
  const [providers, setProviders] = useState([]);
  const codeRef = useRef(null);
  const c = PHONE_COUNTRIES[country];

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => {
    let alive = true;
    loadSocialProviders().then((list) => { if (alive) setProviders(list); }).catch(() => { /* offline: mobile sign-in still shows */ });
    return () => { alive = false; };
  }, []);
  useEffect(() => { if (authPhone) codeRef.current?.focus(); }, [authPhone]);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);
  const closeRef = useRef(close);
  useEffect(() => { closeRef.current = close; });
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && closeRef.current();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Signed in with complete details → done. Signed in without them → "About you" (same fields as the app).
  const needsName = Boolean(user) && !isProfileComplete(profile);
  if (authReady && user && !needsName) return <Navigate to={next} replace />;

  const send = async (e) => {
    e?.preventDefault();
    const p = authPhone || toAuthPhone(phone, country);
    if (!p) return setError(`Enter a valid ${c.length} digit ${c.label} mobile number.`);
    setBusy(true); setError('');
    try { await sendPhoneOtp(p); setAuthPhone(p); setSentAt(Date.now()); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  const verify = async (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) return setError('Enter the full 6-digit code.');
    setBusy(true); setError('');
    // On success the session updates and the checks above redirect or show "About you".
    try { await verifyPhoneOtp(authPhone, code); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  // On success the browser leaves this page, so the button stays busy.
  const social = async (provider) => {
    setBusy(true); setError('');
    try { await signInWithProvider(provider, next); }
    catch (err) { setError(err.message); setBusy(false); }
  };

  const saveDetails = async (details) => {
    // Google / Apple accounts have no number of their own; the store and riders need one.
    if (!user?.phone && !details.phoneNumber?.trim()) throw new Error('Enter your phone number.');
    await saveProfile(details);
    navigate(next, { replace: true });
  };

  const wait = Math.max(0, RESEND_SECONDS - Math.floor((now - sentAt) / 1000));

  const phoneReady = phone.length === c.length;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-3 backdrop-blur-[2px] md:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget && !needsName) close(); }}>
      <div role="dialog" aria-modal="true" aria-label="Sign in" className="grid w-full max-w-[860px] animate-rise overflow-hidden rounded-[28px] bg-white p-2.5 shadow-2xl md:min-h-[540px] md:grid-cols-[1fr_1.05fr]">
        {/* brand side: 3D scene */}
        <div className="relative hidden flex-col overflow-hidden rounded-[22px] bg-[radial-gradient(120%_90%_at_30%_0%,#4a9bff_0%,#1a73e8_45%,#0b4fb3_100%)] px-8 pt-8 text-white md:flex">
          <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-white/10" />
          <div className="pointer-events-none absolute -left-24 bottom-24 h-64 w-64 rounded-full bg-[#ffd23f]/15 blur-2xl" />
          <span className="relative self-start rounded-xl bg-white p-1.5 shadow-lg"><Logo className="h-8" /></span>
          <h2 className="relative mt-6 text-[30px] font-extrabold leading-[1.15]">Everyday groceries<br />at the <span className="text-[#ffd23f]">lowest prices</span></h2>
          <p className="relative mt-2 text-sm text-white/80">Delivered to your door or ready for pickup.</p>

          <div className="relative mt-auto h-[300px]">
            {/* pedestal */}
            <div className="absolute bottom-6 left-1/2 h-14 w-64 -translate-x-1/2 rounded-[50%] bg-[#083a85] shadow-[0_24px_40px_rgba(0,0,0,0.35)]" />
            <div className="absolute bottom-10 left-1/2 h-14 w-64 -translate-x-1/2 rounded-[50%] bg-gradient-to-b from-[#eef5ff] to-[#bcd6fb] shadow-[inset_0_-6px_12px_rgba(0,0,0,0.08)]" />
            <img src="/img/hero-grocery-bag.svg" alt="" className="animate-float absolute bottom-12 left-1/2 w-56 -translate-x-1/2 drop-shadow-2xl" />
            {/* floating tiles */}
            <span className="animate-float-slow absolute left-0 top-4 flex h-20 w-20 -rotate-6 items-center justify-center rounded-2xl bg-white/95 shadow-[0_14px_30px_rgba(0,0,0,0.25)]"><img src="/img/card-delivery-van.svg" alt="" className="w-16" /></span>
            <span className="animate-float-late absolute right-0 top-0 flex h-20 w-20 rotate-6 items-center justify-center rounded-2xl bg-white/95 shadow-[0_14px_30px_rgba(0,0,0,0.25)]"><img src="/img/card-store.svg" alt="" className="w-14" /></span>
            <span className="animate-float absolute bottom-24 right-2 flex h-16 w-16 rotate-12 items-center justify-center rounded-2xl bg-white/95 shadow-[0_14px_30px_rgba(0,0,0,0.25)]"><img src="/img/card-voucher.svg" alt="" className="w-12" /></span>
            {/* sparkles */}
            <svg className="absolute left-24 top-0 h-5 w-5 text-[#ffd23f]" viewBox="0 0 20 20" fill="currentColor"><path d="M10 0l2.6 7.4L20 10l-7.4 2.6L10 20l-2.6-7.4L0 10l7.4-2.6z" /></svg>
            <svg className="absolute bottom-28 left-6 h-3.5 w-3.5 text-white/80" viewBox="0 0 20 20" fill="currentColor"><path d="M10 0l2.6 7.4L20 10l-7.4 2.6L10 20l-2.6-7.4L0 10l7.4-2.6z" /></svg>
          </div>
        </div>

        {/* form side */}
        <div className="relative flex max-h-[88vh] flex-col overflow-y-auto rounded-[22px] bg-white px-6 pb-6 pt-14 md:px-9">
          {!needsName && (
            <button type="button" onClick={close} aria-label="Close" className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full border border-line text-[#444] transition hover:bg-[#f5f5f5]"><X size={18} /></button>
          )}
          {needsName ? (
            <div className="my-auto animate-rise">
              <h1 className="text-center text-[28px] font-extrabold leading-tight">Almost done, <span className="text-brand">tell us about you</span></h1>
              <p className="mt-2 text-center text-sm text-muted">We use this for your orders and account.</p>
              <ProfileForm initial={profile} submitLabel="Continue" onSubmit={saveDetails} />
            </div>
          ) : !authPhone ? (
            <form onSubmit={send} className="my-auto animate-rise">
              <h1 className="text-center text-[28px] font-extrabold leading-tight">Log in or sign up<br /><span className="text-[#1a73e8]">in seconds</span></h1>
              <p className="mt-2 text-center text-sm text-muted">Enter your mobile number to continue</p>
              <div className="mt-7 flex h-14 items-center rounded-xl border-2 border-[#d9d9d9] bg-white transition focus-within:border-ink">
                <button type="button" onClick={() => { setCountry(country === 'SG' ? 'IN' : 'SG'); setPhone(''); setError(''); }} className="flex h-full items-center gap-2 pl-4 pr-3" aria-label={`Country ${c.label}, click to switch`}>
                  <img src={c.flag} alt="" className="h-5 w-7 rounded-sm object-cover" />
                  <span className="font-bold">{c.code}</span><span className="text-[10px] text-muted">▼</span>
                </button>
                <span className="h-7 w-px bg-line" />
                <input inputMode="numeric" autoFocus value={phone} onChange={(e) => { setPhone(e.target.value.replace(/\D/g, '').slice(0, c.length)); setError(''); }} placeholder="Enter mobile number" aria-label="Mobile number" className="h-full min-w-0 flex-1 bg-transparent px-4 text-base font-semibold tracking-wide outline-none placeholder:font-medium placeholder:tracking-normal" />
              </div>
              {error && <p className="mt-3 text-sm text-[#b91c1c]">{error}</p>}
              <button disabled={busy || !phoneReady} className={`mt-4 flex w-full items-center justify-center gap-2 rounded-xl py-4 text-base font-extrabold transition ${phoneReady ? 'bg-[#1a73e8] text-white hover:bg-[#0b5ed7]' : 'cursor-not-allowed bg-[#eef0f2] text-[#9aa0a6]'}`}>
                {busy ? <><Loader2 size={18} className="animate-spin" /> Sending OTP…</> : 'Continue'}
              </button>
              {providers.length > 0 && (
                <div className="mt-5 space-y-2.5">
                  <p className="flex items-center gap-3 text-xs font-bold text-muted"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></p>
                  {providers.map((p) => (
                    <button key={p} type="button" disabled={busy} onClick={() => social(p)} className="w-full rounded-xl border-2 border-[#d9d9d9] bg-white py-3.5 text-base font-bold transition hover:border-ink disabled:opacity-50">
                      Continue with {p === 'google' ? 'Google' : 'Apple'}
                    </button>
                  ))}
                </div>
              )}
              <p className="mt-5 text-center text-xs leading-relaxed text-muted">By continuing, you agree to our <Link to="/terms" className="font-bold text-[#1a73e8] hover:underline">Terms &amp; Conditions</Link> and <Link to="/privacy" className="font-bold text-[#1a73e8] hover:underline">Privacy Policy</Link></p>
            </form>
          ) : (
            <form onSubmit={verify} className="my-auto animate-rise">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#eaf2fe] text-[#1a73e8]"><MessageSquareText size={26} /></span>
              <h1 className="mt-4 text-center text-[26px] font-extrabold leading-tight">Verify your number</h1>
              <p className="mt-2 text-center text-sm text-muted">
                Enter the 6-digit code sent to<br />
                <b className="text-ink">{prettyPhone(authPhone)}</b>
                <button type="button" onClick={() => { setAuthPhone(''); setCode(''); setError(''); }} className="ml-2 font-bold text-[#1a73e8] hover:underline">Edit</button>
              </p>
              <div className="relative mt-7">
                <div className="grid grid-cols-6 gap-2" aria-hidden="true">
                  {Array.from({ length: 6 }, (_, i) => {
                    const ch = code[i];
                    const active = codeFocus && i === Math.min(code.length, 5) && !ch;
                    return (
                      <div key={i} className={`flex h-14 items-center justify-center rounded-xl border-2 text-2xl font-extrabold transition ${error ? 'border-[#f3b4b4]' : ch ? 'border-[#1a73e8] bg-[#f3f8ff] text-ink' : active ? 'border-ink' : 'border-[#dcdcdc]'}`}>
                        {ch || (active && <span className="h-6 w-0.5 animate-pulse bg-ink" />)}
                      </div>
                    );
                  })}
                </div>
                <input ref={codeRef} inputMode="numeric" autoComplete="one-time-code" value={code} onFocus={() => setCodeFocus(true)} onBlur={() => setCodeFocus(false)} onChange={(e) => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setError(''); }} maxLength={6} aria-label="Verification code" className="absolute inset-0 h-full w-full cursor-text opacity-0" />
              </div>
              {error && <p className="mt-3 text-center text-sm text-[#b91c1c]">{error}</p>}
              <button disabled={busy || code.length !== 6} className={`mt-5 flex w-full items-center justify-center gap-2 rounded-xl py-4 text-base font-extrabold transition ${code.length === 6 ? 'bg-[#1a73e8] text-white hover:bg-[#0b5ed7]' : 'cursor-not-allowed bg-[#eef0f2] text-[#9aa0a6]'}`}>
                {busy ? <><Loader2 size={18} className="animate-spin" /> Verifying…</> : 'Verify & continue'}
              </button>
              <p className="mt-4 text-center text-sm text-muted">
                Didn’t get the code?{' '}
                {wait > 0
                  ? <span className="font-semibold text-ink">Resend in 0:{String(wait).padStart(2, '0')}</span>
                  : <button type="button" disabled={busy} onClick={send} className="font-bold text-[#1a73e8] hover:underline">Resend code</button>}
              </p>
            </form>
          )}
          {!needsName && (
            <div className="mt-8 grid grid-cols-3 gap-2 rounded-2xl bg-[#f6f8f6] p-3">
              {[[Truck, 'Home delivery or store pickup'], [Tag, 'Vouchers & loyalty points'], [BadgePercent, 'Lowest prices, every day']].map(([Icon, t]) => (
                <div key={t} className="flex flex-col items-center gap-1.5 px-1 text-center">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-brand shadow-sm"><Icon size={17} /></span>
                  <span className="text-[11px] font-semibold leading-tight text-[#555]">{t}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
