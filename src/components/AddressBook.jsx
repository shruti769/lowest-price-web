import { useEffect, useRef, useState } from 'react';
import { Check, Loader2, MapPin, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { useShop } from '../store/ShopContext';
import AddressMap from './AddressMap';
import { ADDRESS_LABELS, MAX_SAVED_ADDRESSES, formatAddress, makePrimary, newAddressId, pinOf, removeAddress, upsertAddress, validateAddress } from '../lib/addressBook';

const EMPTY = { label: 'Home', street: '', unit: '', postalCode: '', instructions: '', isPrimary: false };
const fieldLabel = 'mt-4 block text-xs font-bold uppercase tracking-wider text-muted';

function AddressForm({ initial, first, onSave, onCancel }) {
  const [form, setForm] = useState(() => ({ ...EMPTY, ...initial, isPrimary: first || !!initial?.isPrimary }));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (key, value) => { setForm((f) => ({ ...f, [key]: value })); setError(''); };

  const submit = async (e) => {
    e.preventDefault();
    const clean = { ...form, street: form.street.trim(), unit: form.unit.trim(), postalCode: form.postalCode.trim(), instructions: form.instructions.trim() };
    const problem = validateAddress(clean);
    if (problem) return setError(problem);
    setBusy(true);
    try { await onSave(clean); }
    catch (err) { setError(err.message || 'Could not save this address. Please try again.'); setBusy(false); }
  };

  return (
    <form onSubmit={submit} noValidate className="border-t border-line p-5">
      <p className={fieldLabel.replace('mt-4 ', '')}>Label</p>
      <div className="mt-2 flex gap-2" role="radiogroup" aria-label="Address label">
        {ADDRESS_LABELS.map((l) => (
          <button key={l} type="button" role="radio" aria-checked={form.label === l} onClick={() => set('label', l)}
            className={`rounded-full border px-4 py-2 text-sm font-bold transition ${form.label === l ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-white text-[#555] hover:border-brand'}`}>{l}</button>
        ))}
      </div>

      <div className="mt-4">
        <AddressMap
          pin={pinOf(form)}
          postalCode={/^\d{6}$/.test(form.postalCode) ? form.postalCode : ''}
          onPinChange={(pin) => setForm((f) => ({ ...f, ...pin }))}
          onAddressFound={(found) => {
            // Only fill empty fields, so typed details are never overwritten.
            if (found) setForm((f) => ({ ...f, street: f.street.trim() ? f.street : found.street, postalCode: f.postalCode.trim() ? f.postalCode : found.postalCode }));
          }}
        />
      </div>

      <label className={fieldLabel} htmlFor="ab-street">Block and street</label>
      <input id="ab-street" autoComplete="address-line1" value={form.street} onChange={(e) => set('street', e.target.value)} placeholder="e.g. 123 Tampines Street 11" className="input mt-2" />
      <div className="grid gap-x-3 sm:grid-cols-2">
        <div>
          <label className={fieldLabel} htmlFor="ab-unit">Unit (optional)</label>
          <input id="ab-unit" autoComplete="address-line2" value={form.unit} onChange={(e) => set('unit', e.target.value)} placeholder="#05-123" className="input mt-2" />
        </div>
        <div>
          <label className={fieldLabel} htmlFor="ab-postal">Postal code</label>
          <input id="ab-postal" inputMode="numeric" autoComplete="postal-code" maxLength={6} value={form.postalCode} onChange={(e) => set('postalCode', e.target.value.replace(/\D/g, ''))} placeholder="6 digits" className="input mt-2" />
        </div>
      </div>
      <label className={fieldLabel} htmlFor="ab-notes">Delivery instructions (optional)</label>
      <textarea id="ab-notes" rows={2} maxLength={200} value={form.instructions} onChange={(e) => set('instructions', e.target.value)} placeholder="Leave at door, ring bell…" className="input mt-2 resize-none" />

      <label className={`mt-4 flex items-center gap-3 text-sm text-[#444] ${first ? 'opacity-60' : 'cursor-pointer'}`}>
        <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${form.isPrimary ? 'border-brand bg-brand text-white' : 'border-[#bbb] bg-white'}`}>{form.isPrimary && <Check size={14} strokeWidth={3} />}</span>
        <input type="checkbox" className="sr-only" disabled={first} checked={form.isPrimary} onChange={(e) => set('isPrimary', e.target.checked)} />
        Use as my primary address
      </label>

      {error && <p className="mt-4 text-sm font-semibold text-[#b91c1c]">{error}</p>}
      <div className="mt-5 flex gap-3">
        <button type="submit" disabled={busy} className="btn-primary py-2.5">{busy ? <><Loader2 className="animate-spin" size={16} /> Saving…</> : 'Save address'}</button>
        <button type="button" onClick={onCancel} className="btn-ghost py-2.5">Cancel</button>
      </div>
    </form>
  );
}

/** Saved addresses on the account page: add, edit, delete and choose the primary one. */
export default function AddressBook() {
  const { addresses, saveAddresses, notify } = useShop();
  const [editing, setEditing] = useState(null); // null, 'new' or an address id
  const [busyId, setBusyId] = useState('');
  const box = useRef(null);
  // "Manage" at checkout links to /account#addresses.
  useEffect(() => { if (window.location.hash === '#addresses') box.current?.scrollIntoView({ behavior: 'smooth' }); }, []);

  const change = async (next, message, id = '') => {
    setBusyId(id);
    try { await saveAddresses(next); notify(message); }
    catch (e) { notify(e.message); }
    finally { setBusyId(''); }
  };
  // Each change is applied to the account's latest list (saveAddresses re-reads it first).
  const save = async (form) => {
    const address = { ...form, id: editing === 'new' ? newAddressId() : editing };
    await saveAddresses((latest) => upsertAddress(latest, address));
    setEditing(null);
    notify(editing === 'new' ? 'Address saved' : 'Address updated');
  };
  const remove = (a) => { if (window.confirm(`Delete this address?\n\n${formatAddress(a)}`)) change((latest) => removeAddress(latest, a.id), 'Address deleted', a.id); };

  return (
    <div id="addresses" ref={box} className="card mt-6 scroll-mt-40">
      <div className="flex items-center justify-between gap-3 p-5">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-extrabold"><MapPin size={18} className="text-brand" /> Saved addresses</h2>
          <p className="text-sm text-muted">Pick one at checkout. Also shows in the Lowest Price app.</p>
        </div>
        {editing === null && addresses.length < MAX_SAVED_ADDRESSES && (
          <button onClick={() => setEditing('new')} className="flex items-center gap-1.5 rounded-xl border border-brand px-3 py-2 text-sm font-bold text-brand hover:bg-brand-soft"><Plus size={16} /> Add address</button>
        )}
      </div>

      {editing === 'new' && <AddressForm first={!addresses.length} onSave={save} onCancel={() => setEditing(null)} />}

      {!addresses.length && editing === null && <p className="border-t border-line p-5 text-sm text-muted">No saved addresses yet. Add one to check out faster.</p>}

      <div className="divide-y divide-line border-t border-line empty:border-0">
        {addresses.map((a) => (editing === a.id ? (
          <AddressForm key={a.id} initial={a} first={a.isPrimary} onSave={save} onCancel={() => setEditing(null)} />
        ) : (
          <div key={a.id} className="flex flex-wrap items-start gap-3 p-5">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2">
                <span className="rounded bg-brand px-2 py-0.5 text-[10px] font-extrabold uppercase text-white">{a.label}</span>
                {a.isPrimary && <span className="rounded bg-[#effaf3] px-2 py-0.5 text-[10px] font-extrabold uppercase text-price">Primary</span>}
              </p>
              <p className="mt-2 font-semibold">{formatAddress(a)}</p>
              {a.instructions && <p className="mt-1 text-sm text-muted">{a.instructions}</p>}
            </div>
            <div className="flex items-center gap-1">
              {busyId === a.id && <Loader2 size={16} className="animate-spin text-muted" />}
              {!a.isPrimary && (
                <button disabled={!!busyId || editing !== null} onClick={() => change((latest) => makePrimary(latest, a.id), 'Primary address updated', a.id)} className="flex items-center gap-1 rounded-lg px-2.5 py-2 text-sm font-bold text-brand hover:bg-brand-soft disabled:opacity-40"><Star size={15} /> Make primary</button>
              )}
              <button aria-label="Edit address" disabled={!!busyId || editing !== null} onClick={() => setEditing(a.id)} className="rounded-lg p-2 text-muted hover:bg-[#f2f4f7] hover:text-ink disabled:opacity-40"><Pencil size={16} /></button>
              <button aria-label="Delete address" disabled={!!busyId || editing !== null} onClick={() => remove(a)} className="rounded-lg p-2 text-muted hover:bg-[#fef2f2] hover:text-[#b91c1c] disabled:opacity-40"><Trash2 size={16} /></button>
            </div>
          </div>
        )))}
      </div>
    </div>
  );
}
