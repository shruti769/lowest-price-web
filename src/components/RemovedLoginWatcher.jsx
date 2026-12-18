import { useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useShop } from '../store/ShopContext';

// Same as the app: staff can delete a customer's login while this browser still holds a session.
// Checks with the server every minute (and when the tab comes back) and signs out if the login is gone.
export default function RemovedLoginWatcher() {
  const { user, signOut } = useShop();
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    let active = true;
    let checking = false;
    async function check() {
      if (checking || document.visibilityState === 'hidden') return;
      checking = true;
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session || !active) return;
        const { error } = await supabase.auth.getUser(session.access_token);
        if (!error || !['user_not_found', 'session_not_found'].includes(error.code ?? '')) return;
        const current = await supabase.auth.getSession();
        if (!active || current.data.session?.access_token !== session.access_token) return;
        await signOut();
      } catch {
        // Offline: keep the session.
      } finally {
        checking = false;
      }
    }
    void check();
    const timer = setInterval(check, 60000);
    const onVisible = () => { if (document.visibilityState === 'visible') void check(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { active = false; clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [userId, signOut]);
  return null;
}
