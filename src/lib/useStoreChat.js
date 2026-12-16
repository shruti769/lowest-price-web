import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { pollWhileVisible } from './pollWhileVisible';
import { supabase } from './supabase';

// "The store sent you a message", same rule as the app (src/StoreChatLink.tsx): the store's message is the latest
// one in the customer's support chat and the customer has not opened the chat since.

const seenKey = (userId) => `lpsg:store-chat-seen:${userId}`;
const readSeen = (userId) => { try { return localStorage.getItem(seenKey(userId)) ?? ''; } catch { return ''; } };
/** a >= b for server timestamps. */
const atOrAfter = (a, b) => { const x = Date.parse(a); const y = Date.parse(b); return Number.isNaN(x) || Number.isNaN(y) ? a >= b : x >= y; };

/** Returns { message: { body, at } | null, markSeen(at) }. Live, with polling as a fallback. */
export function useStoreChat(userId) {
  const [thread, setThread] = useState(null); // { userId, id, role, body, at }
  const [seen, setSeen] = useState({ userId: null, at: '' });
  const loadRef = useRef(() => {});

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    const load = async () => {
      const { data, error } = await supabase.from('support_threads').select('id,last_sender_role,last_message,last_message_at')
        .eq('user_id', userId).eq('channel', 'CUSTOMER').maybeSingle();
      if (!alive || error) return;
      setSeen({ userId, at: readSeen(userId) });
      setThread(data ? { userId, id: data.id, role: data.last_sender_role, body: data.last_message ?? '', at: data.last_message_at ?? '' } : null);
    };
    loadRef.current = load;
    load();
    const stop = pollWhileVisible(load, 15000);
    const onStorage = (e) => { if (e.key === seenKey(userId)) setSeen({ userId, at: readSeen(userId) }); };
    window.addEventListener('storage', onStorage);
    return () => { alive = false; stop(); window.removeEventListener('storage', onStorage); };
  }, [userId]);

  const threadId = thread?.userId === userId ? thread?.id : null;
  useEffect(() => {
    if (!threadId) return;
    const channel = supabase.channel(`web-store-chat:${threadId}:${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'support_messages', filter: `thread_id=eq.${threadId}` }, () => loadRef.current())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [threadId]);

  const markSeen = useCallback((at) => {
    if (!userId || !at) return;
    const before = readSeen(userId);
    const next = before && atOrAfter(before, at) ? before : at;
    if (next !== before) { try { localStorage.setItem(seenKey(userId), next); } catch { /* storage unavailable */ } }
    setSeen({ userId, at: next });
  }, [userId]);

  return useMemo(() => {
    const unread = !!userId && thread?.userId === userId && thread.role === 'ADMIN'
      && !(thread.at && seen.userId === userId && seen.at && atOrAfter(seen.at, thread.at));
    return { message: unread ? { body: thread.body, at: thread.at } : null, markSeen };
  }, [userId, thread, seen, markSeen]);
}
