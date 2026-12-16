import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { SITE_URL } from './site';

export const SITE_NAME = 'Lowest Price SG Mart';

function headTag(selector, create) {
  let el = document.head.querySelector(selector);
  if (!el) { el = create(); document.head.appendChild(el); }
  return el;
}

/**
 * Sets the browser tab title for the current page: "<title> | Lowest Price SG Mart" (site name alone if empty),
 * the canonical link (SITE_URL + path, without query string) and, with `noindex`, a robots noindex meta tag
 * (removed again when the page closes or `noindex` turns off).
 */
export function useDocumentTitle(title, { noindex = false } = {}) {
  const { pathname } = useLocation();
  useEffect(() => {
    document.title = title ? `${title} | ${SITE_NAME}` : SITE_NAME;
  }, [title]);
  useEffect(() => {
    const link = headTag('link[rel="canonical"]', () => Object.assign(document.createElement('link'), { rel: 'canonical' }));
    link.href = `${SITE_URL}${pathname}`;
  }, [pathname]);
  useEffect(() => {
    if (!noindex) return;
    const meta = headTag('meta[name="robots"]', () => Object.assign(document.createElement('meta'), { name: 'robots' }));
    meta.content = 'noindex';
    return () => meta.remove();
  }, [noindex]);
}
