import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useShop } from '../store/ShopContext';
import { fingerprint, monitorTests } from '../lib/testOrders';
import { readJSON, writeJSON } from '../lib/format';
import { quoteItems } from '../lib/wholesaleCart';

export default function TestPaymentMonitor() {
  const { user, cart, clearCart, setVoucherCode, notify } = useShop();
  const navigate = useNavigate();
  const current = useRef(cart);
  useEffect(() => {
    current.current = cart;
  }, [cart]);
  useEffect(() => {
    if (!user?.id) return;
    const monitor = monitorTests((row, checkout) => {
      const key = 'lpsg:wholesale-cart';
      if (checkout.wholesale) {
        if (
          fingerprint(quoteItems(readJSON(key, []))) ===
          fingerprint(checkout.items)
        ) {
          writeJSON(key, []);
          window.dispatchEvent(new Event('test-packs-cleared'));
        }
      } else if (fingerprint(current.current) === fingerprint(checkout.items)) {
        clearCart();
        setVoucherCode('');
      }
      notify('Test order confirmed · ' + row.order_number);
      navigate('/orders', {
        replace: true,
        state: { testOrder: row.order_number },
      });
    });
    window.addEventListener('focus', monitor.check);
    return () => {
      window.removeEventListener('focus', monitor.check);
      monitor.stop();
    };
  }, [user?.id, clearCart, navigate, notify, setVoucherCode]);
  return null;
}
