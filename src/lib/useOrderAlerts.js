import { useCallback, useEffect, useRef, useState } from 'react';
import { readJSON, writeJSON } from './format';
import { addAlerts, orderAlerts } from './orderAlerts';
import { pollWhileVisible } from './pollWhileVisible';
import { supabase } from './supabase';

// Alerts while the site is open: when one of the signed-in customer's orders changes, a toast is shown, the bell
// list gets an entry and, if the customer turned it on and no tab of the site is in view, the browser shows a
// notification. (Nothing is sent when the site is closed.)
//
// The list is kept in this browser per customer and shared by its tabs; every alert has the same id in all tabs,
// so it is listed once, and `shown` marks the ones a tab already put on screen. Cleared on sign-out.

const PREFIX = 'lpsg:order-alerts:';
const listKey = (userId) => PREFIX + userId;
const readList = (userId) => { const v = readJSON(listKey(userId), []); return Array.isArray(v) ? v : []; };
const clearLists = () => {
  try { for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX)) localStorage.removeItem(k); } catch { /* storage unavailable */ }
};
// One tab at a time changes the list.
const withLock = (fn) => (navigator.locks ? navigator.locks.request('lpsg-order-alerts', fn) : Promise.resolve().then(fn));

// The customer's choice (per customer, in this browser); the browser's own permission is needed as well.
const choiceKey = (userId) => `lpsg:browser-alerts:${userId}`;
const supported = typeof window !== 'undefined' && 'Notification' in window;
const browserAlertsOn = (userId) => supported && Notification.permission === 'granted' && readJSON(choiceKey(userId), false) === true;

const SNAPSHOT = 'orderNumber:order_snapshot->>orderNumber';
const TABLES = {
  retail: ['retail_orders', `id,status,payment_method,pickup_order_id,${SNAPSHOT},fulfillmentMode:order_snapshot->>fulfillmentMode,paidWith:order_snapshot->>paidWith,deliveryStatus:order_snapshot->>deliveryStatus,deliveryUpdatedAt:order_snapshot->>deliveryUpdatedAt,riderName:order_snapshot->>riderName,edits:order_snapshot->edits`],
  pickup: ['pickup_orders', `id,status,request_key,${SNAPSHOT}`],
  wholesale: ['wholesale_orders', `id,status,${SNAPSHOT}`],
};

async function fetchOrderStates(userId) {
  const entries = await Promise.all(Object.entries(TABLES).map(async ([kind, [table, columns]]) => {
    const { data, error } = await supabase.from(table).select(columns).eq('user_id', userId).order('created_at', { ascending: false }).limit(50);
    return [kind, error ? null : data ?? []];
  }));
  return Object.fromEntries(entries);
}

export function useOrderAlerts({ userId, authReady, notify, navigate }) {
  const [state, setState] = useState({ userId: null, list: [] });
  const [browserOn, setBrowserOn] = useState({ userId: null, on: false });
  const actions = useRef({ notify, navigate });
  useEffect(() => { actions.current = { notify, navigate }; });

  useEffect(() => {
    if (!authReady) return;
    if (!userId) { clearLists(); return; }
    let alive = true;
    let known = { retail: null, pickup: null, wholesale: null };
    let request = 0;
    let soon;
    const waiting = new Set(); // browser notifications about to be shown
    const show = (list) => setState({ userId, list });

    // Marks the alerts nobody has put on screen yet as shown and returns them.
    const claim = (ids) => withLock(() => {
      if (!alive) return [];
      const list = readList(userId);
      const mine = list.filter((a) => ids.includes(a.id) && !a.shown);
      if (mine.length) writeJSON(listKey(userId), list.map((a) => (mine.includes(a) ? { ...a, shown: true } : a)));
      return mine;
    });

    const announce = async (alerts) => {
      const list = await withLock(() => {
        if (!alive) return null;
        const next = addAlerts(readList(userId), alerts, new Date().toISOString());
        writeJSON(listKey(userId), next);
        return next;
      });
      if (!alive || !list) return;
      show(list);
      const ids = alerts.map((a) => a.id);
      if (document.visibilityState === 'visible') {
        const mine = await claim(ids);
        if (alive && mine.length) actions.current.notify(mine.map((a) => `${a.title}. ${a.body}`)[0], 5000);
        return;
      }
      if (!browserAlertsOn(userId)) return;
      // Another tab may be in view: give it a moment to show the alert first.
      const t = setTimeout(async () => {
        waiting.delete(t);
        for (const a of await claim(ids)) {
          try {
            const n = new Notification(a.title, { body: a.body, tag: a.id, icon: '/favicon.png' });
            n.onclick = () => { window.focus(); actions.current.navigate(a.to); n.close(); };
          } catch { /* e.g. Android Chrome only allows notifications from a service worker */ }
        }
      }, 2000);
      waiting.add(t);
    };

    const load = async () => {
      const mine = ++request;
      const now = await fetchOrderStates(userId).catch(() => null);
      if (!alive || !now || mine !== request) return; // a newer look is on its way
      const alerts = orderAlerts(known, now);
      // A list that failed to load keeps its last known state.
      known = { retail: now.retail ?? known.retail, pickup: now.pickup ?? known.pickup, wholesale: now.wholesale ?? known.wholesale };
      if (alerts.length) announce(alerts).catch((e) => console.warn('order alerts', e));
    };
    const first = setTimeout(() => { show(readList(userId)); setBrowserOn({ userId, on: browserAlertsOn(userId) }); load(); }, 0);
    const stop = pollWhileVisible(load, 30000);
    const channel = supabase.channel(`web-order-alerts:${userId}:${Math.random().toString(36).slice(2)}`);
    for (const [table] of Object.values(TABLES))
      for (const event of ['INSERT', 'UPDATE'])
        channel.on('postgres_changes', { event, schema: 'public', table, filter: `user_id=eq.${userId}` }, () => { clearTimeout(soon); soon = setTimeout(load, 300); });
    channel.subscribe();
    const onStorage = (e) => { if (e.key === listKey(userId)) show(readList(userId)); };
    window.addEventListener('storage', onStorage);
    return () => {
      alive = false;
      clearTimeout(first); clearTimeout(soon);
      waiting.forEach(clearTimeout);
      stop();
      supabase.removeChannel(channel);
      window.removeEventListener('storage', onStorage);
    };
  }, [userId, authReady]);

  // Called from the button in the bell panel only: browsers ask for permission on a click.
  const toggleBrowserAlerts = useCallback(async () => {
    if (!userId || !supported) return;
    if (browserAlertsOn(userId)) {
      writeJSON(choiceKey(userId), false);
    } else {
      const permission = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
      if (permission === 'granted') writeJSON(choiceKey(userId), true);
      else notify('Browser alerts are off. Allow notifications for this site in your browser to turn them on.', 5000);
    }
    setBrowserOn({ userId, on: browserAlertsOn(userId) });
  }, [userId, notify]);

  return {
    orderAlertList: userId && state.userId === userId ? state.list : [],
    browserAlerts: { supported: supported && !!userId, on: browserOn.userId === userId && browserOn.on, toggle: toggleBrowserAlerts },
  };
}
