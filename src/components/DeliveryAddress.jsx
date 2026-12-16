import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, MapPin } from 'lucide-react';
import { useShop } from '../store/ShopContext';
import AddressMap from './AddressMap';
import { postalCodeIn, withPostalCode } from '../lib/deliveryLocation';
import { formatAddress, pinOf } from '../lib/addressBook';

/** Saved addresses, map and address form. `setDetails` is a state setter. */
export default function DeliveryAddress({ details, setDetails }) {
  const { addresses } = useShop();
  const [mapSuggestion, setMapSuggestion] = useState(null);
  // Saved addresses (account page / app): choosing one fills the form; it can still be edited by hand.
  const [mapKey, setMapKey] = useState(0); // the map only reads its pin when it starts, so restart it for a chosen address
  const [autoFilled, setAutoFilled] = useState(false);
  const chooseAddress = (a) => {
    setDetails((d) => ({ ...d, line1: a.street, line2: withPostalCode(a.unit, a.postalCode), deliveryInstructions: a.instructions, pin: pinOf(a) }));
    setMapSuggestion(null); setMapKey((k) => k + 1);
  };
  const primaryAddress = addresses.find((a) => a.isPrimary);
  // Start an empty form with the primary address (never replaces what the customer typed).
  const fillPrimary = !autoFilled && primaryAddress && !details.line1.trim() && !details.line2.trim();
  useEffect(() => {
    if (!fillPrimary) return;
    const a = primaryAddress;
    const t = setTimeout(() => {
      setAutoFilled(true);
      setDetails((d) => (d.line1.trim() || d.line2.trim() ? d : { ...d, line1: a.street, line2: withPostalCode(a.unit, a.postalCode), deliveryInstructions: a.instructions, pin: pinOf(a) }));
      setMapSuggestion(null); setMapKey((k) => k + 1);
    }, 0);
    return () => clearTimeout(t);
  }, [fillPrimary, primaryAddress, setDetails]);
  const chosenAddressId = addresses.find((a) => a.street === details.line1.trim() && withPostalCode(a.unit, a.postalCode) === details.line2.trim())?.id;

  return (
    <>
      {addresses.length > 0 && (
        <div className="card p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-muted">Saved addresses</p>
            <Link to="/account#addresses" className="text-sm font-bold text-brand">Manage</Link>
          </div>
          <div className="mt-3 grid gap-2 grid-cols-[repeat(auto-fill,minmax(min(100%,240px),1fr))]">
            {addresses.map((a) => {
              const on = a.id === chosenAddressId;
              return (
                <button key={a.id} type="button" onClick={() => chooseAddress(a)} aria-pressed={on}
                  className={`rounded-xl border p-3 text-left transition ${on ? 'border-brand bg-brand-soft/50' : 'border-line hover:border-brand'}`}>
                  <span className="flex items-center gap-2 text-xs font-extrabold uppercase text-brand">{a.label}{a.isPrimary && <span className="text-price">· Primary</span>}{on && <Check size={14} className="ml-auto" />}</span>
                  <span className="mt-1 block text-sm">{formatAddress(a)}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      <div className="card border-blush-line bg-blush/50 p-5">
        <span className="rounded bg-brand px-2 py-0.5 text-[10px] font-extrabold text-white">HOME</span>
        <div className="mt-3 grid gap-3">
          <AddressMap
            key={mapKey}
            pin={details.pin}
            postalCode={postalCodeIn(details.line2)}
            onPinChange={(pin) => setDetails((d) => ({ ...d, pin }))}
            onAddressFound={(found) => {
              setMapSuggestion(found);
              // Fill an empty form straight away; otherwise offer it, so typed details are never overwritten.
              if (found) setDetails((d) => (!d.line1.trim() && !d.line2.trim() ? { ...d, line1: found.street, line2: withPostalCode('', found.postalCode) } : d));
            }}
          />
          {mapSuggestion && (mapSuggestion.street !== details.line1.trim() || (!!mapSuggestion.postalCode && mapSuggestion.postalCode !== postalCodeIn(details.line2))) && (
            <button
              type="button"
              onClick={() => { setDetails((d) => ({ ...d, line1: mapSuggestion.street || d.line1, line2: mapSuggestion.postalCode ? withPostalCode(d.line2, mapSuggestion.postalCode) : d.line2 })); setMapSuggestion(null); }}
              className="flex items-center gap-3 rounded-xl border border-brand bg-white p-3 text-left">
              <MapPin size={18} className="shrink-0 text-brand" />
              <span className="flex-1"><span className="block text-xs font-bold text-brand">Use the pinned address</span><span className="text-sm">{[mapSuggestion.street, mapSuggestion.postalCode && `Singapore ${mapSuggestion.postalCode}`].filter(Boolean).join(', ')}</span></span>
            </button>
          )}
          <input value={details.line1} onChange={(e) => setDetails({ ...details, line1: e.target.value })} placeholder="Address line (block, street)" className="input bg-white" />
          <input value={details.line2} onChange={(e) => setDetails({ ...details, line2: e.target.value })} placeholder="Unit and postal code" className="input bg-white" />
          <textarea value={details.deliveryInstructions} onChange={(e) => setDetails({ ...details, deliveryInstructions: e.target.value })} rows={2} placeholder="Delivery instructions (optional): leave at door, ring bell…" className="input resize-none bg-white" />
        </div>
      </div>
    </>
  );
}
