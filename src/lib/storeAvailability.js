export function availability(status) {
  const until = status?.pausedUntil;
  const paused = status?.mode === 'PAUSED' && (!until || Date.parse(until) > status.checkedAt);
  const off = status?.deliveryEnabled === false;
  const closed = off || status?.deliveryUntil === null;
  const ends = paused && until && new Date(until).toLocaleString('en-SG', {
    timeZone: 'Asia/Singapore', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
  });
  const message = paused
    ? ends ? `New orders paused until ${ends} SGT. Delivery hours apply.` : 'New orders are paused. Please try again later.'
    : off ? 'Delivery is temporarily unavailable. Pickup only.'
    : closed ? 'Delivery is closed outside business hours.' : '';
  return { paused, closed, message };
}
