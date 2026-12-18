// Pickup dates and times for one hub: same rules as the customer app (src/lib/pickupTimes.ts).
// Up to 8 Singapore days (Today, Tomorrow, "Mon 21/12" ...), each with ASAP (today only) and the hub's
// slots that are inside opening hours, after the preparation time and within 7 days. While the hub is
// temporarily closed nothing is offered today; while the store is paused there is no ASAP, a timed pause
// hides slots before it ends and an indefinite pause hides today. `usage` maps slot ISO times to bookings
// (rpc pickup_slot_usage); a slot at capacity is marked full.
//
// hub: { ready_minutes, temporarily_closed, asap_enabled, opening_hours: [{ day, closed, allDay, open, close }], slots: [{ day, time, capacity }] }
// status: { mode, pausedUntil } from rpc get_store_status.

const dayMs = 86400000;
const sg = (ms) => new Date(ms + 8 * 3600000).toISOString();
const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function pickupTimes(hub, now, status, usage) {
  const today = sg(now).slice(0, 10);
  const time = sg(now).slice(11, 16);
  const ready = now + hub.ready_minutes * 60000;
  const pauseEnd = status?.mode === 'PAUSED' ? (status.pausedUntil ? Date.parse(status.pausedUntil) : Infinity) : 0;
  const paused = pauseEnd > now;
  const offline = hub.temporarily_closed || paused;
  const dates = Array.from({ length: 8 }, (_, i) => {
    const date = sg(now + i * dayMs).slice(0, 10);
    const weekday = weekdays[new Date(date).getUTCDay()];
    const hours = hub.opening_hours?.find((d) => d.day === weekday);
    const within = (t) => !!hours && !hours.closed && (hours.allDay || (hours.open <= t && t <= hours.close));
    const open = i === 0 && !offline && within(time);
    const asap = open && hub.asap_enabled && sg(ready).startsWith(today) && within(sg(ready).slice(11, 16));
    const slots = (hub.slots ?? [])
      .filter((x) => x.day === weekday && x.capacity > 0 && within(x.time))
      .flatMap((x) => {
        const at = Date.parse(`${date}T${x.time}:00+08:00`);
        if (
          at < ready
          || at > now + 7 * dayMs
          || (i === 0 && hub.temporarily_closed)
          || (paused && (pauseEnd === Infinity ? i === 0 : at < pauseEnd))
        ) return [];
        const iso = new Date(at).toISOString();
        return [{ iso, time: x.time, full: (usage?.[iso] ?? 0) >= x.capacity }];
      });
    return {
      date,
      open,
      asap,
      slots,
      label: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : `${weekday.slice(0, 3)} ${date.slice(8)}/${date.slice(5, 7)}`,
    };
  });
  return { open: dates[0].open, offline, dates: dates.filter((d) => d.asap || d.slots.length > 0) };
}

// A saved selection whose time has passed keeps its hub but loses the time (or null stays null).
export function dropPassedPickup(selection, now = Date.now()) {
  if (!selection) return null;
  return !selection.asap && selection.pickupAt && new Date(selection.pickupAt).getTime() <= now ? { ...selection, pickupAt: null } : selection;
}
