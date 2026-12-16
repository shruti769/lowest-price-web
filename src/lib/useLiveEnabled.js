export { useLiveEnabled };
import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
function useLiveEnabled() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let active = true;
    supabase.functions
      .invoke('razorpay-live', { body: { action: 'config' } })
      .then(({ data }) => {
        if (active) setEnabled(data?.enabled === true);
      });
    return () => {
      active = false;
    };
  }, []);
  return enabled;
}
