import { useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { GENDERS, validateProfile } from '../lib/account';

const today = () => new Date().toISOString().slice(0, 10);

/** Same details the customer app asks for in "About you": name, email, date of birth (required), gender (optional). */
export default function ProfileForm({ initial, submitLabel = 'Continue', onSubmit, onCancel }) {
  const [form, setForm] = useState(() => ({
    fullName: initial?.fullName ?? '',
    email: initial?.email ?? '',
    dateOfBirth: initial?.dateOfBirth ?? '',
    gender: initial?.gender ?? '',
    marketingOptIn: initial?.marketingOptIn ?? false,
    phoneNumber: initial?.phoneNumber ?? '',
  }));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (key, value) => { setForm((f) => ({ ...f, [key]: value })); setError(''); };

  const submit = async (e) => {
    e.preventDefault();
    const problem = validateProfile(form);
    if (problem) return setError(problem);
    setBusy(true);
    try { await onSubmit({ ...form, fullName: form.fullName.trim(), email: form.email.trim() }); }
    catch (err) { setError(err.message || 'Could not save your details. Please try again.'); }
    finally { setBusy(false); }
  };

  const label = 'mt-4 block text-xs font-bold uppercase tracking-wider text-muted';
  return (
    <form onSubmit={submit} noValidate>
      <label className={label} htmlFor="pf-name">Full name</label>
      <input id="pf-name" autoComplete="name" value={form.fullName} onChange={(e) => set('fullName', e.target.value)} className="input mt-2" autoFocus />

      <label className={label} htmlFor="pf-email">Email address</label>
      <input id="pf-email" type="email" autoComplete="email" value={form.email} onChange={(e) => set('email', e.target.value)} className="input mt-2" />

      <label className={label} htmlFor="pf-phone">Phone number</label>
      <input id="pf-phone" type="tel" autoComplete="tel" placeholder="+65 9123 4567" value={form.phoneNumber} onChange={(e) => set('phoneNumber', e.target.value)} className="input mt-2" />

      <label className={label} htmlFor="pf-dob">Date of birth</label>
      <input id="pf-dob" type="date" autoComplete="bday" min="1900-01-01" max={today()} value={form.dateOfBirth} onChange={(e) => set('dateOfBirth', e.target.value)} className="input mt-2" />

      <p className={label}>Gender (optional)</p>
      <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Gender">
        {GENDERS.map((g) => {
          const on = form.gender === g;
          return (
            <button key={g} type="button" role="radio" aria-checked={on} onClick={() => set('gender', on ? '' : g)}
              className={`rounded-full border px-4 py-2 text-sm font-bold transition ${on ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-white text-[#555] hover:border-brand'}`}>
              {g}
            </button>
          );
        })}
      </div>

      <label className="mt-5 flex cursor-pointer items-center gap-3 text-sm text-[#444]">
        <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${form.marketingOptIn ? 'border-brand bg-brand text-white' : 'border-[#bbb] bg-white'}`}>
          {form.marketingOptIn && <Check size={14} strokeWidth={3} />}
        </span>
        <input type="checkbox" className="sr-only" checked={form.marketingOptIn} onChange={(e) => set('marketingOptIn', e.target.checked)} />
        Send me deals and offers
      </label>

      {error && <p role="alert" className="mt-3 text-sm text-[#b91c1c]">{error}</p>}
      <div className="mt-6 flex gap-3">
        <button disabled={busy} className="btn-primary flex-1 py-3.5">{busy ? <><Loader2 size={18} className="animate-spin" /> Saving…</> : submitLabel}</button>
        {onCancel && <button type="button" onClick={onCancel} disabled={busy} className="btn-ghost px-5">Cancel</button>}
      </div>
    </form>
  );
}
