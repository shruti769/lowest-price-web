import { useShop } from '../store/ShopContext';

// Same as the app: shows when the store has paused new orders or is busy (set from the admin
// app's Orders tab). The database itself refuses orders while paused; this only warns early.
// The status is loaded live once for the whole site (ShopContext), so checkout and the cart use the same copy.

export default function StoreStatusBanner() {
  const { storeStatus: status, storePaused, storeClosedMessage, mode } = useShop();
  if (!status) return null;
  const closed = status.deliveryEnabled === false || (status.deliveryUntil === null && mode !== 'STORE_PICKUP');
  const paused = storePaused || closed;
  if (!paused && status.mode !== 'BUSY') return null;
  const title = storePaused ? 'Store paused' : closed ? 'Delivery unavailable' : 'Store is busy';
  const body = paused ? storeClosedMessage
    : `Orders may take about ${status.busyMinutes ?? 15} minutes longer than usual.`;

  return (
    <div role="alert" className={`border-b px-4 py-2.5 text-center text-sm ${paused ? 'border-[#fbd0d0] bg-[#fff0f0]' : 'border-[#f5e1b8] bg-[#fff8e6]'}`}>
      <b className={paused ? 'text-[#b42318]' : 'text-[#8a5a00]'}>{title}.</b> <span className="text-ink">{body}</span>
    </div>
  );
}
