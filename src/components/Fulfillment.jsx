// Ports of the customer app's LivePickup + DeliverySlotPicker, using the same tables/RPCs.
import { useEffect, useMemo, useState } from 'react';
import { Check, CheckCircle2, ChevronRight, Clock, MapPin, Navigation, Phone, ShoppingBag, Store, Timer, Wifi, Zap } from 'lucide-react';
import { pickupTimes } from '../lib/pickupTimes';
import { pollWhileVisible } from '../lib/pollWhileVisible';
import { supabase } from '../lib/supabase';
import { useShop } from '../store/ShopContext';
import { ProductShelf } from './Shelves';

const SG = 'Asia/Singapore';

const clock = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

// "Daily 6:00 AM – 11:59 PM" when every day has the same hours; otherwise nothing.
function dailyHours(hub) {
  const days = hub.opening_hours ?? [];
  if (days.length !== 7 || days.some((d) => d.closed)) return '';
  if (days.every((d) => d.allDay)) return 'Open 24 hours';
  const [first] = days;
  return days.every((d) => !d.allDay && d.open === first.open && d.close === first.close) ? `Daily ${clock(first.open)} – ${clock(first.close)}` : '';
}

const chip = (on) => `inline-flex shrink-0 items-center gap-1.5 rounded-xl border-2 px-4 py-2.5 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${on ? 'border-brand bg-brand text-white' : 'border-line text-ink hover:border-brand'}`;

// Date tabs + time chips for one hub (the app's PickupTimes). Times come from lib/pickupTimes, with live
// slot bookings (pickup_slot_usage) and store pause status (get_store_status), refreshed every 15s.
// A chosen time that is no longer offered (passed, now full, store paused/closed) is cleared.
export function PickupTimes({ hub, selection, onSelection }) {
  const [day, setDay] = useState('');
  const [snapshot, setSnapshot] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    const refresh = async () => {
      const [usage, status] = await Promise.all([
        supabase.rpc('pickup_slot_usage', { p_hub_id: hub.id }),
        supabase.rpc('get_store_status'),
      ]);
      if (!alive) return;
      if (usage.error || status.error || !status.data) { setFailed(true); return; }
      setFailed(false);
      setSnapshot({
        now: Date.now(),
        status: status.data,
        usage: Object.fromEntries((usage.data ?? []).map((x) => [new Date(x.pickup_at).toISOString(), Number(x.booked)])),
      });
    };
    refresh();
    const stop = pollWhileVisible(refresh, 15000);
    return () => { alive = false; stop(); };
  }, [hub.id]);

  const times = useMemo(() => (snapshot ? pickupTimes(hub, snapshot.now, snapshot.status, snapshot.usage) : null), [hub, snapshot]);
  const chosen = selection?.hubId === hub.id ? selection : null;
  const selectedDay = times?.dates.find((d) => (chosen?.asap ? d.asap : d.slots.some((x) => x.iso === chosen?.pickupAt && !x.full)));
  useEffect(() => {
    if (times && chosen && (chosen.asap || chosen.pickupAt) && !selectedDay) onSelection({ ...chosen, asap: false, pickupAt: null });
  }, [times, chosen, selectedDay, onSelection]);

  if (failed && !times) return <p className="mt-5 text-sm text-[#b42318]">Could not check availability. Retrying…</p>;
  if (!times) return <p className="mt-5 text-sm text-muted">Loading pickup times…</p>;
  const current = times.dates.find((d) => d.date === day) ?? selectedDay ?? times.dates.find((d) => d.asap || d.slots.some((x) => !x.full)) ?? times.dates[0];
  const pick = (pickupAt) => onSelection({ hubId: hub.id, hubName: hub.name, address: hub.address, pickupAt, asap: !pickupAt });
  const hours = dailyHours(hub);

  return (
    <div className="mt-5">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wide ${times.open ? 'bg-[#dcfce7] text-[#15803d]' : 'bg-[#fee2e2] text-[#b91c1c]'}`}>
          <span className={`h-2 w-2 rounded-full ${times.open ? 'animate-pulse bg-[#16a34a]' : 'bg-[#dc2626]'}`} />{times.open ? 'Open now' : times.offline ? 'Store offline' : 'Closed now'}
        </span>
        <span>{hours ? `${hours} · ` : ''}{hub.ready_minutes} min preparation · Singapore time</span>
      </div>
      {!times.open && <p className="mt-2 text-sm text-muted">Choose a later pickup time.</p>}
      {failed && <p className="mt-2 text-xs text-[#b42318]">Could not refresh availability. Retrying…</p>}
      {!current ? (
        <p className="mt-3 rounded-xl bg-[#f7f7f7] p-3 text-sm text-muted">No pickup times available in the next 7 days.</p>
      ) : (
        <>
          <div role="tablist" aria-label="Pickup day" className="no-scrollbar mt-4 flex gap-2 overflow-x-auto pb-1">
            {times.dates.map((d) => {
              const on = d === current;
              return (
                <button key={d.date} type="button" role="tab" aria-selected={on} onClick={() => {
                  setDay(d.date);
                  if (d !== selectedDay && chosen) onSelection({ hubId: hub.id, hubName: hub.name, address: hub.address, asap: false, pickupAt: null });
                }} className={`shrink-0 rounded-xl px-4 py-2 text-sm font-bold transition ${on ? 'bg-ink text-white' : 'bg-[#f2f4f7] text-[#333] hover:bg-[#e8ebf0]'}`}>{d.label}</button>
              );
            })}
          </div>
          <div key={current.date} className="mt-3 flex max-h-64 flex-wrap gap-2 overflow-y-auto">
            {current.asap && (
              <button type="button" aria-pressed={!!chosen?.asap} onClick={() => pick(null)} className={chip(!!chosen?.asap)}>
                {chosen?.asap ? <Check size={15} strokeWidth={3} /> : <Zap size={15} className="text-[#f59e0b]" />} ASAP · {hub.ready_minutes} min
              </button>
            )}
            {current.slots.map((x) => {
              const on = x.iso === chosen?.pickupAt;
              return (
                <button key={x.iso} type="button" aria-pressed={on} disabled={x.full} onClick={() => pick(x.iso)} className={chip(on)}>
                  {on && <Check size={15} strokeWidth={3} />}{clock(x.time)}{x.full ? ' · Full' : ''}
                </button>
              );
            })}
          </div>
          {selectedDay && (
            <p className="mt-3 text-sm font-bold text-brand">
              Pickup {selectedDay.label} · {chosen?.asap ? 'ASAP' : clock(selectedDay.slots.find((x) => x.iso === chosen?.pickupAt)?.time ?? '00:00')}
            </p>
          )}
        </>
      )}
    </div>
  );
}

function usePickupData() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const [h, s, p, f] = await Promise.all([
          supabase.from('pickup_locations').select('*').eq('is_active', true).order('sort_order'),
          supabase.from('pickup_sections').select('*,pickup_section_products(product_id,sort_order)').eq('is_active', true).order('sort_order').order('id'),
          supabase.from('products').select('id').eq('is_active', true).eq('pickup', true),
          supabase.from('pickup_hub_flash_sales').select('hub_id,flash_sales!inner(id,name,starts_at,ends_at,flash_sale_products(product_id))'),
        ]);
        for (const r of [h, s, p, f]) if (r.error) throw r.error;
        if (alive) { setData({ hubs: h.data ?? [], sections: s.data ?? [], allowed: new Set((p.data ?? []).map((x) => x.id)), sales: f.data ?? [] }); setError(''); }
      } catch {
        if (alive) setError('Could not refresh pickup details. Please try again.');
      }
    };
    load();
    const stop = pollWhileVisible(load, 30000);
    return () => { alive = false; stop(); };
  }, []);
  return { data, error };
}

export function PickupPicker({ showProducts = false }) {
  const { pickupSelection, setPickupSelection, productById } = useShop();
  const { data, error } = usePickupData();
  const [hubId, setHubId] = useState(pickupSelection?.hubId ?? '');
  const [now, setNow] = useState(() => new Date());
  useEffect(() => pollWhileVisible(() => setNow(new Date()), 30000), []);

  const hub = data?.hubs.find((h) => h.id === (pickupSelection?.hubId || hubId)) ?? data?.hubs[0];

  useEffect(() => {
    if (data?.hubs.length === 1 && pickupSelection?.hubId !== data.hubs[0].id) {
      const h = data.hubs[0];
      setPickupSelection({ hubId: h.id, hubName: h.name, address: h.address, pickupAt: null, asap: false });
    } else if (data && pickupSelection && !data.hubs.some((h) => h.id === pickupSelection.hubId)) {
      // The saved hub was switched off or removed.
      setPickupSelection(null);
    }
  }, [data, pickupSelection, setPickupSelection]);

  if (!data) return <div className="card p-6 text-sm text-muted">{error || 'Loading pickup hubs…'}</div>;
  if (!hub) return <div className="card p-6 text-sm text-muted">No pickup locations available.</div>;

  const choose = (value) => setPickupSelection(value);

  const sections = data.sections.filter((x) => x.hub_id === hub.id && (!x.starts_at || new Date(x.starts_at) <= now) && (!x.ends_at || new Date(x.ends_at) > now));
  const sales = data.sales.filter((x) => x.hub_id === hub.id && new Date(x.flash_sales.starts_at) <= now && new Date(x.flash_sales.ends_at) > now);
  const toProducts = (ids) => ids.map((id) => productById.get(id)).filter((p) => p && data.allowed.has(p.id));

  return (
    <div className="space-y-10">
      <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr]">
        {/* selected hub */}
        <div className="overflow-hidden rounded-3xl border border-line bg-white shadow-[0_6px_24px_-12px_rgba(15,23,42,0.18)]">
          <div className="relative overflow-hidden bg-gradient-to-br from-[#fff4cc] via-[#ffe9a3] to-[#ffd76a] px-6 pb-6 pt-5">
            <img src="/img/card-store.svg" alt="" className="pointer-events-none absolute -bottom-3 right-3 w-32 drop-shadow-lg sm:w-36" />
            <h3 className="max-w-[65%] text-2xl font-extrabold leading-tight text-ink">{hub.name}</h3>
            <div className="mt-3 flex max-w-[65%] flex-wrap gap-2 text-[13px] font-semibold text-[#5c4300]">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/70 px-3 py-1"><Timer size={14} /> Ready in {hub.ready_minutes} min</span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/70 px-3 py-1">No delivery fee</span>
            </div>
          </div>
          <div className="p-6">
            {hub.address && <p className="flex items-start gap-2 text-sm text-[#555]"><MapPin size={16} className="mt-0.5 shrink-0 text-brand" /> {hub.address}</p>}
            <div className="mt-5 grid grid-cols-2 gap-3">
              <a href={hub.phone ? `tel:${hub.phone}` : undefined} className={`flex h-12 items-center justify-center gap-2 rounded-xl border border-line font-bold text-ink transition hover:bg-[#f6f6f6] ${!hub.phone ? 'pointer-events-none opacity-40' : ''}`}><Phone size={17} /> Call</a>
              <a target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(hub.address)}`} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-brand font-bold text-white transition hover:bg-brand-dark"><Navigation size={17} /> Directions</a>
            </div>
            {hub.features?.length > 0 && (
              <div className="mt-5 flex flex-wrap gap-2">
                {hub.features.map((f) => {
                  const Icon = /wifi/i.test(f) ? Wifi : /24|hour/i.test(f) ? Clock : ShoppingBag;
                  return <span key={f} className="inline-flex items-center gap-2 rounded-full bg-brand-soft px-3 py-1.5 text-[13px] font-semibold text-[#14532d]"><Icon size={14} className="text-brand" /> {f} <CheckCircle2 size={14} className="text-[#008236]" /></span>;
                })}
              </div>
            )}
          </div>
        </div>

        {/* pickup timing + other hubs */}
        <div className="rounded-3xl border border-line bg-white p-6 shadow-[0_6px_24px_-12px_rgba(15,23,42,0.18)]">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#eaf2fe] text-[#1a73e8]"><Clock size={20} /></span>
            <div>
              <h3 className="text-lg font-extrabold leading-tight">Pickup timing</h3>
              <p className="text-xs text-muted">Choose when you'll collect your order</p>
            </div>
          </div>
          <PickupTimes key={hub.id} hub={hub} selection={pickupSelection} onSelection={choose} />
          {data.hubs.length > 1 && (
            <>
              <h4 className="mt-7 text-xs font-bold uppercase tracking-wider text-muted">Other hubs</h4>
              <div className="mt-3 space-y-2">
                {data.hubs.filter((h) => h.id !== hub.id).map((h) => {
                  return (
                    <button key={h.id} onClick={() => { setHubId(h.id); choose(null); }} className="group flex w-full items-center gap-3 rounded-2xl border border-line p-3 text-left transition hover:border-brand hover:bg-brand-soft/40">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#fff4cc] text-[#b7791f]"><Store size={19} /></span>
                      <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-ink">{h.name}</span><span className="block truncate text-xs text-muted">{h.address}</span></span>
                      <ChevronRight size={18} className="shrink-0 text-[#aaa] transition group-hover:translate-x-0.5 group-hover:text-brand" />
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
      {sales.length > 0 && (
        <div className="flex items-center gap-3 rounded-2xl bg-[#ff3b30] p-4 text-white">
          <Zap /> <div><p className="font-bold">{sales[0].flash_sales.name}</p><p className="text-sm opacity-90">Ends {new Date(sales[0].flash_sales.ends_at).toLocaleString('en-SG', { timeZone: SG })}</p></div>
        </div>
      )}
      {showProducts && sections.map((s) => (
        <ProductShelf key={s.id} eyebrow="At this hub" title={s.title} products={toProducts([...s.pickup_section_products].sort((a, b) => a.sort_order - b.sort_order).map((p) => p.product_id))} />
      ))}
      {showProducts && sales.map((s) => (
        <ProductShelf key={s.flash_sales.id} eyebrow="Hub flash sale" title={s.flash_sales.name} products={toProducts(s.flash_sales.flash_sale_products.map((p) => p.product_id))} />
      ))}
    </div>
  );
}

const fee = (v) => (Number(v ?? 0) === 0 ? 'FREE' : `S$${Number(v).toFixed(2)}`);
const slotTime = (slot) => `${slot.label.split(' · ').slice(1).join(' · ')} SGT`;
const sgDate = (offset = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: SG }).format(new Date(Date.now() + offset * 86400000));

function Option({ checked, disabled, title, subtitle, price, onClick }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className={`mb-2.5 flex w-full items-center gap-3 rounded-xl border p-4 text-left transition disabled:opacity-50 ${checked ? 'border-brand bg-brand-soft/50' : 'border-[#ddd] hover:border-brand'}`}>
      <span className={`flex h-5 w-5 items-center justify-center rounded-full border-2 ${checked ? 'border-brand' : 'border-[#bbb]'}`}>{checked && <span className="h-2.5 w-2.5 rounded-full bg-brand" />}</span>
      <span className="flex-1"><span className="block font-bold">{title}</span><span className="text-sm text-muted">{subtitle}</span></span>
      {price && <span className={`font-bold ${price === 'FREE' ? 'text-brand' : ''}`}>{price}</span>}
    </button>
  );
}

export function DeliverySlotPicker({ value, onChange, onSelectionChange }) {
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [pickedMode, setMode] = useState('');
  const [pickedDay, setDay] = useState('');

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const { data, error: e } = await supabase.rpc('available_delivery_slots');
        if (e) throw e;
        if (alive) { setSlots(data ?? []); setError(''); }
      } catch { if (alive) setError('Could not load delivery times. Click to retry.'); }
      finally { if (alive) setLoading(false); }
    };
    load();
    const stop = pollWhileVisible(load, 15000);
    return () => { alive = false; stop(); };
  }, [retry]);

  useEffect(() => { if (!loading && !error && value && !slots.some((s) => s.id === value)) onChange(''); }, [slots, value, onChange, loading, error]);
  const selected = slots.find((s) => s.id === value);
  useEffect(() => { onSelectionChange?.(selected ?? null); }, [selected, onSelectionChange]);

  const mode = selected?.kind ?? pickedMode;
  const day = selected?.kind === 'scheduled' ? selected.date : pickedDay;
  const express = slots.find((s) => s.kind === 'express');
  const scheduled = slots.filter((s) => s.kind === 'scheduled');
  const days = [{ date: sgDate(), name: 'Today' }, { date: sgDate(1), name: 'Tomorrow' }].map((d) => ({ ...d, slots: scheduled.filter((s) => s.date === d.date) }));
  const activeDay = days.find((d) => d.date === day) ?? days.find((d) => d.slots.length) ?? days[0];
  const clear = () => { setMode(''); setDay(''); onChange(''); };
  const scheduledPrice = selected?.kind === 'scheduled' ? fee(selected.fee) : scheduled.length && scheduled.every((s) => fee(s.fee) === 'FREE') ? 'FREE' : undefined;

  return (
    <div>
      <h3 className="mb-3 text-base font-bold">Delivery time</h3>
      {loading && <p className="text-sm text-muted">Loading delivery times…</p>}
      {error && <button onClick={() => setRetry((n) => n + 1)} className="text-sm text-[#b42318]">{error}</button>}
      {!loading && !error && !slots.length && <p className="text-sm">No delivery slots available. Please check again later.</p>}
      {!loading && !error && slots.length > 0 && (
        <>
          <Option checked={mode === 'express' && !!express} disabled={!express} title="Express delivery"
            subtitle={express ? `${express.date === days[0].date ? 'Today' : 'Tomorrow'} · ${slotTime(express)}` : 'Not available right now'}
            price={express && fee(express.fee)}
            onClick={() => { if (mode === 'express') clear(); else if (express) { setMode('express'); onChange(express.id); } }} />
          <Option checked={mode === 'scheduled'} disabled={!scheduled.length} title="Scheduled delivery"
            subtitle={scheduled.length ? 'Pick a time today or tomorrow' : 'No time slots available'} price={scheduledPrice}
            onClick={() => { if (mode === 'scheduled') clear(); else { setMode('scheduled'); setDay(activeDay.date); onChange(''); } }} />
          {mode === 'scheduled' && (
            <div className="rounded-xl border border-line p-3">
              <div className="mb-3 flex gap-2">
                {days.map((d) => {
                  const on = d.date === activeDay.date;
                  return (
                    <button type="button" key={d.date} disabled={!d.slots.length} onClick={() => { setDay(d.date); if (selected?.date !== d.date) onChange(''); }} className={`flex-1 rounded-xl py-2.5 text-center disabled:opacity-50 ${on ? 'bg-brand text-white' : 'bg-[#f2f4f7] text-[#333]'}`}>
                      <span className="block font-bold">{d.name}</span>
                      <span className="text-xs opacity-80">{d.slots.length ? `${d.slots.length} slot${d.slots.length > 1 ? 's' : ''}` : 'No slots'}</span>
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,240px),1fr))] gap-2">
                {activeDay.slots.map((s) => {
                  const on = value === s.id;
                  return (
                    <button type="button" key={s.id} onClick={() => { setDay(s.date); onChange(on ? '' : s.id); }} className={`flex items-center gap-3 rounded-xl border p-3 text-left ${on ? 'border-brand bg-brand-soft/50' : 'border-[#ddd] hover:border-brand'}`}>
                      <span className={`flex h-4 w-4 items-center justify-center rounded-full border-2 ${on ? 'border-brand' : 'border-[#bbb]'}`}>{on && <span className="h-2 w-2 rounded-full bg-brand" />}</span>
                      <span className="flex-1 text-sm font-semibold">{slotTime(s)}{s.remaining <= 5 && <span className="block text-xs font-normal text-[#b54708]">Only {s.remaining} left</span>}</span>
                      <span className={`text-sm font-bold ${fee(s.fee) === 'FREE' ? 'text-brand' : ''}`}>{fee(s.fee)}</span>
                    </button>
                  );
                })}
              </div>
              {!activeDay.slots.length && <p className="text-sm text-muted">No time slots for this day.</p>}
            </div>
          )}
        </>
      )}
    </div>
  );
}
