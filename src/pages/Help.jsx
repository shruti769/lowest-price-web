import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronDown, ChevronRight, Headphones, Loader2, RefreshCw, Send, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useShop } from '../store/ShopContext';
import { useDocumentTitle } from '../lib/useDocumentTitle';

// Help centre: the same FAQs the admin publishes for the app (support_faqs) and the same
// support chat (support_threads / support_messages), so a conversation started on the website
// continues in the app and the admin sees one thread per customer.

const SG = 'Asia/Singapore';
const dayKey = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: SG });
const timeOf = (d) => new Date(d).toLocaleTimeString('en-SG', { timeZone: SG, hour: 'numeric', minute: '2-digit' });
function dayLabel(d) {
  const key = dayKey(d);
  if (key === dayKey(Date.now())) return 'Today';
  if (key === dayKey(Date.now() - 864e5)) return 'Yesterday';
  return new Date(d).toLocaleDateString('en-SG', { timeZone: SG, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

// Green dot only while the store is open and taking orders (storefront switch + store status); otherwise grey.
function OnlineDot({ online }) {
  return <span title={online ? 'Store is open' : 'Store is closed'} className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white ${online ? 'bg-[#22c55e]' : 'bg-[#bbb]'}`} />;
}

function ChatHeader({ status, onRefresh, refreshing, onClose }) {
  const { storeAccepting: online } = useShop();
  return (
    <div className="flex items-center gap-3 border-b border-line p-4 md:px-5">
      <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-soft">
        <Headphones size={20} className="text-brand" />
        <OnlineDot online={online} />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="font-extrabold leading-tight">Chat with support</h2>
        <p className="truncate text-xs text-muted">{online ? 'Lowest Price SG Mart team · replies here and in the app' : 'Replies when we’re open · here and in the app'}</p>
      </div>
      {status && <span className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold uppercase ${status === 'RESOLVED' ? 'bg-[#f2f4f7] text-muted' : 'bg-[#effaf3] text-price'}`}>{status === 'RESOLVED' ? 'Resolved' : 'Open'}</span>}
      {onRefresh && (
        <button onClick={onRefresh} aria-label="Refresh chat" title="Refresh" className="rounded-full p-2 text-muted hover:bg-[#f2f4f7] hover:text-ink">
          <RefreshCw size={17} className={refreshing ? 'animate-spin' : ''} />
        </button>
      )}
      {onClose && (
        <button onClick={onClose} aria-label="Close chat" title="Close" className="rounded-full p-2 text-muted hover:bg-[#f2f4f7] hover:text-ink">
          <X size={18} />
        </button>
      )}
    </div>
  );
}

const ORDER_QUESTIONS = ['Where is my order?', 'How to cancel my delivery?'];
const VOUCHER_QUESTION = 'Promotion and voucher codes';

function Faqs({ onContact }) {
  const [rows, setRows] = useState([]);
  const [open, setOpen] = useState('');
  const [state, setState] = useState('loading'); // loading | ready | error
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('support_faqs').select('id,question,answer').eq('published', true).order('position').order('id');
    if (error) { setState((s) => (s === 'ready' ? s : 'error')); return; }
    setRows(data ?? []); setState('ready');
  }, []);
  useEffect(() => {
    const first = setTimeout(load, 0);
    const channel = supabase.channel(`web-help-faqs:${Math.random().toString(36).slice(2)}`).on('postgres_changes', { event: '*', schema: 'public', table: 'support_faqs' }, () => load()).subscribe();
    return () => { clearTimeout(first); supabase.removeChannel(channel); };
  }, [load]);

  if (state === 'loading') return <p className="p-5 text-sm text-muted">Loading FAQs…</p>;
  if (state === 'error') return <p className="p-5 text-sm text-muted">Could not load the FAQs. <button onClick={() => { setState('loading'); load(); }} className="font-bold text-brand">Try again</button></p>;
  if (!rows.length) return <p className="p-5 text-sm text-muted">No FAQs yet. Chat with us below.</p>;
  return (
    <div className="divide-y divide-line">
      {rows.map((row) => {
        const on = open === row.id;
        return (
          <div key={row.id}>
            <button onClick={() => setOpen(on ? '' : row.id)} aria-expanded={on} className="flex w-full items-center gap-3 p-5 text-left font-semibold hover:bg-[#fafafa]">
              <span className="flex-1">{row.question}</span>
              <ChevronDown size={18} className={`shrink-0 text-muted transition ${on ? 'rotate-180' : ''}`} />
            </button>
            {on && (
              <div className="-mt-1 px-5 pb-5 text-sm leading-relaxed text-[#555]">
                {row.answer && <p className="whitespace-pre-line">{row.answer}</p>}
                <div className="mt-3 flex flex-wrap gap-4 font-bold">
                  {ORDER_QUESTIONS.includes(row.question) && <Link to="/orders" className="text-brand">Go to my orders</Link>}
                  {row.question === VOUCHER_QUESTION && <Link to="/offers" className="text-brand">See vouchers</Link>}
                  <button onClick={onContact} className="text-brand">Contact support</button>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Chat({ onClose }) {
  const { user, storeChat } = useShop();
  const location = useLocation();
  const [messages, setMessages] = useState([]);
  const [status, setStatus] = useState('');
  const [limit, setLimit] = useState(100);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(null); // { body, key }: retrying the same text reuses its key, so it is never sent twice
  const generation = useRef(0);
  const list = useRef(null);
  const userId = user?.id;

  const load = useCallback(async () => {
    if (!userId) return;
    const request = ++generation.current;
    try {
      const { data: thread, error: e1 } = await supabase.from('support_threads').select('id,status').eq('user_id', userId).eq('channel', 'CUSTOMER').maybeSingle();
      if (e1) throw e1;
      const { data, error: e2 } = thread
        ? await supabase.from('support_messages').select('id,body,sender_role,created_at').eq('thread_id', thread.id).order('created_at', { ascending: false }).order('id').limit(limit)
        : { data: [], error: null };
      if (e2) throw e2;
      if (request !== generation.current) return;
      setMessages((data ?? []).reverse()); setStatus(thread?.status ?? ''); setError('');
    } catch {
      if (request === generation.current) setError('Could not load the chat. Press Refresh to try again.');
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }, [userId, limit]);

  useEffect(() => {
    if (!userId) return;
    const requests = generation;
    const first = setTimeout(load, 0);
    const timer = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 10000);
    const channel = supabase.channel(`web-support-${userId}:${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'support_messages' }, () => load())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'support_threads' }, () => load())
      .subscribe();
    return () => { requests.current++; clearTimeout(first); clearInterval(timer); supabase.removeChannel(channel); };
  }, [userId, load]);

  const count = messages.length;
  // Keep the newest message in view (scrolls the chat box only, not the page).
  useEffect(() => { const el = list.current; if (el) el.scrollTop = el.scrollHeight; }, [count]);

  // The customer is looking at the chat: the store's messages up to now are read (clears the unread marks).
  const { markSeen } = storeChat;
  useEffect(() => {
    const latest = messages.findLast((m) => m.sender_role !== 'CUSTOMER');
    if (latest && document.visibilityState === 'visible') markSeen(latest.created_at);
  }, [messages, markSeen]);

  const send = async (e) => {
    e.preventDefault();
    const body = draft.trim();
    if (!body || busy) return;
    setBusy(true); setError('');
    if (pending.current?.body !== body) pending.current = { body, key: `${Date.now()}-${Math.random().toString(36).slice(2)}` };
    try {
      const { error: e1 } = await supabase.rpc('send_support_message', { p_body: body, p_request_key: pending.current.key, p_thread_id: null });
      if (e1) throw e1;
      pending.current = null; setDraft('');
      await load();
    } catch {
      setError('Message not sent. Please try again; your message is still here.');
    } finally { setBusy(false); }
  };

  if (!user) {
    return (
      <>
        <ChatHeader onClose={onClose} />
        <div className="flex flex-col items-center gap-4 bg-[#fafafa] px-5 py-12 text-center">
          <p className="max-w-sm text-sm text-muted">Sign in to chat with our team about your orders, deliveries or anything else.</p>
          <Link to="/login?next=/help" state={{ background: location }} className="btn-primary py-2.5">Sign in to chat</Link>
        </div>
      </>
    );
  }
  return (
    <>
      <ChatHeader onClose={onClose} status={status} refreshing={loading} onRefresh={() => { setLoading(true); load(); }} />
      <div ref={list} className="h-[440px] overflow-y-auto bg-[#f7f8fa] px-4 py-5 md:px-6">
        {loading && !count && <Loader2 className="mx-auto mt-16 animate-spin text-muted" />}
        {!loading && !count && (
          <div className="mx-auto mt-14 max-w-xs text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white shadow-sm"><Headphones className="text-brand" /></span>
            <p className="mt-4 font-bold">How can we help?</p>
            <p className="mt-1 text-sm text-muted">Send us your question. If it’s about an order, add the order number.</p>
          </div>
        )}
        {count >= limit && <button onClick={() => setLimit((n) => n + 100)} className="mx-auto mb-4 block rounded-full bg-white px-4 py-1.5 text-xs font-bold text-brand shadow-sm">Load older messages</button>}
        <div className="space-y-1.5">
          {messages.map((m, i) => {
            const mine = m.sender_role === 'CUSTOMER';
            const day = dayKey(m.created_at);
            const prev = messages[i - 1];
            const newDay = !prev || dayKey(prev.created_at) !== day;
            const next = messages[i + 1];
            const lastInGroup = !next || next.sender_role !== m.sender_role || dayKey(next.created_at) !== day;
            return (
              <div key={m.id}>
                {newDay && <p className="my-4 text-center"><span className="rounded-full bg-white px-3 py-1 text-[11px] font-bold text-muted shadow-sm">{dayLabel(m.created_at)}</span></p>}
                <div className={`flex items-end gap-2 ${mine ? 'justify-end' : 'justify-start'} ${lastInGroup ? 'mb-3' : ''}`}>
                  {!mine && (lastInGroup
                    ? <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-soft"><Headphones size={14} className="text-brand" /></span>
                    : <span className="w-7 shrink-0" />)}
                  <div className={`w-fit max-w-[78%] px-3.5 py-2 shadow-sm md:max-w-[65%] ${mine
                    ? `bg-brand text-white rounded-2xl ${lastInGroup ? 'rounded-br-md' : ''}`
                    : `bg-white text-ink rounded-2xl ${lastInGroup ? 'rounded-bl-md' : ''}`}`}>
                    {!mine && (newDay || prev.sender_role !== m.sender_role) && <p className="mb-0.5 text-[11px] font-extrabold text-brand">Support team</p>}
                    <p className="whitespace-pre-wrap break-words text-[15px] leading-snug">{m.body}</p>
                    <p className={`mt-1 text-right text-[10px] ${mine ? 'text-white/70' : 'text-muted'}`}>{timeOf(m.created_at)}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        {status === 'RESOLVED' && <p className="mt-4 text-center text-xs text-muted">This conversation was marked resolved. Sending a message reopens it.</p>}
      </div>
      {error && <p role="alert" className="border-t border-line bg-[#fef2f2] px-5 py-2.5 text-sm font-semibold text-[#b91c1c]">{error}</p>}
      <form onSubmit={send} className="border-t border-line bg-white p-3 md:p-4">
        <div className="flex items-end gap-2 rounded-3xl border border-line bg-[#f7f8fa] py-1.5 pl-4 pr-1.5 focus-within:border-brand">
          <textarea
            aria-label="Message" rows={Math.min(5, draft.split('\n').length)} maxLength={4000} value={draft} disabled={busy}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) send(e); }}
            placeholder="Type a message…" className="flex-1 resize-none bg-transparent py-2 text-[15px] outline-none placeholder:text-[#999]" />
          <button type="submit" aria-label="Send" disabled={busy || !draft.trim()}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand text-white transition hover:brightness-110 disabled:bg-[#cfd6cf]">
            {busy ? <Loader2 size={18} className="animate-spin" /> : <Send size={17} className="-ml-0.5" />}
          </button>
        </div>
      </form>
    </>
  );
}

export default function HelpPage() {
  useDocumentTitle('Help & support');
  const { user, storeAccepting: online, storeChat } = useShop();
  const chat = useRef(null);
  const { search } = useLocation();
  // "/help?chat=1" (from an order page) opens the chat straight away.
  const [chatOpen, setChatOpen] = useState(() => new URLSearchParams(search).has('chat'));
  // Opens the chat (from the card or "Contact support" in an FAQ) and brings it into view.
  const toChat = () => { setChatOpen(true); setTimeout(() => chat.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0); };
  // Opened through "?chat=1": also bring the chat into view (on arrival, or when the link is used on this page).
  const viaParam = new URLSearchParams(search).has('chat');
  useEffect(() => {
    if (!viaParam) return;
    const t = setTimeout(() => { setChatOpen(true); chat.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50);
    return () => clearTimeout(t);
  }, [viaParam, search]);
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <div className="flex items-center gap-4">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-soft"><Headphones className="text-brand" /></span>
        <div>
          <h1 className="text-2xl font-extrabold md:text-3xl">Help & support</h1>
          <p className="text-sm text-muted">Answers to common questions, or chat with our team.</p>
        </div>
      </div>
      <section className="card mt-6">
        <h2 className="border-b border-line p-5 text-lg font-extrabold">Frequently asked questions</h2>
        <Faqs onContact={toChat} />
      </section>
      <section ref={chat} className="card mt-6 scroll-mt-40 overflow-hidden">
        {chatOpen ? <Chat key={user?.id ?? 'guest'} onClose={() => setChatOpen(false)} /> : (
          <button onClick={toChat} className="group flex w-full items-center gap-4 p-5 text-left transition hover:bg-[#fafafa]">
            <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-soft">
              <Headphones size={22} className="text-brand" />
              <OnlineDot online={online} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-lg font-extrabold">Chat with support</span>
              {storeChat.message && <span className="block text-sm font-bold text-[#8a5a00]">The store sent you a message</span>}
              <span className="block text-sm text-muted">Didn’t find your answer? Message our team.{online ? '' : ' Replies when we’re open.'}</span>
            </span>
            <ChevronRight size={20} className="shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-brand" />
          </button>
        )}
      </section>
    </div>
  );
}
